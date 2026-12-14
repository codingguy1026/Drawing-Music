import type { MusicProvider, PlaybackSource, PlayableTrack } from "./musicProvider.ts";

export type DmeQuality = "standard" | "high";
type Entry = {
  track: PlayableTrack;
  path: string;
  origin: string;
  license: string;
  expires: number;
};
type Options = { quality?: DmeQuality; search?: string; signal?: AbortSignal };

function trustedOrigin(raw: string) {
  const url = new URL(raw);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("DME expects an HTTPS origin, or HTTP on loopback.");
  return url.origin;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 200;
}

// URLs are constructed only from the configured origin and validated server IDs.
// In particular, a metadata field can never supply an external audio or image URL.
function parse(origin: string, item: unknown): Entry | null {
  if (!record(item) || !text(item.id) || !/^[a-f0-9]{32}$/.test(item.id)) return null;
  const { audio, rights } = item;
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
  return {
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
      coverUrl: item.cover ? origin + item.cover : undefined,
    },
  };
}

export class DmeProvider implements MusicProvider {
  readonly tracks: readonly PlayableTrack[];
  private readonly entries: ReadonlyMap<string, Entry>;
  private quality: DmeQuality;

  private constructor(entries: Map<string, Entry>, quality: DmeQuality) {
    this.entries = entries;
    this.tracks = Array.from(entries.values(), (entry) => entry.track);
    this.quality = quality;
  }

  static async load(rawOrigin: string, options: Options = {}) {
    const origin = trustedOrigin(rawOrigin);
    const q = options.search?.trim();
    const url = new URL(q ? "/api/v1/catalog/search" : "/api/v1/media", origin);
    if (q) url.searchParams.set("q", q);
    url.searchParams.set("limit", "100");
    const entries = new Map<string, Entry>();
    // Bounded snapshot for the synchronous player. Never allow a malformed page to spin.
    let offset = 0;
    for (;;) {
      url.searchParams.set("offset", String(offset));
      const response = await fetch(url, {
        signal: options.signal,
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) throw new Error("DME catalog unavailable");
      const page: unknown = await response.json();
      if (
        !record(page) ||
        !Array.isArray(page.items) ||
        typeof page.total !== "number" ||
        !Number.isSafeInteger(page.total) ||
        page.total < 0 ||
        page.total > 1000 ||
        page.offset !== offset ||
        page.items.length > 100 ||
        (!page.items.length && offset < page.total)
      )
        throw new Error("Invalid or oversized DME catalog");
      for (const item of page.items) {
        const entry = parse(origin, item);
        if (entry) entries.set(entry.track.id, entry);
      }
      offset += page.items.length;
      if (offset >= page.total) break;
    }
    return new DmeProvider(entries, options.quality ?? "standard");
  }

  setQuality(value: DmeQuality) {
    this.quality = value;
  }

  resolve(id: string): PlaybackSource | null {
    const entry = this.entries.get(id);
    if (!entry || entry.expires <= Date.now() || !["standard", "high"].includes(this.quality)) return null;
    // Public Phase 1 streams have stable paths. DME authorizes every GET/HEAD/Range.
    return {
      url: `${entry.path}/stream/${this.quality}`,
      peaks: `${entry.path}/waveform`,
      origin: entry.origin,
      license: entry.license,
      allowed: { stream: true, group: false, download: false },
      crossOrigin: "anonymous",
    };
  }
}
