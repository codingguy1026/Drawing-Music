import { DrawingMedia, record, type AudioQuality, type TokenSource } from "./vendor/drawing-media.ts";
import type { MusicProvider, PlaybackSource, PlayableTrack } from "./musicProvider.ts";

export type DmeQuality = AudioQuality;
type Entry = {
  track: PlayableTrack;
  path: string;
  origin: string;
  license: string;
  expires: number;
  legacy: boolean;
};
type Options = { quality?: DmeQuality; search?: string; signal?: AbortSignal; token?: TokenSource };

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 200;
}

// URLs are constructed only from the configured origin and validated server IDs.
// In particular, a metadata field can never supply an external audio or image URL.
function parse(origin: string, item: unknown, client: DrawingMedia): Entry | null {
  if (!record(item) || !text(item.id) || !/^[a-f0-9]{32}$/.test(item.id)) return null;
  const { audio, rights } = item;
  const legacy = item.media_type === undefined && item.processing_status === undefined;
  if (!legacy && (item.media_type !== "audio" || item.processing_status !== "COMPLETED")) return null;
  if (
    !record(audio) ||
    typeof audio.duration !== "number" ||
    !Number.isFinite(audio.duration) ||
    audio.duration <= 0 ||
    !text(item.artist) ||
    !text(item.title) ||
    !text(item.provider) ||
    !record(rights) ||
    rights.stream !== true ||
    rights.territory !== "WORLD" ||
    !text(rights.license)
  )
    return null;
  const expires =
    rights.expires_at === null
      ? Infinity
      : typeof rights.expires_at === "string"
        ? Date.parse(rights.expires_at)
        : NaN;
  if (!(expires > Date.now())) return null;
  const root = `/api/v1/media/${item.id}`;
  if (item.waveform !== `${root}/waveform` || (item.cover !== null && item.cover !== `${root}/cover`))
    return null;
  const restricted =
    rights.restricted === true || (rights.visibility !== undefined && rights.visibility !== "public");
  const mediaId = item.id;
  return {
    legacy,
    path: origin + root,
    origin: item.provider,
    license: rights.license,
    expires,
    track: {
      id: `dme:${item.id}`,
      artist: item.artist,
      title: item.title,
      album: text(item.album) ? item.album : "",
      genre: text(item.genre) ? item.genre : "",
      mood: text(item.mood) ? item.mood : "",
      bpm: typeof item.bpm === "number" && item.bpm > 0 && Number.isInteger(item.bpm) ? item.bpm : undefined,
      duration: audio.duration,
      artwork: "horizon",
      coverUrl: item.cover && !restricted ? origin + item.cover : undefined,
      loadCover:
        item.cover && restricted ? (signal: AbortSignal) => client.cover(mediaId, signal) : undefined,
    },
  };
}

export class DmeProvider implements MusicProvider {
  readonly tracks: readonly PlayableTrack[];
  private readonly entries: ReadonlyMap<string, Entry>;
  private quality: DmeQuality;
  readonly client: DrawingMedia;

  private constructor(entries: Map<string, Entry>, quality: DmeQuality, client: DrawingMedia) {
    this.client = client;
    this.entries = entries;
    this.tracks = Array.from(entries.values(), (entry) => entry.track);
    this.quality = quality;
  }

  static async load(rawOrigin: string, options: Options = {}) {
    const client = new DrawingMedia(rawOrigin, { service: "music", token: options.token });
    const rows = await client.snapshot(
      { fromMedia: (item, origin) => parse(origin, item, client) },
      options.search,
      options.signal,
    );
    return new DmeProvider(
      new Map(rows.map((row) => [row.track.id, row])),
      options.quality ?? "standard",
      client,
    );
  }

  setQuality(value: DmeQuality) {
    this.quality = value;
  }

  resolve(id: string): PlaybackSource | null {
    const entry = this.entries.get(id);
    if (!entry || entry.expires <= Date.now() || !["standard", "high"].includes(this.quality)) return null;
    // Phase 1 catalogs have neither discriminator. Never fall back after a v2 denial.
    const quality = this.quality;
    const mediaId = id.slice(4);
    return {
      url: entry.legacy ? `${entry.path}/stream/${quality}` : undefined,
      authorize: entry.legacy ? undefined : (signal) => this.client.authorize(mediaId, quality, signal),
      loadPeaks: entry.legacy ? undefined : (signal) => this.client.waveform(mediaId, signal),
      peaks: `${entry.path}/waveform`,
      origin: entry.origin,
      license: entry.license,
      allowed: { stream: true, group: false, download: false },
      crossOrigin: "anonymous",
    };
  }
}
