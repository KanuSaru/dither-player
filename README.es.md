# dither-player

[![npm](https://img.shields.io/npm/v/dither-player)](https://www.npmjs.com/package/dither-player) [![tests](https://github.com/KanuSaru/dither-player/actions/workflows/tests.yml/badge.svg)](https://github.com/KanuSaru/dither-player/actions/workflows/tests.yml)

[English](README.md) · Español

Escúchalo: **[radio.erickdonado.com](https://radio.erickdonado.com/es/)**

Un pequeño reproductor de música para sitios personales. Tus propias pistas suenan con un visualizador de 1 bit con tramado, y una segunda pestaña opcional guarda una playlist de canciones que te gustan de Apple Music, Spotify, YouTube o SoundCloud.

- **Una etiqueta para cualquier página web**: `<dither-player>`, un solo script, sin paso de compilación. Funciona en Neocities, Nekoweb, GitHub Pages o donde sea.
- **Un componente de React**: `<DitherPlayer />`, solo en el cliente, funciona en Next.js.
- **Inglés y español incluidos**, según el idioma de la página. Cada palabra se puede cambiar.

El visualizador usa el mismo tramado ordenado que [dither-moon](https://github.com/KanuSaru/dither-moon), así que los dos se ven bien juntos.

## Cualquier página web

```html
<script src="https://cdn.jsdelivr.net/npm/dither-player@1/dist/dither-player.js"></script>

<dither-player playlist="https://music.apple.com/co/playlist/…" artist="Tu nombre" lang="es">
  <a href="music/bus-nocturno.mp3">Bus nocturno</a>
  <a href="music/marea.mp3">Marea</a>
</dither-player>
```

Las pistas son enlaces normales, así que sin JavaScript la página igual las lista y se pueden reproducir o descargar.

| Atributo | Qué hace |
| --- | --- |
| `playlist` | Enlace para compartir de una playlist pública; agrega una pestaña **Favoritas** |
| `artist` | Se muestra en la pantalla de bloqueo del teléfono (por pista: `data-artist` en el enlace) |
| `lang` | `en` o `es`. Sin él, el idioma de la página, incluso si cambia después |
| `tab` | `mine` o `faves`, la pestaña con la que abre |
| `visualizer` | `false` para ocultarlo |
| `pixel-size`, `bars` | Tamaño de píxel del visualizador (por defecto 3) y su altura en sus píxeles (por defecto 12) |
| `modes` | Agrega botones de aleatorio y repetir (repetir pasa por: apagado, todas, esta pista) |
| `shuffle`, `repeat` | Empieza en orden aleatorio; `repeat="all"` o `repeat="one"`. Funcionan con o sin los botones |
| `remember` | Vuelve a la misma pista y al mismo momento al recargar. `remember="radio"` le pone nombre a la memoria, así sobrevive a cambios en la lista de pistas |
| `label-…` | Cualquiera de las palabras, por ejemplo `label-faves="Canciones que me gustan"`, `label-faves-text="Lo que más escucho."` |

## React

```bash
npm install dither-player
```

```jsx
import { DitherPlayer } from "dither-player/react";

<DitherPlayer
  tracks={[{ title: "Bus nocturno", src: "/music/bus-nocturno.mp3" }]}
  playlist="https://open.spotify.com/playlist/…"
  lang="es"
  labels={{ faves: "Favoritas", favesText: "Lo que más escucho." }}
/>
```

Sigue sonando mientras siga montado. En Next.js, ponlo en un layout (una barra lateral, un pie de página) y la música continúa mientras los visitantes pasan de una página a otra.

## Sin framework

```js
import { createPlayer } from "dither-player";

const player = createPlayer(document.querySelector("#musica"), { tracks, playlist, lang: "es" });
player.update({ lang: "en" }); // cualquier opción; la pista que suena sigue sonando
player.state; // { playing, index, track, time, duration }
player.destroy();
```

## Opciones

| Opción | Por defecto | |
| --- | --- | --- |
| `tracks` | `[]` | `{ title, src, artist? }`, en orden. Archivos en tu propio sitio. |
| `playlist` | `""` | Enlace para compartir de Apple Music, Spotify, YouTube (playlist) o SoundCloud |
| `lang` | idioma de la página | `"en"` o `"es"` (los demás quedan en inglés) |
| `labels` | | Reemplaza palabras: `region mine faves play pause prev next shuffle repeat repeatAll repeatOne seek empty noPlaylist favesText favesTitle load loadNote`. `{x}` es el nombre del servicio. |
| `artist` | `""` | Para las pantallas de bloqueo |
| `visualizer` | `true` | |
| `pixelSize` | `3` | Píxeles de pantalla por píxel del visualizador |
| `bars` | `12` | Altura del visualizador |
| `tab` | `"mine"` si hay pistas | |
| `modes` | `false` | Botones de aleatorio y repetir |
| `shuffle` | `false` | |
| `repeat` | `"off"` | `"all"` o `"one"` |
| `remember` | `false` | `true`, o un nombre para la memoria |

`state` también dice `shuffle` y `repeat`.

## Aspecto

Toma el color del texto y la fuente de donde lo pongas. Ajústalo con variables CSS en el reproductor o en cualquier contenedor:

```css
dither-player {
  --dp-ink: #e7e2d6;      /* líneas, íconos, barras, botones rellenos */
  --dp-muted: #918c81;    /* texto secundario */
  --dp-line: #2b2a26;     /* bordes */
  --dp-accent: #7390ff;   /* al pasar el cursor y con el foco */
  --dp-on-ink: #0d0d0c;   /* texto e íconos sobre botones rellenos */
  --dp-mono: "VT323", monospace;
}
```

## Bueno saber

- **Los navegadores no permiten sonido antes de un clic**, así que nada suena solo. El visualizador arranca la primera vez que se presiona reproducir.
- **El reproductor de la playlist solo carga cuando un visitante lo abre**, así que los servicios no cargan scripts ni cookies en cada visita. Apple Music y Spotify reproducen canciones completas a sus propios suscriptores y avances a todos los demás; es su regla.
- **El visualizador necesita los archivos en tu propio sitio.** Los navegadores silencian el audio de otros sitios cuando una página lo analiza, así que si alguna pista vive en otro lado, el reproductor suena sin visualizador.
- **Las teclas multimedia y las pantallas de bloqueo** funcionan: reproducir, pausar, anterior, siguiente.
- **El aleatorio toca cada pista una vez por ronda**, nunca la misma dos veces seguidas, y "anterior" vuelve por donde viniste.
- **`remember` guarda el lugar solo en este navegador** (localStorage), y lo guarda cada pocos segundos mientras suena. Nunca reproduce solo al recargar. También vuelven los ajustes de los botones de aleatorio y repetir; sin los botones, mandan los `shuffle` y `repeat` de la página.
- **Suena un reproductor a la vez.** Con varios en una página, al arrancar uno se pausan los demás, y la pantalla de bloqueo sigue al que está sonando. La pestaña de playlist también cuenta: usarla pausa las pistas, y arrancar una pista la detiene.
- **Las pestañas funcionan con el teclado:** Tab llega a la elegida, y las flechas, Inicio y Fin cambian entre ellas.
- Respeta `prefers-reduced-motion`: las barras se quedan quietas.
- Comparte solo música sobre la que tengas los derechos.

## Licencia

MIT, Erick Donado. Los tres beats de `demo/`, [Easy Going Music Loop](https://freesound.org/people/Seth_Makes_Sounds/sounds/691837/), [Cinematic Lofi Beat](https://freesound.org/people/Seth_Makes_Sounds/sounds/687006/) y [Laid Back Electronic Beat](https://freesound.org/people/Seth_Makes_Sounds/sounds/716499/), son de [Seth_Makes_Sounds](https://freesound.org/people/Seth_Makes_Sounds/) en Freesound, de dominio público ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)). No van en el paquete de npm.
