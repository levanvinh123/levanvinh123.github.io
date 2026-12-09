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

// Tabs (Small builds): click or arrow keys switch panels.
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

// Small-builds slideshow. Slides move with the ease-in-out curve in home.css, hold for
// --hold, then move on; after the last slide a copy of the first one lets the loop keep
// sliding forward instead of rewinding. Buttons jump to a group, arrows/keys/swipes step by hand.
// It waits while off screen, while the pointer or focus is on it, and in a hidden tab;
// with reduced motion it never moves on its own.
function initReel() {
  document.querySelectorAll("[data-reel]").forEach((reel) => {
    const track = reel.querySelector(".reel__track");
    const stage = reel.querySelector(".reel__stage");
    const dotBox = reel.querySelector(".reel__dots");
    const buttons = [...reel.querySelectorAll("[data-go]")];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hold = parseFloat(getComputedStyle(reel).getPropertyValue("--hold")) * 1000 || 4500;
    const GAP = 8; // between pictures, as in home.css
    const SHRINK = 0.7; // a picture may shrink to 70% of the slide's height to share a slide

    // What index.html lists: each slide is one project's pictures, or one code window.
    const sets = [...track.querySelectorAll(":scope > .frame")].map((frame) => ({
      group: frame.dataset.group,
      label: frame.dataset.title,
      title: frame.querySelector(".frame__title"),
      code: frame.classList.contains("frame--code") ? frame : null,
      pics: [...frame.querySelectorAll(".pic")].map((el) => ({
        el,
        w: +el.dataset.w || 16,
        h: +el.dataset.h || 9,
      })),
    }));
    if (!sets.length) return;

    let frames = [];
    let dots = [];
    let index = 0;
    let timer = 0;
    let onScreen = false;
    let built = "";

    // Lay a project's pictures side by side in their own shape (stacked on a tall, narrow
    // screen). The next picture starts a new slide when it would not fit, so a project with
    // mismatched pictures gets two slides instead of being squeezed into one.
    const split = (pics, W, H, row) => {
      const length = (p) => (row ? (H * p.w) / p.h : (W * p.h) / p.w); // along the row or column
      const room = row ? W : H;
      const slides = [];
      let current = [];
      let used = 0;
      for (const p of pics) {
        const add = length(p) + (current.length ? GAP : 0);
        if (current.length && (used + add) * SHRINK > room) {
          slides.push(current);
          current = [];
          used = 0;
        }
        used += length(p) + (current.length ? GAP : 0);
        current.push(p);
      }
      if (current.length) slides.push(current);
      return slides;
    };
    const size = (pics, W, H, row) => {
      const gaps = GAP * (pics.length - 1);
      if (row) {
        const sum = pics.reduce((s, p) => s + p.w / p.h, 0);
        let h = Math.min(H, (W - gaps) / sum, ...pics.map((p) => p.h)); // never past their own size
        pics.forEach((p) => Object.assign(p.el.style, { width: `${(h * p.w) / p.h}px`, height: `${h}px` }));
      } else {
        const sum = pics.reduce((s, p) => s + p.h / p.w, 0);
        let w = Math.min(W, (H - gaps) / sum, ...pics.map((p) => p.w));
        pics.forEach((p) => Object.assign(p.el.style, { width: `${w}px`, height: `${(w * p.h) / p.w}px` }));
      }
    };

    const build = () => {
      const W = stage.clientWidth - 2 * GAP;
      const H = stage.clientHeight;
      const row = W >= H;
      const key = `${W}x${H}`;
      if (key === built) return;
      built = key;
      const showing = frames[index % frames.length]?.querySelector(".pic, .code-item");

      frames = [];
      for (const set of sets) {
        if (set.code) {
          frames.push(set.code);
          continue;
        }
        split(set.pics, W, H, row).forEach((pics, n) => {
          const frame = document.createElement("div");
          frame.className = "frame";
          frame.dataset.group = set.group;
          frame.setAttribute("role", "group");
          frame.setAttribute("aria-roledescription", "slide");
          frame.setAttribute("aria-label", set.label);
          const box = document.createElement("div");
          box.className = row ? "frame__set" : "frame__set frame__set--col";
          if (set.title) box.append(n ? set.title.cloneNode(true) : set.title);
          pics.forEach((p) => box.append(p.el));
          size(pics, W, H, row);
          frame.append(box);
          frames.push(frame);
        });
      }

      // a copy of slide 1 at the end, so the show can keep sliding forward and wrap unseen
      const copy = frames[0].cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      copy.inert = true;
      copy.querySelectorAll("[data-zoom]").forEach((el) => el.removeAttribute("data-zoom"));
      track.replaceChildren(...frames, copy);

      dots = frames.map((frame, i) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "reel__dot";
        dot.tabIndex = -1;
        dot.setAttribute("aria-label", `Slide ${i + 1}`);
        if (i && frames[i - 1].dataset.group !== frame.dataset.group) dot.classList.add("is-first");
        dot.addEventListener("click", () => go(i));
        return dot;
      });
      dotBox?.replaceChildren(...dots);

      const at = frames.findIndex((frame) => showing && frame.contains(showing));
      index = Math.max(at, 0);
      place(index, false);
      show();
      schedule();
    };

    const place = (i, animate) => {
      track.style.transition = animate ? "" : "none";
      track.style.transform = `translateX(${-i * 100}%)`;
      if (!animate) void track.offsetWidth; // apply the jump before the next slide animates
    };
    const show = () => {
      const current = index % frames.length;
      frames.forEach((frame, i) => {
        const on = i === current;
        frame.inert = !on;
        frame.setAttribute("aria-hidden", String(!on));
        frame.querySelectorAll("video").forEach((video) => (on && onScreen ? video.play().catch(() => {}) : video.pause()));
      });
      // load this slide's and the next slide's pictures now, so they are ready when they slide in
      [frames[current], frames[(current + 1) % frames.length]].forEach((frame) =>
        frame.querySelectorAll("img[loading='lazy']").forEach((img) => (img.loading = "eager"))
      );
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.go === frames[current].dataset.group)));
      dots.forEach((dot, i) => {
        dot.classList.remove("is-on");
        if (i === current) {
          void dot.offsetWidth; // restart the fill animation
          dot.classList.add("is-on");
        }
      });
    };
    // Slides move on by themselves while the section is on screen; they wait while the page is
    // in a background tab, or while someone is using the keyboard inside the slideshow.
    let keyboard = false;
    const schedule = () => {
      clearTimeout(timer);
      const running = onScreen && !keyboard && !document.hidden;
      reel.classList.toggle("is-paused", !running);
      if (running) timer = setTimeout(() => go(index + 1), hold);
    };
    function go(i) {
      if (index === frames.length) place(0, false), (index = 0); // still on the copy: settle first
      if (i < 0) {
        place(frames.length, false); // the copy looks like slide 1, so step back from it
        i = frames.length - 1;
      }
      index = Math.min(i, frames.length);
      place(index, !reduce);
      if (reduce && index === frames.length) index = 0, place(0, false);
      show();
      schedule();
    }
    track.addEventListener("transitionend", (event) => {
      if (event.target === track && index === frames.length) {
        index = 0;
        place(0, false);
      }
    });

    buttons.forEach((b) =>
      b.addEventListener("click", () => go(frames.findIndex((f) => f.dataset.group === b.dataset.go)))
    );
    reel.querySelector(".reel__arrow--prev")?.addEventListener("click", () => go(index - 1));
    reel.querySelector(".reel__arrow--next")?.addEventListener("click", () => go(index + 1));
    reel.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") go(index - 1);
      if (event.key === "ArrowRight") go(index + 1);
    });
    stage.addEventListener("focusin", (e) => {
      keyboard = e.target.matches(":focus-visible");
      schedule();
    });
    stage.addEventListener("focusout", (e) => {
      if (!stage.contains(e.relatedTarget)) (keyboard = false), schedule();
    });

    // swipe on touch screens
    let startX = null;
    stage.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") startX = e.clientX; });
    stage.addEventListener("pointerup", (e) => {
      if (startX === null) return;
      const dx = e.clientX - startX;
      startX = null;
      if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
    });

    document.addEventListener("visibilitychange", schedule);
    let resizing = 0;
    window.addEventListener("resize", () => {
      clearTimeout(resizing);
      resizing = setTimeout(build, 200);
    });
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      show();
      schedule();
    }, { threshold: 0.35 }).observe(stage);

    build();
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
