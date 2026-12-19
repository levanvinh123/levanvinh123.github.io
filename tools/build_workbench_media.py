"""Capture Workbench UI views + animated pipeline arrow MP4 from http://127.0.0.1:8750/
plus a short highlight clip from Vid 3 AI-edited preview30_v3.mp4.
"""

import io
import subprocess
from pathlib import Path

import imageio_ffmpeg
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
IMG_OUT = ROOT / "assets" / "img"
VID_OUT = ROOT / "assets" / "video"
URL = "http://127.0.0.1:8750/"


def save_webp_pair(png_bytes: bytes, stem: str) -> tuple[int, int]:
    img = Image.open(io.BytesIO(png_bytes)).convert("RGB")
    dims = (0, 0)
    for w in (1600, 800):
        h = round(img.height * w / img.width)
        img.resize((w, h), Image.LANCZOS).save(IMG_OUT / f"{stem}-{w}.webp", "WEBP", quality=88)
        if w == 1600:
            dims = (w, h)
    print(f"wrote {stem}-1600.webp ({dims[0]}x{dims[1]})")
    return dims


def main() -> None:
    IMG_OUT.mkdir(parents=True, exist_ok=True)
    VID_OUT.mkdir(parents=True, exist_ok=True)
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        context = browser.new_context(
            viewport={"width": 1680, "height": 980},
            device_scale_factor=1.5,
            color_scheme="dark",
        )
        page = context.new_page()
        page.goto(URL, wait_until="networkidle")
        page.wait_for_timeout(1800)

        # Inspect views / nav links in Workbench
        nav_info = page.evaluate("""() => {
            return [...document.querySelectorAll('a, button, [data-view], [data-section]')].map(el => ({
                tag: el.tagName,
                href: el.getAttribute('href'),
                data: {...el.dataset},
                txt: el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 60)
            })).filter(x => x.txt || x.href);
        }""")
        print("WORKBENCH NAVS:", nav_info[:25])

        # Save full Workbench home / pipeline view
        save_webp_pair(page.screenshot(), "workbench-home")

        # Locate the flow/pipeline SVG or canvas with moving arrows
        flow_box = page.evaluate("""() => {
            const el = document.querySelector('#flow, .flow, [data-flow], svg.flow-svg, .pipeline-flow, main svg');
            if (!el) return null;
            const r = el.closest('section, .card, .panel, .flow-wrap') || el;
            const b = r.getBoundingClientRect();
            return { x: b.x, y: b.y, width: b.width, height: b.height, anims: document.getAnimations({ subtree: true }).length };
        }""")
        print("FLOW BOX:", flow_box)

        # Capture 3s looping video of the Workbench pipeline / moving arrow
        target = page.locator("main svg").first.locator("xpath=ancestor::*[self::section or self::div][1]")
        if not target.count():
            target = page.locator("body")
        target.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        box = target.bounding_box()
        w = max(640, int(round(box["width"] * 1.5)))
        h = max(360, int(round(box["height"] * 1.5)))
        w = w - (w % 2)
        h = h - (h % 2)

        # Pause animations to step deterministically at 24 fps
        anim_count = page.evaluate("""() => {
            const a = document.getAnimations({ subtree: true });
            a.forEach(x => x.pause());
            return a.length;
        }""")
        print(f"Recording Workbench flow {w}x{h}, paused {anim_count} animations", flush=True)

        fps = 24
        n_frames = 72  # 3.0 s smooth loop
        step_ms = 1000.0 / fps
        mp4_path = VID_OUT / "workbench-flow.mp4"
        poster_path = VID_OUT / "workbench-flow-poster.webp"

        cmd = [
            ffmpeg_exe, "-y", "-f", "rawvideo", "-vcodec", "rawvideo",
            "-s", f"{w}x{h}", "-pix_fmt", "rgb24", "-r", str(fps), "-i", "-",
            "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "22",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(mp4_path),
        ]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
        for i in range(n_frames):
            page.evaluate("""(t) => {
                document.getAnimations({ subtree: true }).forEach(a => { a.currentTime = t; });
            }""", i * step_ms)
            raw_png = page.screenshot(clip=box)
            frame = Image.open(io.BytesIO(raw_png)).convert("RGB").resize((w, h), Image.LANCZOS)
            if i == 0:
                frame.save(poster_path, "WEBP", quality=88)
            proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg exited with code {ret}")
        print(f"wrote {mp4_path.name} ({mp4_path.stat().st_size / (1024*1024):.2f} MB)", flush=True)

        # Also capture Music, Tools, and Scenes views
        for view_key, stem in [("music", "workbench-music"), ("tools", "workbench-tools"), ("board:Scenes", "workbench-scenes")]:
            clicked = page.evaluate("""(vk) => {
                const el = document.querySelector(`[data-view="${vk}"]`);
                if (!el) return false;
                el.click();
                return true;
            }""", view_key)
            if clicked:
                page.wait_for_timeout(900)
                save_webp_pair(page.screenshot(), stem)

        browser.close()

    # Encode 15s AI-edited highlight clip from Vid 3 preview30_v3.mp4 (muted for portfolio card/page, + signal_chain graphic)
    src_preview = Path(r"C:\Vinh\Design work\Youtube Video\projects\Vid 3 Edit\renders\preview30_v3\preview30_v3.mp4")
    if src_preview.exists():
        out_hl = VID_OUT / "workbench-ai-edit-highlight.mp4"
        out_hl_poster = VID_OUT / "workbench-ai-edit-highlight-poster.webp"
        subprocess.run([
            ffmpeg_exe, "-y", "-ss", "0", "-t", "15", "-i", str(src_preview),
            "-vf", "scale=1280:-2", "-c:v", "libx264", "-preset", "slow", "-crf", "23",
            "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(out_hl)
        ], check=True, capture_output=True)
        subprocess.run([
            ffmpeg_exe, "-y", "-ss", "2", "-i", str(out_hl), "-vframes", "1", str(out_hl_poster)
        ], check=True, capture_output=True)
        print(f"wrote {out_hl.name} ({out_hl.stat().st_size / (1024*1024):.2f} MB)")

    src_sig = Path(r"C:\Vinh\Design work\Youtube Video\projects\Vid 3 Edit\graphics\explain\signal_chain\signal_chain.mp4")
    if src_sig.exists():
        out_sig = VID_OUT / "workbench-signal-chain.mp4"
        out_sig_poster = VID_OUT / "workbench-signal-chain-poster.webp"
        subprocess.run([
            ffmpeg_exe, "-y", "-i", str(src_sig),
            "-vf", "scale=1280:-2", "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "22",
            "-movflags", "+faststart", str(out_sig)
        ], check=True, capture_output=True)
        subprocess.run([
            ffmpeg_exe, "-y", "-ss", "1", "-i", str(out_sig), "-vframes", "1", str(out_sig_poster)
        ], check=True, capture_output=True)
        print(f"wrote {out_sig.name} ({out_sig.stat().st_size / (1024*1024):.2f} MB)")


if __name__ == "__main__":
    main()
