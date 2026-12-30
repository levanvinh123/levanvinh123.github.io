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
    if (metaTheme) metaTheme.setAttribute("content", isDark ? "#0d1118" : "#ffffff");
  };
  syncTheme();
  button.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem("theme", root.dataset.theme);
    syncTheme();
  });
}

// Hero slides (images & video) crossfade every few seconds (first slide only with reduced motion).
function initHeroSlides() {
  const slides = [...document.querySelectorAll(".hero__slides > img, .hero__slides > video")];
  if (slides.length < 2 || reduceMotion) return;
  let current = 0;

  const activate = (el) => {
    if (el.tagName === "VIDEO") {
      el.muted = true;
      el.defaultMuted = true;
      el.playsInline = true;
      el.currentTime = 0;
      el.play().catch(() => {});
    } else {
      el.loading = "eager";
    }
    el.classList.add("is-on");
  };

  const deactivate = (el) => {
    el.classList.remove("is-on");
    if (el.tagName === "VIDEO") {
      el.pause();
    }
  };

  setInterval(() => {
    if (document.hidden) return;
    deactivate(slides[current]);
    current = (current + 1) % slides.length;
    activate(slides[current]);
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
    if (window.innerWidth > 900 && nav.classList.contains("is-open")) setOpen(false);
  });
}

// Videos play muted while on screen (including mobile/phone), respecting reduced motion.
function initAutoplayVideos() {
  const videos = [...document.querySelectorAll("video")].filter(
    (v) => !v.closest(".lightbox") && !v.closest(".hero__slides") && v.dataset.galleryManaged !== "1",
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
    let hideTimer = null;
    let railHovered = false;
    const ol = nav.querySelector("ol");

    const syncRailOverlap = () => {
      if (!ol || window.innerWidth <= 900) {
        nav.classList.remove("rail--auto", "is-scrolling");
        return;
      }
      const wrap = document.querySelector(".sq-projects .wrap, main .wrap");
      const railW = ol.offsetWidth || 180;
      const rightPad = Math.min(14, Math.max(10, window.innerWidth * 0.01));
      const railLeft = window.innerWidth - rightPad - railW;
      const wrapRight = wrap ? wrap.getBoundingClientRect().right : window.innerWidth - 220;
      const overlaps = wrapRight > railLeft - 12;
      nav.classList.toggle("rail--auto", overlaps);
      if (!overlaps) {
        clearTimeout(hideTimer);
        nav.classList.remove("is-scrolling");
      }
    };

    const revealOnScroll = () => {
      const box = band.getBoundingClientRect();
      nav.classList.toggle("is-past", box.bottom < 360);
      if (!nav.classList.contains("rail--auto")) return;
      nav.classList.add("is-scrolling");
      clearTimeout(hideTimer);
      if (!railHovered) {
        hideTimer = setTimeout(() => {
          nav.classList.remove("is-scrolling");
        }, 2500);
      }
    };

    nav.addEventListener("pointerenter", () => {
      railHovered = true;
      clearTimeout(hideTimer);
    });
    nav.addEventListener("pointerleave", () => {
      railHovered = false;
      if (nav.classList.contains("rail--auto") && nav.classList.contains("is-scrolling")) {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
          nav.classList.remove("is-scrolling");
        }, 2500);
      }
    });

    syncRailOverlap();
    window.addEventListener("scroll", revealOnScroll, { passive: true });
    window.addEventListener("resize", syncRailOverlap);
  }
}

// Open any collapsible <details> targeted directly by a URL hash (e.g. #snap-fit-study).
function initHashDetails() {
  const openTarget = () => {
    const id = location.hash.slice(1);
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    const details = target.tagName === "DETAILS" ? target : target.closest("details");
    if (details) details.open = true;
  };
  openTarget();
  window.addEventListener("hashchange", openTarget);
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
    const stage = card.querySelector(".build-card__stage, .sq-tile__media, .wall-card__media") || card;
    const cap = card.querySelector(".build-card__cap, .sq-tile__copy p, .wall-card__cap");
    let counter = null;
    if (stage.classList.contains("wall-card__media")) {
      counter = document.createElement("span");
      counter.className = "wall-card__counter mono";
      counter.setAttribute("aria-hidden", "true");
      stage.append(counter);
    }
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
      if (counter) {
        counter.textContent = `${index + 1} / ${slides.length}`;
      }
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
  layout.classList.add("project-layout--toggleable");

  // The button gets its own row above the scrolling panel, so it never sits on top of text.
  const panel = document.createElement("div");
  panel.className = "sidebar-panel";
  panel.id = "project-sidebar";
  panel.append(...sidebar.childNodes);
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "project-sidebar-toggle";
  toggle.setAttribute("aria-controls", panel.id);
  toggle.innerHTML =
    '<span class="project-sidebar-toggle__arrow" aria-hidden="true"></span><span class="project-sidebar-toggle__text"></span>';
  const text = toggle.querySelector(".project-sidebar-toggle__text");
  sidebar.append(toggle, panel);

  let collapsed = window.matchMedia("(max-width: 900px)").matches;
  try {
    const saved = localStorage.getItem("project-sidebar-hidden");
    if (saved !== null) collapsed = saved === "true";
  } catch {}
  function render() {
    layout.classList.toggle("is-sidebar-hidden", collapsed);
    panel.hidden = collapsed;
    toggle.setAttribute("aria-expanded", String(!collapsed));
    text.textContent = collapsed ? "Show sidebar" : "Hide sidebar";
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

// Project pages: a thin line under the header shows how far down the page you are,
// and a button brings you back to the top.
function initReadingTools() {
  if (!document.querySelector(".project-layout")) return;
  const line = document.createElement("div");
  line.className = "read-progress";
  line.setAttribute("aria-hidden", "true");
  document.querySelector(".site-header")?.append(line);

  const top = document.createElement("button");
  top.type = "button";
  top.className = "to-top";
  top.setAttribute("aria-label", "Back to top");
  top.textContent = "↑";
  top.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    document.querySelector(".wordmark")?.focus({ preventScroll: true });
  });
  document.body.append(top);

  let ticking = false;
  const update = () => {
    ticking = false;
    const room = document.documentElement.scrollHeight - window.innerHeight;
    line.style.transform = `scaleX(${room > 0 ? Math.min(1, window.scrollY / room) : 0})`;
    top.classList.toggle("is-shown", window.scrollY > window.innerHeight * 1.5);
  };
  const queue = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };
  update();
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
}

// "Save as PDF" under the contents list: opens the browser's print window with the print layout.
function initPrint() {
  const panel = document.querySelector(".sidebar-panel");
  if (!panel) return;
  const root = document.documentElement;
  let theme = null;
  // paper is always the light version, also when someone presses Ctrl+P
  window.addEventListener("beforeprint", () => {
    theme ??= root.dataset.theme;
    root.dataset.theme = "light";
  });
  window.addEventListener("afterprint", () => {
    if (theme) root.dataset.theme = theme;
    theme = null;
  });

  const button = document.createElement("button");
  button.type = "button";
  button.className = "print-link";
  button.textContent = "Save as PDF";
  button.addEventListener("click", async () => {
    button.disabled = true;
    button.textContent = "Preparing…";
    // pictures further down have not loaded yet; fetch them so none print blank
    const images = [...document.querySelectorAll("main img")].filter(
      (img) => !img.closest("details:not([open])"),
    );
    images.forEach((img) => (img.loading = "eager"));
    await Promise.race([
      Promise.allSettled(images.map((img) => img.decode())),
      new Promise((done) => setTimeout(done, 8000)),
    ]);
    button.disabled = false;
    button.textContent = "Save as PDF";
    window.print();
  });
  panel.append(button);
}

// Phones and tablets have no side index, so a "Sections" button beside Menu opens the same list.
// The laptop layout never shows it.
function initSectionMenu() {
  const source = document.querySelector(".toc ol, .rail ol");
  const menuButton = document.querySelector(".nav-toggle");
  if (!source || !menuButton) return;
  const menu = document.createElement("nav");
  menu.className = "section-menu";
  menu.setAttribute("aria-label", "Sections");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "icon-button section-menu__button";
  button.textContent = "Sections";
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "section-menu-list");
  const list = document.createElement("ol");
  list.className = "section-menu__list";
  list.id = "section-menu-list";
  list.hidden = true;
  const links = [...source.querySelectorAll("a")].map((from) => {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = from.getAttribute("href");
    link.innerHTML = from.innerHTML;
    item.append(link);
    list.append(item);
    return { from, link };
  });
  menu.append(button, list);
  menuButton.before(menu);

  const isOpen = () => !list.hidden;
  const setOpen = (open) => {
    // mark the same section as the side index does
    links.forEach(({ from, link }) =>
      link.setAttribute("aria-current", from.getAttribute("aria-current") || "false"),
    );
    // only one of the two lists is open at a time; this click must come before ours opens,
    // because any click outside an open section list closes it
    if (open && menuButton.getAttribute("aria-expanded") === "true") menuButton.click();
    list.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", () => setOpen(!isOpen()));
  list.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });
  document.addEventListener("click", (event) => {
    if (isOpen() && !menu.contains(event.target)) setOpen(false);
  });
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) {
      setOpen(false);
      button.focus();
    }
  });
}

// First visit on a phone: a short note under the top bar says what Menu holds. It shows once.
function initMenuHint() {
  const tools = document.querySelector(".header-tools");
  if (!tools || !window.matchMedia("(max-width: 900px)").matches) return;
  try {
    if (localStorage.getItem("menu-hint-seen")) return;
    localStorage.setItem("menu-hint-seen", "1");
  } catch {
    return; // without storage it would come back on every page
  }
  const hint = document.createElement("p");
  hint.className = "menu-hint";
  hint.textContent = "Tap Menu for Portfolio, About and Resume";
  tools.append(hint);
  const close = () => hint.remove();
  setTimeout(close, 7000);
  document.addEventListener("click", close, { once: true });
}

// "On this page": mark the section being read and keep its link in view inside the sidebar.
// Works from the links, so it follows sub-headings (h3) as well as whole sections.
function initContents() {
  const entries = [...document.querySelectorAll(".toc a[href^='#']")]
    .map((link) => ({ link, target: document.getElementById(link.hash.slice(1)) }))
    .filter((entry) => entry.target);
  if (!entries.length) return;
  const panel = document.querySelector(".sidebar-panel");
  let current = null;
  let ticking = false;

  const update = () => {
    ticking = false;
    const line = window.innerHeight * 0.4;
    const passed = entries.filter(({ target }) => target.getBoundingClientRect().top <= line);
    const atEnd =
      window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
    const next = atEnd ? entries.at(-1) : passed.at(-1) || entries[0];
    if (next === current) return;
    current = next;
    entries.forEach(({ link }) => link.setAttribute("aria-current", String(link === next.link)));
    if (!panel || panel.hidden || panel.scrollHeight <= panel.clientHeight) return;
    const box = panel.getBoundingClientRect();
    const row = next.link.getBoundingClientRect();
    if (row.top < box.top + 8 || row.bottom > box.bottom - 40) {
      panel.scrollTo({
        top: panel.scrollTop + row.top - box.top - box.height / 2,
        behavior: reduceMotion ? "auto" : "smooth",
      });
    }
  };
  const queue = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };
  update();
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
}

const SKILL_CATALOG = {
  solidworks: {
    title: "SolidWorks",
    items: [
      { img: "assets/img/lv-battery-v8-800.webp", caption: "3S3P low-voltage battery pack enclosure, lid seal and quick-release mount.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-v10-internal-800.webp", caption: "Internal cell retention, TPU bottom cushion and balance connector clearances.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/snapfit-cad-08-800.webp", caption: "Cantilever snap-fit hook geometry iterated across eight arm thickness and taper tests.", project: "Snap-Fit Joint Study", href: "projects/snap-fit.html" },
      { img: "assets/img/speaker-cad-800.webp", caption: "Modular portable speaker assembly with bayonet twist-lock housing.", project: "Modular Portable Speakers", href: "projects/speakers.html" },
      { img: "assets/img/speaker-drawing-mainframe-1-800.webp", caption: "Production engineering drawing for the speaker mainframe.", project: "Modular Portable Speakers", href: "projects/speakers.html" },
      { img: "assets/img/lab-setup-cad-800.webp", caption: "Duct supports, sampling-line hardware and sensor mounts for the fire lab.", project: "Cone Calorimetry & LabVIEW Dashboard", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/drone-v2-frame-800.webp", caption: "Quadcopter V2 PLA frame designed around salvaged motors, ESCs and flight controller.", project: "Quadcopter Drone", href: "projects/drone.html" }
    ]
  },
  inventor: {
    title: "Autodesk Inventor",
    items: [
      { img: "assets/img/ftc-robot-800.webp", caption: "FTC robot and intake manufacturing CAD work.", project: "Before Iowa State (FTC)", href: "#background" },
      { img: "assets/img/cad-dispenser-800.webp", caption: "Mechanism assembly modeled in Autodesk Inventor.", project: "More projects", href: "#projects" },
      { img: "assets/img/cam-fixture-800.webp", caption: "Cam fixture assembly modeled in Autodesk Inventor.", project: "More projects", href: "#projects" }
    ]
  },
  altium: {
    title: "Altium Designer",
    items: [
      { img: "assets/img/charger-3d-800.webp", caption: "Rev 4 100×100 mm 4-layer smart Li-ion charger PCB in Altium Designer.", project: "2–5S Smart Li-ion Charger (Rev 4)", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-angle-800.webp", caption: "Rev 4 angled 3D view showing stacked 2S–5S sockets, XT60, press knob and STOP switch.", project: "2–5S Smart Li-ion Charger (Rev 4)", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-top-800.webp", caption: "Rev 4 top copper layer with power pours, Kelvin current sensing and corner balancing blocks.", project: "2–5S Smart Li-ion Charger (Rev 4)", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-mid1-800.webp", caption: "Rev 4 Layer 2 solid ground return plane under 400 kHz buck-boost loops.", project: "2–5S Smart Li-ion Charger (Rev 4)", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-mid2-800.webp", caption: "Rev 4 Layer 3 internal power planes and guarded signal buses.", project: "2–5S Smart Li-ion Charger (Rev 4)", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-bottom-800.webp", caption: "Rev 4 Layer 4 bottom copper thermal spreading and clean crossings.", project: "2–5S Smart Li-ion Charger (Rev 4)", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-sch-overview-800.webp", caption: "Rev 4 hierarchical schematic overview linking USB-C PD, buck-boost, cutoff, sensing, analog backup and ESP32-S3.", project: "2–5S Smart Li-ion Charger (Rev 4)", href: "projects/battery-charger.html" },
      { img: "assets/img/charger-sch-backup-800.webp", caption: "Rev 4 Sheet 5 independent analog ~4.3 V / ~89 °C backup comparator circuit.", project: "2–5S Smart Li-ion Charger (Rev 4)", href: "projects/battery-charger.html" },
      { img: "assets/img/lv-fuse-v2-3d-800.webp", caption: "Revised 1 oz two-sided fuse board with nine 15 A fuses, M2.5 keepouts and 97 vias.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-fuse-v2-top-800.webp", caption: "Top copper layer (~60% coverage) with full-copper fuse pad connections.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-fuse-v2-bottom-800.webp", caption: "Bottom copper layer (~74% coverage) sharing current and heat through 97 vias.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-fuse-schematic-800.webp", caption: "Fuse board schematic connecting cell terminals B1 to B9, balance header and POS+ output.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" }
    ]
  },
  blender: {
    title: "Blender",
    items: [
      { img: "assets/img/speaker-blender-layout-800.webp", caption: "Scene layout and camera framing for the modular speaker animation.", project: "Modular Portable Speakers", href: "projects/speakers.html" },
      { img: "assets/img/speaker-blender-bayonet-rig-800.webp", caption: "Bayonet twist-lock rig animated to demonstrate two-speaker locking.", project: "Modular Portable Speakers", href: "projects/speakers.html" },
      { img: "assets/img/speaker-blender-shaders-800.webp", caption: "Procedural material and shader node setup for enclosure surfaces.", project: "Modular Portable Speakers", href: "projects/speakers.html" },
      { img: "assets/img/speaker-blender-rendered-800.webp", caption: "Final rendered frame from the 1080p speaker animation.", project: "Modular Portable Speakers", href: "projects/speakers.html" }
    ]
  },
  ansys: {
    title: "Ansys",
    items: [
      { img: "assets/img/lv-ansys-model-800.webp", caption: "Sealed hanging-pack thermal CFD model combining SolidWorks enclosure, cells, mount and two-sided Altium PCB.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-cells-board-800.webp", caption: "Simulated cell (~36 °C) and fuse-board (~47 °C) temperatures after 25 min at 15 A.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-slice-temp-800.webp", caption: "Midplane temperature slice showing heat rising along the upright fuse board.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-slice-air-800.webp", caption: "Midplane air-speed slice (< 0.06 m/s) inside the sealed enclosure.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-board-temp-800.webp", caption: "Fuse-board surface contour showing the ~47 °C simulated hot spot at 15 A.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-warmup-800.webp", caption: "25-minute simulated warm-up curve for fuse board and cells at 15 A.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/lv-ansys-compare-800.webp", caption: "Original 2 oz (~54 °C) vs. revised 1 oz two-sided board (~47 °C) at 20 A in Icepak.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" }
    ]
  },
  labview: {
    title: "LabVIEW & NI DAQ",
    items: [
      { img: "assets/img/labview-sensors-controls-800.webp", caption: "Sensors project live controls, channel overview and visible simulated-data banner.", project: "Cone Calorimetry & LabVIEW Dashboard", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/labview-sensors-all-graphs-800.webp", caption: "All nine source history plots updating together with probe names in legends (simulated data).", project: "Cone Calorimetry & LabVIEW Dashboard", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/labview-sensors-diagram-800.webp", caption: "Full native LabVIEW G block diagram for Sensors project.vi.", project: "Cone Calorimetry & LabVIEW Dashboard", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/labview-modules/read-thermocouple-g/diagram.webp", caption: "Native NI-DAQmx Type K thermocouple create, multi-channel read and clear task subVI.", project: "Cone Calorimetry & LabVIEW Dashboard", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/labview-modules/build-elapsed-plots-g24b/diagram.webp", caption: "True XY elapsed-time plot builder using retained successful-read timestamps.", project: "Cone Calorimetry & LabVIEW Dashboard", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/cone-labview-800.webp", caption: "Earlier multi-channel DAQmx thermocouple front panel reading °C.", project: "Cone Calorimetry & LabVIEW Dashboard", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/cone-daq-800.webp", caption: "NI 9213 thermocouple module and USB-9162 carrier in the lab.", project: "Cone Calorimetry & LabVIEW Dashboard", href: "projects/cone-calorimeter.html" },
      { img: "assets/img/lab-daq-wired-800.webp", caption: "Thermocouple and analyzer wiring inside the lab DAQ enclosure.", project: "Cone Calorimetry & LabVIEW Dashboard", href: "projects/cone-calorimeter.html" }
    ]
  },
  python: {
    title: "Python",
    items: [
      { img: "assets/img/sim-code-solver-800.webp", caption: "Rebuilt Python lap and powertrain solver running 22 laps in about 2.2 s (~5.5× faster).", project: "Vehicle Simulation Revamp", href: "projects/vehicle-simulation.html" },
      { img: "assets/img/sim-track-800.webp", caption: "Track replay and lap telemetry generated from the Python simulation.", project: "Vehicle Simulation Revamp", href: "projects/vehicle-simulation.html" },
      { img: "assets/img/lv-fuse-v2-heatmap-800.webp", caption: "Steady-state finite-difference thermal and current solver in NumPy/SciPy.", project: "Low-Voltage Battery Pack", href: "projects/lv-battery.html" },
      { img: "assets/img/workbench-home-800.webp", caption: "Local Python video-editing pipeline with Kdenlive export and scene indexing.", project: "Workbench", href: "projects/workbench.html" },
      { img: "assets/img/novel-reader-preview-800.webp", caption: "Python scraper packaging ~2,660 chapters into a standalone offline reader.", project: "Novel Scraping & Offline Reader", href: "projects/web-scraping-reader.html" }
    ]
  },
  "cpp-arduino": {
    title: "C++ / Arduino",
    items: [
      { img: "assets/img/ir-capture-800.webp", caption: "Arduino sketch capturing raw IR pulse timings from a fan remote.", project: "IR Fan Remote", href: "projects/ir-fan-remote.html" },
      { img: "assets/img/ir-raw-timings-800.webp", caption: "Captured microsecond timing array replayed through an IR emitter.", project: "IR Fan Remote", href: "projects/ir-fan-remote.html" },
      { img: "assets/img/drone-radio-check-800.webp", hi: "assets/img/drone-radio-check-800.webp", caption: "Arduino joystick and RC link test for the quadcopter controller.", project: "Quadcopter Drone", href: "projects/drone.html" }
    ]
  },
  html: {
    title: "HTML",
    items: [
      { img: "assets/img/sim-ui-overview-800.webp", caption: "Local FSAE simulation comparison web app.", project: "Vehicle Simulation Revamp", href: "projects/vehicle-simulation.html" },
      { img: "assets/img/workbench-home-800.webp", caption: "Local Workbench web interface for video pipeline stages.", project: "Workbench", href: "projects/workbench.html" },
      { img: "assets/img/novel-reader-preview-800.webp", caption: "Single-file offline HTML reader with saved chapter and theme settings.", project: "Novel Scraping & Offline Reader", href: "projects/web-scraping-reader.html" }
    ]
  },
  css: {
    title: "CSS",
    items: [
      { img: "assets/img/sim-ui-overview-800.webp", caption: "Styled dark-mode simulation comparison web interface.", project: "Vehicle Simulation Revamp", href: "projects/vehicle-simulation.html" },
      { img: "assets/img/workbench-home-800.webp", caption: "Styled Workbench pipeline UI.", project: "Workbench", href: "projects/workbench.html" },
      { img: "assets/img/novel-reader-preview-800.webp", caption: "Responsive typography and reading themes in the offline reader.", project: "Novel Scraping & Offline Reader", href: "projects/web-scraping-reader.html" }
    ]
  },
  javascript: {
    title: "JavaScript",
    items: [
      { img: "assets/img/sim-ui-overview-800.webp", caption: "Interactive FSAE simulation charts, lap replay and scenario controls.", project: "Vehicle Simulation Revamp", href: "projects/vehicle-simulation.html" },
      { img: "assets/img/workbench-home-800.webp", caption: "Interactive job controls and scene search in the Workbench web UI.", project: "Workbench", href: "projects/workbench.html" },
      { img: "assets/img/novel-reader-preview-800.webp", caption: "Client-side chapter navigation and localStorage state in the offline reader.", project: "Novel Scraping & Offline Reader", href: "projects/web-scraping-reader.html" }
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
initContents();
initReadingTools();
initPrint();
initSectionMenu();
initMenuHint();
initBriefTimeline();
initHoverVideos();
initHashDetails();
initLightbox();
