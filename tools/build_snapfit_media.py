"""Build on-demand 720p snap-fit clips from the archived originals.

Run from the site root: python tools/build_snapfit_media.py
Existing outputs are kept unless --all is supplied. Test 5 joins its two original parts.
"""

from pathlib import Path
import subprocess
import sys
import tempfile

import imageio_ffmpeg
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = Path(r"C:\Vinh\2. Documents\UNI doc\Engineering portfolio\Snap-fit study\Original footage")
OUTPUT = ROOT / "assets" / "video"
CLIPS = {
    "snapfit-test-01": (["Test 1.mp4"], 1.0),
    "snapfit-test-02": (["Test 2.mp4"], 1.0),
    "snapfit-test-03": (["Test 3.mp4"], 5.0),
    "snapfit-test-04": (["Test 4.mp4"], 1.0),
    "snapfit-test-05": (["Test 5 3.5mm wide part 1.mp4", "Test 5 part 2.mp4"], 5.0),
    "snapfit-test-06": (["Test 6 2.5mm wide.mp4"], 5.0),
    "snapfit-test-07": (["Test 7.mp4"], 5.0),
    "snapfit-test-08": (["Test 8 4.5mm wide.mp4"], 5.0),
    "snapfit-test-05-side": (["Test 5 strain.mp4"], 1.0),
    "snapfit-test-06-side": (["Test 6 strain.mp4"], 4.0),
}


def build() -> None:
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    OUTPUT.mkdir(exist_ok=True)
    for name, (files, poster_at) in CLIPS.items():
        video = OUTPUT / f"{name}.mp4"
        poster = OUTPUT / f"{name}-poster.webp"
        if video.exists() and poster.exists() and "--all" not in sys.argv:
            continue
        for file in files:
            if not (SOURCE / file).is_file():
                raise FileNotFoundError(SOURCE / file)
        with tempfile.TemporaryDirectory(prefix="snapfit-media-") as folder:
            temp = Path(folder)
            if len(files) == 1:
                inputs = ["-i", str(SOURCE / files[0])]
            else:
                concat = temp / "parts.txt"
                concat.write_text(
                    "".join(f"file '{(SOURCE / file).as_posix()}'\n" for file in files),
                    encoding="utf-8",
                )
                inputs = ["-f", "concat", "-safe", "0", "-i", str(concat)]
            subprocess.run(
                [
                    ffmpeg,
                    "-v",
                    "error",
                    "-y",
                    *inputs,
                    "-map",
                    "0:v:0",
                    "-map",
                    "0:a:0?",
                    "-map_metadata",
                    "-1",
                    "-vf",
                    "scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "slow",
                    "-crf",
                    "25",
                    "-maxrate",
                    "2500k",
                    "-bufsize",
                    "5000k",
                    "-pix_fmt",
                    "yuv420p",
                    "-c:a",
                    "aac",
                    "-b:a",
                    "80k",
                    "-movflags",
                    "+faststart",
                    str(video),
                ],
                check=True,
            )
            frame = temp / "poster.png"
            subprocess.run(
                [
                    ffmpeg,
                    "-v",
                    "error",
                    "-y",
                    "-ss",
                    str(poster_at),
                    "-i",
                    str(video),
                    "-frames:v",
                    "1",
                    str(frame),
                ],
                check=True,
            )
            image = Image.open(frame).convert("RGB")
            image.thumbnail((800, 450), Image.Resampling.LANCZOS)
            image.save(poster, "WEBP", quality=82, method=6)
        print(f"{name}: {video.stat().st_size / 1e6:.2f} MB", flush=True)


if __name__ == "__main__":
    build()
