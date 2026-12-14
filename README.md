# dither-player

[![npm](https://img.shields.io/npm/v/dither-player)](https://www.npmjs.com/package/dither-player) [![tests](https://github.com/KanuSaru/dither-player/actions/workflows/tests.yml/badge.svg)](https://github.com/KanuSaru/dither-player/actions/workflows/tests.yml)

English · [Español](README.es.md)

Hear it: **[radio.erickdonado.com](https://radio.erickdonado.com)**

A small music player for personal sites. Your own tracks play with a 1-bit dithered visualizer, and an optional second tab holds a playlist of songs you like from Apple Music, Spotify, YouTube or SoundCloud.

- **A tag for any web page**: `<dither-player>`, one script, no build step. Works on Neocities, Nekoweb, GitHub Pages or anywhere else.
- **A React component**: `<DitherPlayer />`, client-only, works in Next.js.
- **English and Spanish built in**, following the page's language. Every word can be changed.

The visualizer uses the same ordered dithering as [dither-moon](https://github.com/KanuSaru/dither-moon), so the two sit well together.

## Any web page

```html
<script src="https://cdn.jsdelivr.net/npm/dither-player@1/dist/dither-player.js"></script>

<dither-player playlist="https://music.apple.com/co/playlist/…" artist="Your name">
  <a href="music/night-bus.mp3">Night bus</a>
  <a href="music/tide.mp3">Tide</a>
</dither-player>
```

The tracks are ordinary links, so without JavaScript the page still lists them and they still play or download.

| Attribute | What it does |
| --- | --- |
| `playlist` | Share link of a public playlist; adds a **Faves** tab |
| `artist` | Shown on phone lock screens (per track: `data-artist` on the link) |
| `lang` | `en` or `es`. Without it, the page's language, including later changes |
| `tab` | `mine` or `faves`, the tab to open on |
| `visualizer` | `false` to hide it |
| `pixel-size`, `bars` | Visualizer pixel size (default 3) and height in its pixels (default 12) |
| `modes` | Adds shuffle and repeat buttons (repeat goes off, all, this track) |
| `shuffle`, `repeat` | Start shuffled; `repeat="all"` or `repeat="one"`. They work with or without the buttons |
| `remember` | Come back to the same track and moment after a reload. `remember="radio"` names the memory, so it survives changes to the track list |
| `label-…` | Any of the words, e.g. `label-faves="Songs I like"`, `label-faves-text="On repeat lately."` |

## React

```bash
npm install dither-player
```

```jsx
import { DitherPlayer } from "dither-player/react";

<DitherPlayer
  tracks={[{ title: "Night bus", src: "/music/night-bus.mp3" }]}
  playlist="https://open.spotify.com/playlist/…"
  lang="es"
  labels={{ faves: "Favoritas", favesText: "Lo que más escucho." }}
/>
```

It keeps playing while it stays mounted. In Next.js, put it in a layout (a sidebar, a footer) and the music carries on as visitors move between pages.

## Without a framework

```js
import { createPlayer } from "dither-player";

const player = createPlayer(document.querySelector("#music"), { tracks, playlist, lang: "en" });
player.update({ lang: "es" }); // any option; a playing track keeps playing
player.state; // { playing, index, track, time, duration }
player.destroy();
```

## Options

| Option | Default | |
| --- | --- | --- |
| `tracks` | `[]` | `{ title, src, artist? }`, in order. Files on your own site. |
| `playlist` | `""` | Apple Music, Spotify, YouTube (playlist) or SoundCloud share link |
| `lang` | page language | `"en"` or `"es"` (others fall back to English) |
| `labels` | | Replace words: `region mine faves play pause prev next shuffle repeat repeatAll repeatOne seek empty noPlaylist favesText favesTitle load loadNote`. `{x}` is the service's name. |
| `artist` | `""` | For lock screens |
| `visualizer` | `true` | |
| `pixelSize` | `3` | Screen pixels per visualizer pixel |
| `bars` | `12` | Visualizer height |
| `tab` | `"mine"` if there are tracks | |
| `modes` | `false` | Shuffle and repeat buttons |
| `shuffle` | `false` | |
| `repeat` | `"off"` | `"all"` or `"one"` |
| `remember` | `false` | `true`, or a name for the memory |

`state` also says `shuffle` and `repeat`.

## Looks

It takes the text color and font of wherever you put it. Fine-tune with CSS variables on the player or any parent:

```css
dither-player {
  --dp-ink: #e7e2d6;      /* lines, icons, bars, filled buttons */
  --dp-muted: #918c81;    /* secondary text */
  --dp-line: #2b2a26;     /* borders */
  --dp-accent: #7390ff;   /* hover and focus */
  --dp-on-ink: #0d0d0c;   /* text and icons on filled buttons */
  --dp-mono: "VT323", monospace;
}
```

## Good to know

- **Browsers don't allow sound before a click**, so nothing autoplays. The visualizer starts with the first press of play.
- **The playlist's player only loads when a visitor opens it**, so the services don't load scripts or cookies on every page view. Apple Music and Spotify play full songs to their own members and previews to everyone else; that's their rule.
- **The visualizer needs the files on your own site.** Browsers mute audio from other sites when a page analyses it, so if any track lives elsewhere, the player plays without the visualizer.
- **Media keys and lock screens** work: play, pause, previous, next.
- **Shuffle plays every track once per round**, never the same one twice in a row, and previous goes back the way you came.
- **`remember` keeps the place in this browser only** (localStorage), and saves it every few seconds while playing. It never plays on its own after the reload. The shuffle and repeat buttons' settings come back too; without the buttons, the page's own `shuffle` and `repeat` win.
- **One player sounds at a time.** With several on a page, starting one pauses the others, and the lock screen follows the one playing. The playlist tab counts too: using it pauses the tracks, and starting a track stops it.
- **The tabs work from the keyboard:** Tab reaches the chosen one, and the arrow keys, Home and End switch between them.
- It respects `prefers-reduced-motion`: the bars stay still.
- Only share music you have the rights to.

## License

MIT, Erick Donado. The three beats in `demo/`, [Easy Going Music Loop](https://freesound.org/people/Seth_Makes_Sounds/sounds/691837/), [Cinematic Lofi Beat](https://freesound.org/people/Seth_Makes_Sounds/sounds/687006/) and [Laid Back Electronic Beat](https://freesound.org/people/Seth_Makes_Sounds/sounds/716499/), are by [Seth_Makes_Sounds](https://freesound.org/people/Seth_Makes_Sounds/) on Freesound, in the public domain ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)). They aren't part of the npm package.
