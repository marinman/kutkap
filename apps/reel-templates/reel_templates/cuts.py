"""Cut a time range out of a video and render it in several aspect ratios with ffmpeg."""

import json
import re
import subprocess
from pathlib import Path

from .config import DATA_DIR, relative_to_data
from .jobs import UserFacingError, update_job

CUTS_DIR = DATA_DIR / "cuts"

# id -> (label, width, height). "original" keeps the source frame.
FORMATS: dict[str, tuple[str, int | None, int | None]] = {
    "original": ("Original", None, None),
    "vertical": ("9x16", 1080, 1920),
    "instagram": ("Instagram 4x5", 1080, 1350),
}
FIT_MODES = ("fill", "blur")
MAX_FPS = 30  # Instagram's recommended frame rate; also fine for Reels, TikTok and Shorts.

TIME_PATTERN = re.compile(r"^(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d+)?)$")


def parse_timestamp(value: str) -> float:
    """Accepts 83, 83.5, 1:23, 1:23.5, 01:01:23 (h:m:s)."""
    text = value.strip()
    match = TIME_PATTERN.match(text)
    if not match:
        raise UserFacingError(f"“{value}” isn't a time. Use seconds (83) or minutes:seconds (1:23).")
    first, second, seconds = match.groups()
    if second is not None:  # h:m:s
        return int(first) * 3600 + int(second) * 60 + float(seconds)
    if first is not None:  # m:s
        return int(first) * 60 + float(seconds)
    return float(seconds)


def _probe(path: Path) -> dict:
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-print_format", "json", "-show_streams", "-show_format", str(path)],
        capture_output=True, text=True, check=False,
    )
    if result.returncode != 0:
        raise UserFacingError("This file couldn't be read as a video.")
    data = json.loads(result.stdout)
    video = next((s for s in data["streams"] if s["codec_type"] == "video"), None)
    if not video:
        raise UserFacingError("This file has no video to cut.")
    rate = video.get("avg_frame_rate") or video.get("r_frame_rate") or "30/1"
    num, _, den = rate.partition("/")
    fps = float(num) / float(den or 1) if float(den or 1) else 30.0
    return {
        "duration": float(data["format"].get("duration") or 0),
        "fps": fps,
        "has_audio": any(s["codec_type"] == "audio" for s in data["streams"]),
    }


def _video_filter(width: int | None, height: int | None, fit: str, fps: float) -> str:
    rate = f",fps={MAX_FPS}" if fps > MAX_FPS + 0.5 else ""
    if width is None:
        # Same frame as the source; H.264 needs even dimensions.
        return f"scale=trunc(iw/2)*2:trunc(ih/2)*2{rate},setsar=1"
    if fit == "blur":
        # Whole frame visible, centered over a blurred, zoomed copy of itself.
        return (
            f"split[bg][fg];"
            f"[bg]scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},boxblur=24:4[bg];"
            f"[fg]scale={width}:{height}:force_original_aspect_ratio=decrease[fg];"
            f"[bg][fg]overlay=(W-w)/2:(H-h)/2{rate},setsar=1"
        )
    # Fill: zoom to cover and crop the center.
    return f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height}{rate},setsar=1"


def _clock(seconds: float) -> str:
    minutes, secs = divmod(int(round(seconds)), 60)
    return f"{minutes}m{secs:02d}s"


def cut(job_id: str, source: Path, *, start: float, end: float, formats: list[str], fit: str) -> dict:
    info = _probe(source)
    if info["duration"] and start >= info["duration"]:
        raise UserFacingError(f"The video is only {info['duration']:.1f}s long.")
    end = min(end, info["duration"]) if info["duration"] else end
    if end - start < 0.1:
        raise UserFacingError("The end time has to be after the start time.")

    stem = re.sub(r"[^\w .-]+", "", source.stem.removesuffix("-source"))[:50] or "clip"
    span = f"{_clock(start)}-{_clock(end)}"
    results = []
    for index, format_id in enumerate(formats):
        label, width, height = FORMATS[format_id]
        output = source.parent / f"{stem} {span} {label}.mp4"
        update_job(
            job_id,
            progress=round(index / len(formats) * 100, 1),
            message=f"Rendering {label.replace('x', ':')} ({index + 1} of {len(formats)})…",
        )
        args = [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            # Seeking before -i is fast; re-encoding below keeps the cut frame-accurate.
            "-ss", f"{start:.3f}", "-to", f"{end:.3f}", "-i", str(source),
            "-filter_complex" if fit == "blur" and width else "-vf",
            _video_filter(width, height, fit, info["fps"]),
            "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p", "-preset", "medium",
            "-crf", "19", "-maxrate", "12M", "-bufsize", "24M",
            "-movflags", "+faststart",
        ]
        args += ["-c:a", "aac", "-b:a", "160k", "-ar", "48000"] if info["has_audio"] else ["-an"]
        result = subprocess.run([*args, str(output)], capture_output=True, text=True, check=False)
        if result.returncode != 0 or not output.exists():
            print(result.stderr[-2000:])
            raise UserFacingError(f"Rendering the {label.replace('x', ':')} version failed.")
        results.append({"format": format_id, "file": relative_to_data(output), "filename": output.name})

    return {"clips": results}
