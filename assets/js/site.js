// site.js: small enhancements shared by every page.
// The site works without it; each part checks that its elements exist first.

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Header: solid once the page scrolls. Over the home hero it stays see-through
// until the hero has scrolled away.
function initHeader() {
  const header = document.querySelector(".site-header");
  if (!header) return;
  const hero = header.classList.contains("site-header--over-hero") ? document.querySelector(".hero") : null;
  const update = () => {
    const limit = hero ? hero.offsetHeight - header.offsetHeight : 8;
    header.classList.toggle("is-scrolled", window.scrollY > limit);
  };
  update();
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
}

// Light/dark switch. The <head> script already applied the saved or system theme.
function initThemeToggle() {
  const button = document.querySelector(".theme-toggle");
  if (!button) return;
  const root = document.documentElement;
  const label = () =>
    button.setAttribute("aria-label", root.dataset.theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
  label();
  button.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem("theme", root.dataset.theme);
    label();
  });
}

// Hero photos crossfade every few seconds (first photo only with reduced motion).
function initHeroSlides() {
  const slides = [...document.querySelectorAll(".hero__slides img")];
  if (slides.length < 2 || reduceMotion) return;
  let current = 0;
  setInterval(() => {
    if (document.hidden) return;
    slides[current].classList.remove("is-on");
    current = (current + 1) % slides.length;
    slides[current].loading = "eager";
    slides[current].classList.add("is-on");
  }, 5000);
}

// Tabs (Side projects): click or arrow keys switch panels.
function initTabs() {
  document.querySelectorAll('[role="tablist"]').forEach((list) => {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const select = (tab) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      });
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => select(tab));
      tab.addEventListener("keydown", (event) => {
        const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        const next = tabs[(i + step + tabs.length) % tabs.length];
        select(next);
        next.focus();
      });
    });
  });
}

// Phone menu: open and close, and close after picking a link.
function initNav() {
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.getElementById("nav");
  if (!toggle || !nav) return;
  const setOpen = (open) => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Close" : "Menu";
    nav.classList.toggle("is-open", open);
  };
  toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") !== "true"));
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
}

// Background videos play only while on screen. With reduced motion they get controls instead.
function initAutoplayVideos() {
  const videos = document.querySelectorAll("video[data-autoplay]");
  if (reduceMotion) {
    videos.forEach((video) => (video.controls = true));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) target.play().catch(() => {});
      else target.pause();
    }
  });
  videos.forEach((video) => observer.observe(video));
}

// Mark which section is in view: highlights its link in a nav list (the home rail,
// a project's "On this page") and, for chapters, lets the photo settle in.
function initSectionSpy(sectionSelector, linkSelector) {
  const sections = [...document.querySelectorAll(sectionSelector)];
  if (!sections.length) return;
  const links = new Map(
    [...document.querySelectorAll(linkSelector)].map((a) => [a.getAttribute("href").slice(1), a]),
  );
  const nav = links.size ? [...links.values()][0].closest("nav") : null;
  const inBand = new Set();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) {
          inBand.delete(entry.target);
          continue;
        }
        inBand.add(entry.target);
        entry.target.classList.add("is-visible");
        links.forEach((link, id) => link.setAttribute("aria-current", String(id === entry.target.id)));
      }
      // the nav shows only while one of its sections is on screen
      nav?.classList.toggle("is-active", inBand.size > 0);
    },
    // a section counts as "current" while it crosses the middle band of the screen
    { rootMargin: "-45% 0px -50% 0px" },
  );
  sections.forEach((section) => observer.observe(section));
}

// Tile videos play while hovered or focused.
function initHoverVideos() {
  document.querySelectorAll("[data-hover-play]").forEach((tile) => {
    const video = tile.querySelector("video");
    if (!video) return;
    tile.tabIndex = 0;
    const play = () => video.play().catch(() => {});
    const stop = () => video.pause();
    tile.addEventListener("pointerenter", play);
    tile.addEventListener("pointerleave", stop);
    tile.addEventListener("focus", play);
    tile.addEventListener("blur", stop);
  });
}

// Lightbox: click a [data-zoom] image to see it large; arrows step through the page's photos.
function initLightbox() {
  const dialog = document.querySelector(".lightbox");
  const images = [...document.querySelectorAll("img[data-zoom]")];
  if (!dialog || !images.length) return;
  const big = dialog.querySelector("img");
  const caption = dialog.querySelector("[data-lightbox-caption]");
  let index = 0;

  const show = (i) => {
    index = (i + images.length) % images.length;
    const img = images[index];
    big.src = img.currentSrc || img.src;
    big.src = big.src.replace("-800.webp", "-1600.webp");
    big.alt = img.alt;
    // a figure with one photo uses its caption; a pair shares one, so use each photo's own alt text
    const figure = img.closest("figure");
    const single = figure && figure.querySelectorAll("img").length === 1 && !figure.classList.contains("pic");
    caption.textContent = single ? figure.querySelector("figcaption")?.textContent || img.alt : img.alt;
  };

  images.forEach((img, i) => {
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    const open = () => {
      show(i);
      dialog.showModal();
    };
    img.addEventListener("click", open);
    img.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      }
    });
  });

  dialog.addEventListener("click", (event) => {
    const action = event.target.closest("[data-lightbox]")?.dataset.lightbox;
    if (action === "prev") show(index - 1);
    else if (action === "next") show(index + 1);
    else if (action === "close" || event.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") show(index - 1);
    if (event.key === "ArrowRight") show(index + 1);
  });
}

// Side projects: one long filmstrip that drifts slowly to the left and loops. Every picture is
// shown whole, in its own shape, at the strip's height. The Built / CAD / Code buttons glide to
// a group and light up for the group on screen; the arrows glide one project at a time.
// The strip keeps moving, except while the mouse is over a code window, so it can be read.
function initReel() {
  document.querySelectorAll("[data-reel]").forEach((reel) => {
    const track = reel.querySelector(".reel__track");
    const stage = reel.querySelector(".reel__stage");
    const buttons = [...reel.querySelectorAll("[data-go]")];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const SPEED = 65; // px per second (one loop is a few minutes)
    const GLIDE = 1100; // ms for a button or arrow move

    // index.html lists one .frame per project; turn each into a strip "set"
    const sets = [...track.querySelectorAll(":scope > .frame")].map((frame) => {
      const set = document.createElement("div");
      set.dataset.group = frame.dataset.group;
      set.setAttribute("role", "group");
      set.setAttribute("aria-label", frame.dataset.title);
      const code = frame.querySelector(".code-item");
      if (code) {
        set.className = "strip__set strip__set--code";
        set.append(code);
      } else {
        set.className = "strip__set";
        const title = frame.querySelector(".frame__title");
        if (title) set.append(title);
        frame.querySelectorAll(".pic").forEach((pic) => set.append(pic));
      }
      return set;
    });
    if (!sets.length) return;

    // a second copy follows the first, so the strip can loop without a visible jump
    const originals = sets.flatMap((set) => [...set.querySelectorAll("img[data-zoom]")]);
    const copies = sets.map((set) => {
      const copy = set.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      copy.inert = true;
      return copy;
    });
    track.replaceChildren(...sets, ...copies);
    // clicking a photo in the copy opens the same photo in the lightbox
    copies.forEach((copy) =>
      copy.querySelectorAll("img[data-zoom]").forEach((img) => {
        const twin = originals.find((o) => o.getAttribute("src") === img.getAttribute("src"));
        img.removeAttribute("data-zoom");
        copy.inert = false; // allow the click, but keep it out of tab order and screen readers
        img.tabIndex = -1;
        img.style.cursor = "zoom-in";
        img.addEventListener("click", () => twin?.click());
      })
    );
    copies.forEach((copy) => copy.querySelectorAll("a, button, [tabindex]").forEach((el) => (el.tabIndex = -1)));

    // size every picture: the strip's height, its own shape, never wider than most of the screen
    let loop = 1; // length of one copy, in px
    let ranges = []; // where each set starts and ends inside one copy
    const layout = () => {
      const W = stage.clientWidth;
      const H = stage.clientHeight;
      // on a phone a wide photo may run past the screen edge; it drifts by anyway
      const widest = W < 700 ? W * 1.3 : W * 0.88;
      track.querySelectorAll(".pic").forEach((pic) => {
        const w = +pic.dataset.w || 16;
        const h = +pic.dataset.h || 9;
        const height = Math.min(H, h, (widest * h) / w);
        const width = (height * w) / h;
        pic.style.width = `${width}px`;
        pic.style.height = `${height}px`;
        pic.querySelector("img")?.setAttribute("sizes", `${Math.ceil(width)}px`);
      });
      track.querySelectorAll(".strip__set--code").forEach((set) => (set.style.width = `${Math.min(W * 0.92, 1180)}px`));
      loop = copies[0].offsetLeft - sets[0].offsetLeft;
      ranges = sets.map((set) => ({ group: set.dataset.group, start: set.offsetLeft - sets[0].offsetLeft, end: set.offsetLeft - sets[0].offsetLeft + set.offsetWidth }));
    };

    let x = 0; // how far the strip has moved, in px (wraps at one copy)
    let speed = reduce ? 0 : SPEED;
    let glide = null; // { from, to, start } while a button or arrow move runs
    let reading = false; // mouse over a code window
    let onScreen = false;
    let last = 0;
    let frame = 0;
    let shownGroup = "";
    const wrap = (v) => ((v % loop) + loop) % loop;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    const paint = () => {
      x = wrap(x);
      track.style.transform = `translate3d(${-x}px, 0, 0)`;
      // the group under the left third of the stage lights its button
      const probe = wrap(x + stage.clientWidth * 0.3);
      const group = (ranges.find((r) => probe >= r.start && probe < r.end + 28) || ranges[0]).group;
      if (group !== shownGroup) {
        shownGroup = group;
        buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.go === group)));
      }
      reel.style.setProperty("--progress", (x / loop).toFixed(4));
    };
    const tick = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (glide) {
        const t = Math.min((now - glide.start) / GLIDE, 1);
        x = glide.from + (glide.to - glide.from) * ease(t);
        if (t === 1) glide = null;
      } else {
        const target = reduce || reading ? 0 : SPEED;
        speed += (target - speed) * Math.min(dt * 3, 1); // ease into and out of a pause
        x += speed * dt;
      }
      paint();
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (onScreen && !document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    // glide to a spot that is `distance` px away (shortest way round the loop)
    const glideTo = (start) => {
      let distance = wrap(start - x);
      if (distance > loop / 2) distance -= loop;
      if (reduce) {
        x += distance;
        paint();
        return;
      }
      glide = { from: x, to: x + distance, start: performance.now() };
    };
    const edge = () => stage.clientWidth * 0.06; // leave a little room on the left
    buttons.forEach((b) =>
      b.addEventListener("click", () => {
        const r = ranges.find((r) => r.group === b.dataset.go);
        if (r) glideTo(r.start - edge());
      })
    );
    const step = (dir) => {
      const here = wrap(x + edge());
      const starts = ranges.map((r) => r.start);
      let next;
      if (dir > 0) next = starts.find((s) => s > here + 20) ?? starts[0] + loop;
      else next = [...starts].reverse().find((s) => s < here - 20) ?? starts[starts.length - 1] - loop;
      glideTo(next - edge());
    };
    reel.querySelector(".reel__arrow--prev")?.addEventListener("click", () => step(-1));
    reel.querySelector(".reel__arrow--next")?.addEventListener("click", () => step(1));
    reel.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    });

    // pause while reading code
    track.addEventListener("pointerover", (e) => (reading = e.pointerType === "mouse" && !!e.target.closest(".strip__set--code")));
    stage.addEventListener("pointerleave", () => (reading = false));

    // drag with a finger
    let drag = null;
    stage.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") return;
      drag = { x: e.clientX, from: x };
      glide = null;
    });
    stage.addEventListener("pointermove", (e) => {
      if (!drag) return;
      x = drag.from - (e.clientX - drag.x);
      speed = 0;
      paint();
    });
    const endDrag = () => (drag = null);
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);

    // play the clips that are on screen, pause the rest
    const videos = [...track.querySelectorAll("video")];
    setInterval(() => {
      if (!onScreen) return;
      const box = stage.getBoundingClientRect();
      videos.forEach((video) => {
        const r = video.getBoundingClientRect();
        const visible = r.right > box.left && r.left < box.right;
        if (visible && video.paused) video.play().catch(() => {});
        if (!visible && !video.paused) video.pause();
      });
    }, 400);

    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) track.querySelectorAll("img[loading='lazy']").forEach((img) => (img.loading = "eager"));
      else videos.forEach((v) => v.pause());
      run();
    }, { rootMargin: "300px 0px" }).observe(stage);
    document.addEventListener("visibilitychange", run);

    let resizing = 0;
    window.addEventListener("resize", () => {
      clearTimeout(resizing);
      resizing = setTimeout(() => {
        const at = x / loop;
        layout();
        x = at * loop;
        paint();
      }, 150);
    });

    layout();
    paint();
  });
}

initHeader();
initThemeToggle();
initHeroSlides();
initReel();
initTabs();
initNav();
initAutoplayVideos();
initSectionSpy("[data-chapter]", ".rail a");
initSectionSpy(".prose section[id]", ".toc a");
initHoverVideos();
initLightbox();
