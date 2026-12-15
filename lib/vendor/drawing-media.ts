// Drawing Media SDK. No framework, storage, UI or administrator credentials.
export type Service = "music" | "tv" | "verse" | "games";
export type AudioQuality = "standard" | "high";
export type ProcessingState = "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
export type TokenSource = () => Promise<string | null>;
type Options = { service: Service; token?: TokenSource; timeoutMs?: number };
type Params = { limit?: number; offset?: number; signal?: AbortSignal };
export type Variant = {
  profile: AudioQuality;
  codec: "aac";
  mime: "audio/mp4";
  duration: number;
  target_bitrate: number;
  bitrate: number;
  sample_rate: number;
  channels: number;
  size: number;
  sha256: string;
};
export type Ticket = { url: string; expiresAt: number; variant: Variant };
export type Catalog = { items: unknown[]; total: number; offset: number };
export type MediaAdapter<T> = {
  fromMedia(item: unknown, origin: string): T | null;
};

// Contract only. No video codecs, manifest resolver or playlist delivery in v2.
export interface VideoProvider {
  authorize(
    id: string,
    quality: "auto" | number,
    signal?: AbortSignal,
  ): Promise<{
    manifest: string;
    format: "hls" | "dash";
    expiresAt: number;
    levels: { height: number; bitrate: number; codec: string }[];
    poster?: string;
    captions: { language: string; label: string; webvtt: string }[];
  }>;
}
export class MediaError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(`DME ${code}`);
    this.name = "MediaError";
    this.status = status;
    this.code = code;
  }
}
export function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function invalid(): never {
  throw new MediaError(502, "invalid_response");
}
function root(id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new MediaError(400, "invalid_media_id");
  return `/api/v1/media/${id}`;
}
function isVariant(v: unknown): v is Variant {
  return (
    record(v) &&
    (v.profile === "standard" || v.profile === "high") &&
    v.codec === "aac" &&
    v.mime === "audio/mp4" &&
    typeof v.sha256 === "string" &&
    /^[a-f0-9]{64}$/.test(v.sha256) &&
    [v.duration, v.target_bitrate, v.bitrate, v.sample_rate, v.channels, v.size].every(
      (n) => typeof n === "number" && Number.isFinite(n) && n > 0,
    )
  );
}

export class DrawingMedia {
  readonly origin: string;
  private readonly options: Options;
  constructor(raw: string, options: Options) {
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
      throw new MediaError(400, "invalid_origin");
    this.origin = url.origin;
    this.options = options;
  }

  private async read(path: string, signal?: AbortSignal, blob = false): Promise<unknown> {
    const url = new URL(path, this.origin);
    if (url.origin !== this.origin || !url.pathname.startsWith("/api/v1/"))
      throw new MediaError(400, "invalid_path");
    const timeout = AbortSignal.timeout(this.options.timeoutMs ?? 10000);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const headers: Record<string, string> = {};
    // Anonymous Music is also compatible with v1's simple CORS requests.
    let token: string | null | undefined;
    try {
      token = await this.options.token?.();
    } catch {
      throw new MediaError(401, "session_unavailable");
    }
    if (token || this.options.service !== "music") headers["X-DME-Service"] = this.options.service;
    if (token) headers.Authorization = `Bearer ${token}`;
    let response: Response;
    try {
      response = await fetch(url, {
        signal: combined,
        headers,
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
      });
    } catch {
      if (signal?.aborted) throw signal.reason;
      throw new MediaError(0, timeout.aborted ? "timeout" : "network");
    }
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      const code = record(result) && record(result.error) ? result.error.code : undefined;
      throw new MediaError(
        response.status,
        typeof code === "string" && /^[a-z_]{1,50}$/.test(code) ? code : "request_failed",
      );
    }
    if (blob) {
      if (response.headers.get("content-type") !== "image/webp") invalid();
      return response.blob();
    }
    return response.json().catch(invalid);
  }

  async catalog({ limit = 100, offset = 0, signal }: Params = {}, query = ""): Promise<Catalog> {
    const args = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    const q = query.trim();
    if (q) args.set("q", q);
    const page = await this.read(`/api/v1/${q ? "catalog/search" : "media"}?${args}`, signal);
    if (
      !record(page) ||
      !Array.isArray(page.items) ||
      page.items.length > limit ||
      typeof page.total !== "number" ||
      !Number.isSafeInteger(page.total) ||
      page.total < 0 ||
      page.offset !== offset ||
      (!page.items.length && offset < page.total)
    )
      invalid();
    return { items: page.items, total: page.total, offset };
  }
  search(query: string, options: Params = {}) {
    return this.catalog(options, query);
  }

  async snapshot<T>(adapter: MediaAdapter<T>, query = "", signal?: AbortSignal) {
    const rows: T[] = [];
    let offset = 0;
    for (;;) {
      const page = await this.catalog({ offset, signal }, query);
      if (page.total > 1000 || page.items.length + offset > 1000) throw new MediaError(413, "catalog_limit");
      for (const item of page.items) {
        const value = adapter.fromMedia(item, this.origin);
        if (value !== null) rows.push(value);
      }
      offset += page.items.length;
      if (offset >= page.total) return rows;
    }
  }
  async metadata(id: string, signal?: AbortSignal) {
    const data = await this.read(root(id), signal);
    if (!record(data) || data.id !== id) invalid();
    return data;
  }
  async processingStatus(id: string, signal?: AbortSignal): Promise<ProcessingState> {
    const { processing_status: s } = await this.metadata(id, signal);
    if (s !== "COMPLETED" && s !== "QUEUED" && s !== "RUNNING" && s !== "CANCELLED" && s !== "FAILED")
      invalid();
    return s;
  }
  async jobStatus(jobId: string, signal?: AbortSignal) {
    if (!/^[a-f0-9]{32}$/.test(jobId)) throw new MediaError(400, "invalid_job_id");
    const data = await this.read(`/api/v1/admin/jobs/${jobId}`, signal);
    if (
      !record(data) ||
      data.id !== jobId ||
      typeof data.progress !== "number" ||
      typeof data.state !== "string" ||
      !["COMPLETED", "QUEUED", "RUNNING", "CANCELLED", "FAILED"].includes(data.state)
    )
      invalid();
    return { state: data.state as ProcessingState, progress: data.progress };
  }
  async variants(id: string, signal?: AbortSignal): Promise<Variant[]> {
    const data = await this.read(`${root(id)}/variants`, signal);
    if (!Array.isArray(data) || !data.every(isVariant)) invalid();
    return data;
  }
  async waveform(id: string, signal?: AbortSignal): Promise<number[]> {
    const peaks = await this.read(`${root(id)}/waveform`, signal);
    if (
      !Array.isArray(peaks) ||
      peaks.length !== 160 ||
      !peaks.every((n) => Number.isInteger(n) && n >= 0 && n <= 100)
    )
      invalid();
    return peaks;
  }
  async cover(id: string, signal?: AbortSignal): Promise<Blob> {
    return (await this.read(`${root(id)}/cover`, signal, true)) as Blob;
  }
  async authorize(id: string, quality: AudioQuality = "standard", signal?: AbortSignal): Promise<Ticket> {
    if (quality !== "standard" && quality !== "high") throw new MediaError(400, "invalid_quality");
    const path = root(id);
    const grant = await this.read(`${path}/playback?profile=${quality}`, signal);
    if (
      !record(grant) ||
      typeof grant.url !== "string" ||
      typeof grant.expires_at !== "string" ||
      !isVariant(grant.variant) ||
      grant.variant.profile !== quality ||
      !record(grant.rights) ||
      grant.rights.stream !== true ||
      grant.rights.territory !== "WORLD"
    )
      invalid();
    const prefix = `${path}/stream/${quality}?ticket=`;
    if (
      !grant.url.startsWith(prefix) ||
      !/^[A-Za-z0-9_-]{1,1024}\.[a-f0-9]{64}$/.test(grant.url.slice(prefix.length))
    )
      invalid();
    const expiresAt = Date.parse(grant.expires_at);
    if (!(expiresAt > Date.now())) throw new MediaError(403, "expired");
    return { url: this.origin + grant.url, expiresAt, variant: grant.variant };
  }
}
