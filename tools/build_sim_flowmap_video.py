"""Capture a calm, real-time 1x looping MP4 of the animated workflow map (#in-flow)
on http://127.0.0.1:8030/#inside by stepping Web Animations deterministically per frame.
Outputs:
  assets/video/sim-flowmap.mp4
  assets/video/sim-flowmap-poster.webp
"""

import io
import subprocess
from pathlib import Path

import imageio_ffmpeg
from PIL import Image
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8030/#inside"
ROOT = Path(__file__).resolve().parent.parent
VID_OUT = ROOT / "assets" / "video"
CLEAN_CSS = """
::-webkit-scrollbar { display: none !important; }
.toast { display: none !important; }
.reveal { opacity: 1 !important; transform: none !important; }
"""


def main() -> None:
    VID_OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        context = browser.new_context(
            viewport={"width": 1440, "height": 960},
            device_scale_factor=1.5,
            color_scheme="dark",
        )
        page = context.new_page()
        page.goto(URL, wait_until="networkidle")
        page.wait_for_selector("#in-flow", timeout=30_000)
        page.evaluate("""() => {
            const darkBtn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Dark');
            if (darkBtn) darkBtn.click();
        }""")
        page.add_style_tag(content=CLEAN_CSS)
        page.wait_for_timeout(500)

        loc = page.locator("#in-flow")
        box = loc.bounding_box()
        w = int(round(box["width"] * 1.5))
        h = int(round(box["height"] * 1.5))
        w = w - (w % 2)
        h = h - (h % 2)

        anim_count = page.evaluate("""() => {
            const anims = document.getAnimations({ subtree: true });
            anims.forEach(a => a.pause());
            return anims.length;
        }""")
        print(f"Capturing #in-flow at {w}x{h}, paused {anim_count} animations for deterministic 1x stepping")

        fps = 24
        n_frames = 120  # 5.0 s loop at calm 0.85x speed
        step_ms = (1000.0 / fps) * 0.85

        mp4_path = VID_OUT / "sim-flowmap.mp4"
        poster_path = VID_OUT / "sim-flowmap-poster.webp"
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        cmd = [
            ffmpeg_exe,
            "-y",
            "-f", "rawvideo",
            "-vcodec", "rawvideo",
            "-s", f"{w}x{h}",
            "-pix_fmt", "rgb24",
            "-r", str(fps),
            "-i", "-",
            "-an",
            "-c:v", "libx264",
            "-preset", "slow",
            "-crf", "22",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            str(mp4_path),
        ]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)

        for i in range(n_frames):
            t_ms = i * step_ms
            page.evaluate("""(t) => {
                document.getAnimations({ subtree: true }).forEach(a => { a.currentTime = t; });
            }""", t_ms)
            raw_png = loc.screenshot()
            frame = Image.open(io.BytesIO(raw_png)).convert("RGB").resize((w, h), Image.LANCZOS)
            if i == 0:
                frame.save(poster_path, "WEBP", quality=88)
            proc.stdin.write(frame.tobytes())

        proc.stdin.close()
        stderr = proc.stderr.read().decode("utf-8", errors="replace")
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg failed ({ret}): {stderr[-800:]}")
        print(f"wrote {mp4_path.name} ({mp4_path.stat().st_size / (1024*1024):.2f} MB)")
        browser.close()


if __name__ == "__main__":
    main()
