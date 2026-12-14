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

// a player whose audio only fires its events (happy-dom has no sound)
function quiet(options) {
  const box = document.createElement("div");
  document.body.append(box);
  const p = createPlayer(box, options);
  let paused = true;
  let time = 0;
  Object.defineProperty(p.audio, "paused", { get: () => paused, configurable: true });
  Object.defineProperty(p.audio, "currentTime", { get: () => time, set: (v) => (time = v), configurable: true });
  Object.defineProperty(p.audio, "duration", { get: () => 200, configurable: true });
  p.audio.play = async () => { paused = false; p.audio.dispatchEvent(new Event("play")); };
  p.audio.pause = () => { if (!paused) { paused = true; p.audio.dispatchEvent(new Event("pause")); } };
  const end = () => { paused = true; p.audio.dispatchEvent(new Event("ended")); };
  const $ = (s) => box.querySelector(s);
  return { p, box, end, $, done: () => { p.destroy(); box.remove(); } };
}
const FIVE = ["a", "b", "c", "d", "e"].map((t) => ({ title: t, src: `/music/${t}.mp3` }));

test("modes: the buttons are opt-in, and repeat goes off, all, one", () => {
  let q = quiet({ tracks: FIVE });
  assert.equal(q.$(".dp-modes").hidden, true, "players already out there look the same");
  q.done();

  q = quiet({ tracks: FIVE, modes: true });
  const repeat = q.$('[data-act="repeat"]');
  assert.equal(q.$(".dp-modes").hidden, false);
  assert.equal(repeat.getAttribute("aria-pressed"), "false");
  const seen = [];
  for (let i = 0; i < 3; i++) {
    repeat.click();
    seen.push(`${q.p.state.repeat}:${repeat.getAttribute("aria-label")}:${repeat.getAttribute("aria-pressed")}`);
  }
  assert.deepEqual(seen, ["all:Repeat all:true", "one:Repeat this track:true", "off:Repeat:false"]);
  q.done();

  q = quiet({ tracks: FIVE.slice(0, 1), modes: true });
  assert.equal(q.$('[data-act="shuffle"]').hidden, true, "nothing to shuffle with one track");
  q.$('[data-act="repeat"]').click();
  assert.equal(q.p.state.repeat, "one", "with one track, repeat is on or off");
  q.done();
});

test("repeat: the end of a track or of the list", () => {
  let q = quiet({ tracks: FIVE, repeat: "one" });
  q.p.select(2);
  q.p.audio.currentTime = 150;
  q.end();
  assert.equal(q.p.state.index, 2, "the same track");
  assert.equal(q.p.state.time, 0, "from the start");
  assert.equal(q.p.state.playing, true);
  q.done();

  q = quiet({ tracks: FIVE, repeat: "all" });
  q.p.select(4);
  q.end();
  assert.deepEqual([q.p.state.index, q.p.state.playing], [0, true], "all: round again");
  q.p.update({ repeat: "off" });
  q.p.select(4);
  q.end();
  assert.deepEqual([q.p.state.index, q.p.state.playing], [0, false], "off: back to the start, stopped");
  q.done();
});

test("shuffle: every track once per round, never the same one twice in a row", () => {
  const q = quiet({ tracks: FIVE, shuffle: true, repeat: "all" });
  q.p.play();
  const heard = [q.p.state.index];
  for (let i = 0; i < 24; i++) {
    q.end();
    heard.push(q.p.state.index);
  }
  for (let r = 0; r + 5 <= heard.length; r += 5) {
    assert.deepEqual([...heard.slice(r, r + 5)].sort(), [0, 1, 2, 3, 4], `round ${r / 5 + 1} plays each once: ${heard}`);
  }
  assert.ok(heard.every((t, i) => i === 0 || t !== heard[i - 1]), "no repeats back to back");
  assert.notDeepEqual(heard.slice(0, 15), [0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 0, 1, 2, 3, 4], "not in order");

  // next and previous walk the same order
  const a = q.p.state.index;
  q.$('[data-act="next"]').click();
  const b = q.p.state.index;
  q.$('[data-act="prev"]').click();
  assert.equal(q.p.state.index, a);
  assert.notEqual(a, b);

  // off again: next is the track after this one in the list
  q.p.update({ shuffle: false });
  q.p.select(1);
  q.$('[data-act="next"]').click();
  assert.equal(q.p.state.index, 2);
  q.done();
});

test("remember: the same track and moment after a reload, and the modes when they show", () => {
  localStorage.clear();
  let q = quiet({ tracks: FIVE, remember: true, modes: true });
  q.p.select(3);
  q.p.audio.currentTime = 42.7;
  q.$('[data-act="repeat"]').click(); // all
  q.p.pause();
  q.done(); // the page goes away

  q = quiet({ tracks: FIVE, remember: true, modes: true });
  assert.equal(q.p.state.index, 3, "the same track");
  assert.equal(q.$(".dp-title").textContent, "d");
  assert.equal(q.p.state.repeat, "all", "and the repeat mode");
  q.p.audio.dispatchEvent(new Event("loadedmetadata"));
  assert.equal(q.p.state.time, 42, "and the moment, to the second");
  assert.equal(q.p.state.playing, false, "without playing on its own");
  q.done();

  q = quiet({ tracks: FIVE, remember: true, repeat: "one" });
  assert.equal(q.p.state.repeat, "one", "without the buttons, the page's own setting wins");
  q.done();

  q = quiet({ tracks: FIVE.slice(1), remember: true });
  assert.equal(q.p.state.index, 0, "other tracks, another memory");
  q.done();
  q = quiet({ tracks: FIVE });
  assert.equal(q.p.state.index, 0, "and nothing without remember");
  q.done();

  // a name keeps the memory when the tracks change
  q = quiet({ tracks: FIVE, remember: "radio" });
  q.p.select(2);
  q.done();
  q = quiet({ tracks: [...FIVE, { title: "f", src: "/music/f.mp3" }], remember: "radio" });
  assert.equal(q.p.state.index, 2);
  q.done();

  localStorage.setItem(Object.keys(localStorage).find((k) => k.startsWith("dither-player:")), "{not json");
  assert.doesNotThrow(() => quiet({ tracks: FIVE, remember: "radio" }).done(), "a broken memory is ignored");
  localStorage.clear();
});

test("<dither-player> takes modes, shuffle, repeat and remember as attributes", async () => {
  document.body.innerHTML = `<dither-player modes repeat="all" remember="mine"><a href="/a.mp3">A</a><a href="/b.mp3">B</a></dither-player>`;
  const el = document.querySelector("dither-player");
  await tick(10);
  assert.equal(el.shadowRoot.querySelector(".dp-modes").hidden, false);
  assert.equal(el.state.repeat, "all");
  assert.equal(el.state.shuffle, false);
  el.setAttribute("shuffle", "");
  assert.equal(el.state.shuffle, true);
  el.setAttribute("modes", "false");
  assert.equal(el.shadowRoot.querySelector(".dp-modes").hidden, true);
  el.remove();
});

test("remember: links that arrive after the player still get their place back", async () => {
  localStorage.clear();
  for (const attr of ["remember", 'remember="radio"']) {
    const make = async () => {
      document.body.innerHTML = `<dither-player ${attr} modes></dither-player>`;
      const el = document.querySelector("dither-player");
      await tick(5);
      // the page is still loading: the links come after the tag
      el.insertAdjacentHTML("beforeend", '<a href="/a.mp3">A</a><a href="/b.mp3">B</a><a href="/c.mp3">C</a>');
      await tick(10);
      let time = 0;
      Object.defineProperty(el.player.audio, "currentTime", { get: () => time, set: (v) => (time = v), configurable: true });
      Object.defineProperty(el.player.audio, "duration", { get: () => 300, configurable: true });
      return el;
    };
    let el = await make();
    el.player.select(2);
    el.player.audio.currentTime = 95;
    el.shadowRoot.querySelector('[data-act="repeat"]').click();
    el.player.pause();
    el.remove();

    el = await make();
    assert.equal(el.state.index, 2, `${attr}: the same track`);
    assert.equal(el.state.repeat, "all", `${attr}: the same repeat`);
    el.player.audio.dispatchEvent(new Event("loadedmetadata"));
    assert.equal(el.state.time, 95, `${attr}: the same moment`);
    el.remove();
  }
  localStorage.clear();
});

test("remember: removed before the jump (React's StrictMode does this) keeps the moment", () => {
  localStorage.clear();
  let q = quiet({ tracks: FIVE, remember: "strict" });
  q.p.select(1);
  q.p.audio.currentTime = 30;
  q.done();
  q = quiet({ tracks: FIVE, remember: "strict" });
  q.done(); // mounted and unmounted at once, before the track's length was known
  q = quiet({ tracks: FIVE, remember: "strict" });
  q.p.audio.dispatchEvent(new Event("loadedmetadata"));
  assert.deepEqual([q.p.state.index, q.p.state.time], [1, 30]);
  q.done();
  localStorage.clear();
});

test("the buttons' shuffle and repeat survive other changes", async () => {
  document.body.innerHTML = `<dither-player modes><a href="/a.mp3">A</a><a href="/b.mp3">B</a></dither-player>`;
  const el = document.querySelector("dither-player");
  await tick(10);
  el.shadowRoot.querySelector('[data-act="repeat"]').click();
  el.shadowRoot.querySelector('[data-act="shuffle"]').click();
  el.setAttribute("lang", "es");
  el.setAttribute("bars", "16");
  assert.deepEqual([el.state.repeat, el.state.shuffle], ["all", true], "an unrelated attribute leaves them");
  el.setAttribute("repeat", "one");
  assert.equal(el.state.repeat, "one", "changing the attribute itself still counts");
  el.remove();
});

test("remember: a new key while the visitor is listening keeps their track", () => {
  localStorage.clear();
  const q = quiet({ tracks: FIVE, remember: true });
  q.p.select(3);
  q.p.pause();
  q.p.update({ tracks: FIVE.slice(0, 4) }); // a filter: the key changes
  q.p.select(1);
  q.p.update({ tracks: FIVE }); // back: the key of the place saved at track 3
  assert.equal(q.p.state.index, 1, "stays on the track they picked");
  q.done();
  localStorage.clear();
});

test("remember: a waiting moment is dropped with its track", () => {
  localStorage.clear();
  let q = quiet({ tracks: FIVE, remember: "x" });
  q.p.select(2);
  q.p.audio.currentTime = 95;
  q.done();
  q = quiet({ tracks: FIVE, remember: "x" });
  assert.equal(q.p.state.index, 2);
  q.p.update({ tracks: FIVE.slice(0, 2) }); // its track is taken off before it loaded
  q.p.audio.dispatchEvent(new Event("loadedmetadata"));
  assert.deepEqual([q.p.state.index, q.p.state.time], [0, 0], "the first track, from the start");
  q.done();
  localStorage.clear();
});

test("remember: modes pressed while a place waits for its track are kept", () => {
  localStorage.clear();
  let q = quiet({ tracks: FIVE, remember: "gone", modes: true });
  q.p.select(4);
  q.done();
  q = quiet({ tracks: FIVE.slice(0, 3), remember: "gone", modes: true }); // that track was taken off the site
  q.$('[data-act="repeat"]').click();
  q.done();
  q = quiet({ tracks: FIVE.slice(0, 3), remember: "gone", modes: true });
  assert.equal(q.p.state.repeat, "all");
  q.done();
  localStorage.clear();
});

test("a paused visualizer redraws when its color changes, and stops listening once removed", async () => {
  document.body.innerHTML = `<dither-player><a href="/music/night-bus.mp3">Night bus</a></dither-player>`;
  const el = document.querySelector("dither-player");
  await tick(10);
  const canvas = el.shadowRoot.querySelector(".dp-viz canvas");
  let draws = 0;
  canvas.getContext("2d").putImageData = () => draws++;
  // the browser says the color changed with the end of the canvas's 1ms color transition
  canvas.dispatchEvent(new Event("transitionend"));
  assert.equal(draws, 1, "drawn again in the new color, with no music playing");
  el.remove();
  canvas.dispatchEvent(new Event("transitionend"));
  assert.equal(draws, 1, "a removed player draws nothing");
});

test("the playlist tab and the tracks never sound together", async () => {
  if (window.happyDOM?.settings) window.happyDOM.settings.disableIframePageLoading = true; // no trip to Spotify
  const make = (title, playlist) => {
    const box = document.createElement("div");
    document.body.append(box);
    const p = createPlayer(box, { tracks: [{ title, src: `/music/${title}.mp3` }], playlist });
    let paused = true;
    Object.defineProperty(p.audio, "paused", { get: () => paused });
    p.audio.play = async () => { paused = false; p.audio.dispatchEvent(new Event("play")); };
    p.audio.pause = () => { if (!paused) { paused = true; p.audio.dispatchEvent(new Event("pause")); } };
    return { p, box };
  };
  const a = make("first", "https://open.spotify.com/album/abc");
  const b = make("second");
  a.box.querySelector('[data-tab="faves"]').click();
  a.box.querySelector(".dp-load").click();
  let frame = a.box.querySelector("iframe");
  const swapped = () => {
    const now = a.box.querySelector("iframe");
    if (now === frame) return false;
    assert.equal(a.box.querySelectorAll("iframe").length, 1, "the old one is gone");
    frame = now;
    return true;
  };

  // a click in the embed moves the focus into its frame and the window blurs
  const clickEmbed = async () => {
    Object.defineProperty(document, "activeElement", { get: () => frame, configurable: true });
    window.dispatchEvent(new Event("blur"));
    await tick(5);
    delete document.activeElement;
  };

  a.p.play();
  await clickEmbed();
  assert.equal(a.p.state.playing, false, "its own track stops when the embed is used");
  a.p.play();
  assert.ok(swapped(), "its own track starting swaps the used embed for a quiet one");
  assert.equal(frame.src, "https://open.spotify.com/embed/album/abc", "the same album");
  a.p.play();
  assert.equal(swapped(), false, "an embed nobody clicked since is left alone");

  b.p.play();
  await clickEmbed();
  assert.equal(b.p.state.playing, false, "another player stops too");
  b.p.play();
  assert.ok(swapped(), "and when it starts again, the embed goes quiet");

  // a blur with the focus elsewhere (another window) changes nothing
  b.p.play();
  window.dispatchEvent(new Event("blur"));
  await tick(5);
  assert.equal(b.p.state.playing, true);

  a.p.destroy();
  b.p.destroy();
  a.box.remove();
  b.box.remove();
});
