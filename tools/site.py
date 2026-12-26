"""Small helpers that keep the site's repeated parts in step, so adding a project is quick.

    python tools/site.py new <slug> "<Title>"   make projects/<slug>.html from the template,
                                                add its card to "More Builds & Studies", then sync
    python tools/site.py sync                   copy the header, footer and lightbox from
                                                index.html into every project page, and redo
                                                every page's previous/next links, and stamp
                                                the CSS and JS links with a version

index.html is the single source of truth:
- the header, footer and lightbox are written once there;
- the order in which index.html links to projects/<slug>.html (featured chapters first,
  then cards) is the order of the previous/next links, wrapping around at the ends.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"
PROJECTS = ROOT / "projects"
TEMPLATE = Path(__file__).resolve().parent / "project_template.html"
CARDS_END = "<!-- new project cards go above this line -->"

BLOCKS = {
    "header": re.compile(r"  <header class=\"site-header.*?</header>\n", re.S),
    "footer": re.compile(r"  <footer class=\"site-footer\".*?</footer>\n", re.S),
    "lightbox": re.compile(r"  <dialog class=\"lightbox\".*?</dialog>\n", re.S),
}
PAGER = re.compile(r"    <nav class=\"wrap pager\".*?</nav>\n", re.S)


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def write(path: Path, text: str) -> None:
    path.write_text(text, encoding="utf-8", newline="\n")


def for_project_page(block: str) -> str:
    """Rewrite a block of index.html for a page one folder down."""
    block = block.replace(" site-header--over-hero", "").replace(' aria-current="page"', "")
    block = block.replace('href="./"', 'href="../index.html"')
    block = block.replace('href="index.html"', 'href="../index.html"')
    block = block.replace('href="brief.html"', 'href="../brief.html"')
    block = block.replace('href="#', 'href="../index.html#')
    return re.sub(r'(href|src)="assets/', r'\1="../assets/', block)


def for_root_subpage(block: str) -> str:
    """Rewrite a block of index.html for a sibling page at the repo root (e.g. brief.html)."""
    block = block.replace(" site-header--over-hero", "").replace(' aria-current="page"', "")
    block = block.replace('href="#', 'href="index.html#')
    return block


def project_order(index: str) -> list[str]:
    order: list[str] = []
    for slug in re.findall(r'href="projects/([\w-]+)\.html"', index):
        if slug not in order:
            order.append(slug)
    return order


def title_of(slug: str) -> str:
    match = re.search(r"<h1>(.*?)</h1>", read(PROJECTS / f"{slug}.html"), re.S)
    return match.group(1).strip() if match else slug


def pager(prev: str, nxt: str) -> str:
    return (
        '    <nav class="wrap pager" aria-label="More projects">\n'
        f'      <a href="{prev}.html">\n'
        '        <span class="label">← Previous</span>\n'
        f'        <strong>{title_of(prev)}</strong>\n'
        '      </a>\n'
        f'      <a href="{nxt}.html">\n'
        '        <span class="label">Next →</span>\n'
        f'        <strong>{title_of(nxt)}</strong>\n'
        '      </a>\n'
        '    </nav>\n'
    )


def stamp() -> None:
    """Add ?v=<content hash> to the CSS and JS links, so browsers fetch a changed file at once
    instead of using their cached copy (GitHub Pages lets browsers keep files for 10 minutes)."""
    import hashlib

    root = INDEX.parent
    pages = [
        INDEX,
        root / "brief.html",
        root / "tools" / "project_template.html",
        *sorted(PROJECTS.glob("*.html")),
    ]
    for path in pages:
        if not path.exists():
            continue
        page = read(path)

        def versioned(m: re.Match) -> str:
            file = root / "assets" / m.group(2)
            digest = hashlib.md5(file.read_bytes()).hexdigest()[:8] if file.exists() else None
            return f"{m.group(1)}assets/{m.group(2)}" + (f"?v={digest}" if digest else "")

        new_page = re.sub(
            r"((?:\.\./)?)assets/((?:css|js)/[\w.-]+\.(?:css|js))(?:\?v=\w+)?", versioned, page
        )
        if new_page != page:
            write(path, new_page)
            print(f"stamped  {path.relative_to(root).as_posix()}")


def sync() -> None:
    stamp()
    index = read(INDEX)
    shared = {name: for_project_page(rx.search(index).group(0)) for name, rx in BLOCKS.items()}
    order = project_order(index)
    missing = [s for s in order if not (PROJECTS / f"{s}.html").exists()]
    if missing:
        sys.exit(f"index.html links to missing pages: {', '.join(missing)}")

    for i, slug in enumerate(order):
        path = PROJECTS / f"{slug}.html"
        page = read(path)
        for name, rx in BLOCKS.items():
            page = rx.sub(lambda _m, n=name: shared[n], page, count=1)
        page = PAGER.sub(lambda _m: pager(order[i - 1], order[(i + 1) % len(order)]), page, count=1)
        if page != read(path):
            write(path, page)
            print(f"updated  projects/{slug}.html")

    brief_path = ROOT / "brief.html"
    if brief_path.exists():
        root_shared = {name: for_root_subpage(rx.search(index).group(0)) for name, rx in BLOCKS.items()}
        root_shared["header"] = root_shared["header"].replace(
            '<a href="brief.html">', '<a href="brief.html" aria-current="page">'
        )
        brief_page = read(brief_path)
        for name, rx in BLOCKS.items():
            brief_page = rx.sub(lambda _m, n=name: root_shared[n], brief_page, count=1)
        if brief_page != read(brief_path):
            write(brief_path, brief_page)
            print("updated  brief.html")
    unlinked = sorted(p.stem for p in PROJECTS.glob("*.html") if p.stem not in order)
    if unlinked:
        print("not linked from index.html (left alone):", ", ".join(unlinked))


def new(slug: str, title: str) -> None:
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug):
        sys.exit("slug: lowercase words joined by hyphens, like 'brake-pedal'")
    path = PROJECTS / f"{slug}.html"
    if path.exists():
        sys.exit(f"projects/{slug}.html already exists")
    # check everything first, so a problem never leaves a half-made page behind
    index = read(INDEX)
    if CARDS_END not in index:
        sys.exit(f"index.html has no '{CARDS_END}' marker")

    card = f"""<article class="sq-tile">
              <div class="sq-tile__copy">
                <h3><a href="projects/{slug}.html">{title}</a></h3>
                <p>TODO: short context</p>
              </div>
              <div class="sq-tile__media">
                <img
                  src="assets/img/{slug}-800.webp"
                  loading="lazy"
                  decoding="async"
                  data-zoom
                  alt="TODO: what the photo shows"
                />
              </div>
              <div class="sq-tile__foot">
                <span class="sq-tile__tag">TODO: tools</span>
                <a class="sq-tile__arrow" href="projects/{slug}.html" aria-label="View {title}">→</a>
              </div>
            </article>

            """
    write(path, read(TEMPLATE).replace("{{TITLE}}", title).replace("{{SLUG}}", slug))
    write(INDEX, index.replace(CARDS_END, card + CARDS_END, 1))
    print(f"made     projects/{slug}.html and its card on index.html")
    sync()
    print(f"next: add the photo as '{slug}' in tools/build_media.py, then fill in every TODO")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:1] == ["sync"] and len(args) == 1:
        sync()
    elif args[:1] == ["new"] and len(args) == 3:
        new(args[1], args[2])
    else:
        sys.exit(__doc__)
