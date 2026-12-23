"""Headless visual renderer and DOM geometry/contrast auditor for levanvinh123.github.io.

Starts a temporary local HTTP server against the repository root, renders key views
in headless Chromium (Playwright) across desktop (1440x900 dark/light) and mobile
(390x844), checks DOM invariants (broken images, horizontal overflow, rail overlap,
image aspect distortion, footer padding, dark-mode text contrast), and saves PNG
screenshots for vision inspection.

Example:
    python tools/preview_check.py --out-dir path/to/scratch/preview_audit
"""

from __future__ import annotations

import argparse
import functools
import http.server
import socketserver
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        pass


class CleanTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def handle_error(self, request, client_address) -> None:
        pass


def audit_page(page, name: str, theme: str, viewport: tuple[int, int], captures: list[tuple[str, str | None]], out_dir: Path) -> dict:
    w, h = viewport
    page.set_viewport_size({"width": w, "height": h})
    base_url = page.url.split("#")[0]
    page.add_init_script(f"localStorage.setItem('theme', '{theme}'); document.documentElement.dataset.theme = '{theme}';")
    page.goto(base_url, wait_until="networkidle")
    page.evaluate(f"localStorage.setItem('theme', '{theme}'); document.documentElement.dataset.theme = '{theme}';")
    page.wait_for_timeout(350)

    # Eagerly decode images for geometry/naturalWidth inspection
    page.evaluate(
        """async () => {
            document.querySelectorAll('img[loading="lazy"]').forEach(img => { img.loading = 'eager'; });
            await Promise.all([...document.querySelectorAll('img')].map(img =>
                img.complete ? Promise.resolve() : new Promise(res => { img.onload = res; img.onerror = res; })
            ));
        }"""
    )

    metrics = page.evaluate(
        """() => {
            const doc = document.documentElement;
            const overflowPx = doc.scrollWidth - doc.clientWidth;
            const brokenImgs = [...document.querySelectorAll('img')]
                .filter(img => !img.closest('dialog.lightbox') && img.getAttribute('src') && img.naturalWidth === 0)
                .map(img => img.getAttribute('src'));

            const distortedImgs = [];
            document.querySelectorAll('img').forEach(img => {
                const r = img.getBoundingClientRect();
                if (r.width < 20 || r.height < 20 || !img.naturalWidth || !img.naturalHeight) return;
                const style = getComputedStyle(img);
                const natRatio = img.naturalWidth / img.naturalHeight;
                const boxRatio = r.width / r.height;
                const ratioDiff = Math.max(natRatio / boxRatio, boxRatio / natRatio);
                if (style.objectFit === 'fill' && ratioDiff > 1.25) {
                    distortedImgs.push({ src: img.getAttribute('src'), natRatio: +natRatio.toFixed(2), boxRatio: +boxRatio.toFixed(2) });
                } else if (style.objectFit === 'cover' && ratioDiff > 1.85) {
                    distortedImgs.push({ src: img.getAttribute('src'), mode: 'heavy-crop', ratioDiff: +ratioDiff.toFixed(2) });
                }
            });

            // Check rail overlap against main wrap containers on desktop
            const rail = document.querySelector('.rail');
            const railOverlaps = [];
            if (rail && getComputedStyle(rail).display !== 'none') {
                const rr = rail.querySelector('ol')?.getBoundingClientRect() || rail.getBoundingClientRect();
                document.querySelectorAll('.sq-project, .sq-more .wrap, .chapter__content, .cad-frame, .sim__body').forEach(el => {
                    const er = el.getBoundingClientRect();
                    if (rr.width > 0 && er.right > rr.left + 4) {
                        const sec = el.closest('[id]')?.id || el.className;
                        if (!railOverlaps.includes(sec)) railOverlaps.push({ target: sec, overlapPx: Math.round(er.right - rr.left) });
                    }
                });
            }

            // Contrast check on dark theme readable headings/body paragraphs
            const lowContrast = [];
            if (document.documentElement.dataset.theme === 'dark') {
                const luma = (rgbStr) => {
                    const m = rgbStr.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
                    if (!m) return 255;
                    return 0.2126 * +m[1] + 0.7152 * +m[2] + 0.0722 * +m[3];
                };
                document.querySelectorAll('.sq-beat__copy h3, .sq-beat__copy p, .sq-tile__copy p, .sq-hero__lead, .sq-before__col p:not(.sq-before__meta), .figure figcaption, .fig-desc').forEach(el => {
                    const col = getComputedStyle(el).color;
                    const lum = luma(col);
                    if (lum < 155) {
                        lowContrast.push({ tag: el.tagName, text: el.textContent.trim().slice(0, 40), color: col, luma: Math.round(lum) });
                    }
                });
            }

            const footer = document.querySelector('.site-footer');
            const footerRect = footer ? footer.getBoundingClientRect() : null;

            return {
                overflowPx,
                brokenImgs,
                distortedImgs,
                railOverlaps,
                lowContrast: lowContrast.slice(0, 8),
                footerHeight: footerRect ? Math.round(footerRect.height) : 0,
            };
        }"""
    )

    shots = []
    for shot_label, selector in captures:
        if selector:
            if selector == "__FOOTER__":
                page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
            else:
                page.evaluate(
                    "(sel) => { const el = document.querySelector(sel); if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' }); }",
                    selector,
                )
            page.wait_for_timeout(300)
        else:
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(200)
        png_path = out_dir / f"{name}_{theme}_{w}x{h}_{shot_label}.png"
        page.screenshot(path=str(png_path))
        shots.append(str(png_path))

    return {"view": f"{name} ({theme} {w}x{h})", "metrics": metrics, "screenshots": shots}


def main() -> None:
    parser = argparse.ArgumentParser(description="Render portfolio pages in Playwright and audit layout/contrast.")
    parser.add_argument("--out-dir", type=Path, default=None, help="Output folder for PNG screenshots.")
    args = parser.parse_args()

    out_dir = args.out_dir or Path(tempfile.mkdtemp(prefix="portfolio_preview_"))
    out_dir.mkdir(parents=True, exist_ok=True)

    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = CleanTCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()

    reports = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context()

            page = ctx.new_page()
            page.goto(f"http://127.0.0.1:{port}/brief.html")
            reports.append(
                audit_page(
                    page,
                    "brief",
                    "dark",
                    (1440, 900),
                    [
                        ("top", None),
                        ("lv_beat2", "#pf-lv .sq-beat:nth-of-type(2)"),
                        ("lv_beat3", "#pf-lv .sq-beat:nth-of-type(3)"),
                        ("lv_ansys", "#pf-lv .sq-beat:nth-of-type(4)"),
                        ("drone_hdr", "#pf-drone"),
                        ("drone_beat3", "#pf-drone .sq-beat:nth-of-type(3)"),
                        ("charger_usb", "#pf-charger .sq-beat:nth-of-type(2)"),
                        ("lab_hdr", "#pf-lab"),
                        ("lab_subvis", "#pf-lab .sq-beat:nth-of-type(3)"),
                        ("more_builds", "#pf-more"),
                        ("before_isu", "#pf-before"),
                        ("before_ftc", "#pf-before .sq-before__robot-frame"),
                        ("footer", "__FOOTER__"),
                    ],
                    out_dir,
                )
            )
            reports.append(audit_page(page, "brief", "dark", (1280, 800), [("top", None), ("lv_beat2", "#pf-lv .sq-beat:nth-of-type(2)")], out_dir))
            reports.append(audit_page(page, "brief", "light", (1440, 900), [("top", None), ("lv_ansys", "#pf-lv .sq-beat:nth-of-type(4)"), ("before_isu", "#pf-before")], out_dir))
            reports.append(audit_page(page, "brief", "dark", (390, 844), [("top", None), ("lv_beat2", "#pf-lv .sq-beat:nth-of-type(2)"), ("more_builds", "#pf-more"), ("before_isu", "#pf-before")], out_dir))

            page_idx = ctx.new_page()
            page_idx.goto(f"http://127.0.0.1:{port}/index.html")
            reports.append(
                audit_page(
                    page_idx,
                    "index",
                    "dark",
                    (1440, 900),
                    [("top", None), ("lv_battery", "#lv-battery"), ("cone", "#cone"), ("more_builds", "#projects"), ("before_isu", "#background"), ("before_ftc", "#background .sq-before__robot-frame"), ("about", "#about"), ("footer", "__FOOTER__")],
                    out_dir,
                )
            )
            reports.append(audit_page(page_idx, "index", "light", (1440, 900), [("lv_battery", "#lv-battery"), ("about", "#about")], out_dir))
            reports.append(audit_page(page_idx, "index", "dark", (390, 844), [("top", None), ("lv_battery", "#lv-battery"), ("before_isu", "#background")], out_dir))

            page_lv = ctx.new_page()
            page_lv.goto(f"http://127.0.0.1:{port}/projects/lv-battery.html")
            reports.append(
                audit_page(
                    page_lv,
                    "lv",
                    "dark",
                    (1440, 900),
                    [("problem", "#problem"), ("thermal", "#designs .figure-grid")],
                    out_dir,
                )
            )

            page_cone = ctx.new_page()
            page_cone.goto(f"http://127.0.0.1:{port}/projects/cone-calorimeter.html")
            reports.append(
                audit_page(
                    page_cone,
                    "cone",
                    "dark",
                    (1440, 900),
                    [("top", None), ("daq_grid", "#daq .figure-grid"), ("arch", "#architecture"), ("subvis", "#subvis"), ("checks", "#checks")],
                    out_dir,
                )
            )
            reports.append(audit_page(page_cone, "cone", "light", (1440, 900), [("top", None), ("arch", "#architecture")], out_dir))
            reports.append(audit_page(page_cone, "cone", "dark", (390, 844), [("top", None), ("arch", "#architecture")], out_dir))
            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    print(f"OUT_DIR={out_dir}")
    for rep in reports:
        m = rep["metrics"]
        print(f"\n=== {rep['view']} ===")
        print(
            f"  overflowPx={m['overflowPx']} brokenImgs={len(m['brokenImgs'])} "
            f"distortedImgs={m['distortedImgs']} railOverlaps={m['railOverlaps']} "
            f"lowContrast={len(m['lowContrast'])} footerHeight={m['footerHeight']}px"
        )
        if m["brokenImgs"]:
            print("  BROKEN:", m["brokenImgs"])
        if m["lowContrast"]:
            print("  LOW_CONTRAST:", m["lowContrast"])
        for s in rep["screenshots"]:
            print("  SHOT:", s)


if __name__ == "__main__":
    main()
