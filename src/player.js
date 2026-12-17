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
  modes: false, // show the shuffle and repeat buttons
  shuffle: false,
  repeat: "off", // "off" | "all" | "one"
  remember: false, // true (or a name) = come back to the same track and moment after a reload
};

// pixel icons on a 9×9 grid
// on a 16×16 grid: solid shapes, and lines for the two modes
const ICONS = {
  play: { fill: "M4 2.5v11L13.5 8z" },
  pause: { fill: "M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" },
  prev: { fill: "M2.5 2.5h2v11h-2zM13.5 2.5v11L5 8z" },
  next: { fill: "M11.5 2.5h2v11h-2zM2.5 2.5v11L11 8z" },
  shuffle: { line: "M1.5 4.5h3l7 7h2.5M1.5 11.5h3l7-7h2.5M12 2.5l2 2-2 2M12 9.5l2 2-2 2" },
  repeat: { line: "M2 8V5.5a1 1 0 0 1 1-1h10.5M11.5 2.5l2 2-2 2M14 8v2.5a1 1 0 0 1-1 1H2.5M4.5 9.5l-2 2 2 2" },
};
const REPEATS = ["off", "all", "one"];
const cleanRepeat = (r) => (REPEATS.includes(r) ? r : "off");
const icon = ({ fill, line }) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true">${
    fill ? `<path fill="currentColor" d="${fill}"/>` : `<path fill="none" stroke="currentColor" stroke-width="1.5" d="${line}"/>`
  }</svg>`;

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

/** A new order for shuffle: `first` (if given) leads, the rest at random. */
function shuffled(n, first) {
  const rest = [...Array(n).keys()].filter((i) => i !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return first == null || first < 0 ? rest : [first, ...rest];
}

/** Where `remember` keeps its place: one entry per player, named or made from its tracks. */
function memoryKey(remember, tracks) {
  const text = typeof remember === "string" && remember ? remember : tracks.map((t) => t.src).join("|");
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `dither-player:${h.toString(36)}`;
}
function storage() {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // blocked (private modes, sandboxed frames)
  }
}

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
  let embedUsed = false; // the playlist tab was clicked into, so it may be playing
  let shuffle = !!opts.shuffle;
  let repeat = cleanRepeat(opts.repeat);
  let order = []; // the play order: 0, 1, 2… or shuffled
  let lastRound = null; // with shuffle, the order before this one, so "previous" can go back into it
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
        <span class="dp-modes">
          <button type="button" data-act="shuffle">${icon(ICONS.shuffle)}</button>
          <button type="button" data-act="repeat">${icon(ICONS.repeat)}<span class="dp-one" aria-hidden="true">1</span></button>
        </span>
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
    modes: $(".dp-modes"),
    shuffle: $('[data-act="shuffle"]'),
    repeat: $('[data-act="repeat"]'),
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
      embedUsed = false; // a new embed: nobody has played it yet
      const f = document.createElement("iframe");
      f.className = "dp-embed";
      f.dataset.service = embed.service;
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
    ui.modes.hidden = !opts.modes;
    ui.shuffle.hidden = tracks.length < 2;
    ui.shuffle.setAttribute("aria-label", w.shuffle);
    ui.shuffle.setAttribute("aria-pressed", String(shuffle));
    // one button goes off → all → one; with a single track, "all" is the same as "one"
    ui.repeat.setAttribute("aria-label", repeat === "one" ? w.repeatOne : repeat === "all" ? w.repeatAll : w.repeat);
    ui.repeat.setAttribute("aria-pressed", String(repeat !== "off"));
    ui.repeat.dataset.mode = repeat;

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

  /** Makes the play order again (shuffle turned on or off, tracks changed), keeping the current track. */
  function reorder() {
    order = shuffle ? shuffled(tracks.length, tracks.length ? index : null) : [...tracks.keys()];
    lastRound = null;
  }

  /**
   * The track `step` places away in the play order, or -1 at the end of it when `stop` is
   * true (the last track ended without repeat). Shuffle deals a new order after each round.
   */
  function stepFrom(step, stop) {
    const at = order.indexOf(index);
    const to = at + step;
    if (to < 0 && shuffle && lastRound) {
      [order, lastRound] = [lastRound, null];
      return order[order.length - 1];
    }
    if (to >= order.length && shuffle) {
      if (stop && repeat === "off") return -1;
      lastRound = order;
      order = shuffled(tracks.length);
      if (order[0] === index && order.length > 1) order.push(order.shift()); // never the same track twice in a row
      return order[0];
    }
    if (stop && to >= order.length && repeat === "off") return -1;
    return order[((to % order.length) + order.length) % order.length];
  }

  let loaded = ""; // the file the <audio> has
  const load = (src) => {
    loaded = src;
    audio.src = src;
  };

  function select(i, play) {
    if (!tracks.length) return;
    index = ((i % tracks.length) + tracks.length) % tracks.length;
    const keep = play ?? !audio.paused;
    waiting = jumpTo = null; // a track picked by hand wins over a remembered place
    touched = true;
    load(tracks[index].src);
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
  on(ui.prev, "click", () => select(stepFrom(-1)));
  on(ui.next, "click", () => select(stepFrom(1)));
  on(ui.shuffle, "click", () => {
    takeOver();
    shuffle = !shuffle;
    reorder();
    save();
    render();
  });
  on(ui.repeat, "click", () => {
    takeOver();
    const cycle = tracks.length > 1 ? REPEATS : ["off", "one"];
    repeat = cycle[(cycle.indexOf(repeat) + 1) % cycle.length];
    save();
    render();
  });
  on(ui.seek, "input", () => {
    audio.currentTime = Number(ui.seek.value);
    renderTime();
  });
  on(audio, "timeupdate", renderTime);
  on(audio, "loadedmetadata", renderTime);
  on(audio, "durationchange", renderTime);
  on(audio, "play", () => {
    quietEmbed();
    if (active && active !== me) active.pause();
    active = me;
    claimSession();
    viz.setRunning(true);
    render();
  });
  on(audio, "pause", () => {
    viz.setRunning(false);
    save();
    render();
  });
  on(audio, "ended", () => {
    if (repeat === "one" || (repeat === "all" && tracks.length === 1)) {
      audio.currentTime = 0;
      start();
      return;
    }
    if (tracks.length < 2) return;
    const to = stepFrom(1, true);
    if (to >= 0) select(to, true);
    else select(order[0], false); // back to the start, stopped
  });

  const session = typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null;
  const handlers = {
    play: () => start(),
    pause: () => audio.pause(),
    previoustrack: () => select(stepFrom(-1)),
    nexttrack: () => select(stepFrom(1)),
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
  // The playlist tab is another site's player, which says nothing when it plays. A click in it
  // (the only way to start it) moves the focus into its frame: then this player's own track and
  // any other player stop. Its sound can only be stopped from here by taking the frame out, so
  // it's swapped for a fresh one when a track here starts, or another player does, if it was used.
  // (Loading it again isn't enough: a lazy frame on a hidden tab waits, and keeps playing.)
  const embedFrame = () => ui.faves.querySelector("iframe");
  const quietEmbed = () => {
    const f = embedFrame();
    if (embedUsed && f) {
      embedUsed = false;
      f.remove();
      renderFaves(); // the same embed, new and quiet
    }
  };
  me.pause = () => {
    audio.pause();
    quietEmbed();
  };
  const onBlur = () =>
    setTimeout(() => {
      const f = embedFrame();
      if (!f || root.getRootNode().activeElement !== f) return;
      embedUsed = true;
      audio.pause();
      if (active && active !== me) active.pause();
      active = me;
    });
  if (typeof addEventListener !== "undefined") addEventListener("blur", onBlur);

  // ---- remember: the track, the moment in it, and the modes, kept in this browser

  let memory = opts.remember ? memoryKey(opts.remember, tracks) : null;
  let lastSave = 0;
  // A remembered place waits for its track (links can arrive after the player is made),
  // then for the track's length, before the jump. Until then it's what gets saved.
  let waiting = null;
  let jumpTo = null;
  let touched = false; // the visitor has played, picked a track or pressed a mode: theirs wins from then on
  function takeOver() {
    touched = true;
    waiting = null;
  }
  function save() {
    if (!memory || !tracks.length || destroyed || waiting) return; // never over a place not restored yet
    lastSave = Date.now();
    const time = jumpTo ?? Math.floor(audio.currentTime);
    try {
      storage()?.setItem(memory, JSON.stringify({ src: tracks[index].src, time, shuffle, repeat }));
    } catch {
      /* full or blocked */
    }
  }
  /** Reads the place kept under the current memory, and goes there if its track is listed. */
  function recall() {
    waiting = jumpTo = null;
    if (!memory) return false;
    let saved = null;
    try {
      saved = JSON.parse(storage()?.getItem(memory) || "null");
    } catch {
      /* not ours */
    }
    if (!saved || typeof saved !== "object" || typeof saved.src !== "string") return false;
    // modes come back only where the buttons show, so a page's own settings aren't overridden
    if (opts.modes) {
      if (typeof saved.shuffle === "boolean") shuffle = saved.shuffle;
      repeat = cleanRepeat(saved.repeat ?? repeat);
    }
    waiting = saved;
    return restore();
  }
  /** Goes to the waiting place once its track is in the list. True if it moved there. */
  function restore() {
    if (!waiting) return false;
    const found = tracks.findIndex((t) => t.src === waiting.src);
    if (found < 0) return false;
    const time = Number(waiting.time);
    waiting = null;
    index = found;
    jumpTo = Number.isFinite(time) && time > 0 ? time : null;
    return true;
  }
  function tryJump(known = audio.readyState >= 1) {
    if (jumpTo == null || !known) return; // the length isn't known yet
    if (audio.currentTime < 1 && jumpTo < (audio.duration || Infinity) - 1) audio.currentTime = jumpTo;
    jumpTo = null;
    renderTime();
  }
  on(audio, "loadedmetadata", () => tryJump(true));
  // pressing play means the visitor has taken over
  on(audio, "play", takeOver);
  on(audio, "timeupdate", () => Date.now() - lastSave > 5000 && !audio.paused && save());
  const onLeave = () => save();
  if (typeof addEventListener !== "undefined") addEventListener("pagehide", onLeave);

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

  recall();
  reorder();
  renderList();
  if (tracks.length) {
    load(tracks[index].src);
    setMeta();
    tryJump();
  }
  renderFaves();
  render();

  return {
    /** Change any option; the rest keep their values. A playing track keeps playing if it's still listed. */
    update(next = {}) {
      if (destroyed) return;
      const before = opts;
      const prevPlaylist = opts.playlist;
      opts = { ...opts, ...next };
      let nextTracks = (opts.tracks || []).filter((t) => t && t.src);
      // once the visualizer is connected, tracks from other sites would play silent
      if (audioCtx && !allLocal(nextTracks)) nextTracks = nextTracks.filter((t) => allLocal([t]));
      // only a change to the option itself overrides what the buttons set
      if ("shuffle" in next && !!next.shuffle !== !!before.shuffle) {
        shuffle = !!next.shuffle;
        reorder();
      }
      if ("repeat" in next && cleanRepeat(next.repeat) !== cleanRepeat(before.repeat)) repeat = cleanRepeat(next.repeat);
      let moved = false;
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
          loaded = "";
          jumpTo = null; // that moment was in a track that's gone
          if (tracks.length) load(tracks[0].src);
          setMeta();
        }
        reorder();
        moved = restore(); // a remembered place whose track just arrived
      }
      const nextMemory = opts.remember ? memoryKey(opts.remember, tracks) : null;
      if (nextMemory !== memory) {
        memory = nextMemory;
        if (touched || !audio.paused) {
          // the visitor is already listening: keep what they're on, under the new name
          waiting = null;
          save();
        } else {
          moved = recall() || moved;
          reorder();
        }
      }
      if (moved) {
        reorder();
        if (loaded !== tracks[index].src) {
          audio.pause();
          load(tracks[index].src);
          setMeta();
        }
        tryJump();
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
        shuffle,
        repeat,
      };
    },
    /** The <audio> element, for anything not covered here. */
    audio,
    destroy() {
      save();
      destroyed = true;
      if (typeof removeEventListener !== "undefined") {
        removeEventListener("pagehide", onLeave);
        removeEventListener("blur", onBlur);
      }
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
