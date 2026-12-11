# Portfolio Audit & Improvement Notes

- **Baseline commit before layout fixes:** `e21cfbf` (tagged locally as `pre-layout-fixes`)
- **Backup branch:** `backup/nov-2026-redesign` (`ea500d5`)
- **Revert command:** `git reset --hard pre-layout-fixes` (or inspect diff with `git diff pre-layout-fixes`)
- **Sync reminder:** After editing `index.html`, CSS, JS, or `tools/project_template.html`, always run:
  ```bash
  python tools/site.py sync
  ```

---

## 1. Layout, CSS, JS & Tooling Fixes Applied (This Pass)

These changes only touched styling, behavior, markup infrastructure, and script bugs—**no project prose, photos, or videos were altered**.

- **Fixed tilted mobile `Menu` / `Close` button (`assets/css/site.css`):**
  - `.icon-button:hover` previously rotated every `.icon-button` `-12deg`, which skewed the rectangular `.nav-toggle` pill when tapped/hovered on mobile. Moved `transform: rotate(-12deg)` exclusively to `.theme-toggle:hover`.
- **Fixed hero header contrast & `.is-scrolled` boundary (`assets/css/site.css`, `assets/css/home.css`, `assets/js/site.js`):**
  - Strengthened the top gradient scrim on `.hero::before` (`rgb(10 10 12 / 0.62)` at the top edge) and increased contrast on hero nav links + icon buttons so links remain legible over bright backgrounds (`shop-welding-1600.webp`).
  - Changed `initHeader()` in `site.js` to check `hero.getBoundingClientRect().bottom <= header.offsetHeight + 2` instead of `hero.offsetHeight - header.offsetHeight`, preventing the sticky header from switching to light-mode dark text/button colors while 64 px of the dark hero was still behind it. Increased scrolled header background opacity to `94%`.
- **Removed jittery prose hover shift (`assets/css/site.css`):**
  - Removed the global `:hover { transform: translateX(4px); text-shadow: ... }` rule on every `<p>` and `<li>` inside `<main>`, which made static body text shift sideways under the cursor while reading. Hover feedback remains on interactive cards, buttons, links, flow steps, and interest pills.
- **Fixed `Side projects` filmstrip UX & code panel sizing (`assets/css/home.css`, `assets/js/site.js`):**
  - Updated `initReel()` so drifting pauses smoothly on mouse hover or keyboard focus over *any* frame in `.reel__stage` (not only `.strip__set--code`), letting visitors inspect photos, CAD renders, and clips without chasing them.
  - Set `.pic figcaption` to `opacity: 0.85` at rest (brightening to `1` on hover) so build labels are visible without hovering every frame.
  - Fixed `.strip__set--code` height/overflow on desktop and mobile (`640px` breakpoint) so code panels fit cleanly without vertical squashing or clipped headings.
- **Improved project figure alignment & mobile pager (`assets/css/project.css`, `assets/css/home.css`):**
  - Balanced `.cad-frame__views` on narrow phones (`<= 560px`) by stacking vertically instead of squeezing the fuse board into a narrow strip.
  - Updated `.figure--pair` to `align-items: center` with `max-height: 480px; object-fit: contain` so portrait + landscape pairs don't create huge empty gaps while staying 100% uncropped.
  - Updated `.figure--trio` (`projects/lv-battery.html`) to place the two portrait PCB views side-by-side above a full-width landscape schematic (`grid-column: 1 / -1`) with consistent light/dark framing.
  - Balanced `.sim-flow` on tablet/mobile (`<= 900px`) by spanning the 5th item full-width (`grid-column: 1 / -1`) instead of leaving an orphan half-width card.
  - Stacked `.pager` cleanly below `600px`.
- **Cleaned up DOM & accessibility (`index.html`, `tools/project_template.html`, `projects/*.html`, `assets/js/site.js`):**
  - Removed empty `src=""` from `<dialog class="lightbox"><img>` in HTML and cleared `src` on dialog close; added focus restoration on lightbox close and Escape-close on mobile menu; kept `<meta name="theme-color">` synced with the light/dark toggle.
- **Fixed UTF-8 mojibake in plot script (`tools/sim_plots.py`):**
  - Fixed line 70 `"Torque (NÂ·m)"` → `"Torque (N·m)"` (note: `assets/img/sim-motor-1600.webp` still needs regeneration—see Section 2).

---

## 2. Content, Image & Video Issues Still Needing Owner Updates

> **Note for future AI agents or Vinh:** These require replacing source assets, re-exporting CAD/Altium/plots, or clarifying factual engineering details. Do not fabricate numbers or photos—verify against real work first.

### A. Images & Media Defects (High Priority)
1. **Replace `assets/img/drone-v2-1600.webp` (Critical for professionalism):**
   - Currently used in: Home Hero Slide #2 (`index.html`), `og:image` link preview (`index.html` and `projects/drone.html`), and `projects/drone.html` Section 04.
   - **Defect:** Top-left corner shows a liquor bottle (*"LICOR DE AGAVE · CANTO ALEGRE"*), food/appliance packaging, and a skull-patterned tablecloth. Reshoot on a clean workbench or neutral surface and re-run `tools/build_media.py`.
2. **Regenerate `assets/img/sim-motor-1600.webp` & `sim-motor-800.webp`:**
   - The baked-in WebP still displays `Torque (NÂ·m)` on the y-axis. `tools/sim_plots.py` has been fixed; re-run `python tools/sim_plots.py` (when `C:/Vinh/CODING/PYTHON/Powertrain_Sim/simulation` is available) and rebuild `sim-motor` via `python tools/build_media.py --all` (or target that image).
3. **Re-export `assets/img/lab-assembly-drawing-1600.webp` (`projects/cone-calorimeter.html`):**
   - The top ~20% of the `FULL SYSTEM ASSEMBLY` title text is cropped off at the top edge of the export.
4. **Clean up Altium exports (`assets/img/lv-fuse-board-1600.webp`, `assets/img/lv-fuse-schematic-800.webp`):**
   - `lv-fuse-board-1600.webp`: Export cleanly without the orange selection dot over `B9+` or the green/red `X–Y` origin axes in the bottom-left corner; ideally export with a transparent or matching neutral background so it doesn't look like a harsh white sticker in dark mode.
   - `lv-fuse-schematic-800.webp`: Resolve Altium red ERC no-connect `×` markers on pins (`B1+`–`B9+`, `B4-`–`B6-`, `Pos_Balance_Wire`, `POS_TERMINAL`) and eliminate the duplicate net label `Pos_Balance_Wire` (currently appears on two separate nets). Also clarify how `B4-..B6-` relate to `B1+..B3+` and `B7+..B9+` in the 3S3P topology.
5. **Replace `assets/img/cone-labview-800.webp` (`projects/cone-calorimeter.html`):**
   - Currently a skewed phone photo of a laptop monitor where all five `DAQmx Physical Channel` fields are blank (`I/O`), and it does not show the combined gas-analyzer readings mentioned in Section 03. Replace with a direct screenshot of the configured/running LabVIEW VI.
   - Minor: `assets/img/cone-daq-800.webp` shows camo Crocs in the bottom-right corner; a tighter crop removes the distraction.

### B. Factual & Narrative Loopholes in Project Copy
1. **`projects/lv-battery.html` — Sizing numbers & cell switch:**
   - Section 02 states the car draws `15–20 A continuous and ~35 A peak` at ~11 V, then says PDR used `100 W for 30 minutes (~9.3 A)`. State explicitly that 100 W was an initial PDR estimate before measuring actual radiator fan/LV loads—otherwise the current math contradicts itself.
   - Section 03 compares Design 1 to Design 4 (`−42% volume`, `90×82×71.5 mm`, 18650 cells), then switches `Current design` to Samsung 50S **21700** cells (`~162 Wh`) without giving the updated dimensions/weight of the 21700 pack.
   - Section 05 mentions the enclosure mounts with a quick-release snap-fit (`snap-fit.html`), but the main CAD render (`lv-battery-v8-1600.webp`) has no lid and doesn't visibly explain where the snap-fit latches engage on the bottom mount. Add a section/exploded view showing the lid + latch interface.
2. **`projects/drone.html` — PLA structural justification:**
   - Section 04 states the 10-inch V2 frame is printed in **PLA**. Experienced aerospace/robotics reviewers know PLA creeps under motor/bolt load and softens near ~55–60 °C. Clarify whether PLA is a fast stiffness/fit prototype before moving to PETG/CF-Nylon/carbon, or explain the safety margin.
3. **`projects/test-plates.html` — Machining wording:**
   - Section 02 says *"cut on a horizontal bandsaw, then drilled and tapped on the lathe."* Verify whether flat ½-inch rectangular plates were actually drilled/tapped on a **mill** or drill press rather than a lathe.
4. **`projects/snap-fit.html` — Status mismatch:**
   - `.facts` says `Status: Done`, while the final paragraph says luggage-scale force measurements are still next. Update Status to `Prototyped; force testing next` (matches `README.md` accuracy rules).
5. **`index.html` — Featured vs. Side Projects duplication:**
   - The `Side projects` subtitle says *"None of them needs a page of its own,"* yet the first `Built` slide (`Drone`) and first `CAD` slide (`LV battery pack`) repeat projects that already have Featured Chapters and full project pages. Remove those two duplicates from `.reel` so original side builds (`IR fan remote`, `Hand generator`, `Bluetooth car`, `Speakers`, `Dispenser`, `Workbench`) lead immediately.
6. **`index.html` (`#simulation`) — Tie visuals to your contribution:**
   - Copy notes you debugged, modularized, and added **rear-wing DRS cases**, while all four plots show generic baseline lap/motor/energy data. Adding a 1-sentence result from your DRS comparison (or a small code/module link) ties your work directly to the plots.
7. **`assets/VinhLe-Resume.pdf`:**
   - Periodically cross-check that project dates, metrics (`162 Wh`, `18 kN`, `6 iterations`), and lab/FSAE roles on the PDF match the site verbatim.

---

## 3. Structural & Benchmark Upgrades (Updated per Vinh's Decisions)

1. **Replace the continuous filmstrip (`#builds`) with a unified Filterable Grid (Keep Built + CAD linked by project):**
   - *Decision:* Do **not** split `Built` and `CAD` into separate silos, and do **not** promote current `Code` utilities into their own standalone showcase section (will be revisited once stronger software/simulation work is ready).
   - *Design direction:* Group by project in a clean grid (`All` / `Hardware & CAD` / `Code`). For projects with both hardware and CAD (e.g., `Drone`, `LV battery` if kept, or future builds), keep the build and its CAD paired on the same card/tile (toggle or thumbnail strip), and show concept-only CAD (`Speakers`, `Dispenser`) cleanly alongside builds rather than in an isolated "CAD-only" gallery.
2. **Interactive 3D CAD viewer (`<model-viewer>` / `.glb`) — Optional later upgrade:**
   - Not pre-rendered; uses WebGL `.glb` exported via SolidWorks → `.wrl`/`.obj` → Blender → simplified `.glb` (~1–3 MB). Best reserved for 1 finalized flagship assembly rather than early-stage concepts.
3. **Mobile Menu Contact Links (`DONE`):**
   - Added email, LinkedIn, and GitHub at the bottom of the mobile `#nav` menu drawer (`<= 800px`), hidden on desktop so the top bar stays uncluttered.
4. **Rejected / Deferred:**
   - *Rejected:* Breaking `Code` tools into a separate top-level section (current utility code isn't the showcase yet).
   - *Rejected:* Adding formal `Outcome` / Requirements-vs-Measured spec tables to `.facts` (too rigid for the narrative tone).
5. **Visual Status Differentiation (Optional):**
   - Distinguish completed/tested projects from active/in-progress work with distinct status dot colors (e.g., green vs. orange).
