"""
ManimStudio Universal Free Render Engine (Dokploy VPS & Local)
Stack: FastAPI + Edge-TTS (100+ languages + word timestamps) + Manim CE (2D/3D)
       + Science, Coding & Language Packs (manim-physics, RDKit, SciPy, Pygments, Pillow, SVG) + FFmpeg
"""

import ast
import asyncio
import base64
import glob
import importlib.util
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
import uuid
from pathlib import Path
from typing import List, Literal, Optional

import edge_tts
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

app = FastAPI(title="ManimStudio Hybrid Free Render Engine", version="4.2.0")

cors_raw = os.getenv("CORS_ORIGINS", "*").strip()
allow_origins = ["*"] if cors_raw == "*" else [o.strip() for o in cors_raw.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def _unhandled_exception_handler(_request: Request, exc: Exception):
    """Ensure even unexpected Python exceptions return JSON with CORS headers instead of triggering opaque 'Failed to fetch'."""
    return JSONResponse(
        status_code=500,
        content={"detail": f"Unexpected renderer error: {type(exc).__name__}: {str(exc)[:1500]}"},
        headers={"Access-Control-Allow-Origin": "*"},
    )


CLIPS_DIR = Path(tempfile.gettempdir()) / "manimstudio_clips"
CLIPS_DIR.mkdir(parents=True, exist_ok=True)

MAX_CONCURRENT_RENDERS = max(1, int(os.getenv("MAX_CONCURRENT_RENDERS", "2")))
CLIP_TTL_SECONDS = max(300, int(os.getenv("CLIP_TTL_SECONDS", "7200")))
RENDER_SEMAPHORE = asyncio.Semaphore(MAX_CONCURRENT_RENDERS)
JOBS: dict[str, dict] = {}


class RenderRequest(BaseModel):
    narration: str
    narration_beats: Optional[List[str]] = None
    manim_code: str = ""
    engine: Literal["manim", "motion_html"] = "manim"
    html_code: Optional[str] = None
    voice: str = "en-US-AndrewNeural"
    voice_rate: str = "+0%"
    voice_pitch: str = "+0Hz"
    audio_base64: Optional[str] = None
    audio_mime_type: Optional[str] = None
    beat_durations_ms: Optional[List[int]] = None
    quality: Literal["l", "m"] = "l"
    scene_name: str = "GeneratedScene"
    aspect_ratio: Literal["16:9", "9:16", "1:1"] = "16:9"
    subtitles: bool = False
    svg_diagram: Optional[str] = None


class StitchRequest(BaseModel):
    clip_ids: List[str]


class EditVideoRequest(BaseModel):
    video_base64: str
    trim_start: float = 0.0
    trim_end: Optional[float] = None
    speed: float = 1.0
    volume: float = 1.0
    brightness: float = 0.0
    contrast: float = 1.0
    saturation: float = 1.0
    title_text: str = ""
    title_position: Literal["top", "bottom", "center"] = "top"
    subtitle_text: str = ""
    burn_captions: bool = False
    fade_in_sec: float = 0.0
    fade_out_sec: float = 0.0
    aspect_crop: Literal["original", "16:9", "9:16", "1:1"] = "original"


def _has_pkg(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def _cleanup_old_clips() -> None:
    """Prevents VPS disk growth by pruning rendered clips and old job metadata."""
    now = time.time()
    for mp4 in CLIPS_DIR.glob("*.mp4"):
        try:
            if now - mp4.stat().st_mtime > CLIP_TTL_SECONDS:
                mp4.unlink(missing_ok=True)
        except OSError:
            pass
    expired_jobs = [
        jid for jid, info in list(JOBS.items()) if now - float(info.get("created_at", now)) > CLIP_TTL_SECONDS
    ]
    for jid in expired_jobs:
        JOBS.pop(jid, None)


def _run_cmd(cmd: List[str], cwd: Optional[str] = None, timeout: int = 360) -> subprocess.CompletedProcess:
    return subprocess.run(
        cmd,
        cwd=cwd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        timeout=timeout,
    )


def _probe_duration(media_path: Path) -> float:
    result = _run_cmd(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(media_path),
        ]
    )
    try:
        return max(0.5, float(result.stdout.strip()))
    except ValueError:
        return 5.0


def _format_srt_time(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000)))
    hours = ms_total // 3_600_000
    minutes = (ms_total % 3_600_000) // 60_000
    secs = (ms_total % 60_000) // 1000
    ms = ms_total % 1000
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}"


def _sanitize_tts_text(raw_text: str) -> str:
    """Clean markdown, stage directions, control chars, and unpronounceable symbols before Edge-TTS."""
    cleaned = raw_text or ""
    # Remove zero-width / bidi control characters that can break Edge-TTS SSML
    cleaned = re.sub(r"[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]", "", cleaned)
    # Remove stage directions like [pause], [music]
    cleaned = re.sub(r"\[[^\]]{1,40}\]", " ", cleaned)
    # Strip markdown emphasis, headings, code ticks, and LaTeX dollar delimiters
    cleaned = re.sub(r"[*_`#~^$<>\\|]+", " ", cleaned)
    # Replace arrows/bullets with brief pauses
    cleaned = re.sub(r"[→←↔⇌•●▪■►]+", ", ", cleaned)
    # Collapse whitespace
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


FEMALE_VOICE_PREFIXES = (
    "ava",
    "aria",
    "jenny",
    "sonia",
    "emma",
    "libby",
    "clara",
    "michelle",
    "ana",
    "natasha",
    "neerja",
    "uzma",
    "zariyah",
    "salma",
    "fatima",
    "dalia",
    "swara",
    "nanami",
    "xiaoxiao",
    "xiaoyi",
    "denise",
    "sylvie",
    "vivienne",
    "elvira",
    "paloma",
    "elena",
    "katja",
    "amala",
    "elsa",
    "franca",
    "sara",
)


def _is_female_voice(voice_name: str) -> bool:
    """Detect Edge-TTS voice gender from the speaker short name so fallbacks never flip Male <-> Female."""
    raw = (voice_name or "").strip().lower()
    parts = raw.split("-")
    speaker = parts[-1] if parts else raw
    return any(speaker.startswith(prefix) for prefix in FEMALE_VOICE_PREFIXES)


def _build_tts_voice_candidates(text: str, requested_voice: str) -> List[str]:
    """Detect script & build a gender-locked fallback chain so narration never switches Male <-> Female mid-video."""
    arabic_chars = len(re.findall(r"[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]", text))
    urdu_specific = len(re.findall(r"[\u067E\u0686\u0688\u0691\u0698\u06AF\u06BA\u06BE\u06CC\u06D2]", text))
    devanagari_chars = len(re.findall(r"[\u0900-\u097F]", text))
    jp_kana_chars = len(re.findall(r"[\u3040-\u30FF]", text))
    cjk_chars = len(re.findall(r"[\u4E00-\u9FFF]", text))
    latin_chars = len(re.findall(r"[A-Za-z]", text))

    total_letters = arabic_chars + devanagari_chars + jp_kana_chars + cjk_chars + latin_chars
    req = (requested_voice or "en-US-AndrewNeural").strip()
    is_monolingual_en = req.lower().startswith("en-") and "multilingual" not in req.lower()
    prefer_female = _is_female_voice(req)

    native_fallbacks: List[str] = []
    if total_letters > 0:
        if arabic_chars / total_letters >= 0.25:
            if urdu_specific >= 2 or req.lower().startswith("ur-"):
                native_fallbacks = (
                    ["ur-PK-UzmaNeural", "ar-SA-ZariyahNeural"]
                    if prefer_female
                    else ["ur-PK-AsadNeural", "ar-SA-HamedNeural"]
                )
            else:
                native_fallbacks = (
                    ["ar-SA-ZariyahNeural", "ar-EG-SalmaNeural"]
                    if prefer_female
                    else ["ar-SA-HamedNeural", "ar-EG-ShakirNeural"]
                )
        elif devanagari_chars / total_letters >= 0.25:
            native_fallbacks = ["hi-IN-SwaraNeural"] if prefer_female else ["hi-IN-MadhurNeural"]
        elif jp_kana_chars / total_letters >= 0.15:
            native_fallbacks = ["ja-JP-NanamiNeural"] if prefer_female else ["ja-JP-KeitaNeural"]
        elif cjk_chars / total_letters >= 0.25:
            native_fallbacks = ["zh-CN-XiaoxiaoNeural"] if prefer_female else ["zh-CN-YunxiNeural"]

    if prefer_female:
        multilingual_fallbacks = [
            "en-US-AvaMultilingualNeural",
            "en-US-EmmaMultilingualNeural",
        ]
        general_fallbacks = [
            "en-US-AriaNeural",
            "en-US-JennyNeural",
            "en-GB-SoniaNeural",
        ]
    else:
        multilingual_fallbacks = [
            "en-US-AndrewMultilingualNeural",
            "en-US-BrianMultilingualNeural",
        ]
        general_fallbacks = [
            "en-US-AndrewNeural",
            "en-US-BrianNeural",
            "en-GB-RyanNeural",
            "en-US-GuyNeural",
        ]

    ordered: List[str] = []
    if native_fallbacks and is_monolingual_en:
        # User wrote non-Latin narration (e.g. Arabic/Urdu/Hindi) while a monolingual English voice was selected.
        # Prioritize native/multilingual same-gender voices first to prevent guaranteed NoAudioReceived.
        if latin_chars > 0 and (latin_chars / total_letters) >= 0.25:
            ordered.extend(multilingual_fallbacks)
            ordered.extend(native_fallbacks)
        else:
            ordered.extend(native_fallbacks)
            ordered.extend(multilingual_fallbacks)
        ordered.append(req)
    else:
        ordered.append(req)
        ordered.extend(native_fallbacks)
        ordered.extend(multilingual_fallbacks)
        ordered.extend(general_fallbacks)

    # Deduplicate while preserving priority order
    seen: set[str] = set()
    result: List[str] = []
    for v in ordered:
        if v and v not in seen:
            seen.add(v)
            result.append(v)
    return result


def _normalize_edge_rate(rate: Optional[str]) -> str:
    raw = (rate or "+0%").strip()
    m = re.fullmatch(r"([+-]?)(\d{1,2})%", raw)
    if not m:
        return "+0%"
    sign = "-" if m.group(1) == "-" else "+"
    val = min(40, int(m.group(2)))
    return f"{sign}{val}%"


def _normalize_edge_pitch(pitch: Optional[str]) -> str:
    raw = (pitch or "+0Hz").strip()
    m = re.fullmatch(r"([+-]?)(\d{1,2})Hz", raw, flags=re.IGNORECASE)
    if not m:
        return "+0Hz"
    sign = "-" if m.group(1) == "-" else "+"
    val = min(20, int(m.group(2)))
    return f"{sign}{val}Hz"


def _write_paced_srt_from_text(text: str, total_duration: float, srt_out: Path) -> None:
    """Create evenly paced captions for external TTS audio (Gemini AI TTS / ElevenLabs)."""
    cleaned = _sanitize_tts_text(text)
    tokens = cleaned.split()
    if not tokens or total_duration <= 0.2:
        srt_out.write_text("", encoding="utf-8")
        return
    chunk_size = 6
    chunks = [" ".join(tokens[i : i + chunk_size]) for i in range(0, len(tokens), chunk_size)]
    per_chunk = total_duration / max(1, len(chunks))
    srt_lines: List[str] = []
    for idx, caption in enumerate(chunks, start=1):
        start_t = (idx - 1) * per_chunk
        end_t = min(total_duration, idx * per_chunk)
        srt_lines.append(f"{idx}\n{_format_srt_time(start_t)} --> {_format_srt_time(end_t)}\n{caption}\n")
    srt_out.write_text("\n".join(srt_lines), encoding="utf-8")


async def _generate_edge_tts_with_srt(
    text: str,
    voice: str,
    audio_out: Path,
    srt_out: Path,
    rate: str = "+0%",
    pitch: str = "+0Hz",
) -> float:
    """Audio-First Step: Edge-TTS speech + WordBoundary timestamps with rate/pitch & multilingual fallback."""
    cleaned_text = _sanitize_tts_text(text)
    if not cleaned_text or not re.search(r"[\w\u0600-\u06FF\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF]", cleaned_text):
        raise HTTPException(
            status_code=422,
            detail="Voiceover (Edge-TTS) failed: Narration text is empty or contains no pronounceable words.",
        )

    safe_rate = _normalize_edge_rate(rate)
    safe_pitch = _normalize_edge_pitch(pitch)
    candidates = _build_tts_voice_candidates(cleaned_text, voice)
    last_error: Optional[Exception] = None
    words: List[tuple[float, float, str]] = []
    sentences: List[tuple[float, float, str]] = []

    succeeded = False
    for idx_candidate, candidate_voice in enumerate(candidates):
        max_attempts = 3 if idx_candidate == 0 else 2
        for attempt in range(max_attempts):
            try:
                communicate = edge_tts.Communicate(
                    text=cleaned_text,
                    voice=candidate_voice,
                    rate=safe_rate,
                    pitch=safe_pitch,
                )
                words = []
                sentences = []
                audio_bytes = 0

                with open(audio_out, "wb") as audio_file:
                    async for chunk in communicate.stream():
                        ctype = chunk.get("type")
                        if ctype == "audio":
                            data = chunk.get("data", b"")
                            if data:
                                audio_file.write(data)
                                audio_bytes += len(data)
                        elif ctype == "WordBoundary":
                            start_sec = chunk["offset"] / 10_000_000
                            dur_sec = chunk["duration"] / 10_000_000
                            words.append((start_sec, start_sec + dur_sec, chunk["text"]))
                        elif ctype == "SentenceBoundary":
                            start_sec = chunk["offset"] / 10_000_000
                            dur_sec = chunk["duration"] / 10_000_000
                            sentences.append((start_sec, start_sec + dur_sec, chunk["text"]))

                if audio_bytes > 0:
                    last_error = None
                    succeeded = True
                    break
                last_error = RuntimeError(f"Voice '{candidate_voice}' returned 0 audio bytes.")
            except Exception as exc:
                last_error = exc
            if attempt < max_attempts - 1:
                await asyncio.sleep(0.55 * (attempt + 1))
        if succeeded:
            break
        if idx_candidate < len(candidates) - 1:
            await asyncio.sleep(0.4)

    if last_error is not None or not audio_out.exists() or audio_out.stat().st_size == 0:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Voiceover (Edge-TTS) failed for voice '{voice}' (tried {', '.join(candidates[:4])}): "
                f"{type(last_error).__name__ if last_error else 'NoAudioReceived'}: "
                f"{str(last_error) if last_error else 'No audio returned'}. "
                "Please select a matching language voice (e.g., Arabic, Urdu, Hindi, or Multilingual) or remove unusual symbols from the narration."
            ),
        )

    srt_lines: List[str] = []
    if words:
        chunk_size = 6
        idx = 1
        for i in range(0, len(words), chunk_size):
            group = words[i : i + chunk_size]
            if not group:
                continue
            start_t = group[0][0]
            end_t = group[-1][1]
            caption = " ".join(w[2] for w in group)
            srt_lines.append(f"{idx}\n{_format_srt_time(start_t)} --> {_format_srt_time(end_t)}\n{caption}\n")
            idx += 1
    elif sentences:
        for idx, (start_t, end_t, caption) in enumerate(sentences, start=1):
            srt_lines.append(f"{idx}\n{_format_srt_time(start_t)} --> {_format_srt_time(end_t)}\n{caption}\n")

    srt_out.write_text("\n".join(srt_lines), encoding="utf-8")
    return _probe_duration(audio_out)


async def _generate_edge_tts_beats_with_srt(
    beats: List[str],
    voice: str,
    audio_out: Path,
    srt_out: Path,
    work_dir: Path,
    rate: str = "+0%",
    pitch: str = "+0Hz",
) -> tuple[float, List[int]]:
    """Synthesizes Edge-TTS beat-by-beat with natural pauses and exact millisecond timing for synced paper writing."""
    safe_rate = _normalize_edge_rate(rate)
    safe_pitch = _normalize_edge_pitch(pitch)
    wav_segments: List[Path] = []
    beat_durations_ms: List[int] = []
    srt_lines: List[str] = []
    srt_idx = 1
    cumulative_sec = 0.0
    locked_voice: Optional[str] = None

    for b_idx, raw_beat in enumerate(beats):
        cleaned = _sanitize_tts_text(raw_beat)
        pause_sec = 0.55 if b_idx == len(beats) - 1 else 0.38
        seg_wav = work_dir / f"beat_{b_idx:03d}.wav"

        if not cleaned or not re.search(r"[\w\u0600-\u06FF\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF]", cleaned):
            # Generate brief silent pause for empty/visual-only beat
            sil_dur = 2.0
            sil_cmd = [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "anullsrc=r=44100:cl=stereo",
                "-t",
                f"{sil_dur:.2f}",
                "-c:a",
                "pcm_s16le",
                str(seg_wav),
            ]
            await asyncio.to_thread(_run_cmd, sil_cmd, str(work_dir), 30)
            wav_segments.append(seg_wav)
            beat_durations_ms.append(int(round(sil_dur * 1000)))
            cumulative_sec += sil_dur
            continue

        # Polite inter-beat pacing prevents Edge-TTS WebSocket rate-limiting on long multi-beat lessons
        if b_idx > 0:
            await asyncio.sleep(0.08)

        raw_mp3 = work_dir / f"beat_{b_idx:03d}.mp3"
        candidates = _build_tts_voice_candidates(cleaned, locked_voice or voice)
        if locked_voice and locked_voice in candidates:
            candidates = [locked_voice] + [c for c in candidates if c != locked_voice]
        last_error: Optional[Exception] = None
        words: List[tuple[float, float, str]] = []
        sentences: List[tuple[float, float, str]] = []
        beat_succeeded = False

        for idx_candidate, candidate_voice in enumerate(candidates):
            max_attempts = 3 if idx_candidate == 0 else 2
            for attempt in range(max_attempts):
                try:
                    communicate = edge_tts.Communicate(
                        text=cleaned,
                        voice=candidate_voice,
                        rate=safe_rate,
                        pitch=safe_pitch,
                    )
                    words = []
                    sentences = []
                    audio_bytes = 0

                    with open(raw_mp3, "wb") as f_mp3:
                        async for chunk in communicate.stream():
                            ctype = chunk.get("type")
                            if ctype == "audio":
                                data = chunk.get("data", b"")
                                if data:
                                    f_mp3.write(data)
                                    audio_bytes += len(data)
                            elif ctype == "WordBoundary":
                                s_sec = chunk["offset"] / 10_000_000
                                d_sec = chunk["duration"] / 10_000_000
                                words.append((s_sec, s_sec + d_sec, chunk["text"]))
                            elif ctype == "SentenceBoundary":
                                s_sec = chunk["offset"] / 10_000_000
                                d_sec = chunk["duration"] / 10_000_000
                                sentences.append((s_sec, s_sec + d_sec, chunk["text"]))

                    if audio_bytes > 0:
                        last_error = None
                        beat_succeeded = True
                        if locked_voice is None:
                            locked_voice = candidate_voice
                        break
                    last_error = RuntimeError(f"Voice '{candidate_voice}' returned 0 audio bytes.")
                except Exception as exc:
                    last_error = exc
                if attempt < max_attempts - 1:
                    await asyncio.sleep(0.55 * (attempt + 1))
            if beat_succeeded:
                break
            if idx_candidate < len(candidates) - 1:
                await asyncio.sleep(0.35)

        if last_error is not None or not raw_mp3.exists() or raw_mp3.stat().st_size == 0:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Voiceover (Edge-TTS) failed on beat {b_idx + 1} for voice '{voice}': "
                    f"{type(last_error).__name__ if last_error else 'NoAudioReceived'}: "
                    f"{str(last_error) if last_error else 'No audio returned'}."
                ),
            )

        # Decode beat MP3 to uniform 44.1kHz stereo WAV + clean natural breath pause
        pad_cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(raw_mp3),
            "-af",
            f"apad=pad_dur={pause_sec:.2f}",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(seg_wav),
        ]
        pad_res = await asyncio.to_thread(_run_cmd, pad_cmd, str(work_dir), 60)
        if pad_res.returncode != 0 or not seg_wav.exists():
            raise HTTPException(
                status_code=500,
                detail=f"FFmpeg beat audio prep failed on beat {b_idx + 1}: {(pad_res.stderr or '')[-800:]}",
            )

        seg_dur = _probe_duration(seg_wav)
        beat_durations_ms.append(max(900, int(round(seg_dur * 1000))))
        wav_segments.append(seg_wav)

        # Append time-shifted SRT cues for this beat
        if words:
            chunk_size = 6
            for i in range(0, len(words), chunk_size):
                group = words[i : i + chunk_size]
                if not group:
                    continue
                start_t = cumulative_sec + group[0][0]
                end_t = cumulative_sec + group[-1][1]
                caption = " ".join(w[2] for w in group)
                srt_lines.append(
                    f"{srt_idx}\n{_format_srt_time(start_t)} --> {_format_srt_time(end_t)}\n{caption}\n"
                )
                srt_idx += 1
        elif sentences:
            for start_t, end_t, caption in sentences:
                srt_lines.append(
                    f"{srt_idx}\n{_format_srt_time(cumulative_sec + start_t)} --> {_format_srt_time(cumulative_sec + end_t)}\n{caption}\n"
                )
                srt_idx += 1
        else:
            srt_lines.append(
                f"{srt_idx}\n{_format_srt_time(cumulative_sec)} --> {_format_srt_time(cumulative_sec + max(0.4, seg_dur - pause_sec))}\n{cleaned}\n"
            )
            srt_idx += 1

        cumulative_sec += seg_dur

    if not wav_segments:
        raise HTTPException(status_code=422, detail="No valid narration beats to synthesize.")

    concat_list = work_dir / "beats_concat.txt"
    concat_lines = [
        f"file '{str(p).replace(chr(39), chr(39) + chr(92) + chr(39) + chr(39))}'"
        for p in wav_segments
    ]
    concat_list.write_text("\n".join(concat_lines), encoding="utf-8")

    concat_cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(concat_list),
        "-c:a",
        "pcm_s16le",
        str(audio_out),
    ]
    c_res = await asyncio.to_thread(_run_cmd, concat_cmd, str(work_dir), 120)
    if c_res.returncode != 0 or not audio_out.exists():
        raise HTTPException(
            status_code=500,
            detail=f"FFmpeg beat audio concat failed: {(c_res.stderr or '')[-1200:]}",
        )

    srt_out.write_text("\n".join(srt_lines), encoding="utf-8")
    return (_probe_duration(audio_out), beat_durations_ms)


def _resolution_for(quality: str, aspect_ratio: str) -> tuple[int, int, int]:
    if aspect_ratio == "9:16":
        return (480, 854, 15) if quality == "l" else (720, 1280, 30)
    if aspect_ratio == "1:1":
        return (480, 480, 15) if quality == "l" else (720, 720, 30)
    return (854, 480, 15) if quality == "l" else (1280, 720, 30)


def _preflight_validate_manim_code(code: str, scene_name: str) -> None:
    """Fast AST pre-flight check to catch Python syntax issues before invoking Manim."""
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Pre-flight Python SyntaxError on line {exc.lineno}: {exc.msg}",
        )
    defined_classes = {node.name for node in ast.walk(tree) if isinstance(node, ast.ClassDef)}
    if scene_name not in defined_classes:
        raise HTTPException(
            status_code=422,
            detail=f"Pre-flight check failed: Expected class '{scene_name}' not found in script.",
        )


OFFLINE_HTML_CSP = (
    "<meta http-equiv=\"Content-Security-Policy\" "
    "content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; "
    "img-src data:; font-src data:;\">"
)


def _preflight_validate_html_code(html_code: str) -> str:
    """Validate Motion HTML payload size and basic markup before launching headless Chromium."""
    cleaned = (html_code or "").strip()
    if not cleaned:
        raise HTTPException(status_code=422, detail="Motion HTML scene code is empty.")
    if len(cleaned.encode("utf-8")) > 2_500_000:
        raise HTTPException(status_code=413, detail="Motion HTML document exceeds 2.5 MB limit.")
    if not re.search(r"<!doctype\s+html|<html|<body|<div|<style", cleaned, re.IGNORECASE):
        raise HTTPException(
            status_code=422,
            detail=(
                "Motion HTML pre-flight check failed: expected an HTML5 document (<!DOCTYPE html>...) "
                "but received non-HTML code. Switch this scene to Manim or convert it to Motion HTML."
            ),
        )
    return cleaned


def _inject_offline_csp(html_code: str) -> str:
    if re.search(r"<head[^>]*>", html_code, re.IGNORECASE):
        return re.sub(r"(<head[^>]*>)", rf"\1\n{OFFLINE_HTML_CSP}", html_code, count=1, flags=re.IGNORECASE)
    if re.search(r"<html[^>]*>", html_code, re.IGNORECASE):
        return re.sub(
            r"(<html[^>]*>)",
            rf"\1\n<head>{OFFLINE_HTML_CSP}</head>",
            html_code,
            count=1,
            flags=re.IGNORECASE,
        )
    return f"<!DOCTYPE html><html><head><meta charset=\"UTF-8\">{OFFLINE_HTML_CSP}</head><body>{html_code}</body></html>"


def _inject_beat_durations(html_code: str, beat_durations_ms: Optional[List[int]]) -> str:
    """Inject measured millisecond beat durations so Real Paper Tutor syncs writing 1:1 with voiceover."""
    if not beat_durations_ms:
        return html_code
    safe_ints = [max(500, min(60_000, int(v))) for v in beat_durations_ms]
    script_tag = f"<script>window.__BEAT_DURATIONS_MS__ = {json.dumps(safe_ints)};</script>"
    if re.search(r"<head[^>]*>", html_code, re.IGNORECASE):
        return re.sub(r"(<head[^>]*>)", rf"\1\n{script_tag}", html_code, count=1, flags=re.IGNORECASE)
    return f"{script_tag}\n{html_code}"


def _preflight_validate_request(req: RenderRequest) -> None:
    if req.engine == "motion_html":
        _preflight_validate_html_code(req.html_code or req.manim_code)
    else:
        _preflight_validate_manim_code(req.manim_code, req.scene_name)


async def _render_motion_html_with_playwright(
    html_code: str,
    width: int,
    height: int,
    duration_sec: float,
    work_dir: Path,
    beat_durations_ms: Optional[List[int]] = None,
) -> Path:
    """Renders a self-contained Motion HTML5/CSS3/JS scene via offline Playwright Chromium."""
    try:
        from playwright.async_api import async_playwright
    except ImportError as exc:
        raise HTTPException(
            status_code=501,
            detail=(
                "Playwright is not installed on this renderer server yet. "
                "Redeploy your Dokploy renderer using the updated v4.1.0 Hybrid Dockerfile & requirements.txt."
            ),
        ) from exc

    validated_html = _preflight_validate_html_code(html_code)
    synced_html = _inject_beat_durations(validated_html, beat_durations_ms)
    safe_html = _inject_offline_csp(synced_html)
    record_dir = work_dir / "pw_video"
    record_dir.mkdir(parents=True, exist_ok=True)
    clamped_duration = max(1.5, min(240.0, float(duration_sec)))
    page_errors: List[str] = []

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(
            headless=True,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
        )
        context = await browser.new_context(
            viewport={"width": width, "height": height},
            device_scale_factor=1,
            offline=True,
            java_script_enabled=True,
            bypass_csp=False,
            record_video_dir=str(record_dir),
            record_video_size={"width": width, "height": height},
        )
        page = await context.new_page()

        async def _block_external(route):
            url = (route.request.url or "").lower()
            if url.startswith("about:") or url.startswith("data:"):
                await route.continue_()
            else:
                await route.abort("blockedbyclient")

        await page.route("**/*", _block_external)
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        try:
            await page.set_content(safe_html, wait_until="load", timeout=15_000)
            await page.wait_for_timeout(int(round(clamped_duration * 1000)))
        finally:
            video_obj = page.video
            await page.close()
            await context.close()
            await browser.close()

    if page_errors and not list(record_dir.glob("*.webm")):
        raise HTTPException(
            status_code=500,
            detail=f"Motion HTML runtime error in headless Chromium:\n{'; '.join(page_errors[:5])}",
        )

    recorded_files = sorted(record_dir.glob("*.webm"))
    if not recorded_files:
        raise HTTPException(
            status_code=500,
            detail="Playwright finished without producing a recorded Motion HTML video clip.",
        )
    if page_errors:
        # Surface uncaught JS errors only if video is corrupt/tiny (<5KB)
        if recorded_files[0].stat().st_size < 5000:
            raise HTTPException(
                status_code=500,
                detail=f"Motion HTML script error prevented rendering:\n{'; '.join(page_errors[:5])}",
            )

    return recorded_files[0]


async def _render_single_clip(req: RenderRequest, output_mp4: Path) -> float:
    _preflight_validate_request(req)
    _cleanup_old_clips()
    async with RENDER_SEMAPHORE:
        with tempfile.TemporaryDirectory(prefix="manimstudio_") as tmp:
            work_dir = Path(tmp)
            audio_path = work_dir / "voiceover.mp3"
            srt_path = work_dir / "captions.srt"
            scene_py = work_dir / "scene.py"
            media_dir = work_dir / "media"

            if req.svg_diagram and req.svg_diagram.strip():
                (work_dir / "diagram.svg").write_text(req.svg_diagram.strip(), encoding="utf-8")

            beat_durations_ms: Optional[List[int]] = None
            clean_beats = [b.strip() for b in (req.narration_beats or []) if isinstance(b, str) and b.strip()]

            if req.audio_base64 and req.audio_base64.strip():
                mime = (req.audio_mime_type or "audio/wav").lower()
                audio_ext = ".wav" if "wav" in mime else ".mp3"
                audio_path = work_dir / f"voiceover{audio_ext}"
                try:
                    decoded_audio = base64.b64decode(req.audio_base64.strip())
                except Exception as exc:
                    raise HTTPException(
                        status_code=422,
                        detail=f"Voiceover audio decode error: {exc}",
                    )
                if not decoded_audio:
                    raise HTTPException(status_code=422, detail="Provided voiceover audio was empty.")
                audio_path.write_bytes(decoded_audio)
                audio_duration = _probe_duration(audio_path)
                if req.subtitles:
                    _write_paced_srt_from_text(req.narration, audio_duration, srt_path)
                if req.engine == "motion_html":
                    provided_beats = [
                        max(500, int(round(v)))
                        for v in (req.beat_durations_ms or [])
                        if isinstance(v, (int, float)) and v > 0
                    ]
                    if len(provided_beats) >= 2:
                        beat_durations_ms = provided_beats
                    elif len(clean_beats) >= 2:
                        weights = [max(4, len(b.split())) for b in clean_beats]
                        total_w = float(sum(weights))
                        beat_durations_ms = [
                            max(1000, int(round((w / total_w) * audio_duration * 1000.0)))
                            for w in weights
                        ]
            elif req.engine == "motion_html" and len(clean_beats) >= 2:
                audio_path = work_dir / "voiceover_beats.wav"
                audio_duration, beat_durations_ms = await _generate_edge_tts_beats_with_srt(
                    clean_beats,
                    req.voice,
                    audio_path,
                    srt_path,
                    work_dir,
                    rate=req.voice_rate,
                    pitch=req.voice_pitch,
                )
            else:
                audio_duration = await _generate_edge_tts_with_srt(
                    req.narration,
                    req.voice,
                    audio_path,
                    srt_path,
                    rate=req.voice_rate,
                    pitch=req.voice_pitch,
                )

            width, height, fps = _resolution_for(req.quality, req.aspect_ratio)
            target_dur = audio_duration + 0.35

            if req.engine == "motion_html":
                raw_video = await _render_motion_html_with_playwright(
                    req.html_code or req.manim_code,
                    width,
                    height,
                    target_dur + 0.35,
                    work_dir,
                    beat_durations_ms=beat_durations_ms,
                )
            else:
                scene_py.write_text(req.manim_code, encoding="utf-8")
                manim_cmd = [
                    "manim",
                    "render",
                    str(scene_py),
                    req.scene_name,
                    "--media_dir",
                    str(media_dir),
                    "-r",
                    f"{width},{height}",
                    "--fps",
                    str(fps),
                    "--disable_caching",
                    "-o",
                    "rendered_scene.mp4",
                ]

                proc = await asyncio.to_thread(_run_cmd, manim_cmd, str(work_dir), 360)
                if proc.returncode != 0:
                    err_detail = (proc.stderr or proc.stdout or "Manim exited with an unknown error.").strip()
                    raise HTTPException(status_code=500, detail=err_detail[-4000:])

                matches = glob.glob(str(media_dir / "**" / "rendered_scene.mp4"), recursive=True)
                if not matches:
                    raise HTTPException(
                        status_code=500,
                        detail=f"Manim completed but no output MP4 was found for scene '{req.scene_name}'.",
                    )
                raw_video = Path(matches[0])

            video_duration = _probe_duration(raw_video)

            vf_filters: List[str] = [
                f"scale={width}:{height}:force_original_aspect_ratio=decrease",
                f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2",
                f"fps={fps}",
                "format=yuv420p",
            ]

            if video_duration < target_dur:
                pad_sec = round(target_dur - video_duration, 3)
                vf_filters.insert(0, f"tpad=stop_mode=clone:stop_duration={pad_sec}")
            elif req.engine == "manim" and video_duration > target_dur + 0.8:
                ratio = max(0.65, min(1.35, target_dur / video_duration))
                vf_filters.insert(0, f"setpts={ratio:.4f}*PTS")

            if req.subtitles and srt_path.exists() and srt_path.stat().st_size > 0:
                escaped_srt = str(srt_path).replace("\\", "/").replace(":", "\\:")
                style = "FontName=Noto Sans,FontSize=16,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H88000000,BorderStyle=3,Outline=1,Shadow=0,MarginV=16"
                vf_filters.append(f"subtitles='{escaped_srt}':force_style='{style}'")

            ffmpeg_cmd = [
                "ffmpeg",
                "-y",
                "-i",
                str(raw_video),
                "-i",
                str(audio_path),
                "-vf",
                ",".join(vf_filters),
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "21",
                "-c:a",
                "aac",
                "-b:a",
                "160k",
                "-ar",
                "44100",
                "-ac",
                "2",
                "-t",
                f"{target_dur:.2f}",
                "-movflags",
                "+faststart",
                str(output_mp4),
            ]

            mux = await asyncio.to_thread(_run_cmd, ffmpeg_cmd, str(work_dir), 180)
            if mux.returncode != 0:
                raise HTTPException(
                    status_code=500,
                    detail=f"FFmpeg audio/video mux failed:\n{(mux.stderr or mux.stdout)[-2500:]}",
                )

            return _probe_duration(output_mp4)


@app.get("/")
def root():
    return {
        "service": "ManimStudio Hybrid Free Render Engine",
        "status": "ok",
        "version": "4.2.0",
        "health": "/health",
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "version": "4.2.0",
        "capabilities": [
            "single_scene",
            "multi_scene",
            "hybrid_motion_html",
            "beat_synced_paper_tutor",
            "gender_locked_tts",
            "async_jobs",
            "auto_voice_fallback",
            "voice_rate_pitch",
            "custom_audio_tts",
            "paper_pen_solver",
            "ai_video_editor",
            "3d_scene",
            "edge_tts_subtitles",
            "phase2_science_packs",
            "svg_diagrams",
            "multilingual_noto_fonts",
        ],
        "tools": {
            "manim": shutil.which("manim") is not None,
            "playwright": _has_pkg("playwright"),
            "ffmpeg": shutil.which("ffmpeg") is not None,
            "ffprobe": shutil.which("ffprobe") is not None,
        },
        "science_packs": {
            "manim_physics": _has_pkg("manim_physics"),
            "rdkit": _has_pkg("rdkit"),
            "scipy": _has_pkg("scipy"),
            "numpy": _has_pkg("numpy"),
        },
        "vps": {
            "max_concurrent_renders": MAX_CONCURRENT_RENDERS,
            "clip_ttl_seconds": CLIP_TTL_SECONDS,
        },
    }


async def _stitch_clips_to_file(clip_ids: List[str], out_path: Path) -> Path:
    if not clip_ids:
        raise HTTPException(status_code=400, detail="No clip_ids provided to stitch.")

    clip_paths: List[Path] = []
    for cid in clip_ids:
        safe_id = "".join(ch for ch in cid if ch.isalnum() or ch == "_")
        p = CLIPS_DIR / f"{safe_id}.mp4"
        if not p.exists():
            raise HTTPException(status_code=404, detail=f"Clip '{safe_id}' not found on server.")
        clip_paths.append(p)

    if len(clip_paths) == 1:
        shutil.copyfile(clip_paths[0], out_path)
        return out_path

    with tempfile.TemporaryDirectory(prefix="manimstudio_stitch_") as tmp:
        list_file = Path(tmp) / "concat.txt"
        lines = [
            f"file '{str(p).replace(chr(39), chr(39) + chr(92) + chr(39) + chr(39))}'"
            for p in clip_paths
        ]
        list_file.write_text("\n".join(lines), encoding="utf-8")

        cmd = [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(list_file),
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "20",
            "-c:a",
            "aac",
            "-b:a",
            "160k",
            "-movflags",
            "+faststart",
            str(out_path),
        ]
        res = await asyncio.to_thread(_run_cmd, cmd, tmp, 240)
        if res.returncode != 0:
            raise HTTPException(
                status_code=500,
                detail=f"FFmpeg stitch failed:\n{(res.stderr or res.stdout)[-2500:]}",
            )
    return out_path


def _has_audio_stream(media_path: Path) -> bool:
    res = _run_cmd(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "a",
            "-show_entries",
            "stream=codec_type",
            "-of",
            "csv=p=0",
            str(media_path),
        ]
    )
    return bool(res.stdout.strip())


async def _edit_video_with_ffmpeg(req: EditVideoRequest, output_mp4: Path) -> float:
    """Safely applies validated AI video edits via FFmpeg (no shell interpolation)."""
    _cleanup_old_clips()
    raw_b64 = (req.video_base64 or "").strip()
    if "," in raw_b64[:80] and raw_b64.startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]
    if not raw_b64:
        raise HTTPException(status_code=400, detail="Video payload is empty.")
    if len(raw_b64) > 65_000_000:
        raise HTTPException(status_code=413, detail="Video exceeds the 45 MB edit upload limit.")

    try:
        video_bytes = base64.b64decode(raw_b64)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid base64 video payload: {exc}")

    if len(video_bytes) > 48 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Decoded video exceeds 48 MB limit.")

    async with RENDER_SEMAPHORE:
        with tempfile.TemporaryDirectory(prefix="manimstudio_edit_") as tmp:
            work_dir = Path(tmp)
            in_path = work_dir / "input_video.mp4"
            in_path.write_bytes(video_bytes)

            orig_dur = _probe_duration(in_path)
            has_audio = _has_audio_stream(in_path)

            trim_start = max(0.0, min(max(0.0, orig_dur - 0.4), float(req.trim_start)))
            trim_end = (
                min(orig_dur, float(req.trim_end))
                if req.trim_end is not None and float(req.trim_end) > trim_start + 0.3
                else orig_dur
            )
            seg_dur = max(0.3, trim_end - trim_start)

            speed = max(0.5, min(2.0, float(req.speed)))
            volume = max(0.0, min(2.5, float(req.volume)))
            brightness = max(-0.35, min(0.35, float(req.brightness)))
            contrast = max(0.6, min(1.6, float(req.contrast)))
            saturation = max(0.0, min(2.0, float(req.saturation)))
            fade_in = max(0.0, min(5.0, float(req.fade_in_sec)))
            fade_out = max(0.0, min(5.0, float(req.fade_out_sec)))
            out_est_dur = seg_dur / speed

            vf_filters: List[str] = []
            if abs(speed - 1.0) > 0.01:
                vf_filters.append(f"setpts={1.0 / speed:.5f}*PTS")

            if req.aspect_crop == "9:16":
                vf_filters.append("crop=min(iw\\,ih*9/16):min(ih\\,iw*16/9),scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2")
            elif req.aspect_crop == "1:1":
                vf_filters.append("crop=min(iw\\,ih):min(iw\\,ih),scale=720:720")
            elif req.aspect_crop == "16:9":
                vf_filters.append("crop=min(iw\\,ih*16/9):min(ih\\,iw*9/16),scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2")

            if abs(brightness) > 0.005 or abs(contrast - 1.0) > 0.005 or abs(saturation - 1.0) > 0.005:
                vf_filters.append(f"eq=brightness={brightness:.3f}:contrast={contrast:.3f}:saturation={saturation:.3f}")

            title_clean = (req.title_text or "").strip()[:90]
            if title_clean:
                title_file = work_dir / "title.txt"
                title_file.write_text(title_clean, encoding="utf-8")
                escaped_title_file = str(title_file).replace("\\", "/").replace(":", "\\:")
                y_expr = "28" if req.title_position == "top" else ("(h-text_h)/2" if req.title_position == "center" else "h-text_h-36")
                vf_filters.append(
                    f"drawtext=textfile='{escaped_title_file}':fontcolor=white:fontsize=32:"
                    f"box=1:boxcolor=black@0.58:boxborderw=12:x=(w-text_w)/2:y={y_expr}"
                )

            if req.burn_captions and (req.subtitle_text or "").strip():
                srt_path = work_dir / "edit_captions.srt"
                _write_paced_srt_from_text(req.subtitle_text.strip(), out_est_dur, srt_path)
                if srt_path.exists() and srt_path.stat().st_size > 0:
                    escaped_srt = str(srt_path).replace("\\", "/").replace(":", "\\:")
                    style = "FontName=Noto Sans,FontSize=18,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H80000000,BorderStyle=3,Outline=1,Shadow=0,MarginV=24"
                    vf_filters.append(f"subtitles='{escaped_srt}':force_style='{style}'")

            if fade_in > 0.05:
                vf_filters.append(f"fade=t=in:st=0:d={min(fade_in, out_est_dur / 2):.2f}")
            if fade_out > 0.05 and out_est_dur > fade_out + 0.1:
                st_out = max(0.0, out_est_dur - fade_out)
                vf_filters.append(f"fade=t=out:st={st_out:.2f}:d={fade_out:.2f}")

            vf_filters.append("format=yuv420p")

            cmd: List[str] = ["ffmpeg", "-y"]
            if trim_start > 0.01:
                cmd.extend(["-ss", f"{trim_start:.3f}"])
            cmd.extend(["-i", str(in_path)])
            if trim_end < orig_dur - 0.05:
                cmd.extend(["-t", f"{seg_dur:.3f}"])

            cmd.extend(["-vf", ",".join(vf_filters), "-c:v", "libx264", "-preset", "veryfast", "-crf", "21"])

            if has_audio:
                af_filters: List[str] = []
                if abs(speed - 1.0) > 0.01:
                    af_filters.append(f"atempo={speed:.4f}")
                if abs(volume - 1.0) > 0.01:
                    af_filters.append(f"volume={volume:.3f}")
                if fade_in > 0.05:
                    af_filters.append(f"afade=t=in:st=0:d={min(fade_in, out_est_dur / 2):.2f}")
                if fade_out > 0.05 and out_est_dur > fade_out + 0.1:
                    af_filters.append(f"afade=t=out:st={max(0.0, out_est_dur - fade_out):.2f}:d={fade_out:.2f}")
                if af_filters:
                    cmd.extend(["-af", ",".join(af_filters)])
                cmd.extend(["-c:a", "aac", "-b:a", "160k"])
            else:
                cmd.append("-an")

            cmd.extend(["-movflags", "+faststart", str(output_mp4)])

            res = await asyncio.to_thread(_run_cmd, cmd, str(work_dir), 300)
            if res.returncode != 0:
                raise HTTPException(
                    status_code=500,
                    detail=f"FFmpeg video edit failed:\n{(res.stderr or res.stdout)[-2500:]}",
                )
            return _probe_duration(output_mp4)


@app.post("/jobs/render-scene")
async def start_render_scene_job(req: RenderRequest):
    """Non-blocking background render job (immune to 60s-100s Cloudflare/Traefik proxy timeouts)."""
    _preflight_validate_request(req)
    _cleanup_old_clips()

    job_id = uuid.uuid4().hex
    clip_id = uuid.uuid4().hex
    out_path = CLIPS_DIR / f"{clip_id}.mp4"
    JOBS[job_id] = {
        "job_id": job_id,
        "status": "queued",
        "clip_id": None,
        "duration_sec": None,
        "error": None,
        "created_at": time.time(),
    }

    async def _worker():
        try:
            JOBS[job_id]["status"] = "running"
            duration_sec = await _render_single_clip(req, out_path)
            JOBS[job_id]["status"] = "done"
            JOBS[job_id]["clip_id"] = clip_id
            JOBS[job_id]["duration_sec"] = round(duration_sec, 2)
        except HTTPException as exc:
            JOBS[job_id]["status"] = "error"
            JOBS[job_id]["error"] = str(exc.detail)
        except Exception as exc:
            JOBS[job_id]["status"] = "error"
            JOBS[job_id]["error"] = f"{type(exc).__name__}: {str(exc)}"

    asyncio.create_task(_worker())
    return JSONResponse({"job_id": job_id, "status": "queued"})


@app.post("/jobs/stitch")
async def start_stitch_job(req: StitchRequest):
    """Non-blocking background FFmpeg stitch job."""
    if not req.clip_ids:
        raise HTTPException(status_code=400, detail="No clip_ids provided to stitch.")

    job_id = uuid.uuid4().hex
    out_clip_id = f"lesson_{uuid.uuid4().hex}"
    out_path = CLIPS_DIR / f"{out_clip_id}.mp4"
    JOBS[job_id] = {
        "job_id": job_id,
        "status": "queued",
        "clip_id": None,
        "duration_sec": None,
        "error": None,
        "created_at": time.time(),
    }

    async def _worker():
        try:
            JOBS[job_id]["status"] = "running"
            await _stitch_clips_to_file(req.clip_ids, out_path)
            JOBS[job_id]["status"] = "done"
            JOBS[job_id]["clip_id"] = out_clip_id
        except HTTPException as exc:
            JOBS[job_id]["status"] = "error"
            JOBS[job_id]["error"] = str(exc.detail)
        except Exception as exc:
            JOBS[job_id]["status"] = "error"
            JOBS[job_id]["error"] = f"{type(exc).__name__}: {str(exc)}"

    asyncio.create_task(_worker())
    return JSONResponse({"job_id": job_id, "status": "queued"})


@app.get("/jobs/{job_id}")
def get_job_status(job_id: str):
    safe_id = "".join(ch for ch in job_id if ch.isalnum())
    info = JOBS.get(safe_id)
    if not info:
        raise HTTPException(status_code=404, detail="Render job not found or expired.")
    return JSONResponse(
        {
            "job_id": info["job_id"],
            "status": info["status"],
            "clip_id": info["clip_id"],
            "duration_sec": info["duration_sec"],
            "error": info["error"],
        }
    )


@app.get("/clips/{clip_id}")
def download_clip(clip_id: str):
    safe_id = "".join(ch for ch in clip_id if ch.isalnum() or ch == "_")
    clip_path = CLIPS_DIR / f"{safe_id}.mp4"
    if not clip_path.exists():
        raise HTTPException(status_code=404, detail=f"Clip '{safe_id}' not found on server.")
    return FileResponse(
        path=clip_path,
        media_type="video/mp4",
        filename="manimstudio-lesson.mp4",
    )


@app.post("/render")
async def render_single(req: RenderRequest):
    """Renders one audio-synced scene and returns the MP4 directly."""
    clip_id = uuid.uuid4().hex
    out_path = CLIPS_DIR / f"{clip_id}.mp4"
    await _render_single_clip(req, out_path)
    return FileResponse(path=out_path, media_type="video/mp4", filename="manimstudio-video.mp4")


@app.post("/render-scene")
async def render_scene(req: RenderRequest):
    """Multi-Scene endpoint: renders 1 audio-synced scene clip and returns clip_id."""
    clip_id = uuid.uuid4().hex
    out_path = CLIPS_DIR / f"{clip_id}.mp4"
    duration_sec = await _render_single_clip(req, out_path)
    return JSONResponse(
        {
            "clip_id": clip_id,
            "duration_sec": round(duration_sec, 2),
        }
    )


@app.post("/jobs/edit-video")
async def start_edit_video_job(req: EditVideoRequest):
    """Non-blocking background FFmpeg video editor job."""
    job_id = uuid.uuid4().hex
    out_clip_id = f"edited_{uuid.uuid4().hex}"
    out_path = CLIPS_DIR / f"{out_clip_id}.mp4"
    JOBS[job_id] = {
        "job_id": job_id,
        "status": "queued",
        "clip_id": None,
        "duration_sec": None,
        "error": None,
        "created_at": time.time(),
    }

    async def _worker():
        try:
            JOBS[job_id]["status"] = "running"
            duration_sec = await _edit_video_with_ffmpeg(req, out_path)
            JOBS[job_id]["status"] = "done"
            JOBS[job_id]["clip_id"] = out_clip_id
            JOBS[job_id]["duration_sec"] = round(duration_sec, 2)
        except HTTPException as exc:
            JOBS[job_id]["status"] = "error"
            JOBS[job_id]["error"] = str(exc.detail)
        except Exception as exc:
            JOBS[job_id]["status"] = "error"
            JOBS[job_id]["error"] = f"{type(exc).__name__}: {str(exc)}"

    asyncio.create_task(_worker())
    return JSONResponse({"job_id": job_id, "status": "queued"})


@app.post("/edit-video")
async def edit_video_sync(req: EditVideoRequest):
    """Applies AI video edits via FFmpeg and returns the edited MP4 directly."""
    out_path = CLIPS_DIR / f"edited_{uuid.uuid4().hex}.mp4"
    await _edit_video_with_ffmpeg(req, out_path)
    return FileResponse(
        path=out_path,
        media_type="video/mp4",
        filename="manimstudio-edited.mp4",
    )


@app.post("/stitch")
async def stitch_scenes(req: StitchRequest):
    """Concatenates all rendered scene clips into one seamless lesson MP4."""
    out_path = CLIPS_DIR / f"lesson_{uuid.uuid4().hex}.mp4"
    await _stitch_clips_to_file(req.clip_ids, out_path)
    return FileResponse(
        path=out_path,
        media_type="video/mp4",
        filename="manimstudio-lesson.mp4",
    )
