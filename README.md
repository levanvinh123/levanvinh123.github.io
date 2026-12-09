# levanvinh123.github.io

Personal engineering portfolio. Plain HTML, CSS and JavaScript: no framework, no build step.
Open `index.html` through a local server to preview:

```
python -m http.server 8123
```

## Layout

| Path | What it is |
|---|---|
| `index.html` | Home: photo hero with a "Right now" strip, three featured full-screen projects, more projects (cards), the team vehicle simulation, small builds (CAD / Built / Code tabs, with real code excerpts), background, about and interests |
| `projects/*.html` | One build log per project, all on the same skeleton (hero, facts column, numbered sections, pager) |
| `assets/css/site.css` | Colours, type, header, footer, buttons, lightbox: used by every page |
| `assets/css/home.css` | Home page only |
| `assets/css/project.css` | Project pages only |
| `assets/js/site.js` | Light/dark switch, word hover highlight, hero slideshow, tabs, phone menu, chapter index, video play/pause, lightbox. The site still works without it |
| `assets/img`, `assets/video` | Web versions of the photos and clips, made by `tools/build_media.py` |
| `tools/build_media.py` | Resizes photos to WebP (and strips GPS metadata), re-encodes clips, makes poster frames. Builds only missing files; `--all` rebuilds everything |
| `tools/sim_plots.py` | Redraws four results of the FSAE team's powertrain sim in the site's style (the sim itself is the team's and is not in this repo) |
| `assets/VinhLe-Resume.pdf` | The résumé; every "Résumé" link points to it. Replace the file to update it |
| `.github/workflows/static.yml` | Publishes the site to GitHub Pages on every push to `main` |

## Adding a project

1. Put the original photos in the Engineering portfolio folder, add them to `PHOTOS` in
   `tools/build_media.py` and run `python tools/build_media.py`.
2. Copy the closest page in `projects/`, change the text, facts and images.
3. On `index.html`, add it as a `.card` under "More projects", or as a full-screen `.chapter`
   (plus a line in the `.rail` list) if it is one of the main projects. Update the "Right now"
   strip in the hero if it is current work.
4. Fix the previous/next links at the bottom of the neighbouring project pages.

The header and footer are repeated in every page; change all six when you edit them.
Colours come from the variables at the top of `site.css`: light values in `:root`, dark ones in
`:root[data-theme="dark"]`, so new styles should use the variables, not fixed colours.

## Writing rules used here

- Only claims that are true today: "designed" is not "tested", "being added" is not "done".
- Numbers over adjectives: Wh, A, kN, iterations, metres.
- Every photo has alt text that says what is in it.
