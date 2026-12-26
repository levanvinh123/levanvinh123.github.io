# levanvinh123.github.io

Personal engineering portfolio. Plain HTML, CSS and JavaScript: no framework, no build step.
Open `index.html` through a local server to preview:

```
python -m http.server 8123
```

## Layout

| Path | What it is |
|---|---|
| `index.html` | Home: photo hero, the main projects, "More Builds & Studies", background, About and Contact |
| `brief.html` | The short version of the same projects |
| `projects.json` | Each project's title, short name, tools and order. The one place to change a name |
| `projects/*.html` | One build log per project, all on the same skeleton (concise overview, full notes, facts column and pager) |
| `assets/css/site.css` | Colours, type, header, footer, buttons, lightbox: used by every page |
| `assets/css/home.css` | Home page only |
| `assets/css/brief.css` | Project sections and cards on Home and Brief |
| `assets/css/project.css` | Project pages only, including the print layout |
| `assets/js/site.js` | Light/dark switch, sidebar and contents list, reading progress, Save as PDF, phone section list, skill pop-ups, video play/pause, lightbox. The site still reads fine without it |
| `assets/img`, `assets/video` | Web versions of the photos and clips, made by `tools/build_media.py` |
| `tools/build_media.py` | Resizes photos to WebP (and strips GPS metadata), re-encodes clips, makes poster frames. Builds only missing files; `--all` rebuilds everything |
| `tools/site.py` | `new <slug> "Title"` starts a project page and its card; `sync` fills in the names from `projects.json`, copies the header, footer and lightbox from `index.html` and redoes the previous/next links |
| `tools/project_template.html` | The empty project page that `site.py new` starts from |
| `tools/sim_plots.py` | Redraws four results of the FSAE team's powertrain sim in the site's style (the sim itself is the team's and is not in this repo) |
| `assets/VinhLe-Resume.pdf` | The résumé; every "Résumé" link points to it. Replace the file to update it |
| `.github/workflows/static.yml` | Publishes the site to GitHub Pages on every push to `main` |

## Changing a project's name, tools or order

Edit `projects.json`, then run `python tools/site.py sync`. It fills in:

- the headings, tool rows and side index on `index.html` and `brief.html`
- the heading and browser-tab title of each project page
- the previous/next links and the skill pop-ups

These stay by hand: paragraphs, captions, photos, the facts list on a project page, and moving a
section up or down on the homepage. Sync prints a warning when the homepage order and
`projects.json` no longer match. Visitors never download `projects.json`.

A new tool also needs its icon in `assets/icons` and a line in `TOOL_ICONS` in `tools/site.py`.

## Adding a project

1. Put the original photos in the Engineering portfolio folder, add them to `PHOTOS` in
   `tools/build_media.py` (clips to `VIDEOS`) and run `python tools/build_media.py`.
2. Run `python tools/site.py new brake-pedal "Brake pedal assembly"`. It makes
   `projects/brake-pedal.html` from the template, adds its line to `projects.json` and its card to
   "More Builds & Studies", and fixes every page's previous/next links. Fill in each `TODO`.
3. For a main project, give it its own `<article class="sq-project" id="...">` on `index.html` and
   `brief.html`, then add `short`, `tools`, `home_section` and `brief_section` to its line in
   `projects.json` (copy another main project) and run `python tools/site.py sync`.

## Project reading order

Start each project with a short introduction and `.project-overview`: your contribution and the
result or current status. The `.project-hero__notes` link jumps to `#project-notes`, where the
full narrative stays visible as the reader scrolls. No click is required to reveal the notes. On phones, the facts/sidebar starts closed unless the
visitor has already saved a preference. The sidebar button keeps those details available.

Use `.project-hero--plain` for every project introduction. Keep photos, videos and screenshots
with their explanation in the notes, away from the header text. End with the result, takeaways
or remaining work that fits that project, without promising another version by default.

## After changing CSS or JS

Run `python tools/site.py sync`: it stamps the links with a version
so visitors get the new file at once instead of a cached copy.

## Editing the header or footer

Edit them in `index.html` only, then run `python tools/site.py sync`.
Colours come from the variables at the top of `site.css`: light values in `:root`, dark ones in
`:root[data-theme="dark"]`, so new styles should use the variables, not fixed colours.

## Writing rules used here

- Only claims that are true today: "designed" is not "tested", "being added" is not "done".
- Numbers over adjectives: Wh, A, kN, iterations, metres.
- Every photo has alt text that says what is in it.

Team logo: the current profile mark from [Formula SAE at Iowa State](https://www.instagram.com/iowastateformulasae/), used beside the affiliated projects.


## Snap-fit study media

`python tools/build_snapfit_media.py` builds the eight test demonstrations and the two
separate side views from the archived originals. Test 5's two main parts are joined in order.
Use `--all` to rebuild them. These 720p clips use `preload="none"`; study posters are assigned
near the viewport. The most central sufficiently visible clip plays with sound, one at a time. If browser policy
blocks audible autoplay, it falls back to muted playback with the native mute/unmute control,
and off-screen clips pause. Manual pauses are respected until the clip leaves the viewport.
Reduced-motion or data-saving preferences keep playback manual, with native controls available.
No MP4 is requested on the initial hero view.

The public geometry CSV contains nominal CAD/mesh dimensions, not measured print dimensions or
force results. The full per-test notes and original CAD backup are kept in the local project and
media archives rather than published with the website.

## Drone evidence

`python tools/build_drone_evidence.py` rebuilds the selected Vid 3 frames and the eight-second
controller-orientation clip from the untouched originals. The detailed drone page uses native
controls and viewport playback for that clip and the flight footage. New stills are capped at
1280 pixels and exported as WebP.
