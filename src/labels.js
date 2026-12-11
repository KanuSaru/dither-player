// The player's words, in English and Spanish. Any of them can be replaced with the
// `labels` option. {x} is filled in with the name of the playlist's service.

export const LABELS = {
  en: {
    region: "Music player",
    mine: "Mine",
    faves: "Faves",
    play: "Play",
    pause: "Pause",
    prev: "Previous track",
    next: "Next track",
    shuffle: "Shuffle",
    repeat: "Repeat",
    repeatAll: "Repeat all",
    repeatOne: "Repeat this track",
    seek: "Position in the track",
    empty: "No tracks yet.",
    noPlaylist: "No playlist yet.",
    favesText: "",
    favesTitle: "Playlist",
    load: "Open the playlist on {x}",
    loadNote: "Loads {x}'s player. It plays full songs for its members and previews for everyone else.",
  },
  es: {
    region: "Reproductor de música",
    mine: "Mías",
    faves: "Favoritas",
    play: "Reproducir",
    pause: "Pausar",
    prev: "Pista anterior",
    next: "Siguiente pista",
    shuffle: "Aleatorio",
    repeat: "Repetir",
    repeatAll: "Repetir todas",
    repeatOne: "Repetir esta pista",
    seek: "Posición en la pista",
    empty: "Aún no hay pistas.",
    noPlaylist: "Aún no hay playlist.",
    favesText: "",
    favesTitle: "Playlist",
    load: "Abrir la playlist en {x}",
    loadNote: "Carga el reproductor de {x}. Reproduce canciones completas a sus usuarios y fragmentos al resto.",
  },
};

export const LANGUAGES = Object.keys(LABELS);

/** Words for a language ("es", "es-CO"…, anything else is English), with overrides on top. */
export function labelsFor(lang, overrides) {
  const base = LABELS[String(lang || "en").slice(0, 2).toLowerCase()] ?? LABELS.en;
  return { ...base, ...(overrides || {}) };
}
