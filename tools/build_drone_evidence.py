"""Rebuild selected Vid 3 evidence without changing the original recordings."""

from pathlib import Path
import subprocess, tempfile, json
from PIL import Image
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(r"C:\Vinh\Design work\Youtube Video\projects\Vid 3")
SHOTS = {
    "drone-old-frame": ("04", 6),
    "drone-motor-bench": ("06", 2),
    "drone-orientation": ("16", 13),
    "drone-radio-check": ("17", 5),
    "drone-wire-extensions": ("39", 8),
    "drone-integrated-v1": ("43", 8),
}


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    manifest = {}
    for name, (prefix, second) in SHOTS.items():
        source = next(SOURCE.glob(prefix + "_*.mp4"))
        with tempfile.TemporaryDirectory() as tmp:
            frame = Path(tmp) / "frame.png"
            subprocess.run(
                [
                    ff,
                    "-v",
                    "error",
                    "-ss",
                    str(second),
                    "-i",
                    str(source),
                    "-frames:v",
                    "1",
                    str(frame),
                ],
                check=True,
            )
            im = Image.open(frame).convert("RGB")
            im.thumbnail((1280, 1280))
            for size in [800, 1280]:
                out = im.copy()
                out.thumbnail((size, size))
                out.save(ROOT / f"assets/img/{name}-{size}.webp", quality=86, method=6)
            manifest[name] = {
                "source": source.name,
                "seconds": second,
                "width": im.width,
                "height": im.height,
            }
    source = next(SOURCE.glob("16_*.mp4"))
    target = ROOT / "assets/video/drone-controller-orientation.mp4"
    subprocess.run(
        [
            ff,
            "-v",
            "error",
            "-y",
            "-ss",
            "8",
            "-i",
            str(source),
            "-t",
            "8",
            "-vf",
            "scale='min(1280,iw)':-2",
            "-c:v",
            "libx264",
            "-crf",
            "23",
            "-preset",
            "slow",
            "-pix_fmt",
            "yuv420p",
            "-an",
            "-map_metadata",
            "-1",
            "-movflags",
            "+faststart",
            str(target),
        ],
        check=True,
    )
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
