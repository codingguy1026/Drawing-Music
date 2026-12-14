import assert from "node:assert/strict";
import { test } from "node:test";
import { AudioEngine } from "../lib/audioEngine.ts";
import { DmeProvider } from "../lib/dmeProvider.ts";
import { matchingTracks, studio } from "../lib/musicProvider.ts";

const origin = "http://127.0.0.1:8051";

function item(id = "a".repeat(32)) {
  return {
    id,
    title: "궤도",
    artist: "Test artist",
    album: "Blue",
    genre: "Ambient",
    mood: null,
    provider: "Test",
    audio: { duration: 34.5 },
    waveform: `/api/v1/media/${id}/waveform`,
    cover: `/api/v1/media/${id}/cover`,
    rights: { license: "test only", stream: true, territory: "WORLD", expires_at: null },
  };
}
function provide(t, items) {
  return t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.origin, origin);
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    return Response.json({ items, total: items.length, offset: 0 });
  });
}

test("DME maps the catalog, search URL, full metadata and quality without impersonating Studio", async (t) => {
  const mock = provide(t, [item()]);
  const dme = await DmeProvider.load(origin, { search: "궤도 & ?" });
  const url = mock.mock.calls[0].arguments[0];
  assert.equal(url.pathname, "/api/v1/catalog/search");
  assert.equal(url.searchParams.get("q"), "궤도 & ?");
  const [track] = matchingTracks(dme.tracks, "궤도 BLUE", "Ambient");
  assert.equal(track.id, `dme:${item().id}`);
  assert.equal(track.duration, 34.5);
  assert.equal(track.bpm, undefined);
  assert.equal(track.coverUrl, origin + item().cover);
  assert.equal(dme.resolve(track.id).peaks, origin + item().waveform);
  assert.equal(dme.resolve(track.id).url, `${origin}/api/v1/media/${item().id}/stream/standard`);
  assert.equal(dme.resolve(track.id).allowed.download, false);
  assert.equal(dme.resolve(track.id).allowed.group, false);
  dme.setQuality("high");
  assert.equal(dme.resolve(track.id).url, `${origin}/api/v1/media/${item().id}/stream/high`);
  assert.equal(dme.resolve("afterglow"), null);
  assert.equal(studio.resolve(track.id), null);
  assert.equal(studio.resolve("afterglow").url, "/demo/afterglow.wav");
});

test("Untrusted paths, missing rights, expiry, blocked streams and regional restrictions fail closed", async (t) => {
  const mock = provide(t, [
    item("../path"),
    { ...item(), cover: "https://example.org/pixel" },
    { ...item(), waveform: "//bad.test/path" },
    { ...item(), rights: null },
    ...[
      { stream: false },
      { stream: 1 },
      { expires_at: "invalid" },
      { expires_at: "2001-01-01T00:00:00Z" },
      { territory: "KR" },
    ].map((overrides) => ({ ...item(), rights: { ...item().rights, ...overrides } })),
  ]);
  for (const bad of [
    "http://example.org",
    "https://acct@example.org",
    "https://example.org/dir",
    "data:,abc",
    "https://example.org/?token=secret",
  ])
    await assert.rejects(DmeProvider.load(bad));
  assert.equal(mock.mock.callCount(), 0);
  const dme = await DmeProvider.load(origin);
  assert.deepEqual(dme.tracks, []);
  assert.equal(dme.resolve("constructor"), null);
  assert.equal(dme.resolve(`dme:${item().id}`), null);
});

test("Catalog pagination stops and transient failure does not alter Studio", async (t) => {
  const pages = [[item()], [item("b".repeat(32))]];
  const mock = t.mock.method(globalThis, "fetch", async (url) => {
    const offset = Number(url.searchParams.get("offset"));
    return Response.json({ offset, total: 2, items: pages[offset] });
  });
  const dme = await DmeProvider.load(origin);
  assert.equal(dme.tracks.length, 2);
  mock.mock.mockImplementation(async () => Response.json({ offset: 0, total: 1, items: [] }));
  await assert.rejects(DmeProvider.load(origin));
  mock.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  await assert.rejects(DmeProvider.load(origin));
  assert.equal(studio.tracks.length, 6);
});

test("The original engine can switch from Studio to DME, seek, change quality and return on one element", async (t) => {
  provide(t, [item()]);
  const dme = await DmeProvider.load(origin);
  const elements = [];
  class TestAudio {
    paused = true;
    readyState = 4;
    currentTime = 0;
    constructor() {
      elements.push(this);
    }
    getAttribute() {
      return this.src;
    }
    async play() {
      this.paused = false;
      this.onplaying();
    }
    pause() {
      this.paused = true;
      this.onpause();
    }
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, "Audio");
  Object.defineProperty(globalThis, "Audio", { value: TestAudio, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "Audio", original);
    else Reflect.deleteProperty(globalThis, "Audio");
  });
  const engine = new AudioEngine(
    () => {},
    () => assert.fail("storage"),
  );
  engine.start("afterglow");
  const audio = elements[0];
  engine.attach(dme);
  assert.equal(audio.src, "/demo/afterglow.wav");
  assert.throws(() => engine.attach(dme));
  const id = dme.tracks[0].id;
  engine.start(id);
  assert.equal(audio.src, dme.resolve(id).url);
  assert.equal(audio.crossOrigin, "anonymous");
  engine.seek(18.5);
  dme.setQuality("high");
  engine.play();
  assert.equal(audio.currentTime, 18.5);
  assert.equal(audio.src, dme.resolve(id).url);
  assert.equal(engine.read().status, "playing");
  engine.syncRoom({ trackId: id, position: 0, playing: false });
  assert.equal(engine.read().time, 18.5);
  engine.start("afterglow");
  assert.equal(audio.crossOrigin, null);
  assert.equal(audio.src, "/demo/afterglow.wav");
  assert.equal(elements.length, 1);
});
