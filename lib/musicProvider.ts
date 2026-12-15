import { DEMO_TRACKS, type DemoTrack } from "./demoTracks.ts";

import type { Ticket } from "./vendor/drawing-media.ts";

export interface PlaybackSource {
  url?: string;
  authorize?: (signal: AbortSignal) => Promise<Ticket>;
  loadPeaks?: (signal: AbortSignal) => Promise<number[]>;
  crossOrigin?: "anonymous";
  peaks?: string;
  origin: string;
  license: string;
  allowed: { stream: boolean; group: boolean; download: boolean };
}

// A remote recording need not contain a Studio score or an editorial tempo.
export type PlayableTrack = Omit<DemoTrack, "notes" | "bpm"> & {
  bpm?: number;
  coverUrl?: string;
  loadCover?: (signal: AbortSignal) => Promise<Blob>;
};

export interface MusicProvider {
  readonly tracks: readonly PlayableTrack[];
  resolve(id: string): PlaybackSource | null;
}

// Only resolve IDs in the built-in catalogue. No arbitrary URL enters the player.
export const studio: MusicProvider = {
  tracks: DEMO_TRACKS,
  resolve(id) {
    if (!this.tracks.some((track) => track.id === id)) return null;
    return {
      url: `/demo/${id}.wav`,
      peaks: `/demo/${id}.json`,
      origin: "Drawing Studio",
      license: "직접 합성한 오리지널 데모",
      allowed: { stream: true, group: true, download: false },
    };
  },
};

export const catalogIds = DEMO_TRACKS.map((t) => t.id);
export const findTrack = (id: string) => DEMO_TRACKS.find((t) => t.id === id);
export const tracksFor = (ids: string[]) => ids.map(findTrack).filter((t): t is DemoTrack => !!t);
export const art = (id: string) => `/covers/${id}.webp`;

export const mixes = [
  {
    id: "drive",
    name: "Night Drive",
    description: "신스웨이브 · 일렉트로닉",
    trackIds: ["nightdrive", "tidal", "signal"],
  },
  {
    id: "morning",
    name: "Slow Morning",
    description: "로파이 · 앰비언트",
    trackIds: ["paperplanets", "afterglow", "martianrain"],
  },
  {
    id: "focus",
    name: "Deep Focus",
    description: "앰비언트 · 로파이",
    trackIds: ["martianrain", "paperplanets", "afterglow"],
  },
  {
    id: "pulse",
    name: "Red Pulse",
    description: "일렉트로닉 · 신스웨이브",
    trackIds: ["tidal", "nightdrive", "paperplanets"],
  },
  {
    id: "orbit",
    name: "Quiet Orbit",
    description: "시네마틱 · 앰비언트",
    trackIds: ["signal", "martianrain", "afterglow"],
  },
  {
    id: "dust",
    name: "Golden Hour",
    description: "앰비언트 · 시네마틱",
    trackIds: ["afterglow", "signal", "tidal"],
  },
];
export const albums = Array.from(new Set(DEMO_TRACKS.map((t) => t.album)), (name) => {
  const tracks = DEMO_TRACKS.filter((t) => t.album === name);
  return { id: tracks[0].id, name, description: tracks[0].artist, trackIds: tracks.map((t) => t.id) };
});
export function searchTracks(term: string, genre = "", mood = "") {
  return matchingTracks(DEMO_TRACKS, term, genre, mood);
}
export function matchingTracks<T extends PlayableTrack>(
  tracks: readonly T[],
  term: string,
  genre = "",
  mood = "",
) {
  const keywords = term.trim().toLocaleLowerCase().split(/\s+/);
  return tracks.filter((t) => {
    const text = [t.title, t.artist, t.album, t.genre, t.mood].join(" ").toLocaleLowerCase();
    return (
      (!genre || t.genre === genre) &&
      (!mood || t.mood === mood) &&
      keywords.every((word) => text.includes(word))
    );
  });
}
