"""Charts for projects/vehicle-simulation.html, drawn from the CR30 sim without showing CR30's own values.

Every chart is a share, an error or a normalised shape: no mass, power, voltage, lap time or energy in absolute
units. The sim and its data stay private and local; this script imports it from its folder and only writes
the charts. Run from the site folder:
    python tools/sim_revamp_figures.py
Each chart is written to assets/img/sim-chart-<name>.svg and copied into the page between the markers
<!-- chart:<name> --> and <!-- /chart:<name> -->. Colours are CSS variables, so the charts follow the
site's light and dark themes.
"""

import io
import re
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

SITE = Path(__file__).resolve().parent.parent
SIM = Path("C:/Vinh/CODING/PYTHON/simulation_revamp")
PAGE = SITE / "projects" / "vehicle-simulation.html"
OUT = SITE / "assets" / "img"

# Placeholder colours, swapped for CSS variables after saving.
INK, MUTED, LINE, ACCENT, C1, C2, C3, C4, FAINT = (
    "#010101", "#020202", "#030303", "#040404", "#050505", "#060606", "#070707", "#080808", "#090909")
CSS = {INK: "var(--ink)", MUTED: "var(--muted)", LINE: "var(--line)", ACCENT: "var(--accent)",
       C1: "var(--chart-1)", C2: "var(--chart-2)", C3: "var(--chart-3)", C4: "var(--chart-4)",
       FAINT: "var(--chart-faint)"}

plt.rcParams.update({
    "svg.fonttype": "none", "font.family": "sans-serif", "font.size": 12.5,
    "axes.edgecolor": LINE, "axes.labelcolor": MUTED, "axes.linewidth": 0.8,
    "xtick.color": MUTED, "ytick.color": MUTED, "xtick.major.size": 0, "ytick.major.size": 0,
    "axes.spines.top": False, "axes.spines.right": False, "figure.facecolor": "none", "axes.facecolor": "none",
})
WIDTH = 5.4   # inches: about 430 px of viewBox, so the text stays readable on a phone


def grid(ax, axis="y"):
    ax.grid(True, axis=axis, color=LINE, linewidth=0.8)
    ax.set_axisbelow(True)


def to_svg(fig, title: str) -> str:
    buf = io.StringIO()
    fig.savefig(buf, format="svg", bbox_inches="tight", pad_inches=0.08, transparent=True)
    plt.close(fig)
    s = buf.getvalue()
    s = s[s.index("<svg"):]
    s = re.sub(r"<metadata>.*?</metadata>", "", s, flags=re.S)
    s = re.sub(r'\s(width|height)="[\d.]+pt"', "", s, count=2)          # scale with the page
    s = re.sub(r"font-family:[^;\"]+", "font-family: var(--font-sans)", s)
    for hexc, var in CSS.items():
        s = s.replace(hexc, var)
    s = s.replace("<svg ", f'<svg role="img" aria-label="{title}" class="sim-chart__svg" ', 1)
    return re.sub(r"\n\s*\n", "\n", s).strip()


def run_sim():
    sys.path.insert(0, str(SIM))
    from app import engine
    return engine, engine.run({}, {}), engine.params(), engine.checks()


def chart_sources(params) -> str:
    order = [("measured", "measured on CR30", ACCENT), ("calibrated", "fitted to CR30 logs", ACCENT),
             ("team_doc", "team document", MUTED), ("datasheet", "datasheet", MUTED),
             ("rule", "FSAE rulebook", MUTED), ("estimate", "estimate, needs data", FAINT)]
    counts = {k: sum(p["status"] == k for p in params) for k, _, _ in order}
    fig, ax = plt.subplots(figsize=(WIDTH, 2.6))
    y = np.arange(len(order))[::-1]
    for yi, (k, label, col) in zip(y, order):
        ax.barh(yi, counts[k], color=col, height=0.62, edgecolor=MUTED if col == FAINT else "none",
                linewidth=0.8, linestyle=(0, (3, 2)) if col == FAINT else "-")
        ax.text(counts[k] + 0.5, yi, str(counts[k]), va="center", color=INK, fontsize=12.5)
    ax.set_yticks(y, [label for _, label, _ in order])
    ax.set_xlim(0, max(counts.values()) * 1.15)
    ax.set_xticks([])
    ax.spines["bottom"].set_visible(False)
    ax.tick_params(axis="y", colors=INK)
    return to_svg(fig, f"Where the {len(params)} inputs come from")


LIMITS = [("corner", "cornering grip", C1), ("brake", "braking grip", C2), ("traction", "traction", C3),
          ("power", "power limit", C4)]


def chart_speed(r) -> str:
    lap = r["lap"]
    s = np.array(lap["s"]); v = np.array(lap["v"]); vi = np.array(lap["v_ideal"]); lim = np.array(lap["limit"])
    x = s / s[-1] * 100
    top = vi.max()
    fig, (strip, ax) = plt.subplots(2, 1, figsize=(WIDTH, 3.5), sharex=True,
                                    gridspec_kw={"height_ratios": [1, 9], "hspace": 0.08})
    cols = dict((k, c) for k, _, c in LIMITS)
    i = 0
    while i < len(lim):                                   # one rectangle per run of the same limit
        j = i
        while j + 1 < len(lim) and lim[j + 1] == lim[i]:
            j += 1
        if lim[i] in cols:
            strip.axvspan(x[i], x[min(j + 1, len(x) - 1)], color=cols[lim[i]], linewidth=0)
        i = j + 1
    strip.set_yticks([]); strip.set_xticks([])
    for side in ("left", "bottom"):
        strip.spines[side].set_visible(False)
    ax.plot(x, vi / top * 100, color=MUTED, linewidth=1.4, linestyle=(0, (4, 3)), label="physical limit")
    ax.plot(x, v / top * 100, color=ACCENT, linewidth=2, label="race driver")
    ax.set_ylim(0, 105); ax.set_xlim(0, 100)
    ax.set_xlabel("distance around the lap (%)")
    ax.set_ylabel("speed (% of top speed)")
    grid(ax)
    ax.legend(loc="lower right", frameon=False, labelcolor=INK, ncols=2, fontsize=11.5)
    return to_svg(fig, "Speed around one lap, normalised, with what limits the car at each point")


def chart_limit_share(r) -> str:
    share = r["limit_share"]
    fig, ax = plt.subplots(figsize=(WIDTH, 1.9))
    rows = [(label, share.get(k, 0), c) for k, label, c in LIMITS]
    y = np.arange(len(rows))[::-1]
    for yi, (label, val, c) in zip(y, rows):
        ax.barh(yi, val, color=c, height=0.62)
        ax.text(val + 1, yi, f"{val:.0f} %", va="center", color=INK, fontsize=12.5)
    ax.set_yticks(y, [r_[0] for r_ in rows]); ax.tick_params(axis="y", colors=INK)
    ax.set_xlim(0, 62); ax.set_xticks([]); ax.spines["bottom"].set_visible(False)
    return to_svg(fig, "Share of the lap spent at each limit")


def chart_energy(r) -> str:
    sinks = r["energy"]["sinks"]; total = sum(x["wh"] for x in sinks)
    names = {"aero drag": "aero drag", "friction brakes": "friction brakes", "rolling": "rolling resistance",
             "motor": "motor losses", "battery I2R": "battery heat (I²R)", "inverter": "inverter losses",
             "driveline": "chain and diff", "LV via DC-DC": "low-voltage system"}
    rows = sorted(((names[x["name"]], x["wh"] / total * 100) for x in sinks), key=lambda t: t[1])
    fig, ax = plt.subplots(figsize=(WIDTH, 3.1))
    y = np.arange(len(rows))
    for yi, (label, val) in zip(y, rows):
        col = ACCENT if label in ("friction brakes", "aero drag") else MUTED
        ax.barh(yi, val, color=col, height=0.62)
        ax.text(val + 0.8, yi, f"{val:.1f} %", va="center", color=INK, fontsize=12.5)
    ax.set_yticks(y, [t[0] for t in rows]); ax.tick_params(axis="y", colors=INK)
    ax.set_xlim(0, 54); ax.set_xticks([]); ax.spines["bottom"].set_visible(False)
    return to_svg(fig, "Where each lap's energy ends up, as a share of the energy taken from the cells")


def chart_validation(checks) -> str:
    rows = checks["replay"]
    lab = [x["log"].split(" · ")[-1].replace("LOG_", "log ") + ("*" if x["group"] == "held-out" else "") for x in rows]
    held = [x["group"] == "held-out" for x in rows]
    fig, (a, b) = plt.subplots(2, 1, figsize=(WIDTH, 4.6), sharex=True, gridspec_kw={"hspace": 0.35})
    xs = np.arange(len(rows))
    for ax, key, title in ((a, "v_err", "pack voltage error (%)"), (b, "energy_err", "energy error (%)")):
        vals = [x[key] for x in rows]
        ax.bar(xs, vals, color=[ACCENT if h else MUTED for h in held], width=0.62)
        for xi, val in zip(xs, vals):
            ax.text(xi, val + (0.15 if key == "v_err" else (1.5 if val >= 0 else -1.5)), f"{val:+.1f}" if key != "v_err" else f"{val:.1f}",
                    ha="center", va="bottom" if val >= 0 else "top", color=INK, fontsize=11.5)
        ax.set_title(title, loc="left", color=INK, fontsize=12.5)
        ax.axhline(0, color=MUTED, linewidth=0.8)
        grid(ax)
    a.set_ylim(0, 2.9)
    b.set_ylim(-32, 32)
    b.set_xticks(xs, lab, fontsize=11.5)
    return to_svg(fig, "Model error on each CR30 log, voltage and energy. Starred logs were never used for fitting")


def chart_convergence() -> str:
    # Lap time against step size, race driver at 27 kW (validation run, 2026-12-11). Only the differences are
    # shown: each step size compared with the finest one (0.125 m).
    ds = np.array([1.0, 0.5, 0.25]); lap = np.array([57.0988, 57.1676, 57.1882]); finest = 57.1932
    err = np.abs(lap - finest) * 1000                                     # ms
    fig, ax = plt.subplots(figsize=(WIDTH, 2.9))
    ref = err[0] * (ds / ds[0]) ** 2
    ax.loglog(ds, ref, color=MUTED, linewidth=1.2, linestyle=(0, (4, 3)), label="slope 2 (error ∝ Δs²)")
    ax.loglog(ds, err, "o-", color=ACCENT, linewidth=2, markersize=6, label="lap time change")
    for d, e in zip(ds, err):
        ax.annotate(f"{e:.0f} ms", (d, e), xytext=(-10, 8), textcoords="offset points", ha="right",
                    color=INK, fontsize=11.5)
    ax.set_xlabel("step size Δs (m)")
    ax.set_ylabel("change (ms)")
    ax.set_xticks(ds, ["1", "0.5", "0.25"])
    ax.set_yticks([3, 10, 30, 100], ["3", "10", "30", "100"])
    ax.minorticks_off()
    ax.set_xlim(0.2, 1.25); ax.set_ylim(2, 160)
    ax.legend(loc="lower right", frameon=False, labelcolor=INK, fontsize=11.5)
    grid(ax, "both")
    return to_svg(fig, "Lap time change against step size, compared with the finest step")


def main():
    engine, r, params, checks = run_sim()
    charts = {"sources": chart_sources(params), "speed": chart_speed(r), "limits": chart_limit_share(r),
              "energy": chart_energy(r), "validation": chart_validation(checks), "convergence": chart_convergence()}
    page = PAGE.read_text(encoding="utf-8")
    for name, svg in charts.items():
        (OUT / f"sim-chart-{name}.svg").write_text(svg, encoding="utf-8")
        pat = re.compile(rf"(<!-- chart:{name} -->).*?(<!-- /chart:{name} -->)", re.S)
        if pat.search(page):
            page = pat.sub(lambda m: f"{m.group(1)}\n{svg}\n{m.group(2)}", page)
            print("placed", name)
        else:
            print("wrote", name, "(no marker in the page yet)")
    PAGE.write_text(page, encoding="utf-8")


if __name__ == "__main__":
    main()
