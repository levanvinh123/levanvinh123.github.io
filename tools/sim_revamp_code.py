"""Code excerpts for projects/vehicle-simulation.html, highlighted and placed between <!-- code:<name> --> markers.

The excerpts are shortened from the private sim (simulation_revamp): parameter lookups are renamed and CR30's
own values are left out. Lines stay under about 60 characters, so the code wraps cleanly on a phone instead of
scrolling sideways. Run from the site folder:
    python tools/sim_revamp_code.py
"""

import html
import re
from pathlib import Path

PAGE = Path(__file__).resolve().parent.parent / "projects" / "vehicle-simulation.html"

CODE = {
    "yaml": ("config/cr30.yaml", "YAML", """\
# One entry per input: value, unit, where
# it came from, and how sure I am (status).
limits:
  power_accumulator:
    value: 80
    unit: kW
    status: rule
    source: "FSAE EV rules, pack power"
    old: "fitted to lap time, at the wheel"
tyre:
  mu_lat:
    # hidden here (team data)
    value: ...
    range: [..., ...]
    # no tyre test data yet
    status: estimate
    source: "field skidpad: 1.4 to 1.6 g"
"""),
    "solver": ("lapsim/solver.py", "Python", """\
def heun(v, rate, k0, k1, v_cap):
    \"\"\"Speed at the next node, from the
    average of the start and predicted-end
    rates of d(v^2)/ds (second order).\"\"\"
    a0 = rate(v, k0)
    v2 = max(v*v + 2*a0*ds, 0)
    v_pred = min(sqrt(v2), v_cap)
    a1 = rate(v_pred, k1)
    return sqrt(max(v*v + (a0+a1)*ds, 0))

# forward: as hard as motor or tyres allow
for i in range(n - 1):
    v = heun(vf[i], accel, k[i], k[i+1],
             cap[i+1])
    vf[i+1] = min(v, cap[i+1])

# backward: brake as hard as tyres allow
for i in range(n - 2, -1, -1):
    v = heun(vb[i+1], decel, k[i+1], k[i],
             cap[i])
    vb[i] = min(v, cap[i])

# the car does the slower of the two
v = np.minimum(vf, vb)
"""),
    "battery": ("lapsim/battery.py", "Python", """\
def step(car, state, p_drive, dt, lv):
    \"\"\"Advance the pack by dt seconds while
    the inverter draws p_drive watts.\"\"\"
    p = p_drive + lv_power(car, lv)
    # voltage at rest, then the current
    # that gives p: P = (V_oc - I R) I
    v_oc = ocv(car, state.soc)
    i = current_for_power(v_oc, R, p)
    v_term = v_oc - i * R
    soc = state.soc - i*dt / 3600 / Q
    heat = i*i*R - hA*(state.temp - t_air)
    temp = state.temp + heat * dt / C
    if v_term / n_cells < cell_v_min:
        raise PackLimit("cell voltage")
    if temp > temp_max:
        raise PackLimit("pack too hot")
    return PackState(soc, temp, v_term, i)
"""),
    "search": ("lapsim/events.py", "Python", """\
# keep 10 % charge at the end
budget = pack_wh * (1 - RESERVE)

# 1. quick estimate by bisection:
#    one lap's energy x 22 laps
lo, hi = 5e3, 80e3
while hi - lo > 2e3:
    mid = round((lo + hi) / 2e3) * 1e3
    fits = laps * lap_wh(mid) <= budget
    lo, hi = (mid, hi) if fits else (lo, mid)

# 2. full races with the battery model:
#    jump by the leftover charge, then
#    step 1 kW until the next step fails
cap, race = full_race_search(lo)
"""),
    "engine": ("app/engine.py", "Python", """\
def run(changes=None, scenario=None):
    \"\"\"One run for the website. Changes
    make a new Car in memory, so the saved
    parameter file is never edited.\"\"\"
    car = base_car()
    if changes:
        car = car.with_overrides(**changes)
    grip = scenario["grip_use"]
    driven = race_driver(car, grip)
    cap, race = race_power_cap(driven, course())
    ideal = solve_lap(car, course(), 80e3)
    return page_data(race, ideal)
"""),
    "tree": ("simulation_revamp/", "folders", """\
1 Open the CR30 sim website.bat
app/          website: server, page
lapsim/       the model
  car.py        inputs + sources
  track.py      curvature every 0.5 m
  vehicle.py    tyres and aero
  powertrain.py motor, inverter, chain
  solver.py     three-pass lap solver
  battery.py    voltage, charge, heat
  events.py     races, efficiency score
  scoring.py    points from the rules
config/       cr30.yaml, explanations
validation/   checks against the logs
studies/      sweeps, points search
tests/        74 automated tests
docs/         decision log, audit, plan
private/      team files (never in git)
"""),
}

PY_KW = r"\b(def|return|for|in|if|else|while|raise|import|from|and|or|not|None|True|False)\b"


def highlight(code: str, lang: str) -> str:
    out, in_doc = [], False
    for line in code.rstrip("\n").split("\n"):
        if lang == "Python" and (in_doc or '"""' in line):       # docstrings: the whole line is a string
            in_doc = in_doc != (line.count('"""') % 2 == 1)
            indent = len(line) - len(line.lstrip())
            out.append(line[:indent] + f'<span class="s">{html.escape(line[indent:])}</span>')
            continue
        if lang == "folders":
            m = re.match(r"(\s*)(\S+)(\s+)(.*)$", line) if line.endswith((".bat",)) is False else None
            out.append(f'{m[1]}<span class="f">{html.escape(m[2])}</span>{m[3]}<span class="c">{html.escape(m[4])}</span>'
                       if m else html.escape(line))
            continue
        code_part, _, comment = line.partition("#")
        if lang == "Python" and code_part.count('"') % 2:           # a # inside a string: no comment here
            code_part, comment = line, ""
        h = html.escape(code_part)
        h = re.sub(r"(&quot;.*?&quot;|&quot;&quot;&quot;.*)", r'<span class="s">\1</span>', h)
        if lang == "Python":
            h = re.sub(r"(?<![\w.])(\d+(?:\.\d+)?(?:e\d+)?)\b", r'<span class="n">\1</span>', h)
            h = re.sub(PY_KW, r'<span class="k">\1</span>', h)
            h = re.sub(r'(<span class="k">def</span> )(\w+)', r'\1<span class="f">\2</span>', h)
        else:
            h = re.sub(r"^(\s*)([\w_]+):", r'\1<span class="k">\2</span>:', h)
            h = re.sub(r":\s(\d+)\b", r': <span class="n">\1</span>', h)
        if comment or line.rstrip().endswith("#"):
            h += f'<span class="c">#{html.escape(comment)}</span>'
        out.append(h)
    text = "\n".join(out)
    return re.sub(r'(<span class="s">&quot;&quot;&quot;)', r'\1', text)


def block(name: str) -> str:
    path, lang, code = CODE[name]
    return (f'<figure class="codewin" aria-label="Code excerpt from {path}">'
            f'<div class="codewin__bar"><span class="mono">{path}</span><span class="mono">{lang}</span></div>'
            f'<pre class="codewin__code"><code>{highlight(code, lang)}</code></pre></figure>')


def main():
    page = PAGE.read_text(encoding="utf-8")
    for name in CODE:
        pat = re.compile(rf"(<!-- code:{name} -->).*?(<!-- /code:{name} -->)", re.S)
        if not pat.search(page):
            print("no marker for", name)
            continue
        page = pat.sub(lambda m: f"{m.group(1)}\n{block(name)}\n{m.group(2)}", page)
        print("placed", name)
    PAGE.write_text(page, encoding="utf-8")


if __name__ == "__main__":
    main()
