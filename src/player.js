// The player: your own tracks with a 1-bit visualizer, plus an optional tab with a
// playlist from Apple Music, Spotify, YouTube or SoundCloud. Plain DOM, no framework.

import { embedFor } from "./embed.js";
import { labelsFor } from "./labels.js";
import { injectStyles } from "./styles.js";
import { createVisualizer } from "./visualizer.js";

const DEFAULTS = {
  tracks: [], // [{ title, src, artist? }]
  playlist: "", // share link of a playlist; adds the second tab
  lang: null, // "en" | "es"; null = the page's language
  labels: null, // replace any of the words (see labels.js)
  artist: "", // shown on lock screens when a track has no artist of its own
  visualizer: true,
  pixelSize: 3, // screen pixels per visualizer pixel
  bars: 12, // visualizer height, in its own pixels
  tab: null, // "mine" | "faves" to open on; null = mine if there are tracks
};

// pixel icons on a 9×9 grid
const ICONS = {
  play: "M1 0h1v1h1v1h1v1h1v1h1v1H5v1H4v1H3v1H2v1H1z",
  pause: "M1 0h2v9H1zM5 0h2v9H5z",
  prev: "M0 0h2v9H0zM6 0h1v9H6V8H5V7H4V6H3V3h1V2h1V1h1z",
  next: "M7 0h2v9H7zM1 0h1v1h1v1h1v1h1v3H4v1H3v1H2v1H1z",
};
const icon = (d) =>
  `<svg viewBox="0 0 9 9" aria-hidden="true" shape-rendering="crispEdges" fill="currentColor"><path d="${d}"/></svg>`;

const clock = (s) =>
  !Number.isFinite(s) || s < 0 ? "0:00" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const fill = (text, x) => String(text).replace("{x}", x);

// Browsers silence audio from other sites once a page analyses it, so the
// visualizer only connects when every track is on this site.
const allLocal = (list) =>
  typeof location !== "undefined" &&
  list.every((t) => {
    try {
      return new URL(t.src, location.href).origin === location.origin;
    } catch {
      return false;
    }
  });

// Only one player sounds at a time: the one that starts playing pauses the others, and
// takes over the lock-screen controls (the page has only one set).
let active = null;
let ids = 0;

const sameTracks = (a, b) =>
  a.length === b.length && a.every((t, i) => t.src === b[i].src && t.title === b[i].title && t.artist === b[i].artist);

/**
 * Builds the player inside `container`.
 * @param {HTMLElement} container
 * @param {Partial<typeof DEFAULTS>} [options]
 */
export function createPlayer(container, options = {}) {
  let opts = { ...DEFAULTS, ...options };
  let tracks = (opts.tracks || []).filter((t) => t && t.src);
  let index = 0;
  let tab = opts.tab || (tracks.length || !opts.playlist ? "mine" : "faves");
  let embedOpen = false;
  let audioCtx = null;
  let destroyed = false;
  const me = {};
  const id = `dp${++ids}`;

  injectStyles(container);
  const root = document.createElement("div");
  root.className = "dp";
  root.setAttribute("role", "region");
  root.innerHTML = `
    <div class="dp-tabs" role="tablist">
      <button type="button" role="tab" data-tab="mine" id="${id}-tab-mine" aria-controls="${id}-mine"></button>
      <button type="button" role="tab" data-tab="faves" id="${id}-tab-faves" aria-controls="${id}-faves"></button>
    </div>
    <div class="dp-panel" data-panel="mine" id="${id}-mine">
      <div class="dp-viz"><canvas aria-hidden="true"></canvas></div>
      <div class="dp-now"><p class="dp-title"></p><p class="dp-time"></p></div>
      <input class="dp-seek" type="range" min="0" max="0" step="0.1" value="0">
      <div class="dp-buttons">
        <button type="button" data-act="prev">${icon(ICONS.prev)}</button>
        <button type="button" data-act="toggle" class="dp-main"></button>
        <button type="button" data-act="next">${icon(ICONS.next)}</button>
      </div>
      <ol class="dp-list"></ol>
      <p class="dp-note dp-empty"></p>
    </div>
    <div class="dp-panel" data-panel="faves" id="${id}-faves"></div>`;
  container.appendChild(root);

  const $ = (sel) => root.querySelector(sel);
  const ui = {
    tabs: $(".dp-tabs"),
    tabMine: $('[data-tab="mine"]'),
    tabFaves: $('[data-tab="faves"]'),
    mine: $('[data-panel="mine"]'),
    faves: $('[data-panel="faves"]'),
    viz: $(".dp-viz"),
    title: $(".dp-title"),
    time: $(".dp-time"),
    seek: $(".dp-seek"),
    prev: $('[data-act="prev"]'),
    toggle: $('[data-act="toggle"]'),
    next: $('[data-act="next"]'),
    list: $(".dp-list"),
    empty: $(".dp-empty"),
    now: $(".dp-now"),
    buttons: $(".dp-buttons"),
  };

  const audio = new Audio();
  audio.preload = "metadata";
  const viz = createVisualizer(ui.viz.querySelector("canvas"), { pixelSize: opts.pixelSize, height: opts.bars });

  const words = () =>
    labelsFor(
      // inside a shadow root, look from the element that holds it
      opts.lang || (container.host ?? container).closest?.("[lang]")?.getAttribute("lang") || document.documentElement.lang,
      opts.labels,
    );

  // ---- drawing the controls from the current state

  function renderTime() {
    const t = audio.currentTime, d = audio.duration;
    const count = tracks.length > 1 ? `  ·  ${index + 1}/${tracks.length}` : "";
    ui.time.textContent = `${clock(t)} / ${clock(d)}${count}`;
    ui.seek.max = Number.isFinite(d) ? String(d) : "0";
    ui.seek.value = String(t);
    ui.seek.setAttribute("aria-valuetext", `${clock(t)} / ${clock(d)}`);
  }

  function renderList() {
    ui.list.textContent = "";
    if (tracks.length < 2) return;
    tracks.forEach((t, i) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = t.title || `Track ${i + 1}`;
      b.addEventListener("click", () => select(i, true));
      li.appendChild(b);
      ui.list.appendChild(li);
    });
  }

  function renderFaves() {
    const w = words();
    const embed = embedFor(opts.playlist);
    // an open embed stays as it is (rebuilding it would stop what it's playing)
    const open = ui.faves.querySelector("iframe");
    if (embedOpen && embed && open?.src === embed.src) {
      open.title = w.favesTitle;
      return;
    }
    ui.faves.textContent = "";
    if (!embed) {
      const p = document.createElement("p");
      p.className = "dp-note";
      p.textContent = w.noPlaylist;
      ui.faves.appendChild(p);
      return;
    }
    if (embedOpen) {
      const f = document.createElement("iframe");
      f.className = "dp-embed";
      f.src = embed.src;
      f.height = String(embed.height);
      f.title = w.favesTitle;
      f.loading = "lazy";
      f.allow = "autoplay *; encrypted-media *; fullscreen *; clipboard-write";
      ui.faves.appendChild(f);
      return;
    }
    if (w.favesText) {
      const p = document.createElement("p");
      p.className = "dp-note";
      p.textContent = w.favesText;
      ui.faves.appendChild(p);
    }
    const b = document.createElement("button");
    b.type = "button";
    b.className = "dp-load";
    b.textContent = fill(w.load, embed.service);
    // the service's player only loads when asked, so it costs nothing until then
    b.addEventListener("click", () => {
      embedOpen = true;
      renderFaves();
    });
    const note = document.createElement("p");
    note.className = "dp-small";
    note.textContent = fill(w.loadNote, embed.service);
    ui.faves.append(b, note);
  }

  function render() {
    const w = words();
    const both = tracks.length > 0 && !!embedFor(opts.playlist);
    root.setAttribute("aria-label", w.region);
    ui.tabs.hidden = !both;
    ui.tabMine.textContent = w.mine;
    ui.tabFaves.textContent = w.faves;
    // the tab pattern: the chosen tab is the one in the Tab order, the arrows move between them
    for (const [b, name, panel] of [[ui.tabMine, "mine", ui.mine], [ui.tabFaves, "faves", ui.faves]]) {
      b.setAttribute("aria-selected", String(tab === name));
      b.tabIndex = tab === name ? 0 : -1;
      // with a single panel there are no tabs, so it isn't a tab panel either
      if (both) {
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", b.id);
      } else {
        panel.removeAttribute("role");
        panel.removeAttribute("aria-labelledby");
      }
    }
    // with only a playlist, it's the whole player; with only tracks, the tab is hidden
    const showMine = both ? tab === "mine" : tracks.length > 0 || !opts.playlist;
    ui.mine.hidden = !showMine;
    ui.faves.hidden = showMine;

    const has = tracks.length > 0;
    for (const el of [ui.viz, ui.now, ui.seek, ui.buttons]) el.hidden = !has;
    ui.viz.hidden = !has || !opts.visualizer || !viz.available;
    ui.empty.hidden = has;
    ui.empty.textContent = w.empty;
    ui.prev.hidden = ui.next.hidden = ui.list.hidden = tracks.length < 2;
    ui.prev.setAttribute("aria-label", w.prev);
    ui.next.setAttribute("aria-label", w.next);
    ui.toggle.setAttribute("aria-label", audio.paused ? w.play : w.pause);
    ui.toggle.innerHTML = icon(audio.paused ? ICONS.play : ICONS.pause);
    ui.seek.setAttribute("aria-label", w.seek);

    const t = tracks[index];
    ui.title.textContent = t ? t.title || "" : "";
    [...ui.list.querySelectorAll("button")].forEach((b, i) => {
      if (i === index) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
    renderTime();
  }

  // ---- playing

  function setMeta() {
    if (active && active !== me) return; // another player has the lock screen
    const t = tracks[index];
    if (!t || typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title || "", artist: t.artist || opts.artist || "" });
    } catch {
      /* not supported */
    }
  }

  function select(i, play) {
    if (!tracks.length) return;
    index = ((i % tracks.length) + tracks.length) % tracks.length;
    const keep = play ?? !audio.paused;
    audio.src = tracks[index].src;
    setMeta();
    render();
    if (keep) start();
  }

  function start() {
    if (!tracks.length) return;
    if (!audio.src) select(index, false);
    // the analyser can only be made after a click (the browser's rule for sound)
    if (opts.visualizer && viz.available && !audioCtx && typeof AudioContext !== "undefined" && allLocal(tracks)) {
      try {
        audioCtx = new AudioContext();
        const src = audioCtx.createMediaElementSource(audio);
        const an = audioCtx.createAnalyser();
        an.fftSize = 256;
        an.smoothingTimeConstant = 0.75;
        src.connect(an);
        an.connect(audioCtx.destination);
        viz.connect(an);
      } catch {
        /* no visualizer; the music still plays */
      }
    }
    audioCtx?.resume?.();
    audio.play().catch(() => {});
  }

  const toggle = () => (audio.paused ? start() : audio.pause());

  // ---- events

  const on = (el, type, fn) => el.addEventListener(type, fn);
  on(ui.tabMine, "click", () => ((tab = "mine"), render()));
  on(ui.tabFaves, "click", () => ((tab = "faves"), render()));
  on(ui.tabs, "keydown", (e) => {
    const order = ["mine", "faves"];
    const at = order.indexOf(tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: order.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    tab = order[(to + order.length) % order.length];
    render();
    (tab === "mine" ? ui.tabMine : ui.tabFaves).focus();
  });
  on(ui.toggle, "click", toggle);
  on(ui.prev, "click", () => select(index - 1));
  on(ui.next, "click", () => select(index + 1));
  on(ui.seek, "input", () => {
    audio.currentTime = Number(ui.seek.value);
    renderTime();
  });
  on(audio, "timeupdate", renderTime);
  on(audio, "loadedmetadata", renderTime);
  on(audio, "durationchange", renderTime);
  on(audio, "play", () => {
    if (active && active !== me) active.pause();
    active = me;
    claimSession();
    viz.setRunning(true);
    render();
  });
  on(audio, "pause", () => {
    viz.setRunning(false);
    render();
  });
  on(audio, "ended", () => {
    if (tracks.length > 1 && index < tracks.length - 1) select(index + 1, true);
    else if (tracks.length > 1) select(0, false); // back to the start, stopped
  });

  const session = typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null;
  const handlers = {
    play: () => start(),
    pause: () => audio.pause(),
    previoustrack: () => select(index - 1),
    nexttrack: () => select(index + 1),
  };
  const setHandlers = (on) => {
    for (const [k, fn] of Object.entries(handlers)) {
      try {
        session?.setActionHandler(k, on ? fn : null);
      } catch {
        /* action not supported */
      }
    }
  };
  // the lock-screen controls follow the player that's playing
  function claimSession() {
    setMeta();
    setHandlers(true);
  }
  me.pause = () => audio.pause();

  // page language changes (a language switch) update the words
  const langWatch =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver(() => {
          if (!opts.lang) {
            render();
            renderFaves();
          }
        })
      : null;
  langWatch?.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  renderList();
  if (tracks.length) {
    audio.src = tracks[0].src;
    setMeta();
  }
  renderFaves();
  render();

  return {
    /** Change any option; the rest keep their values. A playing track keeps playing if it's still listed. */
    update(next = {}) {
      if (destroyed) return;
      const prevPlaylist = opts.playlist;
      opts = { ...opts, ...next };
      let nextTracks = (opts.tracks || []).filter((t) => t && t.src);
      // once the visualizer is connected, tracks from other sites would play silent
      if (audioCtx && !allLocal(nextTracks)) nextTracks = nextTracks.filter((t) => allLocal([t]));
      if (!sameTracks(tracks, nextTracks)) {
        const current = tracks[index]?.src;
        tracks = nextTracks;
        const found = tracks.findIndex((t) => t.src === current);
        renderList();
        if (found >= 0) index = found;
        else {
          index = 0;
          audio.pause();
          audio.removeAttribute("src");
          if (tracks.length) audio.src = tracks[0].src;
          setMeta();
        }
      }
      if (opts.playlist !== prevPlaylist) embedOpen = false;
      if (next.tab) tab = next.tab;
      viz.resize({ pixelSize: opts.pixelSize, height: opts.bars });
      renderFaves();
      render();
    },
    play: start,
    pause: () => audio.pause(),
    /** Jump to a track by its position (0 = first). */
    select: (i) => select(i, true),
    get state() {
      return {
        playing: !audio.paused,
        index,
        track: tracks[index] ?? null,
        time: audio.currentTime,
        duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      };
    },
    /** The <audio> element, for anything not covered here. */
    audio,
    destroy() {
      destroyed = true;
      audio.pause();
      audio.removeAttribute("src");
      viz.destroy();
      langWatch?.disconnect();
      audioCtx?.close?.();
      // only clear the lock-screen controls if they're this player's
      if (active === me) {
        active = null;
        setHandlers(false);
        if (session) session.metadata = null; // nor its track's name
      }
      root.remove();
    },
  };
}
