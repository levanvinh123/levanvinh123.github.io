"""Redraw four outputs of the Iowa State FSAE team's powertrain sim in the site's dark style.

The sim and its data belong to the team; this only re-plots its saved results.
Run from the site folder:
    python tools/sim_plots.py
Writes PNGs into the photo folder ("Sim plots"); build_media.py turns them into WebP.
"""

import sys, os, argparse, numpy as np, pandas as pd
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import LineCollection
from matplotlib.colors import LinearSegmentedColormap
import matplotlib.tri as mtri

sim = "C:/Vinh/CODING/PYTHON/Powertrain_Sim/simulation"
parser = argparse.ArgumentParser()
parser.add_argument("--theme", choices=["dark", "light"], default="dark")
parser.add_argument("--out", default="C:/Vinh/2. Documents/UNI doc/Engineering portfolio/Sim plots")
args = parser.parse_args()
out = args.out
os.makedirs(out, exist_ok=True)
BG, PANEL, INK, MUTED, GRID, ORANGE = (
    "#101113",
    "#101113",
    "#f2f0eb",
    "#8f9295",
    "#26282c",
    "#f26a22",
)
if args.theme == "light":
    BG, PANEL, INK, MUTED, GRID, ORANGE = (
        "#f4f6f9",
        "#f4f6f9",
        "#18212c",
        "#566273",
        "#dce2e9",
        "#c84b0b",
    )
heat = LinearSegmentedColormap.from_list(
    "heat", ["#1d2a44", "#2f6f8f", "#e9c46a", "#f26a22", "#ff3d2e"]
)
plt.rcParams.update(
    {
        "font.family": "DejaVu Sans",
        "text.color": INK,
        "axes.labelcolor": MUTED,
        "xtick.color": MUTED,
        "ytick.color": MUTED,
        "axes.edgecolor": GRID,
        "font.size": 13,
        "axes.facecolor": PANEL,
        "figure.facecolor": BG,
        "savefig.facecolor": BG,
    }
)


def style(ax, grid=True):
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    if grid:
        ax.grid(color=GRID, lw=0.8)
    ax.tick_params(length=0, pad=6)


d = pd.read_csv(os.path.join(sim, "performance_comparison.csv"))
dt = np.gradient(d.time.values)
dist = np.cumsum(d.v.values * dt)
wp = pd.read_csv(os.path.join(sim, "tracks", "endurance.csv")).values
lap_len = np.sum(np.hypot(*np.diff(np.vstack([wp, wp[:1]]), axis=0).T))
lap = (dist // lap_len).astype(int)
L = d[lap == 2]
print("lap length m", round(lap_len), "lap 2 time s", round(L.time.iloc[-1] - L.time.iloc[0], 1))

# 1. lap path coloured by speed
fig, ax = plt.subplots(figsize=(16, 4.2), dpi=110)
pts = np.c_[L.x, L.y].reshape(-1, 1, 2)
segs = np.concatenate([pts[:-1], pts[1:]], axis=1)
v = L.v.values * 3.6
for lw, a in ((14, 0.08), (8, 0.15)):
    glow = LineCollection(segs, cmap=heat, linewidths=lw, alpha=a, capstyle="round")
    glow.set_array(v)
    ax.add_collection(glow)
lc = LineCollection(segs, cmap=heat, linewidths=3.2, capstyle="round")
lc.set_array(v)
ax.add_collection(lc)
ax.set_aspect("equal")
ax.autoscale()
ax.margins(0.03, 0.25)
ax.axis("off")
cb = fig.colorbar(lc, ax=ax, orientation="horizontal", fraction=0.05, pad=0.04, aspect=60)
cb.outline.set_visible(False)
cb.ax.tick_params(colors=MUTED, length=0)
cb.set_label("Speed (km/h)", color=MUTED)
fig.savefig(os.path.join(out, "sim-track.png"), bbox_inches="tight", pad_inches=0.25)
plt.close(fig)

# 2. driver: target vs actual speed over the lap
t = L.time.values - L.time.values[0]
fig, ax = plt.subplots(figsize=(10, 5.6), dpi=120)
ax.plot(
    t, L.v_target * 3.6, color=MUTED, lw=1.4, ls=(0, (4, 3)), label="Target (from track curvature)"
)
ax.plot(t, L.v * 3.6, color=ORANGE, lw=6, alpha=0.15)
ax.plot(t, L.v * 3.6, color=ORANGE, lw=2.4, label="Simulated car")
ax.set_xlabel("Time into lap (s)")
ax.set_ylabel("Speed (km/h)")
style(ax)
ax.legend(frameon=False, loc="upper left", labelcolor=INK)
fig.savefig(os.path.join(out, "sim-driver.png"), bbox_inches="tight", pad_inches=0.3)
plt.close(fig)

# 3. motor efficiency map
e = pd.read_csv(os.path.join(sim, "emrax208_efficiency.csv"), header=None).values
rpm, tq, eff = e[:, 0], e[:, 1], e[:, 2] * 100
tri = mtri.Triangulation(rpm, tq)
fig, ax = plt.subplots(figsize=(10, 6.2), dpi=120)
cf = ax.tricontourf(tri, eff, levels=np.linspace(86, 96.5, 22), cmap=heat, extend="both")
w = np.linspace(500, 7500, 200)
ax.plot(w, 80000 / (w * 2 * np.pi / 60), color=INK, lw=1.6, ls=(0, (5, 4)))
ax.text(
    6120, 106, "80 kW limit".replace(" l", chr(10) + "l"), color=INK, fontsize=12, linespacing=1.1
)
ax.set_xlim(0, 7500)
ax.set_ylim(0, 160)
ax.set_xlabel("Motor speed (rpm)")
ax.set_ylabel("Torque (N·m)")
style(ax, grid=False)
cb = fig.colorbar(cf, ax=ax, pad=0.02)
cb.outline.set_visible(False)
cb.ax.tick_params(colors=MUTED, length=0)
cb.set_label("Efficiency (%)", color=MUTED)
cb.set_ticks([86, 88, 90, 92, 94, 96])
fig.savefig(os.path.join(out, "sim-motor.png"), bbox_inches="tight", pad_inches=0.3)
plt.close(fig)

# 4. where the energy goes (values from the team's session breakdown)
parts = [
    ("Aero drag", 43.2),
    ("Kinetic energy", 25.1),
    ("Heat losses", 18.8),
    ("Low-voltage (GLV) system", 6.6),
    ("Rolling resistance", 6.3),
]
fig, ax = plt.subplots(figsize=(10, 5.2), dpi=120)
cols = [ORANGE, "#e9c46a", "#ff3d2e", "#2f6f8f", "#5b6b8a"]
for i, ((name, val), c) in enumerate(zip(parts, cols)):
    ax.barh(i, val, color=c, height=0.58)
    ax.text(val + 0.8, i, f"{val:.0f}%", va="center", color=INK, fontsize=14, fontweight="bold")
ax.set_yticks(range(len(parts)), [p[0] for p in parts])
ax.invert_yaxis()
ax.tick_params(axis="y", colors=INK, labelsize=14)
ax.set_xlim(0, 50)
ax.set_xticks([])
style(ax, grid=False)
ax.spines["bottom"].set_visible(False)
ax.spines["left"].set_visible(False)
fig.savefig(os.path.join(out, "sim-energy.png"), bbox_inches="tight", pad_inches=0.3)
plt.close(fig)
print("ok")
