"""
ManimStudio Universal Free Render Engine (Dokploy VPS & Local)
Stack: FastAPI + Edge-TTS (100+ languages + word timestamps) + Manim CE (2D/3D)
       + Science, Coding & Language Packs (manim-physics, RDKit, SciPy, Pygments, Pillow, SVG) + FFmpeg
"""

import array
import ast
import asyncio
import base64
import glob
import html as html_lib
import importlib.util
import json
import math
import os
import random
import re
import shutil
import sqlite3
import subprocess
import tempfile
import time
import uuid
import wave
from pathlib import Path
from typing import List, Literal, Optional

import edge_tts
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

app = FastAPI(title="ManimStudio Hybrid Free Render Engine", version="5.4.1")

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


def _resolve_persistent_data_dir() -> Path:
    preferred = Path(os.getenv("DATA_DIR", "/app/data"))
    try:
        preferred.mkdir(parents=True, exist_ok=True)
        probe = preferred / ".write_probe"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink(missing_ok=True)
        return preferred
    except Exception:
        fallback = Path(tempfile.gettempdir()) / "manimstudio_data"
        fallback.mkdir(parents=True, exist_ok=True)
        return fallback


DATA_DIR = _resolve_persistent_data_dir()
VIDEOS_DIR = DATA_DIR / "videos"
THUMBS_DIR = DATA_DIR / "thumbnails"
LOGOS_DIR = DATA_DIR / "logos"
PAPERS_DIR = DATA_DIR / "papers"
for _d in (VIDEOS_DIR, THUMBS_DIR, LOGOS_DIR, PAPERS_DIR):
    _d.mkdir(parents=True, exist_ok=True)

DB_PATH = DATA_DIR / "manimstudio.db"


def _db_connect() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    return conn


def _init_db() -> None:
    with _db_connect() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS brand_settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                channel_name TEXT NOT NULL DEFAULT 'ManimStudio Academy',
                badge_text TEXT NOT NULL DEFAULT 'STEP-BY-STEP SOLVED',
                accent_color TEXT NOT NULL DEFAULT '#6366f1',
                thumbnail_style TEXT NOT NULL DEFAULT 'bold_youtube',
                logo_filename TEXT DEFAULT NULL,
                logo_mime TEXT DEFAULT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS campaigns (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'completed',
                total_papers INTEGER NOT NULL DEFAULT 0,
                completed_papers INTEGER NOT NULL DEFAULT 0,
                total_videos INTEGER NOT NULL DEFAULT 0,
                platforms_json TEXT NOT NULL DEFAULT '[]',
                config_json TEXT NOT NULL DEFAULT '{}',
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS saved_videos (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                filename TEXT NOT NULL,
                aspect_ratio TEXT NOT NULL DEFAULT '16:9',
                voice TEXT NOT NULL DEFAULT '',
                quality TEXT NOT NULL DEFAULT 'l',
                scene_count INTEGER NOT NULL DEFAULT 1,
                size_bytes INTEGER NOT NULL DEFAULT 0,
                duration_sec REAL NOT NULL DEFAULT 0,
                kind TEXT NOT NULL DEFAULT 'lesson',
                platform TEXT NOT NULL DEFAULT 'youtube_16x9',
                campaign_id TEXT DEFAULT NULL,
                campaign_name TEXT DEFAULT NULL,
                paper_title TEXT DEFAULT NULL,
                question_number TEXT DEFAULT NULL,
                chapters_text TEXT DEFAULT NULL,
                video_file TEXT NOT NULL,
                thumb_file TEXT DEFAULT NULL,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS custom_templates (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'edu_news',
                description TEXT NOT NULL DEFAULT '',
                html_code TEXT NOT NULL,
                fields_json TEXT NOT NULL DEFAULT '[]',
                defaults_json TEXT NOT NULL DEFAULT '{}',
                is_rtl INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS template_batches (
                batch_id TEXT PRIMARY KEY,
                batch_name TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'queued',
                cancelled INTEGER NOT NULL DEFAULT 0,
                total INTEGER NOT NULL DEFAULT 0,
                completed INTEGER NOT NULL DEFAULT 0,
                failed INTEGER NOT NULL DEFAULT 0,
                current_index INTEGER NOT NULL DEFAULT 0,
                current_title TEXT NOT NULL DEFAULT '',
                saved_videos_json TEXT NOT NULL DEFAULT '[]',
                errors_json TEXT NOT NULL DEFAULT '[]',
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS papers (
                paper_id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                title TEXT NOT NULL,
                total_pages INTEGER NOT NULL DEFAULT 1,
                detected_subject TEXT NOT NULL DEFAULT 'auto',
                detected_language TEXT NOT NULL DEFAULT 'English',
                disk_dir TEXT NOT NULL,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS paper_jobs (
                job_id TEXT PRIMARY KEY,
                paper_id TEXT DEFAULT NULL,
                title TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'queued',
                cancelled INTEGER NOT NULL DEFAULT 0,
                packaging_mode TEXT NOT NULL DEFAULT 'both',
                aspect_ratio TEXT NOT NULL DEFAULT '16:9',
                quality TEXT NOT NULL DEFAULT 'm',
                config_json TEXT NOT NULL DEFAULT '{}',
                master_video_id TEXT DEFAULT NULL,
                chapters_text TEXT DEFAULT NULL,
                total_items INTEGER NOT NULL DEFAULT 0,
                completed_items INTEGER NOT NULL DEFAULT 0,
                failed_items INTEGER NOT NULL DEFAULT 0,
                current_label TEXT NOT NULL DEFAULT '',
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS paper_job_items (
                item_id TEXT PRIMARY KEY,
                job_id TEXT NOT NULL,
                sort_order INTEGER NOT NULL DEFAULT 0,
                question_number TEXT NOT NULL,
                question_title TEXT NOT NULL,
                question_text TEXT NOT NULL DEFAULT '',
                page_numbers_json TEXT NOT NULL DEFAULT '[1]',
                question_box_json TEXT DEFAULT NULL,
                figure_box_json TEXT DEFAULT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                overflow_sheets_count INTEGER NOT NULL DEFAULT 0,
                saved_video_id TEXT DEFAULT NULL,
                duration_sec REAL NOT NULL DEFAULT 0,
                error_message TEXT DEFAULT NULL,
                updated_at INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_paper_job_items_job ON paper_job_items(job_id, sort_order);
            """
        )
        now_ms = int(time.time() * 1000)
        conn.execute(
            """
            INSERT OR IGNORE INTO brand_settings (id, channel_name, badge_text, accent_color, thumbnail_style, updated_at)
            VALUES (1, 'ManimStudio Academy', 'STEP-BY-STEP SOLVED', '#6366f1', 'bold_youtube', ?)
            """,
            (now_ms,),
        )
        conn.commit()


_init_db()

MAX_CONCURRENT_RENDERS = max(1, int(os.getenv("MAX_CONCURRENT_RENDERS", "2")))
CLIP_TTL_SECONDS = max(300, int(os.getenv("CLIP_TTL_SECONDS", "7200")))
RENDER_SEMAPHORE = asyncio.Semaphore(MAX_CONCURRENT_RENDERS)
JOBS: dict[str, dict] = {}
TEMPLATE_BATCHES: dict[str, dict] = {}


class RenderRequest(BaseModel):
    narration: str = ""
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
    silent_duration_sec: Optional[float] = None
    quality: Literal["l", "m"] = "l"
    scene_name: str = "GeneratedScene"
    aspect_ratio: Literal["16:9", "9:16", "1:1", "4:5"] = "16:9"
    subtitles: bool = False
    enable_audio_polish: bool = False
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
        return (480, 854, 15) if quality == "l" else (1080, 1920, 30)
    if aspect_ratio == "4:5":
        return (540, 675, 15) if quality == "l" else (1080, 1350, 30)
    if aspect_ratio == "1:1":
        return (540, 540, 15) if quality == "l" else (1080, 1080, 30)
    return (854, 480, 15) if quality == "l" else (1920, 1080, 30)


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
) -> tuple[Path, List[dict]]:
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
    sfx_events: List[dict] = []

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

        # Inject bundled local handwriting @font-face rules so offline=True Chromium NEVER falls back to plain sans-serif
        font_css = _get_offline_handwriting_font_css()
        html_with_fonts = safe_html
        if font_css and "</head>" in html_with_fonts:
            html_with_fonts = html_with_fonts.replace(
                "</head>", f"<style id='bundled-handwriting-fonts'>{font_css}</style></head>", 1
            )

        try:
            await page.set_content(html_with_fonts, wait_until="load", timeout=15_000)
            try:
                await page.evaluate(
                    "() => document.fonts ? document.fonts.ready.then(() => true) : true"
                )
            except Exception:
                pass
            try:
                raw_sfx = await page.evaluate(
                    "() => Array.isArray(window.__SFX_EVENTS_MS__) ? window.__SFX_EVENTS_MS__ : []"
                )
                if isinstance(raw_sfx, list):
                    for ev in raw_sfx[:64]:
                        if isinstance(ev, dict) and isinstance(ev.get("t_ms"), (int, float)):
                            sfx_events.append(
                                {
                                    "t_ms": max(0, int(ev["t_ms"])),
                                    "kind": str(ev.get("kind", "tick")),
                                }
                            )
            except Exception:
                sfx_events = []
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
        raise HTTPException(
            status_code=500,
            detail=f"Motion HTML script error prevented rendering:\n{'; '.join(page_errors[:5])}",
        )

    return recorded_files[0], sfx_events


def _synthesize_audio_polish_bed_wav(
    duration_sec: float,
    sfx_events: List[dict],
    out_wav: Path,
) -> None:
    """Synthesizes a soft warm study ambient pad (~-23 dB) + subtle transition SFX into a WAV file."""
    sr = 22050
    dur = max(1.0, min(245.0, float(duration_sec)))
    n_samples = int(sr * dur)
    buf = [0.0] * n_samples
    two_pi = 2.0 * math.pi

    # Gentle warm major-9th study pad (C3=130.81, G3=196.00, D4=293.66, E4=329.63) at subtle -23 dB
    fade_in = min(1.2, dur * 0.15)
    fade_out = min(1.4, dur * 0.18)
    base_gain = 0.052
    for i in range(n_samples):
        t = i / sr
        env = 1.0
        if t < fade_in:
            env = t / fade_in
        elif t > dur - fade_out:
            env = max(0.0, (dur - t) / fade_out)
        # Slow breathing modulation (0.14 Hz) so the bed feels alive and non-fatiguing
        breath = 0.82 + 0.18 * math.sin(two_pi * 0.14 * t)
        chord = (
            0.44 * math.sin(two_pi * 130.81 * t)
            + 0.28 * math.sin(two_pi * 196.00 * t + 0.4)
            + 0.16 * math.sin(two_pi * 293.66 * t + 1.1)
            + 0.12 * math.sin(two_pi * 329.63 * t + 2.0)
        )
        buf[i] = chord * base_gain * env * breath

    # Layer subtle timed transition SFX (whoosh, tick, chime)
    rng = random.Random(42)
    for ev in sfx_events:
        t_sec = max(0.0, float(ev.get("t_ms", 0)) / 1000.0)
        start_idx = int(t_sec * sr)
        if start_idx >= n_samples:
            continue
        kind = str(ev.get("kind", "tick")).lower()

        if kind == "whoosh":
            # Soft paper-card slide whoosh (180ms smooth low-passed breath)
            length = int(0.18 * sr)
            lp = 0.0
            for j in range(length):
                idx = start_idx + j
                if idx >= n_samples:
                    break
                u = j / max(1, length)
                env = math.sin(math.pi * u) ** 1.4
                white = rng.uniform(-1.0, 1.0)
                lp = lp * 0.86 + white * 0.14
                sweep = math.sin(two_pi * (210.0 + 340.0 * u) * (j / sr)) * 0.25
                buf[idx] += (lp * 0.16 + sweep * 0.06) * env

        elif kind == "chime":
            # Celebratory warm triad chime (C5, E5, G5, C6) for final boxed answer
            length = int(0.52 * sr)
            notes = [(523.25, 0.00), (659.25, 0.055), (783.99, 0.11), (1046.50, 0.165)]
            for freq, offset_s in notes:
                off = int(offset_s * sr)
                for j in range(length):
                    idx = start_idx + off + j
                    if idx >= n_samples:
                        break
                    t_local = j / sr
                    env = math.exp(-t_local * 6.8) * min(1.0, t_local / 0.008)
                    buf[idx] += 0.085 * math.sin(two_pi * freq * t_local) * env

        else:
            # Crisp marimba-like checklist tick pop (95ms, 880Hz -> 1320Hz)
            length = int(0.095 * sr)
            for j in range(length):
                idx = start_idx + j
                if idx >= n_samples:
                    break
                t_local = j / sr
                u = j / max(1, length)
                freq = 880.0 + 420.0 * (u ** 0.7)
                env = math.exp(-t_local * 32.0) * min(1.0, t_local / 0.004)
                buf[idx] += 0.14 * math.sin(two_pi * freq * t_local) * env

    pcm = array.array(
        "h",
        (max(-32767, min(32767, int(v * 32767.0))) for v in buf),
    )
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


async def _apply_procedural_audio_polish(
    voice_path: Path,
    target_dur: float,
    sfx_events: List[dict],
    work_dir: Path,
) -> Path:
    """Mixes subtle procedural study BGM + timed SFX underneath the voiceover, falling back cleanly on error."""
    try:
        bed_wav = work_dir / "audio_polish_bed.wav"
        mixed_wav = work_dir / "voiceover_polished.wav"
        await asyncio.to_thread(_synthesize_audio_polish_bed_wav, target_dur + 0.4, sfx_events, bed_wav)
        mix_cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(voice_path),
            "-i",
            str(bed_wav),
            "-filter_complex",
            "[0:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=1.0[v];"
            "[1:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=1.0[b];"
            "[v][b]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[aout]",
            "-map",
            "[aout]",
            "-c:a",
            "pcm_s16le",
            str(mixed_wav),
        ]
        res = await asyncio.to_thread(_run_cmd, mix_cmd, str(work_dir), 60)
        if res.returncode == 0 and mixed_wav.exists() and mixed_wav.stat().st_size > 1024:
            return mixed_wav
    except Exception:
        pass
    return voice_path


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
            elif not (req.narration or "").strip():
                silent_sec = max(2.0, min(120.0, float(req.silent_duration_sec or 8.0)))
                audio_path = work_dir / "silent.wav"
                silent_cmd = [
                    "ffmpeg",
                    "-y",
                    "-f",
                    "lavfi",
                    "-i",
                    "anullsrc=r=44100:cl=stereo",
                    "-t",
                    f"{silent_sec:.2f}",
                    "-c:a",
                    "pcm_s16le",
                    str(audio_path),
                ]
                s_res = await asyncio.to_thread(_run_cmd, silent_cmd, str(work_dir), 30)
                if s_res.returncode != 0 or not audio_path.exists():
                    raise HTTPException(
                        status_code=500,
                        detail=f"FFmpeg silent audio generation failed: {(s_res.stderr or '')[-800:]}",
                    )
                audio_duration = silent_sec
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
            is_silent_template = not (req.audio_base64 and req.audio_base64.strip()) and not (req.narration or "").strip() and len(clean_beats) < 2
            target_dur = audio_duration if is_silent_template else (audio_duration + 0.35)

            sfx_events: List[dict] = []
            if req.engine == "motion_html":
                raw_video, sfx_events = await _render_motion_html_with_playwright(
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

            if req.engine == "manim" and video_duration > 1.5 and target_dur > video_duration + 0.6:
                # Smoothly pace Manim writing to match longer narration instead of freezing 25-35s at the end
                stretch = min(2.45, max(1.0, (target_dur - 1.0) / video_duration))
                stretched_dur = video_duration * stretch
                if stretch > 1.03:
                    vf_filters.insert(0, f"setpts={stretch:.4f}*PTS")
                remaining_pad = target_dur - stretched_dur
                if remaining_pad > 0.08:
                    vf_filters.insert(1 if stretch > 1.03 else 0, f"tpad=stop_mode=clone:stop_duration={remaining_pad:.3f}")
            elif video_duration < target_dur:
                pad_sec = round(target_dur - video_duration, 3)
                vf_filters.insert(0, f"tpad=stop_mode=clone:stop_duration={pad_sec}")
            elif req.engine == "manim" and video_duration > target_dur + 0.8:
                ratio = max(0.65, min(1.35, target_dur / video_duration))
                vf_filters.insert(0, f"setpts={ratio:.4f}*PTS")

            if req.subtitles and srt_path.exists() and srt_path.stat().st_size > 0:
                escaped_srt = str(srt_path).replace("\\", "/").replace(":", "\\:")
                style = "FontName=Noto Sans,FontSize=15,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H75000000,BorderStyle=3,Outline=1,Shadow=0,MarginV=12"
                vf_filters.append(f"subtitles='{escaped_srt}':force_style='{style}'")

            final_audio_path = audio_path
            if req.enable_audio_polish:
                final_audio_path = await _apply_procedural_audio_polish(
                    audio_path,
                    target_dur,
                    sfx_events,
                    work_dir,
                )

            ffmpeg_cmd = [
                "ffmpeg",
                "-y",
                "-i",
                str(raw_video),
                "-i",
                str(final_audio_path),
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
        "version": "5.4.1",
        "health": "/health",
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "version": "5.6.0",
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
            "sqlite_database",
            "auto_thumbnails",
            "channel_branding",
            "multi_platform_campaigns",
            "template_studio",
            "aspect_4x5",
            "custom_templates",
            "server_batch_jobs",
            "sqlite_batch_persistence",
            "long_pdf_storage",
            "paper_job_persistence",
            "master_video_stitch",
            "procedural_audio_polish",
            "pymupdf_layout_engine",
            "pymupdf_exact_highlights",
            "pymupdf_solved_pdf_writer",
            "pymupdf_writable_zones",
            "offline_handwriting_fonts",
            "direct_on_pdf_handwriting",
        ],
        "tools": {
            "manim": shutil.which("manim") is not None,
            "playwright": _has_pkg("playwright"),
            "ffmpeg": shutil.which("ffmpeg") is not None,
            "ffprobe": shutil.which("ffprobe") is not None,
            "pymupdf": _has_pkg("fitz"),
        },
        "science_packs": {
            "manim_physics": _has_pkg("manim_physics"),
            "rdkit": _has_pkg("rdkit"),
            "scipy": _has_pkg("scipy"),
            "numpy": _has_pkg("numpy"),
        },
        "database": {
            "engine": "sqlite",
            "data_dir": str(DATA_DIR),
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


# ==============================================================================
# DOKPLOY PERSISTENT SQLITE DATABASE + LOGO BRANDING + AUTO THUMBNAILS API
# ==============================================================================

class BrandUpdateRequest(BaseModel):
    channel_name: str = "ManimStudio Academy"
    badge_text: str = "STEP-BY-STEP SOLVED"
    accent_color: str = "#6366f1"
    thumbnail_style: Literal["bold_youtube", "clean_exam", "dark_studio"] = "bold_youtube"


class BrandLogoUploadRequest(BaseModel):
    data_url: str


class SaveClipToDbRequest(BaseModel):
    clip_id: str
    title: str
    filename: str = "video.mp4"
    aspect_ratio: Literal["16:9", "9:16", "1:1", "4:5"] = "16:9"
    voice: str = ""
    quality: Literal["l", "m"] = "l"
    scene_count: int = 1
    kind: Literal["full_paper", "question_short", "lesson", "template_video"] = "lesson"
    platform: str = "youtube_16x9"
    campaign_id: Optional[str] = None
    campaign_name: Optional[str] = None
    paper_title: Optional[str] = None
    question_number: Optional[str] = None
    chapters_text: Optional[str] = None
    auto_thumbnail: bool = True
    embed_thumbnail: bool = True


class UploadVideoToDbRequest(BaseModel):
    video_base64: str
    title: str
    filename: str = "video.mp4"
    aspect_ratio: Literal["16:9", "9:16", "1:1", "4:5"] = "16:9"
    voice: str = ""
    quality: Literal["l", "m"] = "l"
    scene_count: int = 1
    kind: Literal["full_paper", "question_short", "lesson", "template_video"] = "lesson"
    platform: str = "youtube_16x9"
    campaign_id: Optional[str] = None
    campaign_name: Optional[str] = None
    paper_title: Optional[str] = None
    question_number: Optional[str] = None
    chapters_text: Optional[str] = None
    auto_thumbnail: bool = True
    embed_thumbnail: bool = True


class RenameVideoRequest(BaseModel):
    title: str


class UpsertCampaignRequest(BaseModel):
    id: str
    name: str
    status: str = "completed"
    total_papers: int = 0
    completed_papers: int = 0
    total_videos: int = 0
    platforms: List[str] = []
    config: dict = {}
    created_at: Optional[int] = None


def _safe_id(raw: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "", raw or "")
    if not cleaned:
        raise HTTPException(status_code=400, detail="Invalid identifier.")
    return cleaned[:64]


def _get_brand_row() -> dict:
    with _db_connect() as conn:
        row = conn.execute("SELECT * FROM brand_settings WHERE id = 1").fetchone()
        if not row:
            return {
                "channel_name": "ManimStudio Academy",
                "badge_text": "STEP-BY-STEP SOLVED",
                "accent_color": "#6366f1",
                "thumbnail_style": "bold_youtube",
                "has_logo": False,
                "logo_filename": None,
                "logo_mime": None,
                "updated_at": int(time.time() * 1000),
            }
        logo_fn = row["logo_filename"]
        has_logo = bool(logo_fn and (LOGOS_DIR / logo_fn).exists())
        return {
            "channel_name": row["channel_name"],
            "badge_text": row["badge_text"],
            "accent_color": row["accent_color"],
            "thumbnail_style": row["thumbnail_style"],
            "has_logo": has_logo,
            "logo_filename": logo_fn if has_logo else None,
            "logo_mime": row["logo_mime"] if has_logo else None,
            "updated_at": row["updated_at"],
        }


def _format_duration_badge(sec: float) -> str:
    total = max(0, int(round(sec)))
    mins, rem = divmod(total, 60)
    hrs, mins = divmod(mins, 60)
    if hrs > 0:
        return f"{hrs}:{mins:02d}:{rem:02d}"
    return f"{mins}:{rem:02d}"


def _build_thumbnail_html(
    *,
    width: int,
    height: int,
    aspect_ratio: str,
    title: str,
    subtitle: str,
    badge_text: str,
    duration_label: str,
    channel_name: str,
    accent_color: str,
    thumbnail_style: str,
    frame_data_url: str,
    logo_data_url: Optional[str],
) -> str:
    safe_title = html_lib.escape((title or "Exam Paper Solution")[:88])
    safe_sub = html_lib.escape((subtitle or "")[:72])
    safe_badge = html_lib.escape((badge_text or "SOLVED")[:34])
    safe_channel = html_lib.escape((channel_name or "ManimStudio Academy")[:42])
    safe_dur = html_lib.escape(duration_label)
    accent = accent_color if re.match(r"^#[0-9a-fA-F]{6}$", accent_color or "") else "#6366f1"

    is_vertical = aspect_ratio == "9:16"
    is_portrait_45 = aspect_ratio == "4:5"
    is_square = aspect_ratio == "1:1"

    if thumbnail_style == "clean_exam":
        bg_css = "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)"
        text_color = "#0f172a"
        sub_color = "#334155"
        card_border = "rgba(15,23,42,0.14)"
        brand_bg = "rgba(255,255,255,0.92)"
    elif thumbnail_style == "dark_studio":
        bg_css = f"radial-gradient(circle at 18% 20%, {accent}33 0%, #090d16 55%, #020617 100%)"
        text_color = "#f8fafc"
        sub_color = "#cbd5e1"
        card_border = "rgba(255,255,255,0.16)"
        brand_bg = "rgba(15,23,42,0.86)"
    else:
        bg_css = f"linear-gradient(135deg, #0b1120 0%, #111827 52%, {accent}55 100%)"
        text_color = "#ffffff"
        sub_color = "#e2e8f0"
        card_border = "rgba(255,255,255,0.2)"
        brand_bg = "rgba(15,23,42,0.82)"

    logo_block = (
        f'<img src="{logo_data_url}" style="height:{64 if is_vertical else 52}px;width:auto;max-width:160px;object-fit:contain;border-radius:12px;" />'
        if logo_data_url
        else f'<div style="width:{52 if is_vertical else 44}px;height:{52 if is_vertical else 44}px;border-radius:12px;background:{accent};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:{26 if is_vertical else 22}px;">{html_lib.escape((channel_name or "M")[:1].upper())}</div>'
    )

    if is_vertical:
        layout_html = f"""
        <div style="width:100%;height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:74px 64px;box-sizing:border-box;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:20px;">
            <div style="display:flex;align-items:center;gap:18px;background:{brand_bg};padding:14px 24px;border-radius:20px;border:2px solid {card_border};">
              {logo_block}
              <div style="font-size:30px;font-weight:800;color:{text_color};letter-spacing:-0.01em;">{safe_channel}</div>
            </div>
            <div style="background:{accent};color:#fff;font-size:24px;font-weight:900;padding:14px 26px;border-radius:16px;letter-spacing:0.06em;text-transform:uppercase;">{safe_badge}</div>
          </div>

          <div style="margin:24px 0;">
            <div style="font-size:66px;font-weight:900;line-height:1.12;color:{text_color};letter-spacing:-0.025em;text-shadow:0 8px 28px rgba(0,0,0,0.35);">{safe_title}</div>
            {f'<div style="margin-top:20px;font-size:34px;font-weight:600;color:{sub_color};">{safe_sub}</div>' if safe_sub else ''}
          </div>

          <div style="position:relative;flex:1;max-height:920px;border-radius:32px;overflow:hidden;border:4px solid {accent};box-shadow:0 24px 60px rgba(0,0,0,0.45);background:#0f172a;">
            <img src="{frame_data_url}" style="width:100%;height:100%;object-fit:cover;display:block;" />
            <div style="position:absolute;bottom:24px;right:24px;background:rgba(2,6,23,0.88);color:#fff;font-size:28px;font-weight:800;padding:10px 22px;border-radius:14px;border:1px solid rgba(255,255,255,0.2);">{safe_dur}</div>
          </div>
        </div>
        """
    elif is_portrait_45:
        layout_html = f"""
        <div style="width:100%;height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:58px 54px;box-sizing:border-box;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;">
            <div style="display:flex;align-items:center;gap:14px;background:{brand_bg};padding:12px 20px;border-radius:16px;border:2px solid {card_border};">
              {logo_block}
              <div style="font-size:26px;font-weight:800;color:{text_color};">{safe_channel}</div>
            </div>
            <div style="background:{accent};color:#fff;font-size:20px;font-weight:900;padding:12px 22px;border-radius:12px;letter-spacing:0.06em;text-transform:uppercase;">{safe_badge}</div>
          </div>

          <div style="margin:20px 0;">
            <div style="font-size:52px;font-weight:900;line-height:1.12;color:{text_color};letter-spacing:-0.02em;">{safe_title}</div>
            {f'<div style="margin-top:12px;font-size:26px;font-weight:600;color:{sub_color};">{safe_sub}</div>' if safe_sub else ''}
          </div>

          <div style="position:relative;flex:1;max-height:740px;border-radius:26px;overflow:hidden;border:4px solid {accent};box-shadow:0 20px 48px rgba(0,0,0,0.42);background:#0f172a;">
            <img src="{frame_data_url}" style="width:100%;height:100%;object-fit:cover;display:block;" />
            <div style="position:absolute;bottom:20px;right:20px;background:rgba(2,6,23,0.88);color:#fff;font-size:24px;font-weight:800;padding:8px 18px;border-radius:12px;">{safe_dur}</div>
          </div>
        </div>
        """
    elif is_square:
        layout_html = f"""
        <div style="width:100%;height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:52px;box-sizing:border-box;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;">
            <div style="display:flex;align-items:center;gap:14px;background:{brand_bg};padding:10px 18px;border-radius:16px;border:2px solid {card_border};">
              {logo_block}
              <div style="font-size:24px;font-weight:800;color:{text_color};">{safe_channel}</div>
            </div>
            <div style="background:{accent};color:#fff;font-size:20px;font-weight:900;padding:10px 20px;border-radius:12px;letter-spacing:0.06em;text-transform:uppercase;">{safe_badge}</div>
          </div>

          <div style="margin:18px 0;">
            <div style="font-size:48px;font-weight:900;line-height:1.12;color:{text_color};letter-spacing:-0.02em;">{safe_title}</div>
            {f'<div style="margin-top:10px;font-size:24px;font-weight:600;color:{sub_color};">{safe_sub}</div>' if safe_sub else ''}
          </div>

          <div style="position:relative;height:520px;border-radius:24px;overflow:hidden;border:4px solid {accent};box-shadow:0 20px 48px rgba(0,0,0,0.4);background:#0f172a;">
            <img src="{frame_data_url}" style="width:100%;height:100%;object-fit:cover;display:block;" />
            <div style="position:absolute;bottom:18px;right:18px;background:rgba(2,6,23,0.88);color:#fff;font-size:22px;font-weight:800;padding:8px 18px;border-radius:12px;">{safe_dur}</div>
          </div>
        </div>
        """
    else:
        layout_html = f"""
        <div style="width:100%;height:100%;display:flex;align-items:stretch;gap:38px;padding:46px 52px;box-sizing:border-box;">
          <div style="flex:1.05;display:flex;flex-direction:column;justify-content:space-between;min-width:0;">
            <div style="display:flex;align-items:center;gap:14px;">
              <div style="display:inline-flex;align-items:center;gap:14px;background:{brand_bg};padding:10px 18px;border-radius:16px;border:2px solid {card_border};">
                {logo_block}
                <div style="font-size:22px;font-weight:800;color:{text_color};">{safe_channel}</div>
              </div>
            </div>

            <div style="margin:12px 0;">
              <div style="display:inline-block;background:{accent};color:#fff;font-size:18px;font-weight:900;padding:8px 18px;border-radius:10px;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:18px;">{safe_badge}</div>
              <div style="font-size:50px;font-weight:900;line-height:1.1;color:{text_color};letter-spacing:-0.025em;text-shadow:0 6px 24px rgba(0,0,0,0.3);">{safe_title}</div>
              {f'<div style="margin-top:16px;font-size:24px;font-weight:600;color:{sub_color};line-height:1.3;">{safe_sub}</div>' if safe_sub else ''}
            </div>

            <div style="display:flex;align-items:center;gap:14px;">
              <div style="height:6px;width:90px;border-radius:999px;background:{accent};"></div>
              <div style="font-size:19px;font-weight:700;color:{sub_color};">Full Step-by-Step Walkthrough</div>
            </div>
          </div>

          <div style="flex:0.98;position:relative;border-radius:24px;overflow:hidden;border:4px solid {accent};box-shadow:0 24px 54px rgba(0,0,0,0.48);background:#0f172a;transform:rotate(-1.2deg);">
            <img src="{frame_data_url}" style="width:100%;height:100%;object-fit:cover;display:block;" />
            <div style="position:absolute;bottom:18px;right:18px;background:rgba(2,6,23,0.9);color:#fff;font-size:22px;font-weight:800;padding:8px 18px;border-radius:12px;border:1px solid rgba(255,255,255,0.2);">{safe_dur}</div>
          </div>
        </div>
        """

    return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  html, body {{
    margin: 0;
    padding: 0;
    width: {width}px;
    height: {height}px;
    overflow: hidden;
    background: {bg_css};
    font-family: 'Noto Sans', 'DejaVu Sans', system-ui, -apple-system, sans-serif;
  }}
</style>
</head>
<body>{layout_html}</body>
</html>"""


async def _generate_video_thumbnail(
    video_path: Path,
    thumb_out: Path,
    *,
    title: str,
    subtitle: str,
    badge_text: str,
    aspect_ratio: str,
    duration_sec: float,
    brand: dict,
) -> bool:
    """Extracts a real solved frame and renders a branded studio thumbnail with Playwright."""
    if aspect_ratio == "9:16":
        tw, th = 1080, 1920
    elif aspect_ratio == "4:5":
        tw, th = 1080, 1350
    elif aspect_ratio == "1:1":
        tw, th = 1080, 1080
    else:
        tw, th = 1280, 720

    with tempfile.TemporaryDirectory(prefix="manimstudio_thumb_") as tmp:
        raw_frame = Path(tmp) / "frame.jpg"
        seek_sec = max(0.2, min(max(0.2, duration_sec - 0.6), duration_sec * 0.55))
        ff_cmd = [
            "ffmpeg",
            "-y",
            "-ss",
            f"{seek_sec:.2f}",
            "-i",
            str(video_path),
            "-frames:v",
            "1",
            "-q:v",
            "2",
            str(raw_frame),
        ]
        res = await asyncio.to_thread(_run_cmd, ff_cmd, tmp, 30)
        if res.returncode != 0 or not raw_frame.exists():
            # Fallback to first frame
            ff_first = ["ffmpeg", "-y", "-i", str(video_path), "-frames:v", "1", "-q:v", "2", str(raw_frame)]
            await asyncio.to_thread(_run_cmd, ff_first, tmp, 30)
        if not raw_frame.exists():
            return False

        frame_b64 = base64.b64encode(raw_frame.read_bytes()).decode("ascii")
        frame_data_url = f"data:image/jpeg;base64,{frame_b64}"

        logo_data_url: Optional[str] = None
        if brand.get("has_logo") and brand.get("logo_filename"):
            lp = LOGOS_DIR / str(brand["logo_filename"])
            if lp.exists():
                mime = str(brand.get("logo_mime") or "image/png")
                logo_b64 = base64.b64encode(lp.read_bytes()).decode("ascii")
                logo_data_url = f"data:{mime};base64,{logo_b64}"

        html_doc = _build_thumbnail_html(
            width=tw,
            height=th,
            aspect_ratio=aspect_ratio,
            title=title,
            subtitle=subtitle,
            badge_text=badge_text or str(brand.get("badge_text") or "SOLVED"),
            duration_label=_format_duration_badge(duration_sec),
            channel_name=str(brand.get("channel_name") or "ManimStudio Academy"),
            accent_color=str(brand.get("accent_color") or "#6366f1"),
            thumbnail_style=str(brand.get("thumbnail_style") or "bold_youtube"),
            frame_data_url=frame_data_url,
            logo_data_url=logo_data_url,
        )

        try:
            from playwright.async_api import async_playwright

            async with async_playwright() as pw:
                browser = await pw.chromium.launch(
                    headless=True,
                    args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
                )
                context = await browser.new_context(
                    viewport={"width": tw, "height": th},
                    device_scale_factor=1,
                    offline=True,
                )
                page = await context.new_page()
                try:
                    await page.set_content(html_doc, wait_until="load", timeout=10_000)
                    await page.screenshot(path=str(thumb_out), type="jpeg", quality=90)
                finally:
                    await page.close()
                    await context.close()
                    await browser.close()
            return thumb_out.exists()
        except Exception:
            shutil.copyfile(raw_frame, thumb_out)
            return thumb_out.exists()


async def _embed_thumbnail_in_mp4(src_mp4: Path, thumb_jpg: Path, dest_mp4: Path) -> None:
    """Embeds thumb_jpg directly into MP4 cover art (attached_pic) with faststart."""
    if not thumb_jpg.exists():
        shutil.copyfile(src_mp4, dest_mp4)
        return
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(src_mp4),
        "-i",
        str(thumb_jpg),
        "-map",
        "0:v:0",
        "-map",
        "0:a?",
        "-map",
        "1:v:0",
        "-c:v:0",
        "copy",
        "-c:a",
        "copy",
        "-c:v:1",
        "mjpeg",
        "-disposition:v:1",
        "attached_pic",
        "-movflags",
        "+faststart",
        str(dest_mp4),
    ]
    res = await asyncio.to_thread(_run_cmd, cmd, str(dest_mp4.parent), 60)
    if res.returncode != 0 or not dest_mp4.exists() or dest_mp4.stat().st_size < 1024:
        shutil.copyfile(src_mp4, dest_mp4)


def _row_to_video_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "filename": row["filename"],
        "aspectRatio": row["aspect_ratio"],
        "voice": row["voice"],
        "quality": row["quality"],
        "sceneCount": row["scene_count"],
        "sizeBytes": row["size_bytes"],
        "durationSec": row["duration_sec"],
        "kind": row["kind"],
        "platform": row["platform"],
        "campaignId": row["campaign_id"],
        "campaignName": row["campaign_name"],
        "paperTitle": row["paper_title"],
        "questionNumber": row["question_number"],
        "chaptersText": row["chapters_text"],
        "hasThumbnail": bool(row["thumb_file"] and (THUMBS_DIR / row["thumb_file"]).exists()),
        "storageBackend": "dokploy_db",
        "createdAt": row["created_at"],
    }


@app.get("/db/brand")
def get_brand_settings():
    return JSONResponse(_get_brand_row())


@app.post("/db/brand")
def update_brand_settings(req: BrandUpdateRequest):
    now_ms = int(time.time() * 1000)
    accent = req.accent_color if re.match(r"^#[0-9a-fA-F]{6}$", req.accent_color or "") else "#6366f1"
    with _db_connect() as conn:
        conn.execute(
            """
            UPDATE brand_settings
            SET channel_name = ?, badge_text = ?, accent_color = ?, thumbnail_style = ?, updated_at = ?
            WHERE id = 1
            """,
            (
                (req.channel_name or "ManimStudio Academy").strip()[:80],
                (req.badge_text or "STEP-BY-STEP SOLVED").strip()[:48],
                accent,
                req.thumbnail_style,
                now_ms,
            ),
        )
        conn.commit()
    return JSONResponse(_get_brand_row())


@app.post("/db/brand/logo")
def upload_brand_logo(req: BrandLogoUploadRequest):
    raw = (req.data_url or "").strip()
    m = re.match(r"^data:(image/(?:png|jpeg|jpg|webp|svg\+xml));base64,([A-Za-z0-9+/=\s]+)$", raw)
    if not m:
        raise HTTPException(status_code=422, detail="Logo must be a valid PNG, JPG, WebP, or SVG data URL.")
    mime = m.group(1)
    ext_map = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/jpg": "jpg",
        "image/webp": "webp",
        "image/svg+xml": "svg",
    }
    ext = ext_map.get(mime, "png")
    try:
        img_bytes = base64.b64decode(m.group(2))
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Invalid base64 logo payload: {exc}")
    if len(img_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Logo file exceeds 5 MB limit.")

    # Remove old logos
    for old in LOGOS_DIR.glob("brand_logo.*"):
        old.unlink(missing_ok=True)
    filename = f"brand_logo.{ext}"
    (LOGOS_DIR / filename).write_bytes(img_bytes)
    now_ms = int(time.time() * 1000)
    with _db_connect() as conn:
        conn.execute(
            "UPDATE brand_settings SET logo_filename = ?, logo_mime = ?, updated_at = ? WHERE id = 1",
            (filename, mime, now_ms),
        )
        conn.commit()
    return JSONResponse(_get_brand_row())


@app.get("/db/brand/logo")
def get_brand_logo():
    brand = _get_brand_row()
    if not brand.get("has_logo") or not brand.get("logo_filename"):
        raise HTTPException(status_code=404, detail="No channel logo uploaded.")
    p = LOGOS_DIR / str(brand["logo_filename"])
    return FileResponse(
        path=p,
        media_type=str(brand.get("logo_mime") or "image/png"),
        headers={"Cache-Control": "no-cache"},
    )


@app.delete("/db/brand/logo")
def delete_brand_logo():
    for old in LOGOS_DIR.glob("brand_logo.*"):
        old.unlink(missing_ok=True)
    now_ms = int(time.time() * 1000)
    with _db_connect() as conn:
        conn.execute(
            "UPDATE brand_settings SET logo_filename = NULL, logo_mime = NULL, updated_at = ? WHERE id = 1",
            (now_ms,),
        )
        conn.commit()
    return JSONResponse(_get_brand_row())


@app.get("/db/videos")
def list_db_videos(
    campaign_id: Optional[str] = Query(default=None),
    kind: Optional[str] = Query(default=None),
    platform: Optional[str] = Query(default=None),
):
    clauses: List[str] = []
    params: List[object] = []
    if campaign_id:
        clauses.append("campaign_id = ?")
        params.append(campaign_id)
    if kind:
        clauses.append("kind = ?")
        params.append(kind)
    if platform:
        clauses.append("platform = ?")
        params.append(platform)
    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with _db_connect() as conn:
        rows = conn.execute(
            f"SELECT * FROM saved_videos {where_sql} ORDER BY created_at DESC",
            params,
        ).fetchall()
    return JSONResponse({"videos": [_row_to_video_dict(r) for r in rows]})


async def _persist_mp4_to_db(
    *,
    src_mp4: Path,
    title: str,
    filename: str,
    aspect_ratio: str,
    voice: str,
    quality: str,
    scene_count: int,
    kind: str,
    platform: str,
    campaign_id: Optional[str],
    campaign_name: Optional[str],
    paper_title: Optional[str],
    question_number: Optional[str],
    chapters_text: Optional[str],
    auto_thumbnail: bool,
    embed_thumbnail: bool,
) -> dict:
    video_id = f"vid_{uuid.uuid4().hex[:16]}"
    video_file = f"{video_id}.mp4"
    thumb_file = f"{video_id}.jpg"
    dest_video = VIDEOS_DIR / video_file
    dest_thumb = THUMBS_DIR / thumb_file

    duration_sec = _probe_duration(src_mp4)
    has_thumb = False

    if auto_thumbnail:
        brand = _get_brand_row()
        badge = (
            f"{question_number} SHORT"
            if kind == "question_short" and question_number
            else ("FULL PAPER SOLVED" if kind == "full_paper" else str(brand.get("badge_text") or "SOLVED"))
        )
        subtitle = paper_title or campaign_name or ""
        if subtitle.strip().lower() == title.strip().lower():
            subtitle = f"{scene_count} Questions Explained" if scene_count > 1 else ""
        has_thumb = await _generate_video_thumbnail(
            src_mp4,
            dest_thumb,
            title=title,
            subtitle=subtitle,
            badge_text=badge,
            aspect_ratio=aspect_ratio,
            duration_sec=duration_sec,
            brand=brand,
        )

    if has_thumb and embed_thumbnail:
        await _embed_thumbnail_in_mp4(src_mp4, dest_thumb, dest_video)
    else:
        shutil.copyfile(src_mp4, dest_video)

    size_bytes = dest_video.stat().st_size if dest_video.exists() else 0
    created_at = int(time.time() * 1000)

    with _db_connect() as conn:
        conn.execute(
            """
            INSERT INTO saved_videos (
                id, title, filename, aspect_ratio, voice, quality, scene_count,
                size_bytes, duration_sec, kind, platform, campaign_id, campaign_name,
                paper_title, question_number, chapters_text, video_file, thumb_file, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                video_id,
                (title or "Untitled Video").strip()[:160],
                (filename or f"{video_id}.mp4").strip()[:180],
                aspect_ratio,
                (voice or "")[:120],
                quality,
                max(1, int(scene_count)),
                size_bytes,
                round(duration_sec, 2),
                kind,
                (platform or "youtube_16x9")[:48],
                campaign_id,
                campaign_name,
                paper_title,
                question_number,
                chapters_text,
                video_file,
                thumb_file if has_thumb else None,
                created_at,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM saved_videos WHERE id = ?", (video_id,)).fetchone()
    return _row_to_video_dict(row)


@app.post("/db/videos/save-from-clip")
async def save_clip_to_db(req: SaveClipToDbRequest):
    safe_clip = "".join(ch for ch in req.clip_id if ch.isalnum() or ch == "_")
    src_mp4 = CLIPS_DIR / f"{safe_clip}.mp4"
    if not src_mp4.exists():
        raise HTTPException(status_code=404, detail=f"Rendered clip '{safe_clip}' not found on server.")
    record = await _persist_mp4_to_db(
        src_mp4=src_mp4,
        title=req.title,
        filename=req.filename,
        aspect_ratio=req.aspect_ratio,
        voice=req.voice,
        quality=req.quality,
        scene_count=req.scene_count,
        kind=req.kind,
        platform=req.platform,
        campaign_id=req.campaign_id,
        campaign_name=req.campaign_name,
        paper_title=req.paper_title,
        question_number=req.question_number,
        chapters_text=req.chapters_text,
        auto_thumbnail=req.auto_thumbnail,
        embed_thumbnail=req.embed_thumbnail,
    )
    return JSONResponse({"video": record})


@app.post("/db/videos/upload")
async def upload_video_to_db(req: UploadVideoToDbRequest):
    try:
        raw_bytes = base64.b64decode(req.video_base64.strip())
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Invalid base64 MP4 upload: {exc}")
    if not raw_bytes:
        raise HTTPException(status_code=422, detail="Uploaded video payload is empty.")
    with tempfile.TemporaryDirectory(prefix="manimstudio_upload_") as tmp:
        src_mp4 = Path(tmp) / "uploaded.mp4"
        src_mp4.write_bytes(raw_bytes)
        record = await _persist_mp4_to_db(
            src_mp4=src_mp4,
            title=req.title,
            filename=req.filename,
            aspect_ratio=req.aspect_ratio,
            voice=req.voice,
            quality=req.quality,
            scene_count=req.scene_count,
            kind=req.kind,
            platform=req.platform,
            campaign_id=req.campaign_id,
            campaign_name=req.campaign_name,
            paper_title=req.paper_title,
            question_number=req.question_number,
            chapters_text=req.chapters_text,
            auto_thumbnail=req.auto_thumbnail,
            embed_thumbnail=req.embed_thumbnail,
        )
    return JSONResponse({"video": record})


@app.patch("/db/videos/{video_id}")
def rename_db_video(video_id: str, req: RenameVideoRequest):
    vid = _safe_id(video_id)
    clean_title = (req.title or "").strip()[:160]
    if not clean_title:
        raise HTTPException(status_code=422, detail="Title cannot be empty.")
    with _db_connect() as conn:
        cur = conn.execute("UPDATE saved_videos SET title = ? WHERE id = ?", (clean_title, vid))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Video not found in database.")
        row = conn.execute("SELECT * FROM saved_videos WHERE id = ?", (vid,)).fetchone()
    return JSONResponse({"video": _row_to_video_dict(row)})


@app.delete("/db/videos/{video_id}")
def delete_db_video(video_id: str):
    vid = _safe_id(video_id)
    with _db_connect() as conn:
        row = conn.execute("SELECT video_file, thumb_file FROM saved_videos WHERE id = ?", (vid,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Video not found in database.")
        conn.execute("DELETE FROM saved_videos WHERE id = ?", (vid,))
        conn.commit()
    if row["video_file"]:
        (VIDEOS_DIR / row["video_file"]).unlink(missing_ok=True)
    if row["thumb_file"]:
        (THUMBS_DIR / row["thumb_file"]).unlink(missing_ok=True)
    return JSONResponse({"deleted": True, "id": vid})


@app.delete("/db/videos")
def clear_all_db_videos():
    with _db_connect() as conn:
        rows = conn.execute("SELECT video_file, thumb_file FROM saved_videos").fetchall()
        conn.execute("DELETE FROM saved_videos")
        conn.commit()
    for row in rows:
        if row["video_file"]:
            (VIDEOS_DIR / row["video_file"]).unlink(missing_ok=True)
        if row["thumb_file"]:
            (THUMBS_DIR / row["thumb_file"]).unlink(missing_ok=True)
    return JSONResponse({"cleared": True, "deleted_count": len(rows)})


@app.get("/db/videos/{video_id}/stream")
def stream_db_video(video_id: str):
    vid = _safe_id(video_id)
    with _db_connect() as conn:
        row = conn.execute("SELECT video_file, filename FROM saved_videos WHERE id = ?", (vid,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Video not found in database.")
    p = VIDEOS_DIR / row["video_file"]
    if not p.exists():
        raise HTTPException(status_code=404, detail="Video file missing from Dokploy storage volume.")
    return FileResponse(path=p, media_type="video/mp4", filename=row["filename"] or f"{vid}.mp4")


@app.get("/db/videos/{video_id}/thumbnail")
def get_db_video_thumbnail(video_id: str):
    vid = _safe_id(video_id)
    with _db_connect() as conn:
        row = conn.execute("SELECT thumb_file FROM saved_videos WHERE id = ?", (vid,)).fetchone()
    if not row or not row["thumb_file"]:
        raise HTTPException(status_code=404, detail="Thumbnail not found.")
    p = THUMBS_DIR / row["thumb_file"]
    if not p.exists():
        raise HTTPException(status_code=404, detail="Thumbnail file missing.")
    return FileResponse(path=p, media_type="image/jpeg", filename=f"{vid}-thumbnail.jpg")


@app.get("/db/campaigns")
def list_db_campaigns():
    with _db_connect() as conn:
        rows = conn.execute("SELECT * FROM campaigns ORDER BY updated_at DESC").fetchall()
    out = []
    for r in rows:
        try:
            platforms = json.loads(r["platforms_json"] or "[]")
        except Exception:
            platforms = []
        try:
            cfg = json.loads(r["config_json"] or "{}")
        except Exception:
            cfg = {}
        out.append(
            {
                "id": r["id"],
                "name": r["name"],
                "status": r["status"],
                "totalPapers": r["total_papers"],
                "completedPapers": r["completed_papers"],
                "totalVideos": r["total_videos"],
                "platforms": platforms,
                "config": cfg,
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
            }
        )
    return JSONResponse({"campaigns": out})


@app.post("/db/campaigns")
def upsert_db_campaign(req: UpsertCampaignRequest):
    cid = _safe_id(req.id)
    now_ms = int(time.time() * 1000)
    created_at = req.created_at or now_ms
    with _db_connect() as conn:
        conn.execute(
            """
            INSERT INTO campaigns (
                id, name, status, total_papers, completed_papers, total_videos,
                platforms_json, config_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                status = excluded.status,
                total_papers = excluded.total_papers,
                completed_papers = excluded.completed_papers,
                total_videos = excluded.total_videos,
                platforms_json = excluded.platforms_json,
                config_json = excluded.config_json,
                updated_at = excluded.updated_at
            """,
            (
                cid,
                (req.name or "Paper Campaign").strip()[:140],
                (req.status or "completed")[:32],
                max(0, int(req.total_papers)),
                max(0, int(req.completed_papers)),
                max(0, int(req.total_videos)),
                json.dumps(req.platforms or []),
                json.dumps(req.config or {}),
                created_at,
                now_ms,
            ),
        )
        conn.commit()
    return JSONResponse({"saved": True, "id": cid})


@app.delete("/db/campaigns/{campaign_id}")
def delete_db_campaign(campaign_id: str):
    cid = _safe_id(campaign_id)
    with _db_connect() as conn:
        conn.execute("DELETE FROM campaigns WHERE id = ?", (cid,))
        conn.commit()
    return JSONResponse({"deleted": True, "id": cid})


# ==============================================================================
# ZERO-AI-COST TEMPLATE LIBRARY (VPS SQLITE) + SERVER-SIDE BULK RENDER QUEUE
# ==============================================================================

class UpsertCustomTemplateRequest(BaseModel):
    id: Optional[str] = None
    name: str
    category: str = "edu_news"
    description: str = ""
    html_code: str
    fields: List[dict] = []
    defaults: dict = {}
    is_rtl: bool = False


class TemplateBatchItem(BaseModel):
    title: str
    filename: Optional[str] = None
    html_code: str
    aspect_ratio: Literal["16:9", "9:16", "1:1", "4:5"] = "9:16"
    quality: Literal["l", "m"] = "m"
    narration: str = ""
    voice: str = "en-US-AndrewNeural"
    voice_rate: str = "+0%"
    voice_pitch: str = "+0Hz"
    audio_base64: Optional[str] = None
    audio_mime_type: Optional[str] = None
    silent_duration_sec: float = 8.0
    subtitles: bool = False
    platform: Optional[str] = None
    template_name: Optional[str] = None
    auto_thumbnail: bool = True
    embed_thumbnail: bool = True


class StartTemplateBatchRequest(BaseModel):
    batch_name: str = "Template Batch"
    items: List[TemplateBatchItem]


def _row_to_template_dict(row: sqlite3.Row) -> dict:
    try:
        fields = json.loads(row["fields_json"] or "[]")
    except Exception:
        fields = []
    try:
        defaults = json.loads(row["defaults_json"] or "{}")
    except Exception:
        defaults = {}
    return {
        "id": row["id"],
        "name": row["name"],
        "category": row["category"],
        "description": row["description"],
        "htmlCode": row["html_code"],
        "fields": fields,
        "defaults": defaults,
        "isRtl": bool(row["is_rtl"]),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


@app.get("/db/templates")
def list_db_templates():
    with _db_connect() as conn:
        rows = conn.execute("SELECT * FROM custom_templates ORDER BY updated_at DESC").fetchall()
    return JSONResponse({"templates": [_row_to_template_dict(r) for r in rows]})


@app.post("/db/templates")
def upsert_db_template(req: UpsertCustomTemplateRequest):
    html_clean = _preflight_validate_html_code(req.html_code)
    tid = _safe_id(req.id) if req.id and req.id.strip() else f"tpl_{uuid.uuid4().hex[:14]}"
    now_ms = int(time.time() * 1000)
    with _db_connect() as conn:
        existing = conn.execute("SELECT created_at FROM custom_templates WHERE id = ?", (tid,)).fetchone()
        created_at = int(existing["created_at"]) if existing else now_ms
        conn.execute(
            """
            INSERT INTO custom_templates (
                id, name, category, description, html_code, fields_json, defaults_json, is_rtl, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                category = excluded.category,
                description = excluded.description,
                html_code = excluded.html_code,
                fields_json = excluded.fields_json,
                defaults_json = excluded.defaults_json,
                is_rtl = excluded.is_rtl,
                updated_at = excluded.updated_at
            """,
            (
                tid,
                (req.name or "Custom Motion Template").strip()[:120],
                (req.category or "edu_news").strip()[:48],
                (req.description or "").strip()[:300],
                html_clean,
                json.dumps(req.fields or []),
                json.dumps(req.defaults or {}),
                1 if req.is_rtl else 0,
                created_at,
                now_ms,
            ),
        )
        conn.commit()
        saved_row = conn.execute("SELECT * FROM custom_templates WHERE id = ?", (tid,)).fetchone()
    return JSONResponse({"saved": True, "template": _row_to_template_dict(saved_row)})


@app.delete("/db/templates/{template_id}")
def delete_db_template(template_id: str):
    tid = _safe_id(template_id)
    with _db_connect() as conn:
        conn.execute("DELETE FROM custom_templates WHERE id = ?", (tid,))
        conn.commit()
    return JSONResponse({"deleted": True, "id": tid})


def _platform_for_aspect(aspect_ratio: str) -> str:
    if aspect_ratio == "9:16":
        return "reels_9x16"
    if aspect_ratio == "4:5":
        return "portrait_4x5"
    if aspect_ratio == "1:1":
        return "square_1x1"
    return "youtube_16x9"


def _save_template_batch_state(state: dict) -> None:
    """Persist template batch progress to Dokploy SQLite so mobile reconnects and container restarts never lose job history."""
    try:
        with _db_connect() as conn:
            conn.execute(
                """
                INSERT INTO template_batches (
                    batch_id, batch_name, status, cancelled, total, completed, failed,
                    current_index, current_title, saved_videos_json, errors_json,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(batch_id) DO UPDATE SET
                    batch_name = excluded.batch_name,
                    status = excluded.status,
                    cancelled = excluded.cancelled,
                    total = excluded.total,
                    completed = excluded.completed,
                    failed = excluded.failed,
                    current_index = excluded.current_index,
                    current_title = excluded.current_title,
                    saved_videos_json = excluded.saved_videos_json,
                    errors_json = excluded.errors_json,
                    updated_at = excluded.updated_at
                """,
                (
                    state["batch_id"],
                    str(state.get("batch_name", "Template Batch"))[:120],
                    str(state.get("status", "queued"))[:32],
                    1 if state.get("cancelled") else 0,
                    int(state.get("total", 0)),
                    int(state.get("completed", 0)),
                    int(state.get("failed", 0)),
                    int(state.get("current_index", 0)),
                    str(state.get("current_title", ""))[:120],
                    json.dumps(state.get("saved_videos", [])),
                    json.dumps(state.get("errors", [])),
                    int(state.get("created_at", int(time.time() * 1000))),
                    int(state.get("updated_at", int(time.time() * 1000))),
                ),
            )
            conn.commit()
    except Exception:
        pass


def _row_to_template_batch_dict(row: sqlite3.Row) -> dict:
    try:
        saved_videos = json.loads(row["saved_videos_json"] or "[]")
    except Exception:
        saved_videos = []
    try:
        errors = json.loads(row["errors_json"] or "[]")
    except Exception:
        errors = []
    return {
        "batch_id": row["batch_id"],
        "batch_name": row["batch_name"],
        "status": row["status"],
        "cancelled": bool(row["cancelled"]),
        "total": int(row["total"]),
        "completed": int(row["completed"]),
        "failed": int(row["failed"]),
        "current_index": int(row["current_index"]),
        "current_title": row["current_title"],
        "saved_videos": saved_videos if isinstance(saved_videos, list) else [],
        "errors": errors if isinstance(errors, list) else [],
        "created_at": int(row["created_at"]),
        "updated_at": int(row["updated_at"]),
    }


def _load_template_batch_state(batch_id: str) -> Optional[dict]:
    with _db_connect() as conn:
        row = conn.execute(
            "SELECT * FROM template_batches WHERE batch_id = ?",
            (batch_id,),
        ).fetchone()
    if not row:
        return None
    return _row_to_template_batch_dict(row)


@app.post("/jobs/template-batch")
async def start_template_batch_job(req: StartTemplateBatchRequest):
    """Server-side background queue for single or CSV bulk template rendering.
    Continues automatically on the VPS even if the user closes their mobile browser tab."""
    if not req.items:
        raise HTTPException(status_code=400, detail="Batch must contain at least 1 template item.")
    if len(req.items) > 200:
        raise HTTPException(status_code=400, detail="Batch limit is 200 items per job.")

    for idx, item in enumerate(req.items):
        try:
            _preflight_validate_html_code(item.html_code)
        except HTTPException as exc:
            raise HTTPException(status_code=exc.status_code, detail=f"Item #{idx + 1}: {exc.detail}")

    batch_id = f"tbatch_{uuid.uuid4().hex[:16]}"
    now_ms = int(time.time() * 1000)
    batch_name = (req.batch_name or "Template Batch").strip()[:120]

    TEMPLATE_BATCHES[batch_id] = {
        "batch_id": batch_id,
        "batch_name": batch_name,
        "status": "queued",
        "cancelled": False,
        "total": len(req.items),
        "completed": 0,
        "failed": 0,
        "current_index": 0,
        "current_title": req.items[0].title[:120],
        "saved_videos": [],
        "errors": [],
        "created_at": now_ms,
        "updated_at": now_ms,
    }
    _save_template_batch_state(TEMPLATE_BATCHES[batch_id])

    async def _batch_worker():
        state = TEMPLATE_BATCHES[batch_id]
        state["status"] = "running"
        state["updated_at"] = int(time.time() * 1000)
        _save_template_batch_state(state)
        for idx, item in enumerate(req.items):
            if state.get("cancelled"):
                state["status"] = "cancelled"
                state["updated_at"] = int(time.time() * 1000)
                _save_template_batch_state(state)
                return

            state["current_index"] = idx + 1
            state["current_title"] = (item.title or f"Video {idx + 1}")[:120]
            state["updated_at"] = int(time.time() * 1000)
            _save_template_batch_state(state)

            clip_id = uuid.uuid4().hex
            tmp_mp4 = CLIPS_DIR / f"tpl_{clip_id}.mp4"
            try:
                render_req = RenderRequest(
                    narration=(item.narration or "").strip(),
                    engine="motion_html",
                    html_code=item.html_code,
                    voice=item.voice or "en-US-AndrewNeural",
                    voice_rate=item.voice_rate or "+0%",
                    voice_pitch=item.voice_pitch or "+0Hz",
                    audio_base64=item.audio_base64,
                    audio_mime_type=item.audio_mime_type,
                    silent_duration_sec=max(2.0, min(120.0, float(item.silent_duration_sec or 8.0))),
                    quality=item.quality,
                    aspect_ratio=item.aspect_ratio,
                    subtitles=bool(item.subtitles and (item.narration or "").strip()),
                )
                await _render_single_clip(render_req, tmp_mp4)
                slug = re.sub(r"[^a-z0-9]+", "-", (item.title or f"template-{idx + 1}").lower()).strip("-")[:60] or f"template-{idx + 1}"
                saved = await _persist_mp4_to_db(
                    src_mp4=tmp_mp4,
                    title=(item.title or f"Template Video {idx + 1}").strip()[:160],
                    filename=item.filename or f"{slug}-{item.aspect_ratio.replace(':', 'x')}.mp4",
                    aspect_ratio=item.aspect_ratio,
                    voice=item.voice if (item.narration or "").strip() else ("custom-audio" if item.audio_base64 else "silent-motion"),
                    quality=item.quality,
                    scene_count=1,
                    kind="template_video",
                    platform=item.platform or _platform_for_aspect(item.aspect_ratio),
                    campaign_id=batch_id,
                    campaign_name=batch_name,
                    paper_title=item.template_name or batch_name,
                    question_number=f"Row {idx + 1}" if len(req.items) > 1 else None,
                    chapters_text=None,
                    auto_thumbnail=item.auto_thumbnail,
                    embed_thumbnail=item.embed_thumbnail,
                )
                state["saved_videos"].append(saved)
                state["completed"] += 1
            except HTTPException as exc:
                state["failed"] += 1
                state["errors"].append({"index": idx + 1, "title": item.title, "error": str(exc.detail)[:600]})
            except Exception as exc:
                state["failed"] += 1
                state["errors"].append({"index": idx + 1, "title": item.title, "error": f"{type(exc).__name__}: {str(exc)[:600]}"})
            finally:
                tmp_mp4.unlink(missing_ok=True)
                state["updated_at"] = int(time.time() * 1000)
                _save_template_batch_state(state)

        if state.get("cancelled"):
            state["status"] = "cancelled"
        elif state["completed"] == 0 and state["failed"] > 0:
            state["status"] = "error"
        else:
            state["status"] = "done"
        state["updated_at"] = int(time.time() * 1000)
        _save_template_batch_state(state)

    asyncio.create_task(_batch_worker())
    return JSONResponse({"batch_id": batch_id, "status": "queued", "total": len(req.items)})


@app.get("/jobs/template-batches")
def list_template_batches(limit: int = Query(default=20, ge=1, le=100)):
    with _db_connect() as conn:
        rows = conn.execute(
            "SELECT * FROM template_batches ORDER BY updated_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
    batches = []
    for row in rows:
        item = _row_to_template_batch_dict(row)
        live = TEMPLATE_BATCHES.get(item["batch_id"])
        batches.append(live if live else item)
    return JSONResponse({"batches": batches})


@app.get("/jobs/template-batch/{batch_id}")
def get_template_batch_status(batch_id: str):
    bid = _safe_id(batch_id)
    state = TEMPLATE_BATCHES.get(bid)
    if not state:
        state = _load_template_batch_state(bid)
    if not state:
        raise HTTPException(status_code=404, detail="Template batch job not found or expired.")
    return JSONResponse(state)


@app.post("/jobs/template-batch/{batch_id}/cancel")
def cancel_template_batch_job(batch_id: str):
    bid = _safe_id(batch_id)
    state = TEMPLATE_BATCHES.get(bid)
    if not state:
        db_state = _load_template_batch_state(bid)
        if not db_state:
            raise HTTPException(status_code=404, detail="Template batch job not found.")
        db_state["cancelled"] = True
        if db_state.get("status") in ("queued", "running"):
            db_state["status"] = "cancelled"
        db_state["updated_at"] = int(time.time() * 1000)
        _save_template_batch_state(db_state)
        return JSONResponse({"batch_id": bid, "cancelled": True, "status": db_state["status"]})
    state["cancelled"] = True
    state["updated_at"] = int(time.time() * 1000)
    _save_template_batch_state(state)
    return JSONResponse({"batch_id": bid, "cancelled": True, "status": state["status"]})


# =============================================================================
# LONG-PDF STORAGE, LAZY PAGE RASTERIZATION & PERSISTENT PAPER JOBS (v5.3.0)
# =============================================================================


class UploadPaperPdfRequest(BaseModel):
    filename: str = "paper.pdf"
    title: Optional[str] = None
    pdf_base64: str


class CreatePaperJobItemInput(BaseModel):
    item_id: Optional[str] = None
    sort_order: int = 0
    question_number: str = "Q1"
    question_title: str = "Question"
    question_text: str = ""
    page_numbers: List[int] = [1]
    question_box: Optional[List[int]] = None
    figure_box: Optional[List[int]] = None


class CreatePaperJobRequest(BaseModel):
    job_id: Optional[str] = None
    paper_id: Optional[str] = None
    title: str = "PDF Paper Solution"
    packaging_mode: Literal["both", "clips_only", "master_only"] = "both"
    aspect_ratio: Literal["16:9", "9:16", "1:1", "4:5"] = "16:9"
    quality: Literal["l", "m"] = "m"
    config: dict = {}
    items: List[CreatePaperJobItemInput] = []


class UpdatePaperJobRequest(BaseModel):
    status: Optional[str] = None
    cancelled: Optional[bool] = None
    master_video_id: Optional[str] = None
    chapters_text: Optional[str] = None
    completed_items: Optional[int] = None
    failed_items: Optional[int] = None
    current_label: Optional[str] = None


class UpdatePaperJobItemRequest(BaseModel):
    status: Optional[str] = None
    overflow_sheets_count: Optional[int] = None
    saved_video_id: Optional[str] = None
    duration_sec: Optional[float] = None
    error_message: Optional[str] = None


class StitchPaperJobRequest(BaseModel):
    title: Optional[str] = None
    auto_thumbnail: bool = True
    embed_thumbnail: bool = True


def _format_yt_timestamp(total_sec: float) -> str:
    secs = max(0, int(round(total_sec)))
    hrs = secs // 3600
    mins = (secs % 3600) // 60
    rem = secs % 60
    if hrs > 0:
        return f"{hrs}:{mins:02d}:{rem:02d}"
    return f"{mins:02d}:{rem:02d}"


def _row_to_paper_job_item(row: sqlite3.Row) -> dict:
    try:
        pages = json.loads(row["page_numbers_json"] or "[1]")
    except Exception:
        pages = [1]
    try:
        qbox = json.loads(row["question_box_json"]) if row["question_box_json"] else None
    except Exception:
        qbox = None
    try:
        fbox = json.loads(row["figure_box_json"]) if row["figure_box_json"] else None
    except Exception:
        fbox = None
    return {
        "item_id": row["item_id"],
        "job_id": row["job_id"],
        "sort_order": int(row["sort_order"]),
        "question_number": row["question_number"],
        "question_title": row["question_title"],
        "question_text": row["question_text"],
        "page_numbers": pages if isinstance(pages, list) else [1],
        "question_box": qbox,
        "figure_box": fbox,
        "status": row["status"],
        "overflow_sheets_count": int(row["overflow_sheets_count"] or 0),
        "saved_video_id": row["saved_video_id"],
        "duration_sec": float(row["duration_sec"] or 0.0),
        "error_message": row["error_message"],
        "updated_at": int(row["updated_at"]),
    }


def _row_to_paper_job(row: sqlite3.Row, items: Optional[List[dict]] = None) -> dict:
    try:
        cfg = json.loads(row["config_json"] or "{}")
    except Exception:
        cfg = {}
    out = {
        "job_id": row["job_id"],
        "paper_id": row["paper_id"],
        "title": row["title"],
        "status": row["status"],
        "cancelled": bool(row["cancelled"]),
        "packaging_mode": row["packaging_mode"],
        "aspect_ratio": row["aspect_ratio"],
        "quality": row["quality"],
        "config": cfg if isinstance(cfg, dict) else {},
        "master_video_id": row["master_video_id"],
        "chapters_text": row["chapters_text"],
        "total_items": int(row["total_items"]),
        "completed_items": int(row["completed_items"]),
        "failed_items": int(row["failed_items"]),
        "current_label": row["current_label"] or "",
        "created_at": int(row["created_at"]),
        "updated_at": int(row["updated_at"]),
    }
    if items is not None:
        out["items"] = items
    return out


@app.post("/db/papers/upload")
def upload_long_pdf_paper(req: UploadPaperPdfRequest):
    raw_b64 = (req.pdf_base64 or "").strip()
    if "," in raw_b64 and raw_b64.startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]
    try:
        pdf_bytes = base64.b64decode(raw_b64)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Invalid base64 PDF upload: {exc}")
    if not pdf_bytes:
        raise HTTPException(status_code=422, detail="Uploaded PDF file is empty.")
    if len(pdf_bytes) > 60 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="PDF exceeds 60 MB server upload limit.")

    paper_id = f"paper_{uuid.uuid4().hex[:14]}"
    paper_dir = PAPERS_DIR / paper_id
    paper_dir.mkdir(parents=True, exist_ok=True)
    pdf_path = paper_dir / "source.pdf"
    pdf_path.write_bytes(pdf_bytes)

    total_pages = 1
    has_pymupdf = False
    try:
        import fitz  # type: ignore
        has_pymupdf = True
        with fitz.open(str(pdf_path)) as doc:
            total_pages = max(1, len(doc))
    except ImportError:
        has_pymupdf = False
    except Exception as exc:
        shutil.rmtree(paper_dir, ignore_errors=True)
        raise HTTPException(status_code=422, detail=f"Could not inspect PDF file: {exc}")

    clean_filename = (req.filename or "paper.pdf").strip()[:160]
    clean_title = (req.title or Path(clean_filename).stem or "Exam Paper").strip()[:160]
    now_ms = int(time.time() * 1000)

    with _db_connect() as conn:
        conn.execute(
            """
            INSERT INTO papers (paper_id, filename, title, total_pages, detected_subject, detected_language, disk_dir, created_at)
            VALUES (?, ?, ?, ?, 'auto', 'English', ?, ?)
            """,
            (paper_id, clean_filename, clean_title, total_pages, paper_id, now_ms),
        )
        conn.commit()

    return JSONResponse(
        {
            "paper_id": paper_id,
            "filename": clean_filename,
            "title": clean_title,
            "total_pages": total_pages,
            "has_pymupdf": has_pymupdf,
            "created_at": now_ms,
        }
    )


@app.get("/db/papers/{paper_id}/page/{page_num}")
def get_long_pdf_page_image(
    paper_id: str,
    page_num: int,
    format: Literal["image", "json"] = Query(default="image"),
):
    pid = _safe_id(paper_id)
    if page_num < 1 or page_num > 1000:
        raise HTTPException(status_code=400, detail="Invalid page_num.")

    paper_dir = PAPERS_DIR / pid
    pdf_path = paper_dir / "source.pdf"
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="Uploaded PDF paper not found on server.")

    cached_jpg = paper_dir / f"page_{page_num:04d}.jpg"
    if not cached_jpg.exists():
        try:
            import fitz  # type: ignore
        except ImportError:
            raise HTTPException(
                status_code=501,
                detail="PyMuPDF (pymupdf) is not installed in this renderer container. Rebuild Dokploy image or use client-side chunk rendering.",
            )
        try:
            with fitz.open(str(pdf_path)) as doc:
                if page_num > len(doc):
                    raise HTTPException(status_code=404, detail=f"Page {page_num} exceeds PDF length ({len(doc)}).")
                page = doc.load_page(page_num - 1)
                rect = page.rect
                scale = min(2.2, max(1.15, 1240.0 / max(1.0, float(rect.width))))
                pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
                pix.save(str(cached_jpg), output="jpeg", jpg_quality=84)
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Failed to rasterize PDF page {page_num}: {exc}")

    if format == "json":
        b64 = base64.b64encode(cached_jpg.read_bytes()).decode("ascii")
        return JSONResponse(
            {
                "paper_id": pid,
                "page_number": page_num,
                "data_url": f"data:image/jpeg;base64,{b64}",
            }
        )
    return FileResponse(str(cached_jpg), media_type="image/jpeg")


def _crop_pil_image_top_left(
    img,
    ymin: float,
    xmin: float,
    ymax: float,
    xmax: float,
    pad_norm: float = 0.016,
    bottom_left_origin: bool = False,
):
    """
    Crops a single question region using a single top-left origin (y = 0 at top).
    Accepts normalized 0.0..1.0 OR 0..1000 coordinates.
    If bottom_left_origin=True, converts via y_top = page_height - (y_bottom + box_height).
    Automatically excludes exam copyright footers / [Turn over] below y = 0.915 unless the
    question itself starts below y = 0.82.
    """
    w, h = img.size
    vals = [float(ymin), float(xmin), float(ymax), float(xmax)]
    scale = 1000.0 if max(vals) > 1.05 else 1.0
    ny1, nx1, ny2, nx2 = [v / scale for v in vals]

    if bottom_left_origin:
        box_h = max(0.02, abs(ny2 - ny1))
        y_bottom = min(ny1, ny2)
        ny1 = max(0.0, 1.0 - (y_bottom + box_h))
        ny2 = min(1.0, ny1 + box_h)

    ny1 = max(0.0, min(0.95, ny1))
    nx1 = max(0.0, min(0.95, nx1))
    ny2 = max(ny1 + 0.04, min(1.0, ny2))
    nx2 = max(nx1 + 0.06, min(1.0, nx2))

    # Exclude copyright / [Turn over] footer line unless question starts near bottom
    max_y_limit = 0.915 if ny1 < 0.82 else 1.0
    if ny2 > max_y_limit:
        ny2 = max(ny1 + 0.05, max_y_limit)

    ny1 = max(0.0, ny1 - pad_norm)
    nx1 = max(0.0, nx1 - pad_norm)
    ny2 = min(max_y_limit, ny2 + pad_norm)
    nx2 = min(1.0, nx2 + pad_norm)

    left = max(0, min(w - 24, int(round(nx1 * w))))
    top = max(0, min(h - 24, int(round(ny1 * h))))
    right = max(left + 24, min(w, int(round(nx2 * w))))
    bottom = max(top + 24, min(h, int(round(ny2 * h))))

    cropped = img.crop((left, top, right, bottom)).convert("RGB")
    if cropped.width > 1120:
        ratio = 1120.0 / float(cropped.width)
        cropped = cropped.resize(
            (1120, max(24, int(round(cropped.height * ratio)))),
        )
    return cropped, [round(ny1, 4), round(nx1, 4), round(ny2, 4), round(nx2, 4)]


class CropImageUtilRequest(BaseModel):
    image_data_url: str
    box: List[float]
    pad_norm: float = 0.016
    bottom_left_origin: bool = False


@app.get("/db/papers/{paper_id}/page/{page_num}/crop")
def get_long_pdf_page_crop(
    paper_id: str,
    page_num: int,
    ymin: float = Query(...),
    xmin: float = Query(...),
    ymax: float = Query(...),
    xmax: float = Query(...),
    pad_norm: float = Query(default=0.016),
):
    """Returns a tightly cropped JPEG data URL containing ONLY the requested question box."""
    # Ensure full page raster exists (top-left origin via PyMuPDF get_pixmap)
    get_long_pdf_page_image(paper_id=paper_id, page_num=page_num, format="image")
    pid = _safe_id(paper_id)
    cached_jpg = PAPERS_DIR / pid / f"page_{page_num:04d}.jpg"
    if not cached_jpg.exists():
        raise HTTPException(status_code=404, detail="Cached page image not found.")

    try:
        from io import BytesIO
        from PIL import Image  # type: ignore

        with Image.open(str(cached_jpg)) as img:
            cropped, box_norm = _crop_pil_image_top_left(
                img, ymin=ymin, xmin=xmin, ymax=ymax, xmax=xmax, pad_norm=pad_norm
            )
            buf = BytesIO()
            cropped.save(buf, format="JPEG", quality=90)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            return JSONResponse(
                {
                    "paper_id": pid,
                    "page_number": page_num,
                    "crop_box_norm": box_norm,
                    "width": cropped.width,
                    "height": cropped.height,
                    "data_url": f"data:image/jpeg;base64,{b64}",
                }
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to crop PDF page {page_num}: {exc}")


@app.post("/utils/crop-image")
def crop_inline_image_util(req: CropImageUtilRequest):
    """Crops a base64 image data URL strictly to [ymin, xmin, ymax, xmax] (top-left origin)."""
    if not req.image_data_url or "," not in req.image_data_url or len(req.box) != 4:
        raise HTTPException(status_code=400, detail="Valid image_data_url and 4-element box required.")
    try:
        from io import BytesIO
        from PIL import Image  # type: ignore

        raw_b64 = req.image_data_url.split(",", 1)[1]
        img_bytes = base64.b64decode(raw_b64)
        with Image.open(BytesIO(img_bytes)) as img:
            cropped, box_norm = _crop_pil_image_top_left(
                img,
                ymin=req.box[0],
                xmin=req.box[1],
                ymax=req.box[2],
                xmax=req.box[3],
                pad_norm=req.pad_norm,
                bottom_left_origin=req.bottom_left_origin,
            )
            buf = BytesIO()
            cropped.save(buf, format="JPEG", quality=90)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            return JSONResponse(
                {
                    "crop_box_norm": box_norm,
                    "width": cropped.width,
                    "height": cropped.height,
                    "data_url": f"data:image/jpeg;base64,{b64}",
                }
            )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to crop inline image: {exc}")


# ==============================================================================
# HYBRID PYMUPDF EXAM PAPER READING / HIGHLIGHT LOCATOR / SOLVED PDF WRITER
# ==============================================================================


_OFFLINE_FONT_CSS_CACHE: Optional[str] = None


def _get_offline_handwriting_font_css() -> str:
    """Loads installed local handwriting TTF/OTF files as base64 @font-face rules for offline Chromium."""
    global _OFFLINE_FONT_CSS_CACHE
    if _OFFLINE_FONT_CSS_CACHE is not None:
        return _OFFLINE_FONT_CSS_CACHE

    candidates = [
        ("Patrick Hand", "400", ["/usr/local/share/fonts/custom/PatrickHand-Regular.ttf"]),
        ("Patrick Hand", "600", ["/usr/local/share/fonts/custom/PatrickHand-Regular.ttf"]),
        (
            "Kalam",
            "400",
            [
                "/usr/local/share/fonts/custom/Kalam-Regular.ttf",
                "/usr/share/fonts/truetype/kalam/Kalam-Regular.ttf",
                "/usr/share/fonts/truetype/google-fonts/Kalam-Regular.ttf",
            ],
        ),
        (
            "Kalam",
            "700",
            [
                "/usr/local/share/fonts/custom/Kalam-Bold.ttf",
                "/usr/share/fonts/truetype/kalam/Kalam-Bold.ttf",
                "/usr/share/fonts/truetype/google-fonts/Kalam-Bold.ttf",
            ],
        ),
        ("Caveat", "600", ["/usr/local/share/fonts/custom/Caveat-SemiBold.ttf"]),
        ("Caveat", "700", ["/usr/local/share/fonts/custom/Caveat-Bold.ttf"]),
        ("Fredoka", "600", ["/usr/local/share/fonts/custom/Fredoka-SemiBold.ttf"]),
    ]

    rules: List[str] = []
    encoded_cache: dict[str, str] = {}
    for family, weight, paths in candidates:
        found_path = next((p for p in paths if Path(p).is_file()), None)
        if not found_path:
            continue
        try:
            if found_path not in encoded_cache:
                raw = Path(found_path).read_bytes()
                if len(raw) > 2_000_000:
                    continue
                encoded_cache[found_path] = base64.b64encode(raw).decode("ascii")
            b64 = encoded_cache[found_path]
            rules.append(
                f"@font-face{{font-family:'{family}';font-style:normal;font-weight:{weight};"
                f"font-display:block;src:url('data:font/ttf;base64,{b64}') format('truetype');}}"
            )
        except Exception:
            continue

    _OFFLINE_FONT_CSS_CACHE = "\n".join(rules)
    return _OFFLINE_FONT_CSS_CACHE


class AnalyzePdfLayoutRequest(BaseModel):
    start_page: int = Field(default=1, ge=1, le=1000)
    end_page: Optional[int] = Field(default=None, ge=1, le=1000)
    skip_cover_page: bool = False


class LocateHighlightsRequest(BaseModel):
    phrases: List[str] = Field(default_factory=list)
    crop_box_norm: Optional[List[float]] = None


class WritableZonesRequest(BaseModel):
    question_box: Optional[List[float]] = None


class SolvedPdfStepMeta(BaseModel):
    mark_tag: str = ""
    tone: str = "core"


class SolvedPdfQuestionItem(BaseModel):
    question_number: str = "Q1"
    question_title: str = "Question"
    page_number: int = 1
    question_box: Optional[List[float]] = None
    steps: List[str] = Field(default_factory=list)
    step_meta: List[SolvedPdfStepMeta] = Field(default_factory=list)
    final_answer: str = ""
    examiner_trap: str = ""


class ExportSolvedPdfRequest(BaseModel):
    title: str = "Solved Exam Paper"
    board_badge: str = "WORKED MARK SCHEME"
    items: List[SolvedPdfQuestionItem] = Field(default_factory=list)


_FOOTER_NOISE_RE = re.compile(
    r"(?:©\s*ucles|\[?\s*turn\s+over\s*\]?|blank\s+page|additional\s+page|"
    r"do\s+not\s+write\s+in\s+this\s+margin|permission\s+to\s+reproduce|"
    r"cambridge\s+assessment|cambridge\s+international|for\s+examiner'?s\s+use|"
    r"total\s+for\s+question|^\s*\d{4}/\d{2}/[a-z]/[a-z]/\d{2}\s*$)",
    re.IGNORECASE,
)
_COVER_PAGE_MARKERS_RE = re.compile(
    r"(?:read\s+these\s+instructions\s+first|instructions\s+to\s+candidates|"
    r"do\s+not\s+open\s+this\s+question\s+paper|this\s+document\s+has\s+\d+\s+pages|"
    r"you\s+must\s+answer\s+on\s+the\s+question\s+paper|candidate\s+number|centre\s+number)",
    re.IGNORECASE,
)
_DOTTED_LINE_RE = re.compile(r"^[\.\s_…\-–—\[\]\(\)0-9a-zA-Z]{0,6}\.{4,}[\.\s_…\-–—a-zA-Z0-9\[\]\(\)/°%]*$")
_MARKS_RE = re.compile(r"\[(\d{1,2})\]|\((\d{1,2})\s*marks?\)", re.IGNORECASE)
_TOP_Q_START_RE = re.compile(r"^(?:Q(?:uestion)?\s*)?(\d{1,2})(?:\s*[.)]|\s+|$)")


def _detect_exam_metadata_from_text(text: str, filename: str = "") -> dict:
    sample = f"{filename}\n{text[:3500]}"
    low = sample.lower()

    # Exam Board detection
    board = "auto"
    archetype = "auto"
    if any(k in low for k in ["ucles", "cambridge", "0580", "4024", "0625", "5054", "0620", "5070", "0610", "5090", "9702", "9709", "9701", "9700"]):
        if any(k in low for k in ["9702", "9709", "9701", "9700", "as & a level", "a level", "as level"]):
            board = "cambridge_alevel"
        elif any(k in low for k in ["igcse", "0580", "0625", "0620", "0610", "0606"]):
            board = "cambridge_igcse"
        else:
            board = "cambridge_olevel"
    elif any(k in low for k in ["college board", "ap calculus", "ap physics", "ap chemistry", "ap biology", "ap statistics", "advanced placement"]):
        board = "ap_collegeboard"
    elif any(k in low for k in ["aqa", "assessment and qualifications alliance", "gcse", "8300/", "8463/", "7408/", "7357/"]):
        board = "aqa_uk"
    elif any(k in low for k in ["international baccalaureate", "ib diploma", "ib/m/", "ib/n/", "hl paper", "sl paper"]):
        board = "ib_diploma"

    # Paper archetype detection
    if any(k in low for k in ["multiple choice", "paper 1 ", "qp_11", "qp_12", "qp_13", "shade one lozenge"]):
        archetype = "mcq_paper1"
    elif any(k in low for k in ["alternative to practical", "paper 6", "qp_61", "qp_62", "practical", "experiment", "apparatus"]):
        archetype = "practical_lab"
    elif any(k in low for k in ["free-response", "free response", "frq", "section ii"]):
        archetype = "frq_ap"
    elif any(k in low for k in ["essay", "extended response", "data-based", "evaluate"]):
        archetype = "extended_response"
    elif any(k in low for k in ["structured", "paper 2", "paper 4", "qp_21", "qp_22", "qp_41", "qp_42"]):
        archetype = "structured_short"

    # Subject detection
    subject = "auto"
    if any(k in low for k in ["physics", "9702", "5054", "0625", "force", "velocity", "circuit", "wavelength", "magnetic"]):
        subject = "physics"
    elif any(k in low for k in ["chemistry", "9701", "5070", "0620", "molar", "titration", "alkane", "enthalpy", "periodic table"]):
        subject = "chemistry"
    elif any(k in low for k in ["biology", "9700", "5090", "0610", "mitosis", "enzyme", "photosynthesis", "osmosis", "cell membrane"]):
        subject = "biology"
    elif any(k in low for k in ["mathematics", "math", "4024", "0580", "9709", "calculus", "algebra", "equation", "triangle", "probability"]):
        subject = "math"

    return {
        "detected_exam_board": board,
        "detected_paper_archetype": archetype,
        "detected_subject": subject,
    }


def _clean_short_title(text: str, q_num: str) -> str:
    cleaned = re.sub(r"^(?:Q(?:uestion)?\s*)?\d{1,2}\s*[.)]?\s*", "", text.strip())
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if not cleaned:
        return f"Question {q_num}"
    # Take first sentence or clause up to 68 chars
    first = re.split(r"(?<=[.?!])\s+|\n", cleaned, maxsplit=1)[0].strip()
    if len(first) > 68:
        first = first[:65].rsplit(" ", 1)[0].strip() + "..."
    return first or f"Question {q_num}"


def _extract_page_figure_rects(page, page_w: float, page_h: float) -> List[tuple]:
    """Find embedded raster images AND clustered vector figures (diagrams/graphs) in top-left PDF pts."""
    rects: List[tuple] = []
    header_y = page_h * 0.055
    footer_y = page_h * 0.905

    # 1. Embedded raster images
    try:
        for img_info in page.get_images(full=True):
            xref = img_info[0]
            for r in page.get_image_rects(xref):
                if r.width >= 35 and r.height >= 28 and r.y0 >= header_y and r.y1 <= footer_y:
                    # Skip full-page scanned background images (>82% of page)
                    if r.width > page_w * 0.85 and r.height > page_h * 0.82:
                        continue
                    rects.append((float(r.x0), float(r.y0), float(r.x1), float(r.y1)))
    except Exception:
        pass

    # 2. Vector drawing clusters (ignore thin answer rules & page border boxes)
    try:
        drawings = page.get_drawings()
        vec_boxes: List[tuple] = []
        for d in drawings:
            r = d.get("rect")
            if not r:
                continue
            w = float(r.width)
            h = float(r.height)
            if r.y0 < header_y or r.y1 > footer_y:
                continue
            if w > page_w * 0.90 and h > page_h * 0.85:
                continue
            # Skip tiny dots or pure single horizontal answer lines
            if w < 4 and h < 4:
                continue
            if h < 2.2 and w > 30:
                continue
            vec_boxes.append((float(r.x0), float(r.y0), float(r.x1), float(r.y1)))

        # Cluster nearby vector primitives (within 18pt)
        clusters: List[list] = []
        for bx in vec_boxes:
            merged = False
            for cl in clusters:
                if (
                    bx[0] <= cl[2] + 18
                    and bx[2] >= cl[0] - 18
                    and bx[1] <= cl[3] + 18
                    and bx[3] >= cl[1] - 18
                ):
                    cl[0] = min(cl[0], bx[0])
                    cl[1] = min(cl[1], bx[1])
                    cl[2] = max(cl[2], bx[2])
                    cl[3] = max(cl[3], bx[3])
                    cl[4] += 1
                    merged = True
                    break
            if not merged:
                clusters.append([bx[0], bx[1], bx[2], bx[3], 1])

        for cl in clusters:
            cw = cl[2] - cl[0]
            ch = cl[3] - cl[1]
            count = cl[4]
            if cw >= 45 and ch >= 35 and count >= 3:
                rects.append((cl[0], cl[1], cl[2], cl[3]))
    except Exception:
        pass

    return rects


@app.post("/db/papers/{paper_id}/analyze-layout")
def analyze_pdf_layout_pymupdf(paper_id: str, req: AnalyzePdfLayoutRequest):
    """
    Fast (<1s, $0 AI) native PyMuPDF exam paper layout & question extractor.
    Returns exact top-left normalized [ymin, xmin, ymax, xmax] (0..1000) boxes,
    exact extracted question text, diagram bounds, and multi-page continuations.
    Signals fallback_to_vision=True automatically for scanned/image-only PDFs.
    """
    pid = _safe_id(paper_id)
    paper_dir = PAPERS_DIR / pid
    pdf_path = paper_dir / "source.pdf"
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="Uploaded PDF paper not found on server.")

    try:
        import fitz  # type: ignore
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="PyMuPDF (pymupdf) is not installed in this renderer container.",
        )

    filename = "paper.pdf"
    stored_title = "Exam Paper"
    try:
        with _db_connect() as conn:
            row = conn.execute(
                "SELECT filename, title FROM papers WHERE paper_id = ?", (pid,)
            ).fetchone()
            if row:
                filename = str(row["filename"] or filename)
                stored_title = str(row["title"] or stored_title)
    except Exception:
        pass

    try:
        with fitz.open(str(pdf_path)) as doc:
            total_pages = max(1, len(doc))
            r_start = max(1, min(total_pages, int(req.start_page or 1)))
            r_end = max(r_start, min(total_pages, int(req.end_page or total_pages)))

            # Gather first-page text for board/subject metadata even if start_page > 1
            meta_sample_parts: List[str] = []
            for mp in range(1, min(3, total_pages) + 1):
                try:
                    meta_sample_parts.append(doc.load_page(mp - 1).get_text("text") or "")
                except Exception:
                    pass
            meta_sample = "\n".join(meta_sample_parts)
            exam_meta = _detect_exam_metadata_from_text(meta_sample, filename)

            # Derive crisp paper title from page 1 top lines if better than filename
            paper_title = stored_title
            if meta_sample_parts and meta_sample_parts[0].strip():
                first_lines = [
                    ln.strip()
                    for ln in meta_sample_parts[0].splitlines()
                    if ln.strip() and not _FOOTER_NOISE_RE.search(ln)
                ]
                meaningful = [ln for ln in first_lines[:8] if 6 <= len(ln) <= 90]
                if meaningful:
                    candidate_title = " · ".join(meaningful[:2])[:120]
                    if len(candidate_title) >= 8:
                        paper_title = candidate_title

            # Collect digital lines across requested pages
            total_chars = 0
            non_blank_pages = 0
            questions_out: List[dict] = []
            last_q_int = 0

            for page_num in range(r_start, r_end + 1):
                if req.skip_cover_page and page_num == 1 and total_pages > 1:
                    continue

                page = doc.load_page(page_num - 1)
                page_w = float(page.rect.width or 595.0)
                page_h = float(page.rect.height or 842.0)
                raw_text = (page.get_text("text") or "").strip()

                # Skip explicit blank / additional pages
                if not raw_text:
                    continue
                if re.search(r"\b(?:BLANK\s+PAGE|ADDITIONAL\s+PAGE)\b", raw_text, re.IGNORECASE) and len(raw_text) < 420:
                    continue

                non_blank_pages += 1
                total_chars += len(raw_text)

                # Extract structured text lines with bold flags & exact top-left bbox
                tdict = page.get_text("dict")
                lines: List[dict] = []
                for blk in tdict.get("blocks", []):
                    if blk.get("type") != 0:
                        continue
                    for ln in blk.get("lines", []):
                        spans = ln.get("spans", [])
                        if not spans:
                            continue
                        txt = "".join(str(sp.get("text") or "") for sp in spans).strip()
                        if not txt:
                            continue
                        bbox = ln.get("bbox")
                        if not bbox or len(bbox) != 4:
                            continue
                        x0, y0, x1, y1 = float(bbox[0]), float(bbox[1]), float(bbox[2]), float(bbox[3])

                        # Strip top header / bottom footer zones & copyright lines
                        if y0 >= page_h * 0.905 or y1 <= page_h * 0.052:
                            continue
                        if _FOOTER_NOISE_RE.search(txt):
                            continue
                        # Standalone page number centered at top/bottom
                        if re.fullmatch(r"\d{1,3}", txt) and (y0 < page_h * 0.10 or y1 > page_h * 0.87) and x0 > page_w * 0.35:
                            continue

                        first_sp = spans[0]
                        first_flags = int(first_sp.get("flags", 0))
                        first_font = str(first_sp.get("font", "")).lower()
                        is_bold = bool(first_flags & 16) or ("bold" in first_font) or ("bd" in first_font)
                        font_size = float(first_sp.get("size", 11.0))

                        lines.append(
                            {
                                "x0": x0,
                                "y0": y0,
                                "x1": x1,
                                "y1": y1,
                                "text": txt,
                                "is_bold": is_bold,
                                "font_size": font_size,
                            }
                        )

                if not lines:
                    continue

                lines.sort(key=lambda it: (round(it["y0"], 1), round(it["x0"], 1)))

                # Merge same-row fragments (e.g. bold "11" in left margin + question body on same y-baseline)
                merged_rows: List[dict] = []
                for ln in lines:
                    if merged_rows and abs(ln["y0"] - merged_rows[-1]["y0"]) <= 4.5:
                        prev = merged_rows[-1]
                        prev["x0"] = min(prev["x0"], ln["x0"])
                        prev["y0"] = min(prev["y0"], ln["y0"])
                        prev["x1"] = max(prev["x1"], ln["x1"])
                        prev["y1"] = max(prev["y1"], ln["y1"])
                        prev["text"] = f"{prev['text']} {ln['text']}".strip()
                        prev["parts"].append(ln)
                    else:
                        merged_rows.append(
                            {
                                "x0": ln["x0"],
                                "y0": ln["y0"],
                                "x1": ln["x1"],
                                "y1": ln["y1"],
                                "text": ln["text"],
                                "lead_bold": ln["is_bold"],
                                "lead_x0": ln["x0"],
                                "lead_text": ln["text"],
                                "parts": [ln],
                            }
                        )

                # Detect top-level question anchors on this page
                anchors: List[tuple] = []  # (row_idx, q_int, q_label)
                for ridx, row in enumerate(merged_rows):
                    lead_x0 = float(row["lead_x0"])
                    txt = str(row["text"]).strip()
                    lead_txt = str(row["lead_text"]).strip()
                    if lead_x0 > page_w * 0.22:
                        continue
                    if _DOTTED_LINE_RE.match(txt):
                        continue
                    # Ignore sub-parts like (a), (b), (i), Fig. 1, Table 1
                    if re.match(r"^(?:\([a-zA-Z0-9]+\)|Fig\.?|Figure|Table|Diagram|Graph|Chart|Part)\b", txt, re.IGNORECASE):
                        continue
                    m = _TOP_Q_START_RE.match(txt)
                    if not m:
                        continue
                    q_int = int(m.group(1))
                    if q_int < 1 or q_int > 65:
                        continue

                    # Verify it's truly a question anchor and not a stray number in a sentence
                    lead_is_standalone_num = bool(re.fullmatch(r"(?:Q(?:uestion)?\s*)?\d{1,2}[.)]?", lead_txt))
                    has_indent_gap = (
                        len(row["parts"]) >= 2
                        and (float(row["parts"][1]["x0"]) - float(row["parts"][0]["x1"])) >= 6.0
                    )
                    is_sequential = (last_q_int == 0 and q_int <= 5) or (
                        last_q_int > 0 and last_q_int < q_int <= last_q_int + 5
                    )
                    is_explicit_q = bool(re.match(r"^Q(?:uestion)?\s*\d", txt, re.IGNORECASE))

                    if not (row["lead_bold"] or lead_is_standalone_num or has_indent_gap or is_explicit_q):
                        continue
                    # Reject decreasing/duplicate numbers unless explicit Q-prefix or far smaller jump
                    if last_q_int > 0 and q_int <= last_q_int and not is_explicit_q:
                        continue
                    # Reject huge accidental number jumps (e.g. "20 km" or "45 degrees") unless bold standalone
                    if last_q_int > 0 and q_int > last_q_int + 6 and not (lead_is_standalone_num and row["lead_bold"]):
                        continue
                    if last_q_int == 0 and q_int > 15 and not (lead_is_standalone_num and row["lead_bold"]):
                        continue

                    # Reject units immediately following number (e.g. "12 cm", "50 ml", "100 g")
                    after_num = txt[m.end():].strip().lower()
                    if re.match(r"^(?:cm|mm|m|km|kg|g|mg|ml|l|s|ms|hz|v|a|n|j|w|pa|°|%|degrees|litres|hours|minutes|seconds)\b", after_num):
                        if not (lead_is_standalone_num and has_indent_gap):
                            continue

                    anchors.append((ridx, q_int, f"Q{q_int}"))
                    last_q_int = q_int

                # Skip cover/instructions page if page 1 has cover markers and zero anchors
                if page_num == 1 and len(anchors) == 0 and _COVER_PAGE_MARKERS_RE.search(raw_text):
                    continue

                figure_rects = _extract_page_figure_rects(page, page_w, page_h)

                # Handle continuation lines at top of page BEFORE the first new question anchor
                if anchors and anchors[0][0] > 0 and questions_out:
                    cont_rows = merged_rows[: anchors[0][0]]
                    cont_text = "\n".join(
                        r["text"] for r in cont_rows if not _DOTTED_LINE_RE.match(r["text"])
                    ).strip()
                    if len(cont_text) >= 12:
                        prev_q = questions_out[-1]
                        if page_num not in prev_q["page_numbers"]:
                            prev_q["page_numbers"].append(page_num)
                        prev_q["question_text"] = (
                            f"{prev_q['question_text']}\n{cont_text}".strip()[:3500]
                        )

                elif not anchors and questions_out and len(merged_rows) >= 2:
                    # Entire page continues previous question (e.g. multi-page structured question)
                    cont_text = "\n".join(
                        r["text"] for r in merged_rows if not _DOTTED_LINE_RE.match(r["text"])
                    ).strip()
                    if len(cont_text) >= 20 and not _COVER_PAGE_MARKERS_RE.search(raw_text):
                        prev_q = questions_out[-1]
                        if page_num not in prev_q["page_numbers"]:
                            prev_q["page_numbers"].append(page_num)
                        prev_q["question_text"] = (
                            f"{prev_q['question_text']}\n{cont_text}".strip()[:3500]
                        )
                    continue

                # Build each detected question band on this page
                for idx_a, (ridx, q_int, q_label) in enumerate(anchors):
                    next_ridx = anchors[idx_a + 1][0] if idx_a + 1 < len(anchors) else len(merged_rows)
                    band_rows = merged_rows[ridx:next_ridx]
                    if not band_rows:
                        continue

                    band_y0 = min(r["y0"] for r in band_rows)
                    band_y1 = max(r["y1"] for r in band_rows)
                    band_x0 = min(r["x0"] for r in band_rows)
                    band_x1 = max(r["x1"] for r in band_rows)

                    # Vertical ceiling up to next anchor (for capturing diagrams sitting below prompt text)
                    next_anchor_y0 = (
                        float(merged_rows[next_ridx]["y0"]) - 4.0
                        if idx_a + 1 < len(anchors)
                        else page_h * 0.90
                    )

                    # Attach any diagrams/figures overlapping this question's vertical region
                    q_figs = [
                        fr
                        for fr in figure_rects
                        if fr[1] >= band_y0 - 20.0 and fr[3] <= next_anchor_y0 + 12.0
                    ]
                    has_diagram = len(q_figs) > 0
                    figure_box_norm = None
                    if q_figs:
                        fx0 = min(f[0] for f in q_figs)
                        fy0 = min(f[1] for f in q_figs)
                        fx1 = max(f[2] for f in q_figs)
                        fy1 = max(f[3] for f in q_figs)
                        band_x0 = min(band_x0, fx0)
                        band_y0 = min(band_y0, fy0)
                        band_x1 = max(band_x1, fx1)
                        band_y1 = max(band_y1, fy1)
                        figure_box_norm = [
                            max(0, min(915, int(round((fy0 / page_h) * 1000)))),
                            max(0, min(990, int(round((fx0 / page_w) * 1000)))),
                            max(10, min(920, int(round((fy1 / page_h) * 1000)))),
                            max(10, min(1000, int(round((fx1 / page_w) * 1000)))),
                        ]

                    # Clean text & mark count
                    clean_lines = [
                        r["text"] for r in band_rows if not _DOTTED_LINE_RE.match(r["text"])
                    ]
                    q_text = "\n".join(clean_lines).strip()[:3500]
                    if not q_text:
                        q_text = "\n".join(r["text"] for r in band_rows).strip()[:3500]

                    marks_total = 0
                    for mm in _MARKS_RE.finditer(q_text):
                        val = mm.group(1) or mm.group(2)
                        if val and val.isdigit():
                            marks_total += int(val)

                    if marks_total >= 5 or len(q_text) >= 520:
                        difficulty = "hard"
                    elif marks_total > 0 and marks_total <= 2 and not has_diagram and len(q_text) < 220:
                        difficulty = "easy"
                    else:
                        difficulty = "medium"

                    # Tight top-left 0..1000 bounding box with generous top padding so diagrams/axes are never clipped
                    pad_y_top = 20.0
                    pad_y_bot = 16.0
                    pad_x = 14.0
                    ymin_1000 = max(12, min(880, int(round(((band_y0 - pad_y_top) / page_h) * 1000))))
                    xmin_1000 = max(15, min(200, int(round(((band_x0 - pad_x) / page_w) * 1000))))
                    ymax_1000 = max(ymin_1000 + 60, min(912, int(round(((band_y1 + pad_y_bot) / page_h) * 1000))))
                    xmax_1000 = max(xmin_1000 + 180, min(985, int(round(((band_x1 + pad_x) / page_w) * 1000))))

                    questions_out.append(
                        {
                            "number": q_label,
                            "title": _clean_short_title(q_text, q_label),
                            "question_text": q_text,
                            "difficulty": difficulty,
                            "has_diagram": has_diagram,
                            "diagram_description": (
                                "Diagram/figure detected natively by PyMuPDF in question region."
                                if has_diagram
                                else ""
                            ),
                            "page_number": page_num,
                            "page_numbers": [page_num],
                            "continues_from_previous": False,
                            "question_box": [ymin_1000, xmin_1000, ymax_1000, xmax_1000],
                            "figure_box": figure_box_norm,
                            "marks": marks_total if marks_total > 0 else None,
                        }
                    )

            avg_chars = (total_chars / max(1, non_blank_pages)) if non_blank_pages > 0 else 0.0
            is_scanned_pdf = avg_chars < 45.0
            fallback_to_vision = is_scanned_pdf or len(questions_out) == 0

            return JSONResponse(
                {
                    "paper_id": pid,
                    "engine": "pymupdf",
                    "total_pages": total_pages,
                    "scanned_pages": r_end - r_start + 1,
                    "avg_chars_per_page": round(avg_chars, 1),
                    "is_scanned_pdf": is_scanned_pdf,
                    "fallback_to_vision": fallback_to_vision,
                    "paper_title": paper_title,
                    "detected_subject": exam_meta["detected_subject"],
                    "detected_exam_board": exam_meta["detected_exam_board"],
                    "detected_paper_archetype": exam_meta["detected_paper_archetype"],
                    "detected_language": "English",
                    "questions": questions_out,
                }
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"PyMuPDF layout analysis failed: {exc}")


@app.post("/db/papers/{paper_id}/page/{page_num}/locate-highlights")
def locate_pdf_highlights_pymupdf(paper_id: str, page_num: int, req: LocateHighlightsRequest):
    """
    Millimeter-exact PyMuPDF phrase-to-bounding-box resolver.
    Searches exact phrases inside the question crop rect and returns normalized
    0.0..1.0 top-left coordinates (x, y, width, height) relative to the cropped image.
    """
    pid = _safe_id(paper_id)
    if page_num < 1 or page_num > 1000:
        raise HTTPException(status_code=400, detail="Invalid page_num.")

    pdf_path = PAPERS_DIR / pid / "source.pdf"
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="Uploaded PDF paper not found on server.")

    try:
        import fitz  # type: ignore
    except ImportError:
        raise HTTPException(status_code=501, detail="PyMuPDF (pymupdf) is not installed.")

    phrases = [str(p or "").strip() for p in (req.phrases or [])[:16]]
    try:
        with fitz.open(str(pdf_path)) as doc:
            if page_num > len(doc):
                raise HTTPException(status_code=404, detail=f"Page {page_num} exceeds PDF length.")
            page = doc.load_page(page_num - 1)
            page_w = float(page.rect.width or 595.0)
            page_h = float(page.rect.height or 842.0)

            # Determine top-left clip rect matching the cropped question image
            cy0, cx0, cy1, cx1 = 0.0, 0.0, page_h, page_w
            if req.crop_box_norm and len(req.crop_box_norm) == 4:
                b = [float(v) for v in req.crop_box_norm]
                scale = 1000.0 if max(b) > 1.5 else 1.0
                ny0 = max(0.0, min(0.95, b[0] / scale))
                nx0 = max(0.0, min(0.95, b[1] / scale))
                ny1 = max(ny0 + 0.04, min(1.0, b[2] / scale))
                nx1 = max(nx0 + 0.04, min(1.0, b[3] / scale))
                cy0, cx0, cy1, cx1 = ny0 * page_h, nx0 * page_w, ny1 * page_h, nx1 * page_w

            clip_rect = fitz.Rect(cx0, cy0, cx1, cy1)
            crop_w = max(1.0, clip_rect.width)
            crop_h = max(1.0, clip_rect.height)

            matches = []
            for phrase in phrases:
                if not phrase:
                    matches.append({"phrase": phrase, "found": False})
                    continue

                found_rects = page.search_for(phrase, clip=clip_rect)
                # Fallback: try shorter significant substring if wrapped across line break
                if not found_rects and len(phrase.split()) >= 3:
                    words = phrase.split()
                    for sub in (" ".join(words[:3]), " ".join(words[-3:]), " ".join(words[:2])):
                        if len(sub) >= 3:
                            found_rects = page.search_for(sub, clip=clip_rect)
                            if found_rects:
                                break

                if not found_rects:
                    matches.append({"phrase": phrase, "found": False})
                    continue

                # Merge contiguous rects on the first matching line
                base_r = found_rects[0]
                ux0, uy0, ux1, uy1 = float(base_r.x0), float(base_r.y0), float(base_r.x1), float(base_r.y1)
                for r in found_rects[1:4]:
                    if abs(float(r.y0) - uy0) <= 6.0 and float(r.x0) <= ux1 + 24.0:
                        ux0 = min(ux0, float(r.x0))
                        uy0 = min(uy0, float(r.y0))
                        ux1 = max(ux1, float(r.x1))
                        uy1 = max(uy1, float(r.y1))

                # Add subtle 2pt visual padding and normalize to 0.0..1.0 relative to cropped image
                pad = 2.0
                nx = max(0.008, min(0.94, (ux0 - pad - cx0) / crop_w))
                ny = max(0.008, min(0.94, (uy0 - pad - cy0) / crop_h))
                nw = max(0.035, min(0.98 - nx, ((ux1 - ux0) + pad * 2.0) / crop_w))
                nh = max(0.028, min(0.32, ((uy1 - uy0) + pad * 2.0) / crop_h))

                matches.append(
                    {
                        "phrase": phrase,
                        "found": True,
                        "x": round(nx, 4),
                        "y": round(ny, 4),
                        "width": round(nw, 4),
                        "height": round(nh, 4),
                    }
                )

            return JSONResponse(
                {
                    "paper_id": pid,
                    "page_number": page_num,
                    "matches": matches,
                }
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"PyMuPDF highlight locator failed: {exc}")


@app.post("/db/papers/{paper_id}/page/{page_num}/writable-zones")
def detect_pdf_writable_zones_pymupdf(paper_id: str, page_num: int, req: WritableZonesRequest):
    """
    Exact PyMuPDF Blank-Space & Dotted-Answer-Line Detector for Genuine Direct-On-PDF Writing.
    Returns normalized 0.0..1.0 top-left coordinates relative to the FULL PDF page:
      - dotted_lines: printed answer lines ('...........') with exact baseline y & width
      - working_zones: safe empty white working areas + dotted blocks (zero overlap with printed text or footers)
      - answer_line: bottom-most official answer line (next to [2] / units) if detected
      - figure_boxes: detected diagram/graph boxes inside the question region
    """
    pid = _safe_id(paper_id)
    if page_num < 1 or page_num > 1000:
        raise HTTPException(status_code=400, detail="Invalid page_num.")

    pdf_path = PAPERS_DIR / pid / "source.pdf"
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="Uploaded PDF paper not found on server.")

    try:
        import fitz  # type: ignore
    except ImportError:
        raise HTTPException(status_code=501, detail="PyMuPDF (pymupdf) is not installed.")

    try:
        with fitz.open(str(pdf_path)) as doc:
            if page_num > len(doc):
                raise HTTPException(status_code=404, detail=f"Page {page_num} exceeds PDF length.")
            page = doc.load_page(page_num - 1)
            page_w = float(page.rect.width or 595.0)
            page_h = float(page.rect.height or 842.0)

            # Question vertical & horizontal search bounds (strictly clamped above footer)
            qy0 = page_h * 0.055
            qx0 = page_w * 0.06
            qy1 = page_h * 0.902
            qx1 = page_w * 0.94
            if req.question_box and len(req.question_box) == 4:
                b = [float(v) for v in req.question_box]
                scale = 1000.0 if max(b) > 1.5 else 1.0
                qy0 = max(page_h * 0.045, min(page_h * 0.86, (b[0] / scale) * page_h))
                qx0 = max(page_w * 0.04, min(page_w * 0.50, (b[1] / scale) * page_w))
                qy1 = max(qy0 + 48.0, min(page_h * 0.905, (b[2] / scale) * page_h))
                qx1 = max(qx0 + 120.0, min(page_w * 0.96, (b[3] / scale) * page_w))

            # Collect printed obstacles vs dotted answer lines inside the question band
            dotted_lines_pt: List[dict] = []
            printed_obstacles_pt: List[tuple] = []  # (y0, y1, x0, x1)

            tdict = page.get_text("dict")
            for blk in tdict.get("blocks", []):
                if blk.get("type") != 0:
                    continue
                for ln in blk.get("lines", []):
                    spans = ln.get("spans", [])
                    if not spans:
                        continue
                    txt = "".join(str(sp.get("text") or "") for sp in spans).strip()
                    bbox = ln.get("bbox")
                    if not txt or not bbox or len(bbox) != 4:
                        continue
                    lx0, ly0, lx1, ly1 = float(bbox[0]), float(bbox[1]), float(bbox[2]), float(bbox[3])
                    if ly1 < qy0 - 4 or ly0 > qy1 + 6:
                        continue
                    if ly0 >= page_h * 0.905 or _FOOTER_NOISE_RE.search(txt):
                        continue

                    if _DOTTED_LINE_RE.match(txt) or (txt.count(".") >= 12 and len(re.sub(r"[\.\s\[\]\(\)0-9]", "", txt)) <= 16):
                        has_mark_or_unit = bool(_MARKS_RE.search(txt)) or bool(
                            re.search(r"\b(?:cm|mm|m|km|kg|g|s|ms|hz|v|a|n|j|w|pa|litres|hours|°|%)\b", txt, re.IGNORECASE)
                        )
                        dotted_lines_pt.append(
                            {
                                "x0": max(qx0 + 8.0, lx0),
                                "y0": ly0,
                                "x1": min(qx1 - 8.0, lx1),
                                "y1": ly1,
                                "baseline_y": ly1 - 1.5,
                                "is_final_answer_line": has_mark_or_unit,
                                "raw_text": txt[:60],
                            }
                        )
                    else:
                        printed_obstacles_pt.append((ly0, ly1, lx0, lx1))

            # Also detect thin horizontal vector answer lines (width >= 140pt, height <= 2.5pt)
            try:
                for d in page.get_drawings():
                    r = d.get("rect")
                    if not r:
                        continue
                    rx0, ry0, rx1, ry1 = float(r.x0), float(r.y0), float(r.x1), float(r.y1)
                    if ry0 < qy0 or ry1 > qy1:
                        continue
                    if (rx1 - rx0) >= 140.0 and (ry1 - ry0) <= 2.5:
                        # Avoid duplicating already-found dotted text line at same y
                        if not any(abs(dl["baseline_y"] - ry1) < 7.0 for dl in dotted_lines_pt):
                            dotted_lines_pt.append(
                                {
                                    "x0": max(qx0 + 8.0, rx0),
                                    "y0": max(qy0, ry0 - 12.0),
                                    "x1": min(qx1 - 8.0, rx1),
                                    "y1": ry1,
                                    "baseline_y": ry1 - 1.5,
                                    "is_final_answer_line": False,
                                    "raw_text": "",
                                }
                            )
            except Exception:
                pass

            # Add figure / diagram rects as printed obstacles (never write text over diagrams!)
            fig_rects = [
                fr
                for fr in _extract_page_figure_rects(page, page_w, page_h)
                if fr[3] >= qy0 - 8 and fr[1] <= qy1 + 8
            ]
            for fr in fig_rects:
                printed_obstacles_pt.append((fr[1], fr[3], fr[0], fr[2]))

            dotted_lines_pt.sort(key=lambda it: it["baseline_y"])

            # Merge vertical intervals of printed obstacles to find true empty vertical bands
            intervals = sorted([(o[0], o[1]) for o in printed_obstacles_pt], key=lambda t: t[0])
            merged_obs: List[list] = []
            for y0, y1 in intervals:
                if merged_obs and y0 <= merged_obs[-1][1] + 5.0:
                    merged_obs[-1][1] = max(merged_obs[-1][1], y1)
                else:
                    merged_obs.append([y0, y1])

            # Compute open vertical bands between obstacles (and below the last obstacle up to qy1)
            working_zones_norm: List[dict] = []
            prev_y = qy0
            safe_left = max(qx0 + 18.0, page_w * 0.11)
            safe_right = min(qx1 - 18.0, page_w * 0.90)

            gaps: List[tuple] = []
            for oy0, oy1 in merged_obs:
                if oy0 - prev_y >= 34.0:
                    gaps.append((prev_y + 4.0, oy0 - 4.0))
                prev_y = max(prev_y, oy1)
            if qy1 - prev_y >= 34.0:
                gaps.append((prev_y + 6.0, qy1 - 4.0))

            for gy0, gy1 in gaps:
                band_dots = [
                    dl for dl in dotted_lines_pt if dl["baseline_y"] >= gy0 - 8.0 and dl["baseline_y"] <= gy1 + 8.0
                ]
                band_kind = "dotted_block" if len(band_dots) >= 2 else "open_space"
                zx0 = min((d["x0"] for d in band_dots), default=safe_left) if band_dots else safe_left
                zx1 = max((d["x1"] for d in band_dots), default=safe_right) if band_dots else safe_right
                zx0 = max(page_w * 0.08, min(page_w * 0.40, zx0))
                zx1 = max(zx0 + 140.0, min(page_w * 0.92, zx1))
                working_zones_norm.append(
                    {
                        "kind": band_kind,
                        "x": round(zx0 / page_w, 4),
                        "y": round(gy0 / page_h, 4),
                        "width": round((zx1 - zx0) / page_w, 4),
                        "height": round((gy1 - gy0) / page_h, 4),
                        "dotted_lines": [
                            {
                                "x": round(d["x0"] / page_w, 4),
                                "y": round(d["baseline_y"] / page_h, 4),
                                "width": round(max(60.0, d["x1"] - d["x0"]) / page_w, 4),
                                "is_final_answer_line": bool(d["is_final_answer_line"]),
                            }
                            for d in band_dots
                        ],
                    }
                )

            # Sort working zones by area (largest usable blank/dotted region first, preserving reading order when close)
            dotted_lines_norm = [
                {
                    "x": round(d["x0"] / page_w, 4),
                    "y": round(d["baseline_y"] / page_h, 4),
                    "width": round(max(60.0, d["x1"] - d["x0"]) / page_w, 4),
                    "is_final_answer_line": bool(d["is_final_answer_line"]),
                }
                for d in dotted_lines_pt
            ]

            answer_line_norm = None
            final_candidates = [d for d in dotted_lines_norm if d["is_final_answer_line"]]
            if final_candidates:
                answer_line_norm = final_candidates[-1]
            elif dotted_lines_norm:
                answer_line_norm = dotted_lines_norm[-1]

            figure_boxes_norm = [
                {
                    "x": round(fr[0] / page_w, 4),
                    "y": round(fr[1] / page_h, 4),
                    "width": round((fr[2] - fr[0]) / page_w, 4),
                    "height": round((fr[3] - fr[1]) / page_h, 4),
                }
                for fr in fig_rects
            ]

            total_writable_h = sum(z["height"] for z in working_zones_norm)
            return JSONResponse(
                {
                    "paper_id": pid,
                    "page_number": page_num,
                    "has_writable_space": total_writable_h >= 0.08 or len(dotted_lines_norm) >= 2,
                    "total_writable_height_norm": round(total_writable_h, 4),
                    "working_zones": working_zones_norm,
                    "dotted_lines": dotted_lines_norm,
                    "answer_line": answer_line_norm,
                    "figure_boxes": figure_boxes_norm,
                }
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"PyMuPDF writable-zones detector failed: {exc}")


@app.post("/db/papers/{paper_id}/export-solved-pdf")
def export_solved_exam_pdf(paper_id: str, req: ExportSolvedPdfRequest):
    """
    PyMuPDF Solved Exam Paper PDF Writer:
    1. Stamps crisp Final Answer callouts directly onto each source question page (safely clamped).
    2. Appends publication-grade Worked Mark-Scheme Solution pages with vertical flow (zero overlap).
    """
    pid = _safe_id(paper_id)
    paper_dir = PAPERS_DIR / pid
    pdf_path = paper_dir / "source.pdf"
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="Uploaded PDF paper not found on server.")

    if not req.items:
        raise HTTPException(status_code=400, detail="At least one solved question item is required.")

    try:
        import fitz  # type: ignore
    except ImportError:
        raise HTTPException(status_code=501, detail="PyMuPDF (pymupdf) is not installed.")

    def _ascii_safe(text: str) -> str:
        # Built-in Helvetica in PDF supports Latin-1; normalize common math Unicode cleanly
        repl = {
            "×": "x",
            "÷": "/",
            "−": "-",
            "–": "-",
            "—": "-",
            "≤": "<=",
            "≥": ">=",
            "≠": "!=",
            "≈": "~=",
            "→": "->",
            "⇒": "=>",
            "∴": "Therefore,",
            "π": "pi",
            "θ": "theta",
            "α": "alpha",
            "β": "beta",
            "Δ": "Delta",
            "²": "^2",
            "³": "^3",
            "√": "sqrt",
            "•": "-",
            "“": '"',
            "”": '"',
            "’": "'",
            "‘": "'",
        }
        out = str(text or "")
        for k, v in repl.items():
            out = out.replace(k, v)
        return out.encode("latin-1", "replace").decode("latin-1")

    out_pdf_path = paper_dir / "solved_paper.pdf"
    try:
        doc = fitz.open(str(pdf_path))
        try:
            # 1. Stamp neat compact Final Answer pill directly onto source exam pages
            for it in req.items:
                pno = max(1, min(len(doc), int(it.page_number or 1)))
                ans = _ascii_safe(it.final_answer).strip()
                if not ans:
                    continue
                page = doc.load_page(pno - 1)
                pw, ph = float(page.rect.width or 595.0), float(page.rect.height or 842.0)

                # Place small answer stamp near the bottom-right of question_box (clamped above footer)
                y_bottom_norm = 0.84
                if it.question_box and len(it.question_box) == 4:
                    b = [float(v) for v in it.question_box]
                    scale = 1000.0 if max(b) > 1.5 else 1.0
                    y_bottom_norm = max(0.16, min(0.86, b[2] / scale))

                stamp_h = 22.0
                stamp_w = min(230.0, pw * 0.40)
                sx1 = pw - 32.0
                sx0 = sx1 - stamp_w
                sy1 = min(ph * 0.89, y_bottom_norm * ph + 4.0)
                sy0 = max(ph * 0.08, sy1 - stamp_h)
                rect = fitz.Rect(sx0, sy0, sx1, sy1)

                page.draw_rect(
                    rect,
                    color=(0.02, 0.59, 0.41),
                    fill=(0.93, 0.99, 0.96),
                    width=0.9,
                )
                label = _ascii_safe(f"{it.question_number} Ans: {ans}")[:46]
                page.insert_textbox(
                    fitz.Rect(sx0 + 6, sy0 + 4, sx1 - 6, sy1 - 2),
                    label,
                    fontsize=8.5,
                    fontname="helv",
                    color=(0.02, 0.37, 0.27),
                    align=fitz.TEXT_ALIGN_LEFT,
                )

            # 2. Append clean Worked Mark-Scheme Solution pages (strict vertical flow cursor_y)
            page_w, page_h = 595.0, 842.0
            margin_x = 44.0
            margin_top = 46.0
            margin_bottom = 48.0
            usable_w = page_w - margin_x * 2.0

            def _new_solution_page(is_first: bool = False):
                pg = doc.new_page(width=page_w, height=page_h)
                y = margin_top
                # Top header strip
                badge = _ascii_safe(req.board_badge or "WORKED MARK SCHEME").upper()[:48]
                pg.draw_rect(
                    fitz.Rect(margin_x, y, margin_x + usable_w, y + 34),
                    color=(0.12, 0.23, 0.54),
                    fill=(0.12, 0.23, 0.54),
                )
                pg.insert_textbox(
                    fitz.Rect(margin_x + 12, y + 9, margin_x + usable_w - 12, y + 28),
                    _ascii_safe(
                        f"{req.title}  |  {badge}" if is_first else f"{req.title} (Worked Solutions — Continued)"
                    )[:105],
                    fontsize=10.5,
                    fontname="hebo",
                    color=(1.0, 1.0, 1.0),
                )
                y += 46.0
                return pg, y

            sol_page, cursor_y = _new_solution_page(is_first=True)

            for it in req.items:
                # Estimate height needed for question header + first step so header isn't orphaned
                if cursor_y > page_h - margin_bottom - 120:
                    sol_page, cursor_y = _new_solution_page(is_first=False)

                # Question Title Bar
                q_hdr = _ascii_safe(f"{it.question_number}  —  {it.question_title}  (Page {it.page_number})")[:96]
                hdr_rect = fitz.Rect(margin_x, cursor_y, margin_x + usable_w, cursor_y + 24)
                sol_page.draw_rect(hdr_rect, color=(0.78, 0.84, 0.96), fill=(0.94, 0.96, 1.0), width=0.8)
                sol_page.insert_textbox(
                    fitz.Rect(margin_x + 10, cursor_y + 5, margin_x + usable_w - 10, cursor_y + 22),
                    q_hdr,
                    fontsize=10.0,
                    fontname="hebo",
                    color=(0.11, 0.22, 0.53),
                )
                cursor_y += 30.0

                # Working steps in strict vertical flow
                for s_idx, raw_step in enumerate(it.steps or []):
                    step_txt = _ascii_safe(raw_step).strip()
                    if not step_txt:
                        continue
                    meta = it.step_meta[s_idx] if s_idx < len(it.step_meta) else None
                    mark_tag = _ascii_safe(meta.mark_tag).strip() if meta and meta.mark_tag else ""
                    tone = (meta.tone if meta else "core") or "core"

                    ink_color = (0.12, 0.16, 0.24)
                    if tone == "formula":
                        ink_color = (0.29, 0.23, 0.72)
                    elif tone == "trap":
                        ink_color = (0.78, 0.15, 0.15)
                    elif tone == "answer":
                        ink_color = (0.02, 0.47, 0.34)

                    line_str = f"{s_idx + 1}.  {step_txt}"
                    # Estimate wrapped line count conservatively (~82 chars per line at 9.8pt)
                    est_lines = max(1, (len(line_str) // 78) + 1)
                    box_h = est_lines * 14.5 + 4.0

                    if cursor_y + box_h > page_h - margin_bottom - 36:
                        sol_page, cursor_y = _new_solution_page(is_first=False)

                    text_right = margin_x + usable_w - (52.0 if mark_tag else 8.0)
                    sol_page.insert_textbox(
                        fitz.Rect(margin_x + 10, cursor_y, text_right, cursor_y + box_h + 6),
                        line_str,
                        fontsize=9.8,
                        fontname="helv",
                        color=ink_color,
                    )
                    if mark_tag:
                        tag_rect = fitz.Rect(margin_x + usable_w - 46, cursor_y, margin_x + usable_w - 4, cursor_y + 15)
                        sol_page.draw_rect(
                            tag_rect,
                            color=(0.31, 0.27, 0.90),
                            fill=(0.93, 0.94, 1.0),
                            width=0.6,
                        )
                        sol_page.insert_textbox(
                            fitz.Rect(tag_rect.x0 + 2, tag_rect.y0 + 2, tag_rect.x1 - 2, tag_rect.y1),
                            mark_tag[:10],
                            fontsize=8.0,
                            fontname="hebo",
                            color=(0.24, 0.21, 0.72),
                            align=fitz.TEXT_ALIGN_CENTER,
                        )
                    cursor_y += box_h + 3.0

                # Final Answer Box
                final_ans = _ascii_safe(it.final_answer).strip()
                if final_ans:
                    ans_h = max(24.0, ((len(final_ans) // 72) + 1) * 14.5 + 10.0)
                    if cursor_y + ans_h > page_h - margin_bottom:
                        sol_page, cursor_y = _new_solution_page(is_first=False)
                    ans_rect = fitz.Rect(margin_x + 8, cursor_y, margin_x + usable_w - 8, cursor_y + ans_h)
                    sol_page.draw_rect(ans_rect, color=(0.02, 0.59, 0.41), fill=(0.93, 0.99, 0.96), width=1.0)
                    sol_page.insert_textbox(
                        fitz.Rect(ans_rect.x0 + 10, ans_rect.y0 + 6, ans_rect.x1 - 10, ans_rect.y1 - 4),
                        f"FINAL ANSWER:  {final_ans}",
                        fontsize=10.0,
                        fontname="hebo",
                        color=(0.02, 0.37, 0.27),
                    )
                    cursor_y += ans_h + 6.0

                # Optional Examiner Watch-Out Box
                trap = _ascii_safe(it.examiner_trap).strip()
                if trap:
                    trap_h = max(22.0, ((len(trap) // 76) + 1) * 13.5 + 8.0)
                    if cursor_y + trap_h > page_h - margin_bottom:
                        sol_page, cursor_y = _new_solution_page(is_first=False)
                    trap_rect = fitz.Rect(margin_x + 8, cursor_y, margin_x + usable_w - 8, cursor_y + trap_h)
                    sol_page.draw_rect(trap_rect, color=(0.86, 0.15, 0.15), fill=(1.0, 0.95, 0.95), width=0.7)
                    sol_page.insert_textbox(
                        fitz.Rect(trap_rect.x0 + 10, trap_rect.y0 + 5, trap_rect.x1 - 10, trap_rect.y1 - 3),
                        f"EXAMINER WATCH-OUT:  {trap}",
                        fontsize=8.8,
                        fontname="helv",
                        color=(0.65, 0.11, 0.11),
                    )
                    cursor_y += trap_h + 6.0

                cursor_y += 10.0

            doc.save(str(out_pdf_path), deflate=True)
        finally:
            doc.close()

        safe_dl = re.sub(r"[^a-zA-Z0-9._-]+", "-", req.title or "solved-paper").strip("-")[:70] or "solved-paper"
        return FileResponse(
            path=str(out_pdf_path),
            media_type="application/pdf",
            filename=f"{safe_dl}-solved.pdf",
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to export Solved PDF: {exc}")



@app.post("/db/paper-jobs")
def create_db_paper_job(req: CreatePaperJobRequest):
    job_id = _safe_id(req.job_id) if req.job_id else f"pjob_{uuid.uuid4().hex[:14]}"
    now_ms = int(time.time() * 1000)

    with _db_connect() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO paper_jobs (
                job_id, paper_id, title, status, cancelled, packaging_mode,
                aspect_ratio, quality, config_json, master_video_id, chapters_text,
                total_items, completed_items, failed_items, current_label,
                created_at, updated_at
            ) VALUES (?, ?, ?, 'queued', 0, ?, ?, ?, ?, NULL, NULL, ?, 0, 0, ?, ?, ?)
            """,
            (
                job_id,
                req.paper_id,
                (req.title or "PDF Paper Solution").strip()[:160],
                req.packaging_mode,
                req.aspect_ratio,
                req.quality,
                json.dumps(req.config or {}),
                len(req.items),
                req.items[0].question_number if req.items else "",
                now_ms,
                now_ms,
            ),
        )
        conn.execute("DELETE FROM paper_job_items WHERE job_id = ?", (job_id,))
        for idx, item in enumerate(req.items):
            item_id = _safe_id(item.item_id) if item.item_id else f"pitem_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT INTO paper_job_items (
                    item_id, job_id, sort_order, question_number, question_title,
                    question_text, page_numbers_json, question_box_json, figure_box_json,
                    status, overflow_sheets_count, saved_video_id, duration_sec,
                    error_message, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, NULL, 0, NULL, ?)
                """,
                (
                    item_id,
                    job_id,
                    item.sort_order if item.sort_order else idx,
                    (item.question_number or f"Q{idx + 1}")[:24],
                    (item.question_title or f"Question {idx + 1}")[:160],
                    (item.question_text or "")[:8000],
                    json.dumps(item.page_numbers or [1]),
                    json.dumps(item.question_box) if item.question_box else None,
                    json.dumps(item.figure_box) if item.figure_box else None,
                    now_ms,
                ),
            )
        conn.commit()
        job_row = conn.execute("SELECT * FROM paper_jobs WHERE job_id = ?", (job_id,)).fetchone()
        item_rows = conn.execute(
            "SELECT * FROM paper_job_items WHERE job_id = ? ORDER BY sort_order ASC",
            (job_id,),
        ).fetchall()

    return JSONResponse({"job": _row_to_paper_job(job_row, [_row_to_paper_job_item(r) for r in item_rows])})


@app.get("/db/paper-jobs")
def list_db_paper_jobs(limit: int = Query(default=20, ge=1, le=100)):
    with _db_connect() as conn:
        rows = conn.execute(
            "SELECT * FROM paper_jobs ORDER BY updated_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return JSONResponse({"jobs": [_row_to_paper_job(r) for r in rows]})


@app.get("/db/paper-jobs/{job_id}")
def get_db_paper_job(job_id: str):
    jid = _safe_id(job_id)
    with _db_connect() as conn:
        job_row = conn.execute("SELECT * FROM paper_jobs WHERE job_id = ?", (jid,)).fetchone()
        if not job_row:
            raise HTTPException(status_code=404, detail="Paper job not found in Dokploy SQLite.")
        item_rows = conn.execute(
            "SELECT * FROM paper_job_items WHERE job_id = ? ORDER BY sort_order ASC",
            (jid,),
        ).fetchall()
    return JSONResponse({"job": _row_to_paper_job(job_row, [_row_to_paper_job_item(r) for r in item_rows])})


@app.patch("/db/paper-jobs/{job_id}")
def update_db_paper_job(job_id: str, req: UpdatePaperJobRequest):
    jid = _safe_id(job_id)
    now_ms = int(time.time() * 1000)
    with _db_connect() as conn:
        existing = conn.execute("SELECT * FROM paper_jobs WHERE job_id = ?", (jid,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Paper job not found.")
        conn.execute(
            """
            UPDATE paper_jobs SET
                status = COALESCE(?, status),
                cancelled = COALESCE(?, cancelled),
                master_video_id = COALESCE(?, master_video_id),
                chapters_text = COALESCE(?, chapters_text),
                completed_items = COALESCE(?, completed_items),
                failed_items = COALESCE(?, failed_items),
                current_label = COALESCE(?, current_label),
                updated_at = ?
            WHERE job_id = ?
            """,
            (
                req.status,
                (1 if req.cancelled else 0) if req.cancelled is not None else None,
                req.master_video_id,
                req.chapters_text,
                req.completed_items,
                req.failed_items,
                req.current_label,
                now_ms,
                jid,
            ),
        )
        conn.commit()
        updated = conn.execute("SELECT * FROM paper_jobs WHERE job_id = ?", (jid,)).fetchone()
    return JSONResponse({"job": _row_to_paper_job(updated)})


@app.patch("/db/paper-jobs/{job_id}/items/{item_id}")
def update_db_paper_job_item(job_id: str, item_id: str, req: UpdatePaperJobItemRequest):
    jid = _safe_id(job_id)
    iid = _safe_id(item_id)
    now_ms = int(time.time() * 1000)
    with _db_connect() as conn:
        existing = conn.execute(
            "SELECT * FROM paper_job_items WHERE job_id = ? AND item_id = ?",
            (jid, iid),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Paper job item not found.")
        conn.execute(
            """
            UPDATE paper_job_items SET
                status = COALESCE(?, status),
                overflow_sheets_count = COALESCE(?, overflow_sheets_count),
                saved_video_id = COALESCE(?, saved_video_id),
                duration_sec = COALESCE(?, duration_sec),
                error_message = ?,
                updated_at = ?
            WHERE job_id = ? AND item_id = ?
            """,
            (
                req.status,
                req.overflow_sheets_count,
                req.saved_video_id,
                req.duration_sec,
                req.error_message if req.error_message is not None else existing["error_message"],
                now_ms,
                jid,
                iid,
            ),
        )
        # Recompute aggregate job counts
        counts = conn.execute(
            """
            SELECT
                SUM(CASE WHEN status = 'saved' THEN 1 ELSE 0 END) AS saved_cnt,
                SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS fail_cnt
            FROM paper_job_items WHERE job_id = ?
            """,
            (jid,),
        ).fetchone()
        conn.execute(
            "UPDATE paper_jobs SET completed_items = ?, failed_items = ?, updated_at = ? WHERE job_id = ?",
            (int(counts["saved_cnt"] or 0), int(counts["fail_cnt"] or 0), now_ms, jid),
        )
        conn.commit()
        updated_item = conn.execute(
            "SELECT * FROM paper_job_items WHERE job_id = ? AND item_id = ?",
            (jid, iid),
        ).fetchone()
    return JSONResponse({"item": _row_to_paper_job_item(updated_item)})


@app.post("/db/paper-jobs/{job_id}/stitch")
async def stitch_db_paper_job_master(job_id: str, req: StitchPaperJobRequest):
    jid = _safe_id(job_id)
    with _db_connect() as conn:
        job_row = conn.execute("SELECT * FROM paper_jobs WHERE job_id = ?", (jid,)).fetchone()
        if not job_row:
            raise HTTPException(status_code=404, detail="Paper job not found.")
        item_rows = conn.execute(
            """
            SELECT pji.*, sv.video_file, sv.duration_sec AS sv_duration_sec
            FROM paper_job_items pji
            JOIN saved_videos sv ON sv.id = pji.saved_video_id
            WHERE pji.job_id = ? AND pji.status = 'saved' AND pji.saved_video_id IS NOT NULL
            ORDER BY pji.sort_order ASC
            """,
            (jid,),
        ).fetchall()

    if not item_rows:
        raise HTTPException(status_code=400, detail="No saved question videos exist for this paper job yet.")

    clip_paths: List[Path] = []
    chapter_lines: List[str] = []
    running_sec = 0.0
    for row in item_rows:
        vp = VIDEOS_DIR / row["video_file"]
        if not vp.exists():
            continue
        clip_paths.append(vp)
        label = f"{row['question_number']} — {row['question_title']}".strip(" —")
        chapter_lines.append(f"{_format_yt_timestamp(running_sec)} {label}")
        dur = float(row["sv_duration_sec"] or row["duration_sec"] or 0.0)
        if dur <= 0:
            dur = await asyncio.to_thread(_probe_duration_sec, vp)
        running_sec += max(0.5, dur)

    if not clip_paths:
        raise HTTPException(status_code=404, detail="Saved clip files could not be located on disk.")

    chapters_text = "\n".join(chapter_lines)
    master_title = (req.title or f"{job_row['title']} — Full Walkthrough").strip()[:160]
    slug = re.sub(r"[^a-z0-9]+", "-", master_title.lower()).strip("-")[:60] or "full-paper"
    aspect_ratio = job_row["aspect_ratio"] or "16:9"
    quality = job_row["quality"] or "m"

    with tempfile.TemporaryDirectory(prefix="manimstudio_paper_stitch_") as tmp:
        out_mp4 = Path(tmp) / "master.mp4"
        if len(clip_paths) == 1:
            shutil.copyfile(clip_paths[0], out_mp4)
        else:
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
                str(out_mp4),
            ]
            res = await asyncio.to_thread(_run_cmd, cmd, tmp, 480)
            if res.returncode != 0:
                raise HTTPException(
                    status_code=500,
                    detail=f"Master paper FFmpeg stitch failed:\n{(res.stderr or res.stdout)[-2500:]}",
                )

        saved_master = await _persist_mp4_to_db(
            src_mp4=out_mp4,
            title=master_title,
            filename=f"{slug}-{aspect_ratio.replace(':', 'x')}.mp4",
            aspect_ratio=aspect_ratio,
            voice="paper-master",
            quality=quality,
            scene_count=len(clip_paths),
            kind="full_paper",
            platform=_platform_for_aspect(aspect_ratio),
            campaign_id=jid,
            campaign_name=job_row["title"],
            paper_title=job_row["title"],
            question_number=f"Full Paper ({len(clip_paths)} Qs)",
            chapters_text=chapters_text,
            auto_thumbnail=req.auto_thumbnail,
            embed_thumbnail=req.embed_thumbnail,
        )

    now_ms = int(time.time() * 1000)
    with _db_connect() as conn:
        conn.execute(
            """
            UPDATE paper_jobs
            SET master_video_id = ?, chapters_text = ?, updated_at = ?
            WHERE job_id = ?
            """,
            (saved_master["id"], chapters_text, now_ms, jid),
        )
        conn.commit()

    return JSONResponse({"master_video": saved_master, "chapters_text": chapters_text})




