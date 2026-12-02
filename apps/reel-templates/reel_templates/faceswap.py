"""Face swapping by running the user's local FaceFusion install headless.

FaceFusion keeps its own settings (facefusion.ini), models and content check;
this module only starts it, reports progress, and returns the output file.
"""

import json
import os
import re
import subprocess
import threading
import time
from pathlib import Path

from .config import DATA_DIR, relative_to_data
from .jobs import UserFacingError, update_job

FACEFUSION_DIR = Path(os.environ.get("FACEFUSION_DIR", Path.home() / "facefusion")).expanduser()
FACEFUSION_PYTHON = FACEFUSION_DIR / ".venv" / "bin" / "python"
FACEFUSION_UI_URL = "http://127.0.0.1:7870"
FACESWAP_DIR = DATA_DIR / "faceswap"
VIDEO_SUFFIXES = {".mp4", ".mov", ".m4v", ".webm"}

# Swaps are CPU/GPU heavy: run one at a time.
_run_lock = threading.Lock()
_processes: dict[str, subprocess.Popen] = {}

STAGE_PATTERN = re.compile(r"(analysing|extracting|processing|merging):\s+(\d+)%\|.*?\|\s*(\d+)/(\d+)")
DOWNLOAD_PATTERN = re.compile(r"downloading:\s+(\d+)%")

# FaceFusion tools Kutkap offers, in the order they run on each frame.
# Left out on purpose: deep_swapper (its models turn faces into specific real
# celebrities) and face_debugger (diagnostic overlays).
PROCESSORS = [
    "face_swapper", "expression_restorer", "face_editor", "age_modifier", "lip_syncer",
    "face_enhancer", "frame_colorizer", "background_remover", "frame_enhancer",
]
# Options Kutkap may pass through; everything else (paths, execution, downloads) stays Kutkap's.
OPTION_PREFIXES = (
    "--face-swapper-", "--expression-restorer-", "--face-editor-", "--age-modifier-",
    "--lip-syncer-", "--face-enhancer-", "--frame-colorizer-", "--background-remover-",
    "--frame-enhancer-", "--face-selector-", "--face-mask-", "--face-occluder-model",
    "--face-parser-model", "--face-detector-model", "--face-detector-score",
    "--face-landmarker-model", "--reference-face-distance", "--output-video-quality",
    "--output-image-quality", "--trim-frame-start", "--trim-frame-end",
)
_schema: list[dict] | None = None

# Speed settings for videos. FaceFusion's own facefusion.ini favours quality
# (every detector model, 512 px pixel boost), which took ~40 min for a 19 s
# 60 fps phone recording. These keep swaps to a few minutes.
VIDEO_FPS = 30
# Frames are processed so the short side is at most this many pixels.
VIDEO_SHORT_SIDE = 720
VIDEO_SCALES = (1.0, 0.75, 0.5, 0.25)
SPEED_ARGS = [
    "--face-detector-model", "yolo_face",
    "--face-landmarker-model", "2dfan4",
    "--face-swapper-pixel-boost", "256x256",
    "--temp-frame-format", "jpeg",
    "--output-video-preset", "veryfast",
]

ERROR_MESSAGES = [
    ("no source face detected", "No face was found in the face photo. Use a clear, front-facing photo."),
    ("add a face photo first", "Add a face photo first."),
    ("choose an audio source", "Lip sync needs an audio file."),
    ("stream", "FaceFusion couldn't read one of the files."),
    ("extracting frames failed", "FaceFusion couldn't read frames from this video."),
]


def status() -> dict:
    return {
        "available": FACEFUSION_PYTHON.exists() and (FACEFUSION_DIR / "facefusion.py").exists(),
        "busy": _run_lock.locked(),
        "ui_url": FACEFUSION_UI_URL,
    }


FACEFUSION_APP = Path.home() / "Applications" / "FaceFusion.app"


def options() -> dict:
    """FaceFusion's own option list (choices and defaults), limited to what Kutkap passes through."""
    global _schema
    if _schema is None:
        if not status()["available"]:
            raise UserFacingError(f"FaceFusion isn't installed at {FACEFUSION_DIR}.")
        result = subprocess.run(
            [str(FACEFUSION_PYTHON), str(Path(__file__).with_name("faceswap_schema.py"))],
            cwd=FACEFUSION_DIR, env={**os.environ, "PYTHONPATH": str(FACEFUSION_DIR)},
            capture_output=True, text=True, timeout=120, check=False,
        )
        if result.returncode != 0:
            print(result.stderr[-2000:])
            raise UserFacingError("Couldn't read FaceFusion's options.")
        _schema = json.loads(result.stdout)
    return {
        "processors": PROCESSORS,
        "options": {o["flag"]: o for o in _schema if o["flag"].startswith(OPTION_PREFIXES)},
    }


def _match_choice(value, choices: list):
    for choice in choices:
        if isinstance(choice, (int, float)) and not isinstance(choice, bool) and isinstance(value, (int, float)):
            if abs(float(choice) - float(value)) < 1e-6:
                return choice
        elif str(choice) == str(value):
            return choice
    raise UserFacingError(f"{value!r} isn't a valid choice.")


def validate_options(raw: dict) -> dict[str, list[str]]:
    """Checks every flag and value against FaceFusion's own option list; returns argv pieces."""
    allowed = options()["options"]
    result: dict[str, list[str]] = {}
    for flag, value in raw.items():
        spec = allowed.get(flag)
        if spec is None:
            raise UserFacingError(f"Unknown FaceFusion option {flag}.")
        values = value if isinstance(value, list) else [value]
        if not spec["multiple"] and len(values) != 1:
            raise UserFacingError(f"{flag} takes one value.")
        if not values:
            continue
        if spec["choices"]:
            values = [_match_choice(v, spec["choices"]) for v in values]
        elif spec["multiple"]:
            # Colors and paddings: 4 numbers from 0 to 255.
            if len(values) > 4 or not all(isinstance(v, int) and 0 <= v <= 255 for v in values):
                raise UserFacingError(f"{flag} takes up to 4 numbers from 0 to 255.")
        elif not (isinstance(values[0], int) and not isinstance(values[0], bool) and values[0] >= 0):
            raise UserFacingError(f"{flag} takes a whole number.")
        result[flag] = [str(v) for v in values]
    return result


def open_ui() -> bool:
    """Opens the full FaceFusion app (its launcher starts the UI if needed)."""
    if not FACEFUSION_APP.exists():
        return False
    subprocess.Popen(["open", str(FACEFUSION_APP)])
    return True


def cancel(job_id: str) -> bool:
    process = _processes.get(job_id)
    if not process or process.poll() is not None:
        return False
    process.terminate()
    return True


def _video_scale(target: Path) -> float:
    """Largest FaceFusion output scale that keeps the video's short side ≤ VIDEO_SHORT_SIDE."""
    try:
        result = subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "v:0",
             "-show_entries", "stream=width,height", "-of", "json", str(target)],
            capture_output=True, text=True, timeout=30, check=True,
        )
        stream = json.loads(result.stdout)["streams"][0]
        short_side = min(int(stream["width"]), int(stream["height"]))
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, IndexError):
        return 1.0
    for scale in VIDEO_SCALES:
        if short_side * scale <= VIDEO_SHORT_SIDE:
            return scale
    return VIDEO_SCALES[-1]


def _time_left(started: float, done: int, total: int) -> str:
    if done < 5 or done >= total:
        return ""
    seconds = (time.monotonic() - started) / done * (total - done)
    if seconds < 60:
        return " · under a minute left"
    return f" · about {round(seconds / 60)} min left"


def _read_progress(job_id: str, process: subprocess.Popen) -> list[str]:
    """Streams tqdm output (split on \\r) into job progress; returns the last lines."""
    tail: list[str] = []
    buffer = ""
    processing_started: float | None = None
    assert process.stdout
    while True:
        chunk = process.stdout.read(256)
        if not chunk:
            break
        buffer += chunk
        *lines, buffer = re.split(r"[\r\n]", buffer)
        for line in lines:
            if not line.strip():
                continue
            tail = (tail + [line])[-20:]
            download = DOWNLOAD_PATTERN.search(line)
            if download:
                update_job(job_id, message=f"Downloading AI models (first use only)… {download.group(1)}%")
                continue
            match = STAGE_PATTERN.search(line)
            if not match:
                continue
            stage, percent, done, total = match.groups()
            percent, done, total = int(percent), int(done), int(total)
            if stage == "analysing":
                update_job(job_id, progress=round(percent * 0.05, 1), message="Checking the video…")
            elif stage == "extracting":
                update_job(job_id, progress=round(5 + percent * 0.05, 1), message="Reading the video frames…")
            elif stage == "processing":
                if processing_started is None:
                    processing_started = time.monotonic()
                update_job(
                    job_id,
                    progress=round(10 + percent * 0.85, 1),
                    message=f"Processing… frame {done} of {total}{_time_left(processing_started, done, total)}",
                )
            else:
                update_job(job_id, progress=round(95 + percent * 0.04, 1), message="Saving the video…")
    return tail


def run(
    job_id: str,
    target: Path,
    *,
    sources: list[Path],
    processors: list[str],
    options: dict[str, list[str]],
    fast: bool,
) -> dict:
    """Runs FaceFusion with the chosen tools. `options` comes from validate_options()."""
    if not status()["available"]:
        raise UserFacingError(f"FaceFusion isn't installed at {FACEFUSION_DIR}.")
    if not _run_lock.acquire(blocking=False):
        raise UserFacingError("Another face swap is still running. Wait for it to finish.")

    try:
        output = target.with_name(f"{target.stem} (FaceFusion){target.suffix}")
        settings: dict[str, list[str]] = {
            "--face-selector-mode": ["one"],
            "--face-selector-order": ["large-small"],
            # Measured on Apple silicon: CPU is as fast as CoreML overall and skips
            # CoreML's ~75 s model compile at the start of every run.
            "--execution-providers": ["cpu"],
            "--output-video-encoder": ["libx264"],
            "--output-audio-encoder": ["aac"],
            "--temp-path": [str(FACESWAP_DIR / "tmp")],
        }
        if fast:
            settings.update({SPEED_ARGS[i]: [SPEED_ARGS[i + 1]] for i in range(0, len(SPEED_ARGS), 2)})
            if target.suffix.lower() in VIDEO_SUFFIXES:
                settings["--output-video-fps"] = [str(VIDEO_FPS)]
                settings["--output-video-scale"] = [str(_video_scale(target))]
        settings.update(options)
        args = [
            str(FACEFUSION_PYTHON), "facefusion.py", "headless-run",
            *(["-s", *map(str, sources)] if sources else []),
            "-t", str(target), "-o", str(output),
            "--processors", *processors,
        ]
        for flag, values in settings.items():
            args += [flag, *values]
        update_job(job_id, message="Starting FaceFusion…")
        process = subprocess.Popen(
            args, cwd=FACEFUSION_DIR, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        )
        _processes[job_id] = process
        tail = _read_progress(job_id, process)
        code = process.wait()
    finally:
        _processes.pop(job_id, None)
        _run_lock.release()

    if code != 0 or not output.exists():
        if code < 0:
            raise UserFacingError("Cancelled.")
        text = "\n".join(tail).lower()
        for needle, message in ERROR_MESSAGES:
            if needle in text:
                raise UserFacingError(message)
        raise UserFacingError(
            "FaceFusion stopped without a result. No face may have been found in the video, "
            "or its content check blocked this file."
        )
    return {"file": relative_to_data(output), "filename": output.name}
