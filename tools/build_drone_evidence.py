"""Export portfolio evidence from the approved Vid 3 grade, leaving sources untouched.

Most visuals come from the existing graded edit. Its matching camera audio is
used for short demonstrations, without the edit's music. The arm-end excerpt
uses the same saved W2d look because that moment is absent from the final cut.
"""

from pathlib import Path
import json
import subprocess
import tempfile

import imageio_ffmpeg
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(r"C:\Vinh\Design work\Youtube Video\projects\Vid 3")
EDIT = SOURCE.parent / "Vid 3 Edit"
GRADED = SOURCE.parents[1] / "codex/vid3/full/vid3_full_native.mp4"
HDR_TO_SDR = (
    "zscale=t=linear:npl=100,format=gbrpf32le,"
    "tonemap=tonemap=mobius:desat=0,zscale=p=bt709:t=bt709:m=bt709:r=tv,"
    "format=yuv420p"
)
W2D = (
    "curves=master='0/0 0.22/0.15 0.5/0.47 0.8/0.85 1/1':"
    "r='0/0 0.3/0.25 0.6/0.64 1/1':g='0/0 0.5/0.49 1/0.97':"
    "b='0/0.08 0.3/0.32 0.6/0.57 1/0.93',eq=saturation=1.12,"
    "huesaturation=saturation=-0.35:strength=6:colors=y,"
    "huesaturation=saturation=0.26:strength=6:colors=g"
)
SHOTS = {
    "drone-graded-frame": 14,
    "drone-graded-motor": 46,
    "drone-graded-orientation": 91,
    "drone-graded-radio": 96,
    "drone-graded-wires": 154,
    "drone-graded-integrated": 168,
}
# name, graded edit start, raw clip, corresponding raw start, duration
CLIPS = [
    ("drone-motor-clamp", 42, "08", 266, 8),
    ("drone-graded-orientation", 89, "16", 13, 5),
    ("drone-radio-inputs", 94, "17", 1.5, 4.5),
    ("drone-arm-end-flex", None, "52", 4.8, 4.4),
]


def main():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    manifest = {"visual_source": str(GRADED.name), "grade": "existing W2d"}

    def run(args):
        subprocess.run([ff, "-v", "error", "-y", *map(str, args)], check=True)

    def picture(name, source, second, vf=None):
        with tempfile.TemporaryDirectory() as tmp:
            frame = Path(tmp) / "frame.png"
            args = ["-ss", second, "-i", source]
            if vf:
                args += ["-vf", vf]
            run([*args, "-frames:v", 1, frame])
            im = Image.open(frame).convert("RGB")
            for size in (800, 1280):
                out = im.copy()
                out.thumbnail((size, size))
                out.save(ROOT / f"assets/img/{name}-{size}.webp", quality=86, method=6)

    for name, second in SHOTS.items():
        picture(name, GRADED, second)
    for name, at, prefix, start, duration in CLIPS:
        raw = next(SOURCE.glob(prefix + "_*.mp4"))
        if at is None:
            args = ["-ss", start, "-i", raw, "-map", "0:v:0", "-map", "0:a:0?"]
            vf = HDR_TO_SDR + "," + W2D + ",scale='min(1280,iw)':-2,fps=30"
            picture(name, raw, start + 1, HDR_TO_SDR + "," + W2D)
        else:
            args = [
                "-ss",
                at,
                "-i",
                GRADED,
                "-ss",
                start,
                "-i",
                raw,
                "-map",
                "0:v:0",
                "-map",
                "1:a:0?",
            ]
            vf = "scale='min(1280,iw)':-2,fps=30"
        run(
            [
                *args,
                "-t",
                duration,
                "-vf",
                vf,
                "-c:v",
                "libx264",
                "-crf",
                22,
                "-preset",
                "slow",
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
        manifest[name] = {
            "edit_start": at,
            "original": raw.name,
            "original_start": start,
            "duration": duration,
        }
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
