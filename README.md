# levanvinh123.github.io

Personal engineering portfolio. Plain HTML, CSS and JavaScript: no framework, no build step.
Open `index.html` through a local server to preview:

```
python -m http.server 8123
```

## Layout

| Path | What it is |
|---|---|
| `index.html` | Home: photo hero with a "Right now" strip, three featured full-screen projects, more projects (cards), the team vehicle simulation, small builds (a slideshow of Built, CAD and Code slides with section buttons and arrows), background, about and interests |
| `projects/*.html` | One build log per project, all on the same skeleton (hero, facts column, numbered sections, pager) |
| `assets/css/site.css` | Colours, type, header, footer, buttons, lightbox: used by every page |
| `assets/css/home.css` | Home page only |
| `assets/css/project.css` | Project pages only |
| `assets/js/site.js` | Light/dark switch, hero slideshow, small-builds slideshow, tabs, phone menu, chapter index, video play/pause, lightbox. The site still works without it |
| `assets/img`, `assets/video` | Web versions of the photos and clips, made by `tools/build_media.py` |
| `tools/build_media.py` | Resizes photos to WebP (and strips GPS metadata), re-encodes clips, makes poster frames. Builds only missing files; `--all` rebuilds everything |
| `tools/site.py` | `new <slug> "Title"` scaffolds a project page and its card; `sync` copies the header, footer and lightbox from `index.html` into every project page and redoes the previous/next links |
| `tools/project_template.html` | The empty project page that `site.py new` starts from |
| `tools/sim_plots.py` | Redraws four results of the FSAE team's powertrain sim in the site's style (the sim itself is the team's and is not in this repo) |
| `assets/VinhLe-Resume.pdf` | The résumé; every "Résumé" link points to it. Replace the file to update it |
| `.github/workflows/static.yml` | Publishes the site to GitHub Pages on every push to `main` |

## Adding a project

1. Put the original photos in the Engineering portfolio folder, add them to `PHOTOS` in
   `tools/build_media.py` (clips to `VIDEOS`) and run `python tools/build_media.py`.
2. Run `python tools/site.py new brake-pedal "Brake pedal assembly"`. It makes
   `projects/brake-pedal.html` from the template, adds a card under "More projects" and fixes
   every page's previous/next links. Fill in each `TODO`.
3. For a main project, move it up: add a full-screen `.chapter` on `index.html` (plus a line in
   the `.rail` list) and run `python tools/site.py sync` again, since the previous/next order
   follows the order of links on the home page. Update the "Right now" strip if it is current work.

## Adding a small build

Small builds is one slideshow (`.reel` on `index.html`). Each `.frame` there is one project:
`data-group="built"`, `"cad"` or `"code"`, a `data-title`, a `.frame__title`, and its photos or
clips as `<figure class="pic" data-w="…" data-h="…">` (the picture's real width and height).
site.js shows every picture whole, in its own shape, side by side (stacked on phones), and gives
a project a second slide when its pictures don't fit on one. Copy a frame next to the others in
its group; the buttons, progress bars, order (Built, CAD, Code) and looping follow by themselves.
A code slide is a `.frame--code` holding one `.code-item`.

After changing any CSS or JS, run `python tools/site.py sync`: it stamps the links with a version
so visitors get the new file at once instead of a cached copy.

## Editing the header or footer

Edit them in `index.html` only, then run `python tools/site.py sync`.
Colours come from the variables at the top of `site.css`: light values in `:root`, dark ones in
`:root[data-theme="dark"]`, so new styles should use the variables, not fixed colours.

## Writing rules used here

- Only claims that are true today: "designed" is not "tested", "being added" is not "done".
- Numbers over adjectives: Wh, A, kN, iterations, metres.
- Every photo has alt text that says what is in it.
