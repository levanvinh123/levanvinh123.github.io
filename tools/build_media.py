"""Turn the original photos and clips into web-sized files for the site.

Run from the site folder:
    python tools/build_media.py          builds only what is missing
    python tools/build_media.py --all    rebuilds everything

Originals stay where they are (read-only). Output goes to assets/img and assets/video.
To add a photo: add a line to PHOTOS, run the script, then use the file in a page.

What it does to every photo:
- applies the phone's rotation flag, then drops all metadata (phone photos carry GPS)
- writes two WebP sizes: <name>-1600.webp and <name>-800.webp for srcset
Videos are re-encoded to H.264 (long side 1280 px, or as VIDEO_SETTINGS says) without sound,
and a poster frame is saved.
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
    "LV PDR/Native CAD views/lv-native-initial-iso.png": "lv-native-initial-iso",
    "LV PDR/Native CAD views/lv-native-initial-top.png": "lv-native-initial-top",
    "LV PDR/Native CAD views/lv-native-v5-iso.png": "lv-native-v5-iso",
    "LV PDR/Native CAD views/lv-native-v5-top.png": "lv-native-v5-top",
    "LV PDR/Native CAD views/lv-native-v7-iso.png": "lv-native-v7-iso",
    "LV PDR/Native CAD views/lv-native-v7-top.png": "lv-native-v7-top",
    "LV PDR/Native CAD views/lv-native-current-iso.png": "lv-native-current-iso",
    "LV PDR/Native CAD views/lv-native-current-top.png": "lv-native-current-top",
    "Snap-fit study/8 Tests in total.jpg": "snapfit-eight-tests",
    "Snap-fit study/Analysis/Beam profiles.png": "snapfit-beam-profiles",
    "Snap-fit study/CAD views/Test 01.png": "snapfit-cad-01",
    "Snap-fit study/CAD views/Test 02.png": "snapfit-cad-02",
    "Snap-fit study/CAD views/Test 03.png": "snapfit-cad-03",
    "Snap-fit study/CAD views/Test 04.png": "snapfit-cad-04",
    "Snap-fit study/CAD views/Test 05.png": "snapfit-cad-05",
    "Snap-fit study/CAD views/Test 06.png": "snapfit-cad-06",
    "Snap-fit study/CAD views/Test 07.png": "snapfit-cad-07",
    "Snap-fit study/CAD views/Test 08.png": "snapfit-cad-08",
    "LV prototypes/CAD references/cad-v5-case-iso.png": "lv-prototype-cad-early",
    "LV prototypes/CAD references/cad-v7-case-iso.png": "lv-prototype-cad-old",
    "LV prototypes/CAD references/cad-v10-case-iso.png": "lv-prototype-cad-new",
    "LV prototypes/CAD references/cad-v8-electrical-iso.png": "lv-prototype-cad-electrical",
    "LV prototypes/CAD references/cad-v10-assembly-iso.png": "lv-prototype-cad-assembly",
    "LV prototypes/Old battery pack prototype.webp": "lv-prototype-early",
    "LV prototypes/Old battery pack interior.webp": "lv-prototype-interior-old",
    "LV prototypes/New battery pack interior.webp": "lv-prototype-interior-new",
    "LV prototypes/Electrical box prototype.webp": "lv-prototype-electrical",
    "LV prototypes/Electrical box + Battery pack frame.webp": "lv-prototype-mounted",
    "LV prototypes/Electrical enclosure + Battery pack frame.webp": "lv-prototype-mount-side",
    r"C:\Vinh\1. Downloads\SPS-commercial-lifestyle-desk.jpg": "speaker-exploded",
    r"C:\Vinh\1. Downloads\SPS-Stack-and-Bayonet-Commercial1.png": "speaker-stack-concept",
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
    # December 2026 uploads
    "Dec 2026 uploads/Turned aluminium part.jpg": "shop-turned-part",
    "Dec 2026 uploads/Snap-fit iterations on spool.jpg": "snap-fit-iterations",
    "Dec 2026 uploads/Weld beads.jpg": "shop-welds",
    "Dec 2026 uploads/Metal plates cut.jpg": "shop-sheet-parts",
    "Dec 2026 uploads/NI thermocouple DAQ.jpg": "cone-daq",
    "Dec 2026 uploads/LabVIEW thermocouple panel.jpg": "cone-labview",
    "Dec 2026 uploads/Drone V2 electronics layout.jpg": "drone-v2-layout",
    "Dec 2026 uploads/Drone V2 front.jpg": "drone-v2-front",
    "Dec 2026 uploads/LV pack in SolidWorks.png": "lv-pack-solidworks",
    "Dec 2026 uploads/Tower speaker CAD.png": "cad-speaker-tower",
    "Dec 2026 uploads/Speaker cube CAD.png": "cad-speaker-cube",
    "Dec 2026 uploads/Dispenser CAD v2.png": "cad-dispenser",
    "Dec 2026 uploads/Lab setup assembly CAD.png": "lab-setup-cad",
    "Dec 2026 uploads/Cam testing (smal l projects).jpg": "cam-fixture",
    "Lab/NI DAQ with thermocouple.jpg": "lab-daq-wired",
    "Shop/Milling training.jpg": "shop-mill",
    # LV battery preliminary design review (slides exported from the PDR deck)
    "LV PDR/1 first design.jpg": "lv-design-1",
    "LV PDR/2 fusible link busbar.png": "lv-design-2",
    "LV PDR/3 spacers and nickel strip.jpg": "lv-design-3",
    "LV PDR/4 fuse PCB on pack.png": "lv-design-4",
    # IR fan remote: stills pulled from the Vid 2 footage
    "IR remote/parts laid out.png": "ir-parts",
    "IR remote/testing the IR module.png": "ir-module",
    "IR remote/capturing the fan remote.png": "ir-capture",
    "IR remote/breadboard build.png": "ir-build",
}

# Plots with fine lines: kept sharper than photos. Made by tools/sim_plots.py from the team's sim results.
CHARTS = {
    SOURCE / "Lab/full system assembly drawing.png": "lab-assembly-drawing",
    SOURCE / "Sim plots/sim-track.png": "sim-track",
    SOURCE / "Sim plots/sim-driver.png": "sim-driver",
    SOURCE / "Sim plots/sim-motor.png": "sim-motor",
    SOURCE / "Sim plots/sim-energy.png": "sim-energy",
    SOURCE / "Dec 2026 uploads/Fuse board 2D.png": "lv-fuse-board-2d",
    SOURCE / "LV PDR/fusible link calculation.png": "lv-fusible-calc",
    SOURCE / "LV PDR/fuse board schematic - 2026-12-15-5ca286d9.png": "lv-fuse-schematic",
}
CHART_QUALITY = 90

# source file name -> (output base name, seconds into the clip for the poster)
VIDEOS = {
    "Drone V1/Drone flight (original).mp4": (
        "drone-flight",
        2.0,
    ),  # phone original, not the 2 Mbps re-share
    "Drone V1/V1 frame flex.mp4": ("drone-v1-flex", 1.5),
    "Instron testing for battery basket.mp4": ("instron-test", 3.0),
    "Horizontal bandsaw.mp4": ("shop-bandsaw", 2.0),
    "Funny.mp4": ("bluetooth-car", 1.0),
    "Dec 2026 uploads/Snap-fit flex test.mp4": ("snap-fit-test", 7.2),
    "Dec 2026 uploads/Lathe.mp4": ("shop-lathe", 1.0),
    "Dec 2026 uploads/Drone V2 wiring on bench.mp4": ("drone-v2-bench", 2.5),
    "Dec 2026 uploads/electromagnetic experiment (small projects).mp4": ("coil-led", 4.25),
    "Dec 2026 uploads/PXL_20261120_212503705_1.mp4": ("plates-press", 6.0),
    "Lab/lab scene.mp4": ("lab-sampling", 1.0),
    "Lab/labview setting.mp4": ("lab-labview", 2.0),
    "Shop/mill training.mp4": ("shop-mill", 9.0),
    "IR remote/reading the fan remote codes.mp4": ("ir-codes", 5.0),
    "IR remote/board switching the fan.mp4": ("ir-fan", 2.0),
}

# per-clip settings: a sharper encode for clips where detail matters, and trims (seconds)
VIDEO_SETTINGS = {
    "drone-flight": {"long": 1920, "crf": 22},
    "drone-v1-flex": {"long": 1280, "crf": 23, "start": 18.0, "length": 6.0},
    "ir-codes": {"start": 4.0, "length": 12.0},
    "ir-fan": {"start": 6.5, "length": 10.0},
}
DEFAULT_LONG, DEFAULT_CRF = 1280, 26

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
    print(f"photo  {src.name[:42]:42} -> {name} ({img.width}x{img.height})")


def is_hdr(ffmpeg: str, src: Path) -> bool:
    probe = subprocess.run([ffmpeg, "-hide_banner", "-i", str(src)], capture_output=True, text=True)
    return "arib-std-b67" in probe.stderr or "smpte2084" in probe.stderr


def build_video(ffmpeg: str, src: Path, name: str, poster_at: float) -> None:
    opts = VIDEO_SETTINGS.get(name, {})
    long_side, crf = opts.get("long", DEFAULT_LONG), opts.get("crf", DEFAULT_CRF)
    trim = (["-ss", str(opts["start"])] if "start" in opts else []) + (
        ["-t", str(opts["length"])] if "length" in opts else []
    )
    # long side capped, so portrait phone clips are not upscaled
    scale = f"scale='if(gte(iw,ih),min({long_side},iw),-2)':'if(gte(iw,ih),-2,min({long_side},ih))'"
    vf = f"{HDR_TO_SDR},{scale}" if is_hdr(ffmpeg, src) else f"{scale},format=yuv420p"
    out = VIDEO_OUT / f"{name}.mp4"
    subprocess.run(
        [
            ffmpeg,
            "-v",
            "error",
            "-y",
            *trim,
            "-i",
            str(src),
            "-vf",
            vf,
            "-an",
            "-r",
            "30",
            "-c:v",
            "libx264",
            "-crf",
            str(crf),
            "-preset",
            "slow",
            "-movflags",
            "+faststart",
            "-color_primaries",
            "bt709",
            "-color_trc",
            "bt709",
            "-colorspace",
            "bt709",
            str(out),
        ],
        check=True,
    )
    poster_png = VIDEO_OUT / f"{name}-poster.png"
    subprocess.run(
        [
            ffmpeg,
            "-v",
            "error",
            "-y",
            "-ss",
            str(poster_at),
            "-i",
            str(out),
            "-frames:v",
            "1",
            str(poster_png),
        ],
        check=True,
    )
    with Image.open(poster_png) as poster:
        poster.convert("RGB").save(VIDEO_OUT / f"{name}-poster.webp", "WEBP", quality=WEBP_QUALITY)
    poster_png.unlink()
    print(f"video  {src.name:42} -> {name}.mp4 ({out.stat().st_size / 1e6:.1f} MB)")


def main() -> int:
    IMG_OUT.mkdir(parents=True, exist_ok=True)
    VIDEO_OUT.mkdir(parents=True, exist_ok=True)
    redo = "--all" in sys.argv
    photos = {
        src: name
        for src, name in PHOTOS.items()
        if redo or any(not (IMG_OUT / f"{name}-{size}.webp").exists() for size in SIZES)
    }
    charts = {
        src: name
        for src, name in CHARTS.items()
        if redo or any(not (IMG_OUT / f"{name}-{size}.webp").exists() for size in SIZES)
    }
    videos = {
        src: settings
        for src, settings in VIDEOS.items()
        if redo
        or not (VIDEO_OUT / f"{settings[0]}.mp4").exists()
        or not (VIDEO_OUT / f"{settings[0]}-poster.webp").exists()
    }
    missing = [str(SOURCE / src) for src in [*photos, *videos] if not (SOURCE / src).exists()]
    missing += [str(src) for src in charts if not src.exists()]
    if missing:
        print("missing originals:", *missing, sep="\n  ")
        return 1
    for src, name in photos.items():
        build_photo(SOURCE / src, name)
    for src, name in charts.items():
        build_photo(src, name, CHART_QUALITY)
    if videos:
        ffmpeg = find_ffmpeg()
        for src, (name, poster_at) in videos.items():
            build_video(ffmpeg, SOURCE / src, name, poster_at)
    return 0


if __name__ == "__main__":
    sys.exit(main())
