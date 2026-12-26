"""Small helpers that keep the site's repeated parts in step, so adding a project is quick.

    python tools/site.py new <slug> "<Title>"   make projects/<slug>.html from the template,
                                                add it to projects.json and its card to
                                                "More Builds & Studies", then sync
    python tools/site.py sync                   fill in every project name from projects.json,
                                                copy the header, footer and lightbox from
                                                index.html into the other pages, redo the
                                                previous/next links, and stamp the CSS and
                                                JS links with a version

Two sources of truth:
- projects.json holds each project's title, short name, tools and order. Sync writes them into the
  homepage, brief.html, the side indexes, the project page titles, the previous/next links and the
  skill pop-ups. It never touches paragraphs, captions or a project page's own facts list.
- index.html holds the header, footer and lightbox.

The names are written into the HTML here, on your computer. Visitors never download projects.json.
"""

from __future__ import annotations

import html
import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"
BRIEF = ROOT / "brief.html"
PROJECTS = ROOT / "projects"
NAMES = ROOT / "projects.json"
SITE_JS = ROOT / "assets" / "js" / "site.js"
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
    # Windows sometimes holds a file for a moment (antivirus, an editor), so try a few times
    for attempt in range(6):
        try:
            path.write_text(text, encoding="utf-8", newline="\n")
            return
        except OSError:
            if attempt == 5:
                raise
            time.sleep(0.25)


# the icon beside each tool name; a new tool needs its icon in assets/icons and a line here
TOOL_ICONS = {
    "SolidWorks": "solidworks",
    "Autodesk Inventor": "autodeskinventor",
    "Altium Designer": "altiumdesigner",
    "Ansys Icepak": "ansys",
    "Blender": "blender",
    "NI LabVIEW": "labview",
    "Python": "python",
    "C++ / Arduino": "arduino",
    "HTML": "html5",
    "CSS": "css3",
    "JavaScript": "javascript",
}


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


def esc(text: str) -> str:
    return html.escape(text, quote=False)


def load_names() -> dict:
    """Read projects.json and stop with a plain message if something in it can't be used."""
    try:
        names = json.loads(read(NAMES))
    except json.JSONDecodeError as err:
        sys.exit(f"projects.json, line {err.lineno}: {err.msg} (often a missing comma or quote)")
    pages = [p["page"] for p in names["projects"]]
    problems = [f"'{p}' is listed twice" for p in sorted({p for p in pages if pages.count(p) > 1})]
    problems += [f"projects/{p}.html does not exist" for p in pages if not (PROJECTS / f"{p}.html").exists()]
    for project in names["projects"]:
        if not project.get("title", "").strip():
            problems.append(f"'{project['page']}' has no title")
        for tool in project.get("tools", []):
            if tool not in TOOL_ICONS:
                problems.append(f"no icon for the tool '{tool}'; known: {', '.join(TOOL_ICONS)}")
    if problems:
        sys.exit("projects.json:\n  " + "\n  ".join(problems))
    return names


def fill(pattern: str, text: str, page: str) -> str:
    """Replace what sits between group 1 and group 2 of the pattern."""
    return re.sub(pattern, lambda m: m.group(1) + text + m.group(2), page, flags=re.S)


def tools_list(tools: list[str]) -> str:
    items = "".join(
        '                  <li class="sq-tool">\n'
        f'                    <img src="assets/icons/{TOOL_ICONS[tool]}.svg" width="17" height="17" alt="" />{esc(tool)}\n'
        "                  </li>\n"
        for tool in tools
    )
    return f"\n{items}                "


def index_links(entries: list[dict], key: str, indent: str) -> str:
    rows = "".join(
        f"{indent}  <li>\n"
        f'{indent}    <a href="#{entry[key]}"><span class="mono">{i:02d}</span>{esc(entry["short"])}</a>\n'
        f"{indent}  </li>\n"
        for i, entry in enumerate(entries, 1)
    )
    return f"\n{rows}{indent}"


def name_overview(page: str, names: dict, key: str) -> str:
    """Homepage or brief.html: headings, tool rows, arrow labels and the side index."""
    for project in names["projects"]:
        slug, title = re.escape(project["page"]), esc(project["title"])
        page = fill(rf'(<h[1-3][^>]*>\s*<a href="projects/{slug}\.html"[^>]*>).*?(</a>)', title, page)
        page = fill(rf'(<a class="sq-tile__arrow" href="projects/{slug}\.html" aria-label="View )[^"]*(")', html.escape(project["title"]), page)
        if project.get("tools") and project.get(key):
            section = rf'(<article class="sq-project" id="{re.escape(project[key])}">(?:(?!</header>).)*?<ul class="sq-tools"[^>]*>).*?(</ul>)'
            page = fill(section, tools_list(project["tools"]), page)
    main = [p for p in names["projects"] if p.get("short") and p.get(key)]
    entries = main + [s for s in names["other_sections"] if s.get(key)]
    indent = re.search(r'<nav class="rail".*?\n( *)<ol>', page, re.S).group(1)
    page = fill(r'(<nav class="rail".*?<ol>).*?(</ol>)', index_links(entries, key, indent), page)
    jump = "".join(
        f'            <a href="#{p[key]}">{i:02d} {esc(p["short"])}</a>\n' for i, p in enumerate(main, 1)
    )
    page = fill(r'(<nav class="hero__jump[^>]*>).*?(</nav>)', f"\n{jump}          ", page)
    for entry in entries:
        if f'id="{entry[key]}"' not in page:
            print(f"warning: no section with id '{entry[key]}' for '{entry['short']}'")
    return page


def name_project_page(page: str, title: str) -> str:
    page = fill(r"(<title>).*?( · Vinh Le</title>)", esc(title), page)
    page = fill(r'(<meta\s+property="og:title"\s+content=").*?( · Vinh Le")', html.escape(title), page)
    return fill(r"(<h1[^>]*>).*?(</h1>)", esc(title), page)


def name_skill_popups(script: str, names: dict) -> str:
    for project in names["projects"]:
        script = fill(
            rf'(project: )"[^"]*"(, href: "projects/{re.escape(project["page"])}\.html")',
            json.dumps(project["title"], ensure_ascii=False),
            script,
        )
    return script


def save_if_changed(path: Path, new_text: str) -> None:
    if new_text != read(path):
        write(path, new_text)
        print(f"updated  {path.relative_to(ROOT).as_posix()}")


def pager(prev: dict, nxt: dict) -> str:
    return (
        '    <nav class="wrap pager" aria-label="More projects">\n'
        f'      <a href="{prev["page"]}.html">\n'
        '        <span class="label">← Previous</span>\n'
        f'        <strong>{esc(prev["title"])}</strong>\n'
        '      </a>\n'
        f'      <a href="{nxt["page"]}.html">\n'
        '        <span class="label">Next →</span>\n'
        f'        <strong>{esc(nxt["title"])}</strong>\n'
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
    names = load_names()
    projects = names["projects"]
    save_if_changed(INDEX, name_overview(read(INDEX), names, "home_section"))
    save_if_changed(SITE_JS, name_skill_popups(read(SITE_JS), names))
    stamp()

    index = read(INDEX)
    shared = {name: for_project_page(rx.search(index).group(0)) for name, rx in BLOCKS.items()}
    for i, project in enumerate(projects):
        path = PROJECTS / f"{project['page']}.html"
        page = name_project_page(read(path), project["title"])
        for name, rx in BLOCKS.items():
            page = rx.sub(lambda _m, n=name: shared[n], page, count=1)
        links = pager(projects[i - 1], projects[(i + 1) % len(projects)])
        save_if_changed(path, PAGER.sub(lambda _m: links, page, count=1))

    if BRIEF.exists():
        root_shared = {name: for_root_subpage(rx.search(index).group(0)) for name, rx in BLOCKS.items()}
        root_shared["header"] = root_shared["header"].replace(
            '<a href="brief.html">', '<a href="brief.html" aria-current="page">'
        )
        page = name_overview(read(BRIEF), names, "brief_section")
        for name, rx in BLOCKS.items():
            page = rx.sub(lambda _m, n=name: root_shared[n], page, count=1)
        save_if_changed(BRIEF, page)

    listed = [p["page"] for p in projects]
    on_home = project_order(index)
    if on_home != [p for p in listed if p in on_home]:
        print("warning: the homepage shows projects in a different order than projects.json")
        print("  homepage:     ", ", ".join(on_home))
        print("  projects.json:", ", ".join(listed))
    for slug in listed:
        if slug not in on_home:
            print(f"warning: '{slug}' is in projects.json but index.html has no link to it")
    for path in sorted(PROJECTS.glob("*.html")):
        if path.stem not in listed:
            print(f"warning: projects/{path.name} is not in projects.json, so its names were left alone")


def dump_names(names: dict) -> str:
    """Write projects.json the way it is laid out by hand: lists of tools and sections on one line."""
    text = json.dumps(names, ensure_ascii=False, indent=2)
    text = re.sub(
        r'\[\n\s+("(?:[^"\n]*)"(?:,\n\s+"[^"\n]*")*)\n\s+\]',
        lambda m: "[" + re.sub(r",\n\s+", ", ", m.group(1)) + "]",
        text,
    )
    text = re.sub(
        r'\{\n\s+("short": [^\n]*),\n\s+("home_section": [^\n]*),\n\s+("brief_section": [^\n]*)\n\s+\}',
        r"{ \1, \2, \3 }",
        text,
    )
    return text + "\n"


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
                <h3><a href="projects/{slug}.html">{esc(title)}</a></h3>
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
                <a class="sq-tile__arrow" href="projects/{slug}.html" aria-label="View {html.escape(title)}">→</a>
              </div>
            </article>

            """
    names = load_names()
    # list it right after the project whose card comes before the new one on the homepage
    before = project_order(index.split(CARDS_END)[0])
    listed = [p["page"] for p in names["projects"]]
    spot = max((listed.index(p) + 1 for p in before if p in listed), default=len(listed))
    names["projects"].insert(spot, {"page": slug, "title": title})
    write(path, read(TEMPLATE).replace("{{TITLE}}", esc(title)).replace("{{SLUG}}", slug))
    write(NAMES, dump_names(names))
    write(INDEX, index.replace(CARDS_END, card + CARDS_END, 1))
    print(f"made     projects/{slug}.html, its line in projects.json and its card on index.html")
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
