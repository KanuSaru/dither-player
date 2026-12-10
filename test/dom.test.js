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
