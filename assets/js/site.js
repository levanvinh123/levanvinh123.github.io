// site.js: small enhancements shared by every page.
// The site works without it; each part checks that its elements exist first.

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Header: solid once the page scrolls. Over the home hero it stays see-through
// until the hero has scrolled away.
function initHeader() {
  const header = document.querySelector(".site-header");
  if (!header) return;
  const hero = header.classList.contains("site-header--over-hero")
    ? document.querySelector(".hero")
    : null;
  const update = () => {
    const scrolled = hero
      ? hero.getBoundingClientRect().bottom <= header.offsetHeight + 2
      : window.scrollY > 8;
    header.classList.toggle("is-scrolled", scrolled);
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
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  const syncTheme = () => {
    const isDark = root.dataset.theme === "dark";
    button.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
    document.querySelectorAll("img[data-light-src]").forEach((img) => {
      img.src = isDark ? img.dataset.darkSrc : img.dataset.lightSrc;
    });
    if (metaTheme) metaTheme.setAttribute("content", isDark ? "#06080f" : "#ffffff");
  };
  syncTheme();
  button.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem("theme", root.dataset.theme);
    syncTheme();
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
    if (event.key === "Escape" && nav.classList.contains("is-open")) {
      setOpen(false);
      toggle.focus();
    }
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 800 && nav.classList.contains("is-open")) setOpen(false);
  });
}

// Videos play muted while on screen (including mobile/phone), respecting reduced motion.
function initAutoplayVideos() {
  const videos = [...document.querySelectorAll("video")].filter(
    (v) => !v.closest(".lightbox"),
  );
  if (!videos.length) return;
  const connection = navigator.connection;
  const pausedByViewer = new Set();
  const expectedPause = new Set();

  function safePause(video) {
    if (!video.paused) {
      expectedPause.add(video);
      video.pause();
    }
  }

  function tryPlay(video) {
    if (reduceMotion || connection?.saveData || pausedByViewer.has(video)) return;
    const slide = video.closest(".build-slide");
    if (slide && slide.hidden) return;
    if (video.dataset.poster && !video.poster) video.poster = video.dataset.poster;
    video.playsInline = true;
    video.play().catch(() => {
      if (!video.muted) {
        video.muted = true;
        video.play().catch(() => {});
      }
    });
  }

  videos.forEach((video) => {
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    if (!video.hasAttribute("loop")) video.loop = true;
    if (reduceMotion && !video.controls && video.hasAttribute("controls") === false) {
      video.controls = true;
    }
    video.addEventListener("play", () => {
      expectedPause.delete(video);
      pausedByViewer.delete(video);
    });
    video.addEventListener("pause", () => {
      if (expectedPause.delete(video)) return;
      pausedByViewer.add(video);
    });
    video.addEventListener("volumechange", () => {
      if (!video.muted) {
        videos.forEach((other) => {
          if (other !== video && !other.muted) other.muted = true;
        });
      }
    });
  });

  if (reduceMotion) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) {
          tryPlay(target);
        } else {
          pausedByViewer.delete(target);
          safePause(target);
        }
      }
    },
    { threshold: 0.15 },
  );
  videos.forEach((video) => observer.observe(video));

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      videos.forEach(safePause);
    } else {
      videos.forEach((video) => {
        const r = video.getBoundingClientRect();
        if (r.bottom > 0 && r.top < window.innerHeight) tryPlay(video);
      });
    }
  });
}

// Small, subtle corner sound toggle for videos that carry an audio stream.
function initVideoSoundToggles() {
  const videos = [...document.querySelectorAll("video[data-has-audio]")];
  if (!videos.length) return;
  const mutedIcon =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>';
  const unmutedIcon =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';

  videos.forEach((video) => {
    const host = video.parentElement;
    if (!host || host.querySelector(":scope > .video-sound-toggle")) return;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "video-sound-toggle";

    function sync() {
      const hasSound = !video.muted;
      btn.setAttribute("aria-pressed", String(hasSound));
      btn.setAttribute("aria-label", hasSound ? "Mute video audio" : "Unmute video audio");
      btn.title = hasSound ? "Mute" : "Unmute audio";
      btn.innerHTML = hasSound ? unmutedIcon : mutedIcon;
    }

    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      video.muted = !video.muted;
      if (!video.muted) {
        video.play().catch(() => {});
      }
      sync();
    });
    video.addEventListener("volumechange", sync);
    sync();
    host.append(btn);
  });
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
        links.forEach((link, id) =>
          link.setAttribute("aria-current", String(id === entry.target.id)),
        );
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
  const images = [...document.querySelectorAll("img[data-zoom], video[data-zoom]")];
  if (!dialog || !images.length) return;
  const big = dialog.querySelector("img");
  const expandedVideo = document.createElement("video");
  expandedVideo.controls = true;
  expandedVideo.playsInline = true;
  expandedVideo.hidden = true;
  big.after(expandedVideo);
  const caption = dialog.querySelector("[data-lightbox-caption]");
  let activeImages = images;
  let index = 0;
  let lastFocus = null;

  const show = (i) => {
    if (!activeImages.length) return;
    index = (i + activeImages.length) % activeImages.length;
    const img = activeImages[index];
    expandedVideo.pause();
    expandedVideo.removeAttribute("src");
    const isVideo = img.tagName === "VIDEO";
    big.hidden = isVideo;
    expandedVideo.hidden = !isVideo;
    if (isVideo) {
      expandedVideo.src = img.currentSrc || img.querySelector("source").src;
      expandedVideo.muted = true;
      expandedVideo.play().catch(() => {});
    } else big.src = (img.currentSrc || img.src).replace("-800.webp", "-1600.webp");
    big.alt = img.alt || "";
    // a figure with one photo uses its caption; a pair shares one, so use each photo's own alt text
    const figure = img.closest("figure");
    const slideCap = figure?.dataset.cap;
    const single =
      figure && figure.querySelectorAll("img").length === 1 && !figure.classList.contains("pic");
    const formatCaption = (fig) => {
      const capEl = fig?.querySelector("figcaption");
      if (!capEl) return "";
      const title = capEl.querySelector(".fig-title")?.textContent.replace(/\s+/g, " ").trim();
      const desc = capEl.querySelector(".fig-desc")?.textContent.replace(/\s+/g, " ").trim();
      if (title && desc) return `${title}: ${desc}`;
      return capEl.textContent.replace(/\s+/g, " ").trim();
    };
    caption.textContent =
      img.getAttribute("aria-label") ||
      slideCap ||
      (single ? formatCaption(figure) || img.alt : img.alt);
  };

  images.forEach((img) => {
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    const open = () => {
      lastFocus = document.activeElement;
      activeImages = images.filter((el) => el.offsetParent !== null);
      if (!activeImages.includes(img)) activeImages = [img];
      show(activeImages.indexOf(img));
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

  dialog.addEventListener("close", () => {
    expandedVideo.pause();
    expandedVideo.removeAttribute("src");
    big.removeAttribute("src");
    big.alt = "";
    if (lastFocus instanceof HTMLElement) lastFocus.focus();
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

// Side projects: filterable grid (All / Hardware & CAD / Code) with per-card view switching.
function initBuildsGrid() {
  document.querySelectorAll("[data-builds]").forEach((root) => {
    const buttons = [...root.querySelectorAll("[data-filter]")];
    const cards = [...root.querySelectorAll("[data-build-card]")];
    const countEl = root.querySelector(".builds__count");

    const applyFilter = (filter) => {
      let visible = 0;
      cards.forEach((card) => {
        const group = card.dataset.group;
        const match =
          filter === "all" ||
          (filter === "hardware" && (group === "built" || group === "cad")) ||
          group === filter;
        card.hidden = !match;
        if (match) visible += 1;
        else card.querySelectorAll("video").forEach((v) => v.pause());
      });
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === filter)));
      if (countEl) countEl.textContent = `${visible} project${visible === 1 ? "" : "s"}`;
    };

    buttons.forEach((btn) => btn.addEventListener("click", () => applyFilter(btn.dataset.filter)));
    applyFilter("all");
  });
}

// One shared photo clock; a video owns its turn until it ends.
function initMediaGalleries() {
  const states = [];
  document.querySelectorAll("[data-build-card]").forEach((card) => {
    const slides = [...card.querySelectorAll(".build-slide")];
    const head = card.querySelector(".build-card__head");
    if (head && slides.length) {
      const photos = slides.filter((s) => s.querySelector("img")).length;
      const videos = slides.filter((s) => s.querySelector("video")).length;
      const count = document.createElement("p");
      count.className = "build-card__media-count";
      count.textContent = String(slides.length);
      count.setAttribute(
        "aria-label",
        slides.length + " media items: " + photos + " photos and " + videos + " videos",
      );
      count.title = slides.length + " photos and videos";
      head.append(count);
    }
    if (slides.length < 2) return;
    const stage = card.querySelector(".build-card__stage") || card;
    const cap = card.querySelector(".build-card__cap");
    let index = 0,
      visible = false;
    let initialized = false,
      transitioning = false;
    function show(n) {
      if (transitioning) return;
      const next = (n + slides.length) % slides.length;
      const previous = slides[index];
      const incoming = slides[next];
      const animate = initialized && next !== index && !reduceMotion;
      const direction = n < index ? -1 : 1;
      index = next;
      slides.forEach((s, i) => {
        s.hidden = i !== index && !(animate && s === previous);
        const v = s.querySelector("video");
        if (v) {
          v.loop = false;
          v.removeAttribute("data-autoplay");
          v.pause();
          if (i === index) {
            v.currentTime = 0;
            if (visible && !reduceMotion) v.play().catch(() => {});
          }
        }
      });
      if (animate) {
        transitioning = true;
        const timing = { duration: 700, easing: "cubic-bezier(0.65,0,0.35,1)" };
        const out = previous.animate(
          [
            { opacity: 1, transform: "translateX(0)" },
            { opacity: 0, transform: "translateX(" + -direction * 12 + "%)" },
          ],
          timing,
        );
        const enter = incoming.animate(
          [
            { opacity: 0, transform: "translateX(" + direction * 12 + "%)" },
            { opacity: 1, transform: "translateX(0)" },
          ],
          timing,
        );
        Promise.allSettled([out.finished, enter.finished]).then(() => {
          previous.hidden = true;
          transitioning = false;
        });
      }
      initialized = true;
      if (cap && incoming.dataset.cap) {
        cap.textContent = incoming.dataset.cap;
        stage.title = incoming.dataset.cap;
      }
    }
    for (const [delta, label, symbol] of [
      [-1, "Previous view", "‹"],
      [1, "Next view", "›"],
    ]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gallery-arrow " + (delta < 0 ? "gallery-arrow--prev" : "gallery-arrow--next");
      b.setAttribute("aria-label", label);
      b.textContent = symbol;
      b.addEventListener("click", () => show(index + delta));
      stage.append(b);
    }
    slides.forEach((s) =>
      s.querySelector("video")?.addEventListener("ended", () => {
        if (!document.querySelector(".lightbox")?.open) show(index + 1);
      }),
    );
    new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        const v = slides[index].querySelector("video");
        if (v) {
          if (visible && !reduceMotion) v.play().catch(() => {});
          else v.pause();
        }
      },
      { threshold: 0.15 },
    ).observe(stage);
    show(0);
    states.push(() => {
      if (
        visible &&
        !card.hidden &&
        !slides[index].querySelector("video") &&
        !card.contains(document.activeElement)
      )
        show(index + 1);
    });
  });
  if (!reduceMotion)
    setInterval(() => {
      if (!document.hidden && !document.querySelector(".lightbox")?.open)
        states.forEach((next) => next());
    }, 8000);
}

// Study recordings: center-weighted viewport playback, one player, no off-screen decoding.
function initStudyVideos() {
  const videos = [...document.querySelectorAll("video[data-study-video]")];
  if (!videos.length) return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const connection = navigator.connection;
  const pausedByViewer = new Set();
  const expectedPause = new Set();
  const blocked = new Set();
  let active = null;
  let manual = null;
  let frame = 0;
  let settle = 0;
  let soundWanted = true;

  function syncSound() {
    if (active) active.muted = !soundWanted;
  }

  function start(video) {
    video.muted = !soundWanted;
    const failed = () => {
      if (active === video) active = null;
      blocked.add(video);
    };
    video.play().catch((error) => {
      if (active !== video) return;
      if (error.name === "NotAllowedError" && !video.muted) {
        // If audio autoplay is blocked, the native player still offers unmute.
        soundWanted = false;
        syncSound();
        video.play().catch(failed);
      } else failed();
    });
  }

  const preview = new IntersectionObserver(
    (entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return;
        if (target.dataset.poster) target.poster = target.dataset.poster;
        preview.unobserve(target);
      });
    },
    { rootMargin: "400px 0px" },
  );

  function pause(video) {
    if (!video.paused) {
      expectedPause.add(video);
      video.pause();
    }
  }

  function visible(video) {
    const r = video.getBoundingClientRect();
    const height = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    const width = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
    const ratio = r.width && r.height ? (width * height) / (r.width * r.height) : 0;
    return { ratio, distance: Math.abs((r.top + r.bottom) / 2 - innerHeight / 2) };
  }

  function choose() {
    if (document.hidden || document.querySelector("dialog[open]")) return null;
    if (manual && visible(manual).ratio >= 0.25) return manual;
    manual = null;
    if (motion.matches || connection?.saveData) return null;
    const candidates = videos
      .map((video) => ({ video, ...visible(video) }))
      .filter(
        ({ video, ratio }) => ratio >= 0.55 && !pausedByViewer.has(video) && !blocked.has(video),
      );
    candidates.sort((a, b) =>
      Math.abs(a.distance - b.distance) > 8
        ? a.distance - b.distance
        : videos.indexOf(a.video) - videos.indexOf(b.video),
    );
    // Keep a side-by-side pair stable until another player is clearly nearer the center.
    const current = candidates.find(({ video }) => video === active);
    return current && candidates[0] && current.distance <= candidates[0].distance + 70
      ? active
      : candidates[0]?.video || null;
  }

  function update() {
    frame = 0;
    videos.forEach((video) => {
      if (visible(video).ratio < 0.1) {
        pausedByViewer.delete(video);
        blocked.delete(video);
      }
    });
    const next = choose();
    if (next === active) return;
    clearTimeout(settle);
    videos.forEach((video) => {
      if (video !== next) pause(video);
    });
    active = next;
    if (!next) return;
    // Briefly wait for scrolling to settle instead of starting every passing clip.
    settle = setTimeout(() => {
      if (active !== next || choose() !== next) return;
      if (next.dataset.poster) next.poster = next.dataset.poster;
      start(next);
    }, 180);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  videos.forEach((video) => {
    video.muted = true;
    video.loop = true;
    preview.observe(video);
    video.addEventListener("play", () => {
      expectedPause.delete(video);
      pausedByViewer.delete(video);
      blocked.delete(video);
      // A play outside our chosen activation is a viewer's explicit selection.
      if (active !== video) manual = video;
      active = video;
      video.muted = !soundWanted;
      videos.forEach((other) => {
        if (other !== video) pause(other);
      });
    });
    video.addEventListener("pause", () => {
      if (expectedPause.delete(video)) return;
      pausedByViewer.add(video);
      if (manual === video) manual = null;
      if (active === video) active = null;
    });
    video.addEventListener("volumechange", () => {
      if (active !== video || video.muted === !soundWanted) return;
      soundWanted = !video.muted;
      syncSound();
    });
  });
  syncSound();
  const observer = new IntersectionObserver(schedule, {
    threshold: [0, 0.1, 0.25, 0.55, 0.75, 1],
  });
  videos.forEach((video) => observer.observe(video));
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearTimeout(settle);
      videos.forEach(pause);
      active = null;
    } else schedule();
  });
  motion.addEventListener("change", () => {
    if (active && !manual) {
      pause(active);
      active = null;
    }
    schedule();
  });
  connection?.addEventListener("change", () => {
    if (active && !manual) {
      pause(active);
      active = null;
    }
    schedule();
  });
  schedule();
}

// Project facts and navigation can slide away without hiding the article.
function initProjectSidebar() {
  const layout = document.querySelector(".project-layout");
  const sidebar = layout?.querySelector(":scope > aside");
  if (!sidebar) return;
  sidebar.id = "project-sidebar";
  layout.classList.add("project-layout--toggleable");
  const tools = document.createElement("div");
  tools.className = "wrap project-tools";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "project-sidebar-toggle";
  toggle.setAttribute("aria-controls", sidebar.id);
  tools.append(toggle);
  layout.before(tools);
  let collapsed = window.matchMedia("(max-width: 900px)").matches;
  try {
    const saved = localStorage.getItem("project-sidebar-hidden");
    if (saved !== null) collapsed = saved === "true";
  } catch {}
  function render() {
    layout.classList.toggle("is-sidebar-hidden", collapsed);
    sidebar.inert = collapsed;
    sidebar.setAttribute("aria-hidden", String(collapsed));
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggle.textContent = collapsed ? "Show sidebar →" : "← Hide sidebar";
  }
  toggle.addEventListener("click", () => {
    collapsed = !collapsed;
    render();
    try {
      localStorage.setItem("project-sidebar-hidden", String(collapsed));
    } catch {}
  });
  render();
}

initHeader();
initThemeToggle();
initHeroSlides();
initBuildsGrid();
initTabs();
initNav();
initMediaGalleries();
initAutoplayVideos();
initVideoSoundToggles();
initProjectSidebar();
initSectionSpy("[data-chapter]", ".rail a");
initSectionSpy(".prose section[id]", ".toc a");
initHoverVideos();
initLightbox();
