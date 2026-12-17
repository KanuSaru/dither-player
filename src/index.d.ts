export interface Track {
  /** Shown in the player and on lock screens. */
  title: string;
  /** Address of the audio file (mp3, m4a, ogg…), on the same site. */
  src: string;
  /** Default: the player's `artist`. */
  artist?: string;
}

export type Labels = typeof import("./labels.js").LABELS.en;

export interface PlayerOptions {
  /** Your own tracks, in order. */
  tracks?: Track[];
  /** Share link of a playlist (Apple Music, Spotify, YouTube or SoundCloud); adds a second tab. */
  playlist?: string;
  /** "en" or "es". Default: the page's language, and it follows changes to it. */
  lang?: string | null;
  /** Replace any of the words. `{x}` is the playlist's service. */
  labels?: Partial<Labels> | null;
  /** Shown on lock screens for tracks without their own artist. */
  artist?: string;
  /** The 1-bit spectrum above the controls. Default true. */
  visualizer?: boolean;
  /** Screen pixels per visualizer pixel. Default 3. */
  pixelSize?: number;
  /** Visualizer height, in its own pixels. Default 12. */
  bars?: number;
  /** Tab to open on. Default: "mine" when there are tracks. */
  tab?: "mine" | "faves" | null;
  /** Show the shuffle and repeat buttons. Default false. */
  modes?: boolean;
  /** Play the tracks in a random order. Default false. */
  shuffle?: boolean;
  /** After the last track, start again ("all"), or play the same track again ("one"). Default "off". */
  repeat?: "off" | "all" | "one";
  /**
   * Come back to the same track and moment after a reload (kept in this browser's localStorage).
   * A string names the memory, so it survives changes to the track list. Default false.
   */
  remember?: boolean | string;
}

export interface PlayerState {
  playing: boolean;
  index: number;
  track: Track | null;
  time: number;
  duration: number;
  shuffle: boolean;
  repeat: "off" | "all" | "one";
}

export interface PlayerController {
  update(options: PlayerOptions): void;
  play(): void;
  pause(): void;
  select(index: number): void;
  readonly state: PlayerState;
  readonly audio: HTMLAudioElement;
  destroy(): void;
}

export declare function createPlayer(container: HTMLElement | ShadowRoot, options?: PlayerOptions): PlayerController;

export declare function embedFor(link: string): { src: string; service: string; height: number } | null;

export declare const LABELS: { en: Labels; es: Labels };
export declare const LANGUAGES: readonly string[];
export declare function labelsFor(lang?: string | null, overrides?: Partial<Labels> | null): Labels;
export declare const CSS: string;

export declare class DitherPlayerElement extends HTMLElement {
  readonly state: PlayerState | undefined;
  play(): void;
  pause(): void;
}
export declare function defineDitherPlayer(name?: string): void;
