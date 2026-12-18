"""Capture the dark-mode CR30 simulation track replay video, architecture flowmap,
and solver.py code view from the running local simulation server (http://127.0.0.1:8030/).

Outputs:
  assets/video/sim-track-replay.mp4
  assets/video/sim-track-replay-poster.webp
  assets/img/sim-flowmap-1600.webp, sim-flowmap-800.webp
  assets/img/sim-code-solver-1600.webp, sim-code-solver-800.webp
"""

import io
import subprocess
from pathlib import Path

import imageio_ffmpeg
from PIL import Image
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8030/"
ROOT = Path(__file__).resolve().parent.parent
IMG_OUT = ROOT / "assets" / "img"
VID_OUT = ROOT / "assets" / "video"
CLEAN_CSS = """
::-webkit-scrollbar { display: none !important; }
.toast { display: none !important; }
.reveal { opacity: 1 !important; transform: none !important; }
"""


def save_webp_pair(png_bytes: bytes, stem: str) -> tuple[int, int]:
    img = Image.open(io.BytesIO(png_bytes)).convert("RGB")
    dims = (0, 0)
    for w in (1600, 800):
        h = round(img.height * w / img.width)
        resized = img.resize((w, h), Image.LANCZOS)
        resized.save(IMG_OUT / f"{stem}-{w}.webp", "WEBP", quality=88)
        if w == 1600:
            dims = (w, h)
    print(f"wrote {stem}-1600.webp ({dims[0]}x{dims[1]}) and {stem}-800.webp")
    return dims


def ensure_dark(page) -> None:
    page.evaluate("""() => {
        const darkBtn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Dark');
        if (darkBtn) darkBtn.click();
    }""")
    page.wait_for_timeout(350)


def main() -> None:
    VID_OUT.mkdir(parents=True, exist_ok=True)
    IMG_OUT.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        context = browser.new_context(
            viewport={"width": 1440, "height": 1024},
            device_scale_factor=1.5,
            color_scheme="dark",
        )
        page = context.new_page()
        page.goto(URL + "#overview", wait_until="networkidle")
        page.wait_for_selector("section.player", timeout=60_000)
        page.wait_for_timeout(1200)
        ensure_dark(page)
        page.add_style_tag(content=CLEAN_CSS)
        page.mouse.move(0, 0)
        page.wait_for_timeout(400)

        # Pause internal timer so we can step #player-seek deterministically at 30 fps
        max_t = float(page.evaluate("""() => {
            const btn = document.querySelector('#player-play');
            if (btn && btn.textContent.trim() === 'Pause') btn.click();
            const seek = document.querySelector('#player-seek');
            return parseFloat(seek.max) || 65.3425;
        }"""))

        # Record 1 full lap at ~4.5x speed -> 436 frames @ 30 fps (~14.53 s)
        fps = 30
        n_frames = 436
        vid_w, vid_h = 1440, 1024
        mp4_path = VID_OUT / "sim-track-replay.mp4"
        poster_path = VID_OUT / "sim-track-replay-poster.webp"

        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        cmd = [
            ffmpeg_exe,
            "-y",
            "-f", "rawvideo",
            "-vcodec", "rawvideo",
            "-s", f"{vid_w}x{vid_h}",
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

        poster_saved = False
        for i in range(n_frames):
            t = (i / n_frames) * max_t
            page.evaluate("""(t) => {
                const seek = document.querySelector('#player-seek');
                seek.value = String(t);
                seek.dispatchEvent(new Event('input', { bubbles: true }));
                const btn = document.querySelector('#player-play');
                if (btn) btn.textContent = 'Pause';
            }""", t)
            raw_png = page.screenshot()
            frame = Image.open(io.BytesIO(raw_png)).convert("RGB").resize((vid_w, vid_h), Image.LANCZOS)
            if not poster_saved and t >= 10.8:
                frame.save(poster_path, "WEBP", quality=86)
                poster_saved = True
            proc.stdin.write(frame.tobytes())

        proc.stdin.close()
        stderr = proc.stderr.read().decode("utf-8", errors="replace")
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg failed ({ret}): {stderr[-800:]}")
        print(f"wrote {mp4_path.name} ({mp4_path.stat().st_size / (1024*1024):.2f} MB) and {poster_path.name}")

        # 2. High-res Architecture Flow Map (#in-flow on #inside)
        page.set_viewport_size({"width": 1440, "height": 960})
        page.evaluate("location.hash = '#inside'")
        page.wait_for_selector("#in-flow", timeout=30_000)
        page.add_style_tag(content=CLEAN_CSS)
        page.wait_for_timeout(800)
        save_webp_pair(page.locator("#in-flow").screenshot(), "sim-flowmap")

        # 3. High-res Code View (.code-view on #code -> lapsim/solver.py scrolled to solver logic)
        page.set_viewport_size({"width": 1820, "height": 960})
        page.evaluate("location.hash = '#code'")
        page.wait_for_selector(".code-view", timeout=30_000)
        page.add_style_tag(content=CLEAN_CSS)
        page.evaluate("""() => {
            const btn = document.querySelector('[data-file="lapsim/solver.py"]');
            if (btn) btn.click();
        }""")
        page.wait_for_timeout(500)
        # Find where `def _heun` or `def solve_lap` starts and scroll cleanly to it
        scroll_info = page.evaluate("""() => {
            const cv = document.querySelector('.code-view');
            const codeEl = cv.querySelector('code, pre');
            const text = codeEl ? codeEl.textContent : '';
            const lines = text.split('\\n');
            let targetLine = lines.findIndex(l => /def (heun|_heun|solve_lap)/.test(l));
            if (targetLine < 0) targetLine = 52;
            const all = [cv, ...cv.querySelectorAll('*')];
            let scrolled = 0;
            for (const el of all) {
                if (el.scrollHeight > el.clientHeight + 40 && !el.querySelector('[data-file]')) {
                    const lineH = el.scrollHeight / Math.max(lines.length, 1);
                    el.scrollTop = Math.max(0, Math.round((targetLine - 2) * lineH));
                    scrolled = el.scrollTop;
                }
            }
            return { targetLine, totalLines: lines.length, scrolled };
        }""")
        print("CODE SCROLL:", scroll_info)
        page.wait_for_timeout(350)
        save_webp_pair(page.locator(".code-view").screenshot(), "sim-code-solver")

        browser.close()


if __name__ == "__main__":
    main()
