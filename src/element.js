// <dither-player> custom element. The tracks are plain links inside it, so without
// JavaScript the page still shows them as links to the files:
//
//   <dither-player playlist="https://music.apple.com/…" artist="Kanu">
//     <a href="music/night-bus.mp3">Night bus</a>
//     <a href="music/tide.mp3" data-artist="Kanu & friends">Tide</a>
//   </dither-player>
//
// Attributes (all optional): playlist, artist, lang, tab, pixel-size, bars,
// visualizer ("false" turns it off), modes (shuffle and repeat buttons), shuffle,
// repeat ("all" or "one"), remember (come back to the same moment after a reload;
// a value names the memory), and label-<name> to change any of the words,
// e.g. label-faves="Songs I like".

import { createPlayer } from "./player.js";
import { LABELS } from "./labels.js";

const Base = typeof HTMLElement === "undefined" ? class {} : HTMLElement;
const LABEL_ATTRS = Object.keys(LABELS.en).map((k) => `label-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`);

export class DitherPlayerElement extends Base {
  static observedAttributes = ["playlist", "artist", "lang", "tab", "pixel-size", "bars", "visualizer", "modes", "shuffle", "repeat", "remember", ...LABEL_ATTRS];

  connectedCallback() {
    if (!this.shadowRoot) {
      const root = this.attachShadow({ mode: "open" });
      root.innerHTML = "<style>:host{display:block}</style>";
    }
    this.player = createPlayer(this.shadowRoot, this.#options());
    // tracks added or removed later are picked up too
    this.watch = new MutationObserver(() => this.player?.update(this.#options()));
    this.watch.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ["href", "data-artist"] });
  }

  disconnectedCallback() {
    this.watch?.disconnect();
    this.player?.destroy();
    this.player = null;
  }

  attributeChangedCallback() {
    this.player?.update(this.#options());
  }

  /** The playing state: { playing, index, track, time, duration, shuffle, repeat }. */
  get state() {
    return this.player?.state;
  }
  play() {
    this.player?.play();
  }
  pause() {
    this.player?.pause();
  }

  #options() {
    const tracks = [...this.querySelectorAll("a[href]")].map((a) => ({
      title: a.textContent.trim(),
      src: a.href,
      artist: a.dataset.artist || undefined,
    }));
    const labels = {};
    for (const k of Object.keys(LABELS.en)) {
      const v = this.getAttribute(`label-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`);
      if (v != null) labels[k] = v;
    }
    const flag = (name) => this.hasAttribute(name) && this.getAttribute(name) !== "false";
    const num = (name, fallback) => {
      const v = Number(this.getAttribute(name));
      return Number.isFinite(v) && v > 0 ? v : fallback;
    };
    return {
      tracks,
      playlist: this.getAttribute("playlist") || "",
      artist: this.getAttribute("artist") || "",
      lang: this.getAttribute("lang") || null, // without it, the page's language (and its changes)
      tab: this.getAttribute("tab") || null,
      pixelSize: num("pixel-size", 3),
      bars: num("bars", 12),
      visualizer: this.getAttribute("visualizer") !== "false",
      modes: flag("modes"),
      shuffle: flag("shuffle"),
      repeat: this.getAttribute("repeat") || "off",
      // remember or remember="" is on; remember="name" names the memory
      remember: this.hasAttribute("remember") && this.getAttribute("remember") !== "false" ? this.getAttribute("remember") || true : false,
      labels,
    };
  }
}

/** Register the element (once). */
export function defineDitherPlayer(name = "dither-player") {
  if (typeof customElements !== "undefined" && !customElements.get(name)) {
    customElements.define(name, class extends DitherPlayerElement {});
  }
}
