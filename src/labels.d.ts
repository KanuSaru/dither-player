declare const en: {
  region: string; mine: string; faves: string; play: string; pause: string; prev: string; next: string; shuffle: string; repeat: string; repeatAll: string; repeatOne: string;
  seek: string; empty: string; noPlaylist: string; favesText: string; favesTitle: string; load: string; loadNote: string;
};
export declare const LABELS: { en: typeof en; es: typeof en };
export declare const LANGUAGES: readonly string[];
export declare function labelsFor(lang?: string | null, overrides?: Partial<typeof en> | null): typeof en;
