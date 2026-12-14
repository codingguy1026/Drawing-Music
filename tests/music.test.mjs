import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { AudioEngine } from "../lib/audioEngine.ts";
import { DEMO_TRACKS } from "../lib/demoTracks.ts";
import { musicHref, parseRoute } from "../lib/musicNavigation.ts";
import { serviceURL } from "../lib/ecosystem.ts";
import { catalogIds, studio, albums, mixes, searchTracks } from "../lib/musicProvider.ts";
import { loadLibrary, storeLibrary } from "../lib/library.ts";
import { scopedStorageKey } from "../lib/storageScope.ts";
import { stepQueue, shuffleOrder, restorePlayer, enqueueNext } from "../lib/queue.ts";

const ids = ["afterglow", "nightdrive", "tidal"];
const first = restorePlayer(null, ids);

test("The renderer emits complete playable PCM and peaks from the actual samples for every track", () => {
  assert.equal(DEMO_TRACKS.length, 6);
  for (const track of DEMO_TRACKS) {
    const source = studio.resolve(track.id);
    const wav = readFileSync(`public${source.url}`);
    assert.equal(wav.subarray(0, 4).toString(), "RIFF");
    assert.equal(wav.subarray(8, 12).toString(), "WAVE");
    assert.equal(wav.readUInt16LE(20), 1);
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt16LE(34), 16);
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    const count = wav.readUInt32LE(24) * track.duration;
    assert.equal(wav.length, 44 + count * 2);
    const peaks = JSON.parse(readFileSync(`public${source.peaks}`, "utf8"));
    const actual = Array(160).fill(0);
    let rms = 0;
    for (let i = 0; i < count; i++) {
      const sample = wav.readInt16LE(44 + i * 2);
      const bin = Math.floor((i * actual.length) / count);
      actual[bin] = Math.max(actual[bin], Math.abs(sample));
      rms += sample ** 2;
    }
    assert.ok(Math.sqrt(rms / count) > 100);
    assert.ok(Math.max(...actual) < 32767);
    assert.deepEqual(
      actual.map((v) => Math.round((v / 25600) * 100)),
      peaks,
    );
  }
});
test("Only catalogued songs have playable sources", () => {
  for (const id of ["unknown", "../track", "https://example.org/song.mp3", "constructor"])
    assert.equal(studio.resolve(id), null);
  for (const id of catalogIds) {
    assert.equal(studio.resolve(id).allowed.stream, true);
    assert.equal(studio.resolve(id).allowed.download, false);
  }
});
test("All album and mix references point to real recordings and artwork", () => {
  for (const item of [...mixes, ...albums, ...DEMO_TRACKS]) {
    assert.ok(existsSync(`public/covers/${item.id}.webp`));
    for (const id of item.trackIds ?? []) assert.ok(studio.resolve(id));
  }
});
test("Search matches title, album, artist, mood, genre and mixed case", () => {
  assert.equal(searchTracks(" Neon  drawing ")[0].id, "tidal");
  assert.equal(searchTracks("digital dreams").length, 2);
  assert.equal(searchTracks("", "Ambient", "편안").length, 2);
  assert.equal(searchTracks("impossible match").length, 0);
});
test("Manual skip wraps while natural end honors off, one, all", () => {
  const atEnd = { ...first, id: "tidal" };
  assert.equal(stepQueue(first, -1), "tidal");
  assert.equal(stepQueue(atEnd, 1), "afterglow");
  assert.equal(stepQueue(atEnd, 1, true), null);
  assert.equal(stepQueue({ ...atEnd, repeat: "one" }, 1, true), "tidal");
  assert.equal(stepQueue({ ...atEnd, repeat: "all" }, 1, true), "afterglow");
});
test("Shuffle is an actual permutation, reversible and stable on restore", () => {
  const order = shuffleOrder(ids, "nightdrive", () => 0);
  assert.deepEqual(order, ["nightdrive", "tidal", "afterglow"]);
  const saved = restorePlayer({ ...first, id: "nightdrive", time: 20, shuffled: true, order }, ids);
  assert.deepEqual(saved.order, order);
  assert.equal(stepQueue({ ...saved, id: "tidal" }, -1), "nightdrive");
  assert.deepEqual(saved.original, ids);
});
test("Play next moves an existing song, without duplicating it", () => {
  const q = enqueueNext({ ...first, id: "nightdrive" }, "afterglow");
  assert.deepEqual(q.order, ["nightdrive", "afterglow", "tidal"]);
  assert.deepEqual(q.original, q.order);
});
test("Invalid saved songs, duplicate entries and invalid modes are discarded", () => {
  const state = restorePlayer(
    {
      original: ["bad", "tidal", "tidal"],
      id: "bad",
      time: 80,
      volume: 4,
      repeat: "invalid",
      shuffled: true,
    },
    ids,
  );
  assert.deepEqual(state.order, ["tidal"]);
  assert.equal(state.id, "tidal");
  assert.equal(state.time, 0);
  assert.equal(state.shuffled, false);
  assert.equal(state.volume, 1);
  assert.equal(state.repeat, "off");
});
test("Existing local likes, history, lists and theme round-trip", () => {
  const map = new Map();
  const storage = { getItem: (k) => map.get(k), setItem: (k, v) => map.set(k, v) };
  const original = {
    liked: ids,
    recent: ids,
    light: true,
    playlists: [{ id: "list-1", name: "밤", trackIds: ids }],
  };
  storeLibrary(original, storage);
  map.set("dmusic:liked", JSON.stringify([...ids, ids[1], "unlicensed"]));
  assert.deepEqual(loadLibrary(storage), original);
});
test("Legacy and encoded links resolve, malformed links fail safely", () => {
  assert.equal(parseRoute("#collection").view, "albums");
  assert.equal(parseRoute("#discover").view, "discover");
  assert.deepEqual(parseRoute(musicHref("playlist", "테스트/1")), { view: "playlist", id: "테스트/1" });
  assert.equal(parseRoute("#/playlist/%ZZ").view, "home");
});
test("Service switches reject credentials, query strings and non-HTTPS addresses", () => {
  assert.equal(serviceURL("https://example.org/app"), "https://example.org/app");
  for (const value of [
    "javascript:alert(1)",
    "https://user@host",
    "http://test",
    "https://host/?auth=abc",
    "https://host/#id",
    undefined,
  ]) {
    assert.equal(serviceURL(value), null);
  }
});

// The browser test covers decoding. These deterministic doubles exercise event races.
class FakeAudio {
  static instances = [];
  currentTime = 0;
  readyState = 4;
  paused = true;
  ended = false;
  src = "";
  constructor() {
    FakeAudio.instances.push(this);
  }
  getAttribute() {
    return this.src;
  }
  removeAttribute() {
    this.src = "";
  }
  load() {}
  play() {
    this.paused = false;
    this.ended = false;
    this.onplaying();
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.onpause();
  }
  finish() {
    this.paused = true;
    this.ended = true;
    this.onended();
  }
}
function setup(t, provider = studio, Audio = FakeAudio) {
  FakeAudio.instances = [];
  const data = new Map();
  const storage = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
  for (const [key, value] of Object.entries({ Audio, localStorage: storage, window: new EventTarget() })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const recent = [];
  const engine = new AudioEngine(
    (id) => recent.push(id),
    () => assert.fail("storage failed"),
    provider,
  );
  return { engine, recent, data };
}
test("Hydration restores position, volume and queue without creating audio or autoplay", (t) => {
  const { engine, data } = setup(t);
  data.set("dmusic:player:v2", JSON.stringify({ ...first, time: 71.9, volume: 0.2 }));
  const clean = engine.mount();
  assert.equal(FakeAudio.instances.length, 0);
  assert.equal(engine.read().status, "paused");
  engine.toggle();
  const [audio] = FakeAudio.instances;
  assert.equal(audio.currentTime, 71.9);
  assert.equal(audio.volume, 0.2);
  engine.mute();
  assert.equal(audio.muted, true);
  engine.pause();
  assert.equal(engine.read().status, "paused");
  clean();
  assert.equal(JSON.parse(data.get("dmusic:player:v2")).muted, true);
});
test("One audio element follows a mix, removes queued items and stops after the last song", (t) => {
  const { engine, recent } = setup(t);
  const clean = engine.mount();
  engine.start(ids[0], ids);
  engine.remove(ids[0]);
  engine.remove(ids[1]);
  const [audio] = FakeAudio.instances;
  audio.finish();
  assert.equal(engine.read().id, ids[2]);
  assert.equal(engine.read().status, "playing");
  audio.finish();
  assert.equal(engine.read().status, "paused");
  assert.equal(engine.read().time, 108);
  assert.deepEqual(recent, ["afterglow", "tidal"]);
  assert.equal(FakeAudio.instances.length, 1);
  engine.toggle();
  assert.equal(audio.currentTime, 0);
  clean();
});
test("Seek before first play, clamp extremes and restart after three seconds", (t) => {
  const { engine } = setup(t);
  engine.seek(20);
  engine.toggle();
  const [audio] = FakeAudio.instances;
  assert.equal(audio.currentTime, 20);
  engine.previous();
  assert.equal(engine.read().time, 0);
  engine.seek(-50);
  assert.equal(audio.currentTime, 0);
  engine.seek(200);
  assert.equal(audio.currentTime, 102);
});
test("One-track repeat restarts the track on actual end", (t) => {
  const { engine } = setup(t);
  engine.start(ids[0], ids);
  engine.repeat();
  engine.repeat();
  const [audio] = FakeAudio.instances;
  audio.currentTime = 102;
  audio.finish();
  assert.equal(engine.read().id, ids[0]);
  assert.equal(audio.currentTime, 0);
});
test("Denied playback never creates media or adds history", (t) => {
  const { engine, recent } = setup(t, { tracks: DEMO_TRACKS, resolve: () => null });
  engine.toggle();
  assert.equal(engine.read().status, "error");
  assert.equal(recent.length, 0);
  assert.equal(FakeAudio.instances.length, 0);
});
test("A stale rejected play cannot overwrite a later successful switch", async (t) => {
  let reject;
  class Delayed extends FakeAudio {
    play() {
      if (this.src.includes("afterglow"))
        return new Promise((_, fail) => {
          reject = fail;
        });
      return super.play();
    }
  }
  const { engine } = setup(t, studio, Delayed);
  engine.toggle();
  engine.next();
  reject(new Error("stale"));
  await Promise.resolve();
  assert.equal(engine.read().id, "nightdrive");
  assert.equal(engine.read().status, "playing");
});
test("Autoplay rejection surfaces a retryable error and no recent listen", async (t) => {
  class Blocked extends FakeAudio {
    play() {
      return Promise.reject(Object.assign(new Error("not allowed"), { name: "NotAllowedError" }));
    }
  }
  const { engine, recent } = setup(t, studio, Blocked);
  engine.toggle();
  await Promise.resolve();
  await Promise.resolve();
  assert.match(engine.read().error, /자동 재생/);
  assert.deepEqual(recent, []);
});

test("Guest and account libraries remain separate without migrating legacy data", () => {
  const map = new Map();
  const storage = { getItem: (k) => map.get(k), setItem: (k, v) => map.set(k, v) };
  const guest = { liked: ids, recent: ids, light: true, playlists: [] };
  const accountA = { liked: [ids[1]], recent: [ids[1]], light: false, playlists: [{ id: "a", name: "Private", trackIds: [ids[1]] }] };
  const empty = { liked: [], recent: [], playlists: [], light: false };
  storeLibrary(guest, storage);
  assert.deepEqual(loadLibrary(storage, "a"), empty);
  storeLibrary(accountA, storage, "a");
  assert.deepEqual(loadLibrary(storage, "a"), accountA);
  assert.deepEqual(loadLibrary(storage, "b"), empty);
  assert.deepEqual(loadLibrary(storage), guest);
  assert.notEqual(scopedStorageKey("liked", "guest"), scopedStorageKey("liked"));
  assert.notEqual(scopedStorageKey("liked", "a:b"), scopedStorageKey("liked", "a%3Ab"));
});
test("Account playback restores only its own queue and position", (t) => {
  const { data } = setup(t);
  data.set("dmusic:player:v2", JSON.stringify({ ...first, time: 30 }));
  data.set(scopedStorageKey("player:v2", "a"), JSON.stringify({ ...first, time: 18 }));
  const a = new AudioEngine(() => {}, () => assert.fail("storage failed"), studio, "a");
  const closeA = a.mount();
  assert.equal(a.read().time, 18);
  a.seek(23);
  closeA();
  const b = new AudioEngine(() => {}, () => assert.fail("storage failed"), studio, "b");
  const closeB = b.mount();
  assert.equal(b.read().time, 0);
  assert.equal(b.read().status, "paused");
  b.seek(7);
  closeB();
  assert.equal(JSON.parse(data.get("dmusic:player:v2")).time, 30);
  assert.equal(JSON.parse(data.get(scopedStorageKey("player:v2", "a"))).time, 23);
  assert.equal(JSON.parse(data.get(scopedStorageKey("player:v2", "b"))).time, 7);
});
