import { test } from "node:test";
import assert from "node:assert/strict";
import { embedFor } from "../src/embed.js";
import { labelsFor, LABELS } from "../src/labels.js";

test("Apple Music share links become embeds", () => {
  const e = embedFor("https://music.apple.com/co/playlist/late-nights/pl.u-abc123?l=es");
  assert.equal(e.service, "Apple Music");
  assert.equal(e.src, "https://embed.music.apple.com/co/playlist/late-nights/pl.u-abc123?l=es");
});

test("Spotify links, with or without a locale", () => {
  assert.equal(embedFor("https://open.spotify.com/playlist/37i9dQZF1DX").src, "https://open.spotify.com/embed/playlist/37i9dQZF1DX");
  assert.equal(embedFor("https://open.spotify.com/intl-es/playlist/37i9dQZF1DX?si=x").src, "https://open.spotify.com/embed/playlist/37i9dQZF1DX");
});

test("YouTube playlists and SoundCloud sets", () => {
  assert.match(embedFor("https://www.youtube.com/playlist?list=PL123").src, /youtube-nocookie\.com\/embed\/videoseries\?list=PL123$/);
  assert.equal(embedFor("https://www.youtube.com/watch?v=abc"), null); // a single video isn't a playlist
  assert.equal(embedFor("https://soundcloud.com/someone/sets/demos").service, "SoundCloud");
});

test("anything else is ignored", () => {
  assert.equal(embedFor(""), null);
  assert.equal(embedFor("not a link"), null);
  assert.equal(embedFor("https://example.com/playlist"), null);
});

test("labels: language, region codes, overrides, fallback", () => {
  assert.equal(labelsFor("es-CO").play, "Reproducir");
  assert.equal(labelsFor("fr").play, "Play");
  assert.equal(labelsFor("en", { faves: "Songs I like" }).faves, "Songs I like");
  assert.deepEqual(Object.keys(LABELS.en).sort(), Object.keys(LABELS.es).sort());
});
