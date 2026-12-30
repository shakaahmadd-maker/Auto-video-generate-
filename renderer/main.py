"""
ManimStudio Universal Free Render Engine (Dokploy VPS & Local)
Stack: FastAPI + Edge-TTS (100+ languages + word timestamps) + Manim CE (2D/3D)
       + Science, Coding & Language Packs (manim-physics, RDKit, SciPy, Pygments, Pillow, SVG) + FFmpeg
"""

import ast
import asyncio
import glob
import importlib.util
import os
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

app = FastAPI(title="ManimStudio Universal Free Render Engine", version="3.1.0")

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
    manim_code: str
    voice: str = "en-US-AndrewNeural"
    quality: Literal["l", "m"] = "l"
    scene_name: str = "GeneratedScene"
    aspect_ratio: Literal["16:9", "9:16", "1:1"] = "16:9"
    subtitles: bool = False
    svg_diagram: Optional[str] = None


class StitchRequest(BaseModel):
    clip_ids: List[str]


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


async def _generate_edge_tts_with_srt(
    text: str, voice: str, audio_out: Path, srt_out: Path
) -> float:
    """Audio-First Step: Edge-TTS speech + WordBoundary timestamps for free synced subtitles."""
    communicate = edge_tts.Communicate(text=text.strip(), voice=voice)
    words = []

    with open(audio_out, "wb") as audio_file:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_file.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start_sec = chunk["offset"] / 10_000_000
                dur_sec = chunk["duration"] / 10_000_000
                words.append((start_sec, start_sec + dur_sec, chunk["text"]))

    srt_lines: List[str] = []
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

    srt_out.write_text("\n".join(srt_lines), encoding="utf-8")
    return _probe_duration(audio_out)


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


async def _render_single_clip(req: RenderRequest, output_mp4: Path) -> float:
    _preflight_validate_manim_code(req.manim_code, req.scene_name)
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

            audio_duration = await _generate_edge_tts_with_srt(
                req.narration, req.voice, audio_path, srt_path
            )

            scene_py.write_text(req.manim_code, encoding="utf-8")

            width, height, fps = _resolution_for(req.quality, req.aspect_ratio)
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

            target_dur = audio_duration + 0.35
            vf_filters: List[str] = [f"fps={fps}", "format=yuv420p"]

            if video_duration < target_dur:
                pad_sec = round(target_dur - video_duration, 3)
                vf_filters.insert(0, f"tpad=stop_mode=clone:stop_duration={pad_sec}")
            elif video_duration > target_dur + 0.8:
                ratio = max(0.65, min(1.35, target_dur / video_duration))
                vf_filters.insert(0, f"setpts={ratio:.4f}*PTS")

            if req.subtitles and srt_path.exists() and srt_path.stat().st_size > 0:
                escaped_srt = str(srt_path).replace("\\", "/").replace(":", "\\:")
                style = "FontName=Noto Sans,FontSize=18,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H80000000,BorderStyle=3,Outline=1,Shadow=0,MarginV=24"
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
        "service": "ManimStudio Universal Free Render Engine",
        "status": "ok",
        "version": "3.1.0",
        "health": "/health",
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "version": "3.1.0",
        "capabilities": [
            "single_scene",
            "multi_scene",
            "async_jobs",
            "3d_scene",
            "edge_tts_subtitles",
            "phase2_science_packs",
            "svg_diagrams",
            "multilingual_noto_fonts",
        ],
        "tools": {
            "manim": shutil.which("manim") is not None,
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


@app.post("/jobs/render-scene")
async def start_render_scene_job(req: RenderRequest):
    """Non-blocking background render job (immune to 60s-100s Cloudflare/Traefik proxy timeouts)."""
    _preflight_validate_manim_code(req.manim_code, req.scene_name)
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
