"use client";

// React component. Works with React 18 and 19, including Next.js (client only).
//
//   import { DitherPlayer } from "dither-player/react";
//   <DitherPlayer tracks={[{ title: "Night bus", src: "/music/night-bus.mp3" }]} playlist="https://…" />
//
// It keeps playing across re-renders; put it in a layout to keep playing between pages.

import { createElement, useEffect, useRef } from "react";
import { createPlayer } from "./player.js";

export function DitherPlayer({ className, style, tracks, playlist, lang, labels, artist, visualizer, pixelSize, bars, tab, modes, shuffle, repeat, remember }) {
  const box = useRef(null);
  const player = useRef(null);
  const opts = { tracks, playlist, lang, labels, artist, visualizer, pixelSize, bars, tab, modes, shuffle, repeat, remember };
  for (const k of Object.keys(opts)) if (opts[k] === undefined) delete opts[k];
  const key = JSON.stringify(opts);

  useEffect(() => {
    player.current = createPlayer(box.current, JSON.parse(key));
    return () => {
      player.current?.destroy();
      player.current = null;
    };
    // created once; later changes go through update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    player.current?.update(JSON.parse(key));
  }, [key]);

  return createElement("div", { ref: box, className, style });
}
