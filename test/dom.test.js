// The tag and the React component on a stand-in page: they mount, follow changes and clean up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeCanvas, noCanvas, tick } from "./dom.js";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { defineDitherPlayer, createPlayer, LABELS } from "../src/index.js";
import { DitherPlayer } from "../src/react.js";

fakeCanvas();
defineDitherPlayer();
const TRACKS = [
  { title: "Night bus", src: "/music/night-bus.mp3" },
  { title: "Tide", src: "/music/tide.mp3" },
];

test("<dither-player> lists its links as tracks, follows changes and cleans up", async () => {
  document.body.innerHTML = `<dither-player playlist="https://open.spotify.com/playlist/abc">
    <a href="/music/night-bus.mp3">Night bus</a><a href="/music/tide.mp3">Tide</a></dither-player>`;
  const el = document.querySelector("dither-player");
  const $ = (s) => el.shadowRoot.querySelector(s);
  await tick(10); // links that arrive after the tag (as when the page is still loading) are picked up by its observer
  assert.equal($(".dp-title").textContent, "Night bus");
  assert.equal(el.shadowRoot.querySelectorAll(".dp-list button").length, 2);
  assert.equal($(".dp-tabs").hidden, false, "tracks and a playlist make two tabs");
  assert.equal($('[data-tab="faves"]').textContent, LABELS.en.faves);

  el.setAttribute("lang", "es");
  assert.equal($('[data-tab="faves"]').textContent, LABELS.es.faves, "the words follow lang");

  el.insertAdjacentHTML("beforeend", '<a href="/music/third.mp3">Third</a>');
  await tick(10); // the links are watched
  assert.equal(el.shadowRoot.querySelectorAll(".dp-list button").length, 3, "a new link becomes a track");

  el.remove();
  assert.equal(el.player, null);
});

test("<DitherPlayer> renders, updates with its props and unmounts cleanly", async () => {
  const box = document.createElement("div");
  document.body.append(box);
  const root = createRoot(box);
  await act(() => root.render(createElement(DitherPlayer, { tracks: TRACKS })));
  assert.equal(box.querySelector(".dp-title").textContent, "Night bus");
  assert.ok(document.head.querySelector("style[data-dither-player]"), "outside a shadow root, the styles go in the page's head");

  await act(() => root.render(createElement(DitherPlayer, { tracks: [{ title: "Tide", src: "/music/tide.mp3" }], lang: "es" })));
  assert.equal(box.querySelector(".dp-title").textContent, "Tide");
  assert.equal(box.querySelector('[data-act="toggle"]').getAttribute("aria-label"), LABELS.es.play);

  await act(() => root.unmount());
  assert.equal(box.innerHTML, "");
});

test("without a 2D canvas the visualizer is left out and the player still works", () => {
  noCanvas();
  let contexts = 0;
  // an analyser would route the sound through Web Audio for bars nobody sees
  globalThis.AudioContext = class {
    constructor() {
      contexts++;
    }
  };
  try {
    const box = document.createElement("div");
    document.body.append(box);
    const player = createPlayer(box, { tracks: TRACKS });
    assert.equal(box.querySelector(".dp-viz").hidden, true);
    assert.equal(box.querySelector(".dp-title").textContent, "Night bus");
    player.select(1); // selects and plays
    assert.equal(player.state.track.title, "Tide");
    assert.equal(contexts, 0, "no AudioContext without a visualizer");
    player.destroy();
    assert.equal(box.querySelector(".dp"), null);
  } finally {
    delete globalThis.AudioContext;
    fakeCanvas();
  }
});

test("the tabs follow the tab pattern: linked panels, one tab stop, arrow keys", () => {
  const box = document.createElement("div");
  document.body.append(box);
  const p = createPlayer(box, { tracks: TRACKS, playlist: "https://open.spotify.com/playlist/abc" });
  const $ = (s) => box.querySelector(s);
  const mine = $('[data-tab="mine"]');
  const faves = $('[data-tab="faves"]');
  assert.equal($(`#${mine.getAttribute("aria-controls")}`), $('[data-panel="mine"]'));
  assert.equal($('[data-panel="faves"]').getAttribute("aria-labelledby"), faves.id);
  assert.equal($('[data-panel="mine"]').getAttribute("role"), "tabpanel");
  assert.deepEqual([mine.tabIndex, faves.tabIndex], [0, -1], "only the chosen tab is a Tab stop");

  const key = (k) => $(".dp-tabs").dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
  mine.focus();
  key("ArrowRight");
  assert.equal(faves.getAttribute("aria-selected"), "true");
  assert.equal($('[data-panel="faves"]').hidden, false);
  assert.equal(box.ownerDocument.activeElement, faves, "focus moves with it");
  assert.deepEqual([mine.tabIndex, faves.tabIndex], [-1, 0]);
  key("ArrowRight"); // wraps around
  assert.equal(mine.getAttribute("aria-selected"), "true");
  key("End");
  assert.equal(faves.getAttribute("aria-selected"), "true");
  key("Home");
  assert.equal(mine.getAttribute("aria-selected"), "true");

  // two players on a page get different ids
  const other = document.createElement("div");
  document.body.append(other);
  const q = createPlayer(other, { tracks: TRACKS, playlist: "https://open.spotify.com/playlist/abc" });
  assert.notEqual(other.querySelector('[data-tab="mine"]').id, mine.id);

  // with only tracks there are no tabs, and the panel isn't a tab panel
  p.update({ playlist: "" });
  assert.equal($('[data-panel="mine"]').hasAttribute("role"), false);
  p.destroy();
  q.destroy();
  box.remove();
  other.remove();
});

test("one player at a time: starting one pauses the other, and the lock screen follows it", () => {
  const handlers = [];
  const session = { metadata: null, setActionHandler: (k, fn) => handlers.push([k, fn]) };
  Object.defineProperty(navigator, "mediaSession", { value: session, configurable: true });
  globalThis.MediaMetadata = class { constructor(m) { Object.assign(this, m); } };
  try {
    const make = (title) => {
      const box = document.createElement("div");
      document.body.append(box);
      const p = createPlayer(box, { tracks: [{ title, src: `/music/${title}.mp3` }] });
      // happy-dom has no sound: playing and pausing only fire their events
      let paused = true;
      Object.defineProperty(p.audio, "paused", { get: () => paused });
      p.audio.play = async () => { paused = false; p.audio.dispatchEvent(new Event("play")); };
      p.audio.pause = () => { if (!paused) { paused = true; p.audio.dispatchEvent(new Event("pause")); } };
      return { p, box };
    };
    const a = make("first");
    const b = make("second");
    a.p.play();
    assert.equal(a.p.state.playing, true);
    assert.equal(session.metadata.title, "first");
    b.p.play();
    assert.equal(b.p.state.playing, true);
    assert.equal(a.p.state.playing, false, "the first one stopped");
    assert.equal(session.metadata.title, "second", "the lock screen shows the one playing");
    const play = handlers.filter(([k]) => k === "play").at(-1)[1];
    b.p.pause();
    play(); // the lock screen's play button
    assert.equal(b.p.state.playing, true, "and controls it");

    handlers.length = 0;
    a.p.destroy(); // not the one with the lock screen: leaves it alone
    assert.deepEqual(handlers, []);
    b.p.destroy();
    assert.ok(handlers.length && handlers.every(([, fn]) => fn === null), "the one with it clears it");
    assert.equal(session.metadata, null, "and its track's name");
    a.box.remove();
    b.box.remove();
  } finally {
    delete navigator.mediaSession;
    delete globalThis.MediaMetadata;
  }
});
