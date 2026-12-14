import { art, studio, type MusicProvider } from "./musicProvider.ts";
import { enqueueNext, restorePlayer, shuffleOrder, stepQueue, type SavedPlayer } from "./queue.ts";

type Status = "paused" | "loading" | "playing" | "error";
type Playback = SavedPlayer & { status: Status; error: string };
import { scopedStorageKey } from "./storageScope.ts";
const actions = [
  "play",
  "pause",
  "nexttrack",
  "previoustrack",
  "seekto",
  "seekbackward",
  "seekforward",
] as const;

/** One transport lives above every view. Only a play command can start the media element. */
export class AudioEngine {
  private provider: MusicProvider;
  private ids: string[];
  private additional?: MusicProvider;
  private audio?: HTMLAudioElement;
  private context?: AudioContext;
  private master?: GainNode;
  private command = 0;
  private subscribers = new Set<() => void>();
  private lastSave = 0;
  private snapshot: Playback;
  private recent: (id: string) => void;
  private storageError: () => void;
  private storageEnabled = false;
  private readonly storageKey: string;
  constructor(recent: (id: string) => void, storageError: () => void, provider = studio, account: string | null = null) {
    this.storageKey = scopedStorageKey("player:v2", account);
    this.provider = provider;
    this.ids = provider.tracks.map((track) => track.id);
    this.recent = recent;
    this.storageError = storageError;
    this.snapshot = { ...restorePlayer(null, this.ids), status: "paused", error: "" };
  }
  // An optional, account-local catalog can arrive after mount. Keep the same audio
  // element, playlist and saved Studio state when it arrives or is unavailable.
  attach(provider: MusicProvider) {
    if (this.additional || provider.tracks.some((track) => this.ids.includes(track.id))) {
      throw new Error("Catalog already attached or ID collision");
    }
    this.additional = provider;
  }
  track = (id: string) =>
    this.provider.tracks.find((t) => t.id === id) ?? this.additional?.tracks.find((t) => t.id === id);
  source = (id: string) => this.provider.resolve(id) ?? this.additional?.resolve(id) ?? null;
  read = () => this.snapshot;
  subscribe = (callback: () => void) => {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  };
  private update(patch: Partial<Playback>, persist = true) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.subscribers) listener();
    if (persist) this.save();
  }

  private save = () => {
    if (!this.storageEnabled || !this.ids.includes(this.snapshot.id)) return;
    const { id, original, order, shuffled, repeat, volume, muted, time } = this.snapshot;
    try {
      localStorage.setItem(
        this.storageKey,
        JSON.stringify({ id, original, order, shuffled, repeat, volume, muted, time }),
      );
      this.lastSave = Date.now();
    } catch {
      this.storageEnabled = false;
      this.storageError();
    }
  };
  mount = () => {
    try {
      const saved = restorePlayer(JSON.parse(localStorage.getItem(this.storageKey) || "null"), this.ids);
      this.update({ ...saved, time: Math.min(this.duration(saved.id), saved.time) }, false);
      this.storageEnabled = true;
    } catch {
      this.storageError();
    }
    window.addEventListener("pagehide", this.save);
    this.bindSession();
    return () => {
      this.save();
      this.storageEnabled = false;
      window.removeEventListener("pagehide", this.save);
      this.command++;
      if (this.audio) {
        const audio = this.audio;
        this.audio = undefined;
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
      if (this.context) void this.context.close().catch(() => {});
      this.context = undefined;
      this.master = undefined;
      if (navigator.mediaSession) {
        for (const action of actions) {
          try {
            navigator.mediaSession.setActionHandler(action, null);
          } catch {
            /* Optional platform action. */
          }
        }
        navigator.mediaSession.metadata = null;
      }
    };
  };
  private duration(id: string) {
    return this.track(id)?.duration ?? 0;
  }
  private syncMedia() {
    if (typeof navigator === "undefined" || !navigator.mediaSession) return;
    const { id, time, status } = this.snapshot;
    const track = this.track(id);
    if (!track) return;
    const session = navigator.mediaSession;
    try {
      if (session.metadata?.title !== track.title) {
        session.metadata = new MediaMetadata({
          title: track.title,
          artist: track.artist,
          album: track.album,
          artwork: [{ src: track.coverUrl ?? art(track.artwork), type: "image/webp" }],
        });
      }
      session.playbackState = status === "playing" ? "playing" : "paused";
      session.setPositionState?.({
        duration: track.duration,
        position: Math.min(track.duration, time),
        playbackRate: 1,
      });
    } catch {
      /* Some browsers implement only part of Media Session. */
    }
  }
  private bindSession() {
    if (!navigator.mediaSession) return;
    const handlers: Record<(typeof actions)[number], MediaSessionActionHandler> = {
      play: () => this.play(),
      pause: this.pause,
      nexttrack: this.next,
      previoustrack: this.previous,
      seekto: (d) => this.seek(d.seekTime ?? this.snapshot.time),
      seekbackward: (d) => this.seek(this.snapshot.time - (d.seekOffset ?? 10)),
      seekforward: (d) => this.seek(this.snapshot.time + (d.seekOffset ?? 10)),
    };
    for (const action of actions) {
      try {
        navigator.mediaSession.setActionHandler(action, handlers[action]);
      } catch {
        /* Unsupported action. */
      }
    }
  }
  private makeAudio() {
    const audio = new Audio();
    audio.preload = "auto";
    // Web Audio smooths gain changes. Use native volume when no context can run.
    if (typeof AudioContext !== "undefined") {
      try {
        const ctx = new AudioContext();
        this.context = ctx;
        if (ctx.state === "running") {
          const gain = ctx.createGain();
          gain.connect(ctx.destination);
          const source = ctx.createMediaElementSource(audio);
          source.connect(gain);
          this.master = gain;
        } else {
          void ctx.close().catch(() => {});
          this.context = undefined;
        }
      } catch {
        /* HTML audio remains available. */
      }
    }
    this.audio = audio;
    this.applyVolume();
    audio.onplaying = () => {
      if (audio !== this.audio || audio.paused) return;
      this.update({ status: "playing", error: "" });
      this.recent(this.snapshot.id);
      this.syncMedia();
    };
    audio.onwaiting = () => {
      if (audio === this.audio && !audio.paused) this.update({ status: "loading" }, false);
    };
    audio.onpause = () => {
      if (audio === this.audio && audio.paused && !audio.ended && this.snapshot.status === "playing") {
        this.update({ status: "paused", time: audio.currentTime });
        this.syncMedia();
      }
    };
    audio.onended = () => {
      if (audio === this.audio && audio.ended) this.advance(true);
    };
    audio.ontimeupdate = () => {
      if (audio !== this.audio || audio.readyState < 1 || audio.seeking || audio.ended) return;
      this.update(
        { time: Math.min(this.duration(this.snapshot.id), audio.currentTime) },
        Date.now() - this.lastSave > 2500,
      );
    };
    audio.onerror = () => {
      if (audio === this.audio && audio.error) this.fail();
    };
    return audio;
  }
  private fail(error?: unknown) {
    this.audio?.pause();
    const blocked = error instanceof Error && error.name === "NotAllowedError";
    this.update({
      status: "error",
      error: blocked
        ? "브라우저가 자동 재생을 차단했어요. 재생을 눌러 주세요."
        : "음원을 재생하지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
    });
    this.syncMedia();
  }
  play = (id = this.snapshot.id, position = this.snapshot.time) => {
    const cmd = ++this.command;
    const source = this.source(id);
    if (!source?.allowed.stream) {
      this.fail();
      return;
    }
    const time = position >= this.duration(id) ? 0 : Math.max(0, position);
    const replace =
      !this.audio ||
      this.snapshot.id !== id ||
      this.snapshot.status === "error" ||
      this.audio.error ||
      this.audio.getAttribute("src") !== source.url;
    this.update({ id, time, status: "loading", error: "" });
    try {
      const audio = this.audio ?? this.makeAudio();
      if (replace) {
        audio.crossOrigin = source.crossOrigin ?? null;
        audio.src = source.url;
      }
      if (replace || Math.abs(audio.currentTime - time) > 0.1) audio.currentTime = time;
      if (this.context?.state === "suspended") {
        void this.context.resume().catch((error) => {
          if (cmd === this.command) this.fail(error);
        });
      }
      void audio
        .play()
        .then(() => {
          // Browsers may resolve play() without another playing event on the same song.
          if (cmd === this.command && !audio.paused && this.snapshot.status === "loading") {
            this.update({ status: "playing", error: "" });
            this.recent(id);
            this.syncMedia();
          }
        })
        .catch((error) => {
          if (cmd === this.command) this.fail(error);
        });
    } catch (error) {
      if (cmd === this.command) this.fail(error);
    }
  };
  pause = () => {
    this.command++;
    this.audio?.pause();
    this.update({
      status: "paused",
      time: this.audio?.readyState ? this.audio.currentTime : this.snapshot.time,
    });
    this.syncMedia();
  };
  toggle = () => {
    if (this.snapshot.status === "playing" || this.snapshot.status === "loading") this.pause();
    else this.play();
  };
  start = (id: string, ids?: string[]) => {
    const candidates = ids ?? (this.ids.includes(id) ? this.ids : this.additional?.tracks.map((t) => t.id) ?? []);
    const original = [...new Set(candidates.filter((item) => this.track(item)))];
    if (!original.includes(id)) return;
    if (!this.source(id)?.allowed.stream) {
      this.fail();
      return;
    }
    this.update({ original, order: this.snapshot.shuffled ? shuffleOrder(original, id) : original }, false);
    this.play(id, 0);
  };
  choose = (id: string) => {
    if (this.snapshot.order.includes(id)) this.play(id, 0);
  };
  playNext = (id: string) => {
    if (this.track(id)) this.update(enqueueNext(this.snapshot, id));
  };
  remove = (id: string) => {
    if (id === this.snapshot.id) return;
    this.update({
      order: this.snapshot.order.filter((item) => item !== id),
      original: this.snapshot.original.filter((item) => item !== id),
    });
  };
  private advance(automatic: boolean) {
    const id = stepQueue(this.snapshot, 1, automatic);
    if (id) this.play(id, 0);
    else {
      this.update({ status: "paused", time: this.duration(this.snapshot.id) });
      this.syncMedia();
    }
  }
  next = () => this.advance(false);
  previous = () => {
    if (this.snapshot.time > 3) this.seek(0);
    else this.play(stepQueue(this.snapshot, -1) ?? this.snapshot.id, 0);
  };
  seek = (value: number) => {
    if (!Number.isFinite(value)) return;
    const time = Math.max(0, Math.min(value, this.duration(this.snapshot.id)));
    if (this.audio) this.audio.currentTime = time;
    this.update({ time });
    this.syncMedia();
  };
  shuffle = () => {
    const { original, shuffled, id } = this.snapshot;
    this.update({ shuffled: !shuffled, order: shuffled ? original : shuffleOrder(original, id) });
  };
  repeat = () => {
    const { repeat } = this.snapshot;
    this.update({ repeat: repeat === "off" ? "all" : repeat === "all" ? "one" : "off" });
  };
  private applyVolume() {
    if (!this.audio) return;
    const { volume, muted } = this.snapshot;
    this.audio.muted = muted || volume === 0;
    if (this.master && this.context)
      this.master.gain.setTargetAtTime(volume, this.context.currentTime, 0.012);
    else this.audio.volume = volume;
  }
  setVolume = (volume: number) => {
    if (!Number.isFinite(volume)) return;
    this.update({ volume: Math.max(0, Math.min(1, volume)), muted: false });
    this.applyVolume();
  };
  mute = () => {
    if (!this.snapshot.volume) this.setVolume(0.65);
    else {
      this.update({ muted: !this.snapshot.muted });
      this.applyVolume();
    }
  };
  syncRoom = ({ trackId, position, playing }: { trackId: string; position: number; playing: boolean }) => {
    if (!this.provider.resolve(trackId)?.allowed.group || !Number.isFinite(position)) return;
    const time = Math.min(this.duration(trackId), Math.max(0, position));
    if (trackId !== this.snapshot.id) {
      this.pause();
      this.update({ id: trackId, time, order: this.ids, original: this.ids, shuffled: false });
      if (this.audio) {
        this.audio.removeAttribute("src");
        this.audio.load();
      }
    }
    if (Math.abs(this.snapshot.time - time) > 2) this.seek(time);
    const running = ["playing", "loading"].includes(this.snapshot.status);
    if (playing && !running && this.snapshot.status !== "error") this.play(trackId, time);
    if (!playing && running) this.pause();
  };
}
