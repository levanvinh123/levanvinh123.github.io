"""Export the selected IR remote evidence without changing the original Vid 2 files."""

from pathlib import Path
import subprocess
import tempfile

import imageio_ffmpeg
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(r"C:\Vinh\Design work\Youtube Video\projects\Vid 2")
CLIPS = [
    ("ir-joystick-check", "20250903_004405_1.mp4", 54, 8),
    ("ir-first-replay", "20250815_003356.mp4", 31, 8),
]


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()

    def run(args):
        subprocess.run([ff, "-v", "error", "-y", *map(str, args)], check=True)

    with tempfile.TemporaryDirectory() as tmp:
        still = Path(tmp) / "timings.png"
        run(["-ss", 4, "-i", SOURCE / "20250815_003633.mp4", "-frames:v", 1, still])
        im = Image.open(still).convert("RGB")
        for size in (800, 1600):
            pic = im.copy()
            pic.thumbnail((size, size))
            pic.save(ROOT / f"assets/img/ir-raw-timings-{size}.webp", quality=88, method=6)
    for name, filename, start, duration in CLIPS:
        run(
            [
                "-ss",
                start,
                "-i",
                SOURCE / filename,
                "-t",
                duration,
                "-vf",
                "scale='min(1280,iw)':-2,fps=30",
                "-c:v",
                "libx264",
                "-preset",
                "slow",
                "-crf",
                22,
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "96k",
                "-map_metadata",
                -1,
                "-movflags",
                "+faststart",
                ROOT / f"assets/video/{name}.mp4",
            ]
        )
        run(
            [
                "-ss",
                start + 1,
                "-i",
                SOURCE / filename,
                "-frames:v",
                1,
                "-vf",
                "scale='min(1280,iw)':-2",
                ROOT / f"assets/video/{name}-poster.webp",
            ]
        )


if __name__ == "__main__":
    main()
