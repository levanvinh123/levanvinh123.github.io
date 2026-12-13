"""Screenshots of the CR30 sim website for the portfolio.

The sim's code and the team's data stay private. Only screens of the website go public, and the Parameters and
"Data behind the model" pages (team values and raw logs) are left out. Start the sim first (double-click
"1 Open the CR30 sim website.bat" in the simulation_revamp folder, or `python -m app`), then run from the site folder:
    python tools/sim_revamp_screens.py
The optimiser search takes about 1.5 minutes the first time. Writes <name>-1600.webp and <name>-800.webp into assets/img.
"""

import io
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8030/"
OUT = Path(__file__).resolve().parent.parent / "assets" / "img"
CLEAN = ".toast { display: none !important; } .reveal { opacity: 1 !important; transform: none !important; }"


def save(png: bytes, name: str) -> None:
    img = Image.open(io.BytesIO(png)).convert("RGB")
    for width in (1600, 800):
        h = round(img.height * width / img.width)
        img.resize((width, h), Image.LANCZOS).save(OUT / f"{name}-{width}.webp", "WEBP", quality=86)
    print("wrote", name)


def shot_card(page, inner: str, name: str) -> None:
    """The card around a chart, with the sim's sticky top bar hidden so it can't overlap the card."""
    page.evaluate("document.querySelector('.bar').style.visibility = 'hidden'")
    save(page.locator(inner).locator("xpath=ancestor::article[1]").screenshot(), name)
    page.evaluate("document.querySelector('.bar').style.visibility = ''")


def open_view(page, view: str, ready: str) -> None:
    page.evaluate(f"location.hash = '#{view}'")
    page.wait_for_selector(ready, timeout=300_000)
    page.add_style_tag(content=CLEAN)
    page.mouse.move(0, 0)
    page.wait_for_timeout(900)


def main() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge")
        page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1.5)
        page.goto(URL + "#overview")
        page.wait_for_function("/Ran|Loaded/.test(document.querySelector('#status').textContent)", timeout=120_000)
        page.wait_for_selector("#ch-share > *")
        page.add_style_tag(content=CLEAN)
        page.wait_for_timeout(1200)
        save(page.screenshot(), "sim-ui-overview")
        save(page.locator(".ov-guide").screenshot(), "sim-ui-guide")
        save(page.locator("[data-view=overview] .grid2").first.screenshot(), "sim-ui-scenario")

        open_view(page, "lap", "#ch-speed svg")
        shot_card(page, "#ch-speed", "sim-ui-lap")
        shot_card(page, "#ch-map", "sim-ui-map")
        open_view(page, "energy", "#ch-energy .bar-row")
        save(page.screenshot(), "sim-ui-energy")
        open_view(page, "endurance", "#ch-soc svg")
        save(page.screenshot(), "sim-ui-endurance")
        open_view(page, "motor", "#ch-motor svg")
        shot_card(page, "#ch-motor", "sim-ui-motor")
        open_view(page, "grip", "#ch-gg svg")
        save(page.screenshot(), "sim-ui-gg")

        open_view(page, "optimise", "#opt-go")
        if page.locator("#opt-results").is_hidden():
            page.click("#opt-go")
        page.wait_for_selector("#opt-worth .worth-row", timeout=300_000)
        page.mouse.move(0, 0)
        page.wait_for_timeout(900)
        save(page.screenshot(), "sim-ui-optimise")
        shot_card(page, "#opt-power", "sim-ui-opt-power")
        shot_card(page, "#opt-worth", "sim-ui-opt-worth")

        open_view(page, "inside", "#in-flow .fnode")
        save(page.locator("#in-map").screenshot(), "sim-ui-flowmap")
        page.evaluate("const e = [...document.querySelectorAll('.eq')].find((x) => x.textContent.includes('(4.8)'));"
                      "window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 260)")
        page.wait_for_timeout(700)
        save(page.screenshot(), "sim-ui-inside")

        open_view(page, "checks", "#ch-volt > *")
        save(page.screenshot(), "sim-ui-checks")
        browser.close()


if __name__ == "__main__":
    main()
