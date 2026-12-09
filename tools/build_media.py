"""Turn the original photos and clips into web-sized files for the site.

Run from the site folder:
    python tools/build_media.py

Originals stay where they are (read-only). Output goes to assets/img and assets/video.
To add a photo: add a line to PHOTOS, run the script, then use the file in a page.

What it does to every photo:
- applies the phone's rotation flag, then drops all metadata (phone photos carry GPS)
- writes two WebP sizes: <name>-1600.webp and <name>-800.webp for srcset
Videos are re-encoded to 1280 px H.264 without sound, and a poster frame is saved.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageOps

SOURCE = Path(r"C:\Vinh\2. Documents\UNI doc\Engineering portfolio")
SITE = Path(__file__).resolve().parent.parent
IMG_OUT = SITE / "assets" / "img"
VIDEO_OUT = SITE / "assets" / "video"

SIZES = (1600, 800)
WEBP_QUALITY = 78

# source file name -> output base name
PHOTOS = {
    "LV Battery V8.png": "lv-battery-v8",
    "LV battery V1.png": "lv-battery-v1",
    "Fuseboard for LV Battery.png": "lv-fuse-board",
    "Manufacture parts for testing.jpg": "instron-plates",
    "Advanced Protective Tech lab.jpg": "lab-cone",
    "Impactor.jpg": "lab-impactor",
    "Drone V1.jpg": "drone-v1",
    "Drone V2.jpg": "drone-v2",
    "New frame for testing.jpg": "drone-v2-frame",
    "Testing snap joints in plastic.jpg": "snap-fit",
    "Favourite repair.jpg": "mechanic-repair",
    "FTC robot in progress.jpg": "ftc-robot",
    "Welding.jpg": "shop-welding",
    "Speaker.png": "speaker-cad",
    "Video editing tool.png": "workbench",
}

# Plots and screenshots with fine lines: kept sharper than photos.
# Full paths, because they live in the code folders rather than the photo folder.
CODE = Path(r"C:\Vinh\CODING\PYTHON")
CHARTS = {
    CODE / "Powertrain_Sim/simulation/cell_count_study.png": "sim-cell-count",
    CODE / "Powertrain_Sim/simulation/study_results.png": "sim-max-power",
    CODE / "Powertrain_Sim/simulation/power_impact_study.png": "sim-front-hub",
    CODE / "Powertrain_Sim/simulation/emrax208_efficiency_visual.png": "sim-emrax-map",
    CODE / "ME1700/CAM project/cam_model_vs_measured.png": "cam-model-vs-measured",
    CODE / "ME1700/CAM project/CMM Cam.png": "cam-cmm-trace",
}
CHART_QUALITY = 90

# source file name -> (output base name, seconds into the clip for the poster)
VIDEOS = {
    "Drone flight.mp4": ("drone-flight", 2.0),
    "Instron testing for battery basket.mp4": ("instron-test", 3.0),
    "Horizontal bandsaw.mp4": ("shop-bandsaw", 2.0),
    "Funny.mp4": ("bluetooth-car", 1.0),
}

# HLG phone video (bt2020 / arib-std-b67) looks washed out in browsers; map it to SDR bt709.
HDR_TO_SDR = (
    "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,"
    "tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p"
)


def find_ffmpeg() -> str:
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        return "ffmpeg"


def build_photo(src: Path, name: str, quality: int = WEBP_QUALITY) -> None:
    with Image.open(src) as original:
        img = ImageOps.exif_transpose(original).convert("RGB")
    for width in SIZES:
        out = IMG_OUT / f"{name}-{width}.webp"
        copy = img.copy()
        copy.thumbnail((width, width * 2), Image.LANCZOS)  # limit by width only
        copy.save(out, "WEBP", quality=quality, method=6)  # no exif= argument, so no metadata
    print(f"photo  {src.name:42} -> {name} ({img.width}x{img.height})")


def is_hdr(ffmpeg: str, src: Path) -> bool:
    probe = subprocess.run([ffmpeg, "-hide_banner", "-i", str(src)], capture_output=True, text=True)
    return "arib-std-b67" in probe.stderr or "smpte2084" in probe.stderr


def build_video(ffmpeg: str, src: Path, name: str, poster_at: float) -> None:
    scale = "scale=1280:-2"
    vf = f"{HDR_TO_SDR},{scale}" if is_hdr(ffmpeg, src) else f"{scale},format=yuv420p"
    out = VIDEO_OUT / f"{name}.mp4"
    subprocess.run(
        [ffmpeg, "-v", "error", "-y", "-i", str(src), "-vf", vf, "-an", "-r", "30",
         "-c:v", "libx264", "-crf", "26", "-preset", "slow", "-movflags", "+faststart",
         "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", str(out)],
        check=True,
    )
    poster_png = VIDEO_OUT / f"{name}-poster.png"
    subprocess.run(
        [ffmpeg, "-v", "error", "-y", "-ss", str(poster_at), "-i", str(out), "-frames:v", "1", str(poster_png)],
        check=True,
    )
    with Image.open(poster_png) as poster:
        poster.convert("RGB").save(VIDEO_OUT / f"{name}-poster.webp", "WEBP", quality=WEBP_QUALITY)
    poster_png.unlink()
    print(f"video  {src.name:42} -> {name}.mp4 ({out.stat().st_size / 1e6:.1f} MB)")


def main() -> int:
    IMG_OUT.mkdir(parents=True, exist_ok=True)
    VIDEO_OUT.mkdir(parents=True, exist_ok=True)
    missing = [n for n in [*PHOTOS, *VIDEOS] if not (SOURCE / n).exists()]
    missing += [str(p) for p in CHARTS if not p.exists()]
    if missing:
        print("missing originals:", *missing, sep="\n  ")
        return 1
    for src_name, name in PHOTOS.items():
        build_photo(SOURCE / src_name, name)
    for src, name in CHARTS.items():
        build_photo(src, name, CHART_QUALITY)
    ffmpeg = find_ffmpeg()
    for src_name, (name, poster_at) in VIDEOS.items():
        build_video(ffmpeg, SOURCE / src_name, name, poster_at)
    return 0


if __name__ == "__main__":
    sys.exit(main())
