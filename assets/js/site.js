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
      ? hero.getBoundingClientRect().bottom <= header.offsetHeight + 84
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
    (v) => !v.closest(".lightbox") && v.dataset.galleryManaged !== "1",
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

  const band = nav?.closest(".featured-band");
  if (nav && band) {
    const syncRailVisibility = () => {
      const box = band.getBoundingClientRect();
      nav.classList.toggle("is-past", box.bottom < 360);
    };
    syncRailVisibility();
    window.addEventListener("scroll", syncRailVisibility, { passive: true });
    window.addEventListener("resize", syncRailVisibility);
  }
}

// Brief Portfolio: active timeline beat markers on scroll.
function initBriefTimeline() {
  const beats = [...document.querySelectorAll(".sq-beat")];
  if (!beats.length) return;
  let ticking = false;

  const syncScrollState = () => {
    ticking = false;
    const vh = window.innerHeight || 800;
    const focusY = vh * 0.38;

    let activeIdx = -1;
    let closestDist = Infinity;
    beats.forEach((beat, i) => {
      const rect = beat.getBoundingClientRect();
      if (rect.top <= vh * 0.72 && rect.bottom >= vh * 0.16) {
        const centerDist = Math.abs(rect.top + Math.min(rect.height, 260) * 0.45 - focusY);
        if (centerDist < closestDist) {
          closestDist = centerDist;
          activeIdx = i;
        }
      }
    });
    if (activeIdx === -1 && window.scrollY < 160) activeIdx = 0;

    const activeBeat = activeIdx >= 0 ? beats[activeIdx] : null;
    const activeProject = activeBeat ? activeBeat.closest(".sq-project") : null;
    beats.forEach((beat) => {
      const sameProject = activeProject && beat.closest(".sq-project") === activeProject;
      const isCurrent = beat === activeBeat;
      const rect = beat.getBoundingClientRect();
      const isPassed = Boolean(
        sameProject && !isCurrent && activeBeat && rect.top < activeBeat.getBoundingClientRect().top,
      );
      beat.classList.toggle("is-active", isCurrent);
      beat.classList.toggle("is-passed", isPassed);
    });
  };

  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(syncScrollState);
    }
  };

  syncScrollState();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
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
    applyFilter("hardware");
  });
}

// Per-card auto-advance: images advance on a 4.5s timer; videos advance on ended (with fallback if paused/stalled).
function initMediaGalleries() {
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
    const stage = card.querySelector(".build-card__stage, .sq-tile__media") || card;
    const cap = card.querySelector(".build-card__cap, .sq-tile__copy p");
    let index = 0,
      visible = false,
      hovered = false;
    let initialized = false,
      transitioning = false;
    let timerId = 0;

    function clearTimer() {
      if (timerId) {
        clearTimeout(timerId);
        timerId = 0;
      }
    }

    function scheduleNext() {
      clearTimer();
      if (reduceMotion || !visible || card.hidden || hovered) return;
      if (document.hidden || document.querySelector(".lightbox")?.open) return;
      const activeVideo = slides[index].querySelector("video");
      if (activeVideo && !activeVideo.paused && !activeVideo.ended) return;
      timerId = window.setTimeout(() => {
        if (
          visible &&
          !card.hidden &&
          !hovered &&
          !document.hidden &&
          !document.querySelector(".lightbox")?.open
        ) {
          show(index + 1);
        } else {
          scheduleNext();
        }
      }, 4500);
    }

    function show(n) {
      if (transitioning) return;
      clearTimer();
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
          v.dataset.galleryManaged = "1";
          v.muted = true;
          v.defaultMuted = true;
          v.playsInline = true;
          v.loop = false;
          v.removeAttribute("loop");
          v.removeAttribute("data-autoplay");
          v.pause();
          if (i === index) {
            v.currentTime = 0;
            if (visible && !reduceMotion) {
              v.play()
                .then(() => clearTimer())
                .catch(() => scheduleNext());
            }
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
      scheduleNext();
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
    slides.forEach((s) => {
      const v = s.querySelector("video");
      if (!v) return;
      v.addEventListener("ended", () => {
        if (!document.querySelector(".lightbox")?.open) show(index + 1);
      });
      v.addEventListener("pause", () => scheduleNext());
      v.addEventListener("error", () => scheduleNext());
    });
    card.addEventListener("pointerenter", () => {
      hovered = true;
      clearTimer();
    });
    card.addEventListener("pointerleave", () => {
      hovered = false;
      scheduleNext();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        clearTimer();
        slides[index].querySelector("video")?.pause();
      } else if (visible && !card.hidden) {
        const v = slides[index].querySelector("video");
        if (v && !reduceMotion) v.play().catch(() => scheduleNext());
        else scheduleNext();
      }
    });
    new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        const v = slides[index].querySelector("video");
        if (v) {
          if (visible && !reduceMotion) {
            v.play()
              .then(() => clearTimer())
              .catch(() => scheduleNext());
          } else {
            v.pause();
            clearTimer();
          }
        } else if (visible) {
          scheduleNext();
        } else {
          clearTimer();
        }
      },
      { threshold: 0.15 },
    ).observe(stage);
    show(0);
  });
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

const SKILL_CATALOG = {
  solidworks: {
    title: "SolidWorks",
    items: [
      { img: "assets/img/lv-battery-v8-800.webp", caption: "3S3P low-voltage battery pack enclosure, lid seal and quick-release mount.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-v10-internal-800.webp", caption: "Internal cell retention, TPU bottom cushion and balance connector clearances.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/snapfit-cad-08-800.webp", caption: "Cantilever snap-fit hook geometry iterated across eight arm thickness and taper tests.", project: "Cantilever snap-fit study", href: "projects/snap-fit.html" },
      { img: "assets/img/speaker-cad-800.webp", caption: "Modular portable speaker assembly with bayonet twist-lock housing.", project: "Modular portable speakers", href: "projects/speakers.html" },
      { img: "assets/img/speaker-drawing-mainframe-1-800.webp", caption: "Production engineering drawing for the speaker mainframe.", project: "Modular portable speakers", href: "projects/speakers.html" },
      { img: "assets/img/lab-setup-cad-800.webp", caption: "Duct supports, sampling-line hardware and sensor mounts for the fire lab.", project: "Cone calorimeter and lab hardware", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/drone-v2-frame-800.webp", caption: "Quadcopter V2 PLA frame designed around salvaged motors, ESCs and flight controller.", project: "Quadcopter drone V1 -> V2", href: "projects/drone.html" }
    ]
  },
  inventor: {
    title: "Autodesk Inventor",
    items: [
      { img: "assets/img/ftc-robot-800.webp", caption: "FTC robot and intake manufacturing CAD work.", project: "Before Iowa State (FTC)", href: "#before-isu" },
      { img: "assets/img/cad-dispenser-800.webp", caption: "Mechanism assembly modeled in Autodesk Inventor.", project: "More projects", href: "#more-projects" },
      { img: "assets/img/cam-fixture-800.webp", caption: "Cam fixture assembly modeled in Autodesk Inventor.", project: "More projects", href: "#more-projects" }
    ]
  },
  altium: {
    title: "Altium Designer",
    items: [
      { img: "assets/img/charger-3d-800.webp", caption: "Rev 4 100×100 mm 4-layer smart Li-ion charger PCB (265 parts, 0 rule errors) in Altium Designer.", project: "2-5S Smart Li-ion Charger", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-angle-800.webp", caption: "Rev 4 angled 3D view showing stacked 2S–5S sockets, XT60, press knob and STOP switch.", project: "2-5S Smart Li-ion Charger", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-top-800.webp", caption: "Rev 4 top copper layer with power pours, Kelvin current sensing and corner balancing blocks.", project: "2-5S Smart Li-ion Charger", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-mid1-800.webp", caption: "Rev 4 Layer 2 solid ground return plane under 400 kHz buck-boost loops.", project: "2-5S Smart Li-ion Charger", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-mid2-800.webp", caption: "Rev 4 Layer 3 internal power planes and guarded signal buses.", project: "2-5S Smart Li-ion Charger", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-bottom-800.webp", caption: "Rev 4 Layer 4 bottom copper thermal spreading and clean crossings.", project: "2-5S Smart Li-ion Charger", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-sch-overview-800.webp", caption: "Rev 4 hierarchical schematic overview linking USB-C PD, buck-boost, cutoff, sensing, analog backup and ESP32-S3.", project: "2-5S Smart Li-ion Charger", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-sch-backup-800.webp", caption: "Rev 4 Sheet 5 independent analog 4.30 V / 89 °C backup comparator circuit.", project: "2-5S Smart Li-ion Charger", href: "projects/battery-charger.html" },
      { img: "assets/img/lv-fuse-v2-3d-800.webp", caption: "Revised 1 oz two-sided fuse board with nine 15 A fuses, M2.5 keepouts and 97 vias.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-fuse-v2-top-800.webp", caption: "Top copper layer (60.6% coverage) with full-copper fuse pad connections.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-fuse-v2-bottom-800.webp", caption: "Bottom copper layer (73.7% coverage) sharing current and heat through 97 vias.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-fuse-schematic-800.webp", caption: "Fuse board schematic connecting cell terminals B1 to B9, balance header and POS+ output.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" }
    ]
  },
  blender: {
    title: "Blender",
    items: [
      { img: "assets/img/speaker-blender-layout-800.webp", caption: "Scene layout and camera framing for the modular speaker animation.", project: "Modular portable speakers", href: "projects/speakers.html" },
      { img: "assets/img/speaker-blender-bayonet-rig-800.webp", caption: "Bayonet twist-lock rig animated to demonstrate two-speaker locking.", project: "Modular portable speakers", href: "projects/speakers.html" },
      { img: "assets/img/speaker-blender-shaders-800.webp", caption: "Procedural material and shader node setup for enclosure surfaces.", project: "Modular portable speakers", href: "projects/speakers.html" },
      { img: "assets/img/speaker-blender-rendered-800.webp", caption: "Final rendered frame from the 1080p speaker animation.", project: "Modular portable speakers", href: "projects/speakers.html" }
    ]
  },
  ansys: {
    title: "Ansys",
    items: [
      { img: "assets/img/lv-ansys-model-800.webp", caption: "Sealed hanging-pack thermal CFD model combining SolidWorks enclosure, cells, mount and two-sided Altium PCB.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-cells-board-800.webp", caption: "Simulated cell (35.5 °C) and fuse-board (47.3 °C) temperatures after 25 min at 15 A.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-slice-temp-800.webp", caption: "Midplane temperature slice showing heat rising along the upright fuse board.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-slice-air-800.webp", caption: "Midplane air-speed slice (< 0.06 m/s) inside the sealed enclosure.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-board-temp-800.webp", caption: "Fuse-board surface contour showing the 47.3 °C simulated hot spot at 15 A.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-warmup-800.webp", caption: "25-minute simulated warm-up curve for fuse board and cells at 15 A.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-compare-800.webp", caption: "Original 2 oz (53.9 °C) vs. revised 1 oz two-sided board (47.1 °C) at 20 A in Icepak.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" }
    ]
  },
  labview: {
    title: "LabVIEW & NI DAQ",
    items: [
      { img: "assets/img/labview-sensors-controls-800.webp", caption: "Sensors project live controls, channel overview and visible simulated-data banner.", project: "Cone calorimeter and lab hardware", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/labview-sensors-all-graphs-800.webp", caption: "All nine source history plots updating together with probe names in legends (simulated data).", project: "Cone calorimeter and lab hardware", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/labview-sensors-diagram-800.webp", caption: "Full native LabVIEW G block diagram for Sensors project.vi (zooms to full 6019×2354 view).", project: "Cone calorimeter and lab hardware", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/labview-modules/read-thermocouple-g/diagram.webp", caption: "Native NI-DAQmx Type K thermocouple create, multi-channel read and clear task subVI.", project: "Cone calorimeter and lab hardware", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/labview-modules/build-elapsed-plots-g24b/diagram.webp", caption: "True XY elapsed-time plot builder using retained successful-read timestamps.", project: "Cone calorimeter and lab hardware", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/cone-labview-800.webp", caption: "Earlier multi-channel DAQmx thermocouple front panel reading °C.", project: "Cone calorimeter and lab hardware", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/cone-daq-800.webp", caption: "NI 9213 thermocouple module and USB-9162 carrier in the lab.", project: "Cone calorimeter and lab hardware", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/lab-daq-wired-800.webp", caption: "Thermocouple and analyzer wiring inside the lab DAQ enclosure.", project: "Cone calorimeter and lab hardware", href: "projects/cone-calorimeter.html" }
    ]
  },
  "test-fixtures": {
    title: "Test Fixtures",
    items: [
      { img: "assets/img/instron-plates-800.webp", caption: "0.5 in aluminum compression plates used in the 18 kN FSAE basket test.", project: "Compression test plates", href: "projects/test-plates.html" },
      { img: "assets/img/lab-setup-cad-800.webp", caption: "Custom duct supports and sensor mounts for cone calorimeter testing.", project: "Cone calorimeter and lab hardware", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/drone-motor-bench-800.webp", hi: "assets/img/drone-motor-bench-800.webp", caption: "Clamp-held motor bench test for thrust and audio checks.", project: "Quadcopter drone V1 -> V2", href: "projects/drone.html" },
      { img: "assets/img/snapfit-eight-tests-800.webp", caption: "Eight printed cantilever snap-fit test pieces compared for fit and flex.", project: "Cantilever snap-fit study", href: "projects/snap-fit.html" }
    ]
  },
  "pid-tuning": {
    title: "PID Tuning",
    items: [
      { img: "assets/img/drone-v1-800.webp", caption: "V1 quadcopter tuned to stable manual and self-leveling flight.", project: "Quadcopter drone V1 -> V2", href: "projects/drone.html" },
      { img: "assets/img/drone-orientation-800.webp", hi: "assets/img/drone-orientation-800.webp", caption: "Flight controller orientation and response verification on the bench.", project: "Quadcopter drone V1 -> V2", href: "projects/drone.html" }
    ]
  },
  "data-plotting": {
    title: "Data Processing & Plotting",
    items: [
      { img: "assets/img/lv-fuse-v2-heatmap-800.webp", caption: "20 A steady-state temperature rise map comparing original 2 oz vs revised 1 oz fuse board.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/sim-energy-800.webp", caption: "FSAE endurance energy and battery sizing plot from CR30 log validation.", project: "Vehicle simulation revamp", href: "projects/vehicle-simulation.html" },
      { img: "assets/img/sim-motor-800.webp", caption: "Motor and powertrain curve output compared against 2026 competition data.", project: "Vehicle simulation revamp", href: "projects/vehicle-simulation.html" }
    ]
  },
  machining: {
    title: "Metal & Wood Machining",
    items: [
      { img: "assets/img/shop-mill-800.webp", caption: "Manual milling practice part from machine shop training.", project: "Machine shop training", href: "#more-projects" },
      { img: "assets/img/shop-turned-part-800.webp", caption: "Lathe-turned aluminum shaft and stepped features.", project: "Machine shop training", href: "#more-projects" },
      { img: "assets/img/instron-plates-800.webp", caption: "Bandsaw-cut, drilled and tapped 0.5 in aluminum compression plates.", project: "Compression test plates", href: "projects/test-plates.html" }
    ]
  },
  welding: {
    title: "Welding",
    items: [
      { img: "assets/img/shop-welding-800.webp", caption: "Shop welding practice on steel coupons.", project: "Machine shop training", href: "#more-projects" },
      { img: "assets/img/shop-welds-800.webp", caption: "Finished practice weld beads from shop training.", project: "Machine shop training", href: "#more-projects" }
    ]
  },
  "sheet-metal": {
    title: "Sheet Metal",
    items: [
      { img: "assets/img/shop-sheet-parts-800.webp", caption: "Cut and bent sheet-metal brackets from shop training.", project: "Machine shop training", href: "#more-projects" }
    ]
  },
  "3d-printing": {
    title: "3D Printing",
    items: [
      { img: "assets/img/lv-prototype-mounted-800.webp", caption: "Printed LV battery enclosure and quick-release mount prototype.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/snapfit-eight-tests-800.webp", caption: "Eight PLA cantilever snap-fit variants printed and tested.", project: "Cantilever snap-fit study", href: "projects/snap-fit.html" },
      { img: "assets/img/drone-v2-frame-800.webp", caption: "Printed PLA frame for Quadcopter V2.", project: "Quadcopter drone V1 -> V2", href: "projects/drone.html" }
    ]
  },
  soldering: {
    title: "Soldering",
    items: [
      { img: "assets/img/drone-wire-extensions-800.webp", hi: "assets/img/drone-wire-extensions-800.webp", caption: "Soldered ESC and power wire extensions on the quadcopter build.", project: "Quadcopter drone V1 -> V2", href: "projects/drone.html" },
      { img: "assets/img/ir-build-800.webp", caption: "Soldered Arduino Nano, joystick and IR LED prototype.", project: "IR fan remote", href: "projects/ir-fan-remote.html" }
    ]
  },
  python: {
    title: "Python",
    items: [
      { img: "assets/img/sim-code-solver-800.webp", caption: "Rebuilt Python lap and powertrain solver (22 laps in 2.2 s, 5.45x faster).", project: "Vehicle simulation revamp", href: "projects/vehicle-simulation.html" },
      { img: "assets/img/sim-track-800.webp", caption: "Track replay and lap telemetry generated from the Python simulation.", project: "Vehicle simulation revamp", href: "projects/vehicle-simulation.html" },
      { img: "assets/img/lv-fuse-v2-heatmap-800.webp", caption: "Steady-state finite-difference thermal and current solver in NumPy/SciPy.", project: "Low-voltage battery pack", href: "projects/lv-battery.html" },
      { img: "assets/img/workbench-home-800.webp", caption: "Local Python video-editing pipeline with Kdenlive export and scene indexing.", project: "Workbench video pipeline", href: "projects/workbench.html" },
      { img: "assets/img/novel-reader-preview-800.webp", caption: "Python scraper packaging 2,664 chapters into a standalone offline reader.", project: "Novel scraping & offline reader", href: "projects/web-scraping-reader.html" }
    ]
  },
  "cpp-arduino": {
    title: "C++ / Arduino",
    items: [
      { img: "assets/img/ir-capture-800.webp", caption: "Arduino sketch capturing raw IR pulse timings from a fan remote.", project: "IR fan remote", href: "projects/ir-fan-remote.html" },
      { img: "assets/img/ir-raw-timings-800.webp", caption: "Captured microsecond timing array replayed through an IR emitter.", project: "IR fan remote", href: "projects/ir-fan-remote.html" },
      { img: "assets/img/drone-radio-check-800.webp", hi: "assets/img/drone-radio-check-800.webp", caption: "Arduino joystick and RC link test for the quadcopter controller.", project: "Quadcopter drone V1 -> V2", href: "projects/drone.html" }
    ]
  },
  html: {
    title: "HTML",
    items: [
      { img: "assets/img/sim-ui-overview-800.webp", caption: "Local FSAE simulation comparison web app.", project: "Vehicle simulation revamp", href: "projects/vehicle-simulation.html" },
      { img: "assets/img/workbench-home-800.webp", caption: "Local Workbench web interface for video pipeline stages.", project: "Workbench video pipeline", href: "projects/workbench.html" },
      { img: "assets/img/novel-reader-preview-800.webp", caption: "Single-file offline HTML reader with saved chapter and theme settings.", project: "Novel scraping & offline reader", href: "projects/web-scraping-reader.html" }
    ]
  },
  css: {
    title: "CSS",
    items: [
      { img: "assets/img/sim-ui-overview-800.webp", caption: "Styled dark-mode simulation comparison web interface.", project: "Vehicle simulation revamp", href: "projects/vehicle-simulation.html" },
      { img: "assets/img/workbench-home-800.webp", caption: "Styled Workbench pipeline UI.", project: "Workbench video pipeline", href: "projects/workbench.html" },
      { img: "assets/img/novel-reader-preview-800.webp", caption: "Responsive typography and reading themes in the offline reader.", project: "Novel scraping & offline reader", href: "projects/web-scraping-reader.html" }
    ]
  },
  javascript: {
    title: "JavaScript",
    items: [
      { img: "assets/img/sim-ui-overview-800.webp", caption: "Interactive FSAE simulation charts, lap replay and scenario controls.", project: "Vehicle simulation revamp", href: "projects/vehicle-simulation.html" },
      { img: "assets/img/workbench-home-800.webp", caption: "Interactive job controls and scene search in the Workbench web UI.", project: "Workbench video pipeline", href: "projects/workbench.html" },
      { img: "assets/img/novel-reader-preview-800.webp", caption: "Client-side chapter navigation and localStorage state in the offline reader.", project: "Novel scraping & offline reader", href: "projects/web-scraping-reader.html" }
    ]
  }
};

function initSkillShowcase() {
  const triggers = document.querySelectorAll("[data-skill]");
  if (!triggers.length) return;
  const dialog = document.createElement("dialog");
  dialog.className = "skill-dialog";
  dialog.setAttribute("aria-labelledby", "skill-dialog-title");
  dialog.innerHTML =
    '<div class="skill-dialog__head">' +
    '<div><h3 class="skill-dialog__title" id="skill-dialog-title"></h3><p class="skill-dialog__sub"></p></div>' +
    '<button type="button" class="skill-dialog__close" aria-label="Close skill gallery">Close</button>' +
    "</div>" +
    '<div class="skill-dialog__grid"></div>';
  document.body.append(dialog);
  const titleEl = dialog.querySelector(".skill-dialog__title");
  const subEl = dialog.querySelector(".skill-dialog__sub");
  const gridEl = dialog.querySelector(".skill-dialog__grid");
  const closeBtn = dialog.querySelector(".skill-dialog__close");
  const lightbox = document.querySelector(".lightbox");

  function openSkill(key) {
    const entry = SKILL_CATALOG[key];
    if (!entry) return;
    titleEl.textContent = entry.title;
    subEl.textContent = `${entry.items.length} example${entry.items.length === 1 ? "" : "s"} across portfolio projects`;
    gridEl.innerHTML = "";
    entry.items.forEach((item) => {
      const card = document.createElement("article");
      card.className = "skill-card";
      const media = document.createElement("div");
      media.className = "skill-card__media";
      const img = document.createElement("img");
      img.src = item.img;
      img.alt = item.caption;
      img.loading = "lazy";
      img.decoding = "async";
      media.append(img);
      media.addEventListener("click", () => {
        if (!lightbox) return;
        const lbImg = lightbox.querySelector("img");
        const lbCap = lightbox.querySelector("figcaption, p");
        if (lbImg) lbImg.src = item.hi || item.img.replace("-800.webp", "-1600.webp");
        if (lbCap) lbCap.textContent = `${item.project}: ${item.caption}`;
        lightbox.showModal();
      });
      const body = document.createElement("div");
      body.className = "skill-card__body";
      const cap = document.createElement("p");
      cap.className = "skill-card__caption";
      cap.textContent = item.caption;
      const link = document.createElement("a");
      link.className = "skill-card__link";
      link.href = item.href;
      link.textContent = `${item.project} →`;
      link.addEventListener("click", () => dialog.close());
      body.append(cap, link);
      card.append(media, body);
      gridEl.append(card);
    });
    dialog.showModal();
  }

  triggers.forEach((btn) => {
    btn.addEventListener("click", () => openSkill(btn.dataset.skill));
  });
  closeBtn.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
}

// Brief portfolio page: filterable overview (defaults to All so every project is visible at once).
function initBriefGrid() {
  document.querySelectorAll("[data-brief]").forEach((root) => {
    const buttons = [...root.querySelectorAll("[data-brief-filter]")];
    const cards = [...root.querySelectorAll("[data-brief-card]")];
    const countEl = root.querySelector(".brief__count");

    const applyFilter = (filter) => {
      let visible = 0;
      cards.forEach((card) => {
        const group = card.dataset.briefGroup;
        const match = filter === "all" || group === filter;
        card.hidden = !match;
        if (match) {
          visible += 1;
        } else {
          card.querySelectorAll("video").forEach((v) => v.pause());
        }
      });
      root.querySelectorAll("[data-brief-group-section]").forEach((sec) => {
        const anyVisible = [...sec.querySelectorAll("[data-brief-card]")].some((c) => !c.hidden);
        sec.hidden = !anyVisible;
      });
      buttons.forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.briefFilter === filter)),
      );
      if (countEl) countEl.textContent = `${visible} project${visible === 1 ? "" : "s"}`;
    };

    buttons.forEach((btn) =>
      btn.addEventListener("click", () => applyFilter(btn.dataset.briefFilter)),
    );
    applyFilter("all");
  });
}

initHeader();
initThemeToggle();
initHeroSlides();
initBuildsGrid();
initBriefGrid();
initTabs();
initNav();
initMediaGalleries();
initAutoplayVideos();
initVideoSoundToggles();
initProjectSidebar();
initSkillShowcase();
initSectionSpy("[data-chapter], .sq-project, .sq-more, .sq-before", ".rail a");
initSectionSpy(".prose section[id]", ".toc a");
initBriefTimeline();
initHoverVideos();
initLightbox();
