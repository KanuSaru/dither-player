// Turns a playlist's share link into the address of that service's own player.
// Supported: Apple Music, Spotify, YouTube (playlists) and SoundCloud.

/**
 * @param {string} link  the link from the service's Share button
 * @returns {{ src: string, service: string, height: number } | null}
 */
export function embedFor(link) {
  let u;
  try {
    u = new URL(String(link || "").trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");

  if (host === "music.apple.com" || host === "embed.music.apple.com") {
    return { src: `https://embed.music.apple.com${u.pathname}${u.search}`, service: "Apple Music", height: 450 };
  }
  if (host === "open.spotify.com") {
    // links can carry a locale ("/intl-es/playlist/…") that the embed doesn't take
    const path = u.pathname.replace(/^\/intl-[a-z-]+/i, "").replace(/^\/embed/, "");
    return { src: `https://open.spotify.com/embed${path}`, service: "Spotify", height: 352 };
  }
  if ((host === "youtube.com" || host === "music.youtube.com" || host === "m.youtube.com") && u.searchParams.get("list")) {
    return {
      src: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(u.searchParams.get("list"))}`,
      service: "YouTube",
      height: 200,
    };
  }
  if (host === "soundcloud.com") {
    return {
      src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(u.origin + u.pathname)}&visual=false&show_comments=false`,
      service: "SoundCloud",
      height: 360,
    };
  }
  return null;
}
