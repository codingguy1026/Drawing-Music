import { test } from "node:test";
import assert from "node:assert/strict";
import { AudioEngine } from "../lib/audioEngine.ts";
import { DmeProvider } from "../lib/dmeProvider.ts";

const origin = "http://127.0.0.1:8051";
const mid = "e".repeat(32);
const id = `dme:${mid}`;
const root = `/api/v1/media/${mid}`;
const rights = { stream: true, territory: "WORLD", license: "test", expires_at: null };
const media = {
  id: mid,
  title: "Signal",
  artist: "Test",
  provider: "DME",
  audio: { duration: 50 },
  cover: null,
  waveform: `${root}/waveform`,
  media_type: "audio",
  processing_status: "COMPLETED",
  rights,
};
const settle = () => new Promise((resolve) => setImmediate(resolve));

async function setup(t, mode = "ok") {
  let calls = 0;
  let pending;
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url.origin, origin);
    assert.equal(init.headers.Authorization, "Bearer local-session");
    assert.equal(init.headers["X-DME-Service"], "music");
    if (url.pathname.endsWith("/media")) return Response.json({ items: [media], total: 1, offset: 0 });
    assert.equal(url.pathname, `${root}/playback`);
    const profile = url.searchParams.get("profile");
    calls++;
    requests.push({ profile, signal: init.signal });
    if (mode === "denied") return new Response(null, { status: 403 });
    if (mode === "recover" && calls === 1) throw new TypeError("offline");
    if (mode === "late" && calls === 1)
      await new Promise((resolve) => {
        pending = resolve;
      });
    return Response.json({
      rights,
      url: `${root}/stream/${profile}?ticket=grant${calls}.${"f".repeat(64)}`,
      expires_at: new Date(Date.now() + 60000).toISOString(),
      variant: {
        profile,
        bitrate: 133200,
        target_bitrate: profile === "high" ? 256000 : 128000,
        sample_rate: 44100,
        channels: 1,
        duration: 50,
        codec: "aac",
        mime: "audio/mp4",
        size: 800000,
        sha256: "f".repeat(64),
      },
    });
  });
  const dme = await DmeProvider.load(origin, { token: async () => "local-session" });
  const audio = [];
  const original = Object.getOwnPropertyDescriptor(globalThis, "Audio");
  class MockAudio {
    paused = true;
    readyState = 4;
    currentTime = 0;
    constructor() {
      audio.push(this);
    }
    getAttribute() {
      return this.src;
    }
    play() {
      this.paused = false;
      this.onplaying();
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
      this.onpause();
    }
  }
  Object.defineProperty(globalThis, "Audio", { value: MockAudio, configurable: true });
  t.after(() =>
    original
      ? Object.defineProperty(globalThis, "Audio", original)
      : Reflect.deleteProperty(globalThis, "Audio"),
  );
  const engine = new AudioEngine(
    () => {},
    () => assert.fail("unexpected persistence"),
  );
  engine.attach(dme);
  engine.start(id);
  await settle();
  return { engine, dme, audio, requests, release: () => pending() };
}

test("v2 reauthorizes on quality switch, resume and one media error using one element", async (t) => {
  const { engine, dme, audio, requests } = await setup(t);
  assert.equal(dme.resolve(id).url, undefined);
  assert.equal(engine.read().status, "playing");
  engine.seek(18.5);
  dme.setQuality("high");
  engine.play();
  await settle();
  assert.equal(audio[0].currentTime, 18.5);
  assert.equal(engine.read().variant.bitrate, 133200);
  assert.equal(engine.read().variant.target_bitrate, 256000);
  const url = audio[0].src;
  engine.pause();
  engine.play();
  await settle();
  assert.notEqual(audio[0].src, url);
  audio[0].error = { code: 2 };
  audio[0].onerror();
  await settle();
  assert.equal(audio.length, 1);
  assert.deepEqual(
    requests.map((x) => x.profile),
    ["standard", "high", "high", "high"],
  );
  assert.equal(engine.read().time, 18.5);
  assert.ok(!JSON.stringify(engine.read()).includes("ticket="));
  engine.start("afterglow");
  await settle();
  assert.equal(audio[0].src, "/demo/afterglow.wav");
  assert.equal(engine.read().variant, undefined);
});

test("a denied signed grant never falls back to an unsigned stream", async (t) => {
  const { engine, audio, requests } = await setup(t, "denied");
  assert.equal(engine.read().status, "error");
  assert.match(engine.read().error, /권한/);
  assert.equal(audio[0].src, undefined);
  assert.equal(requests.length, 1);
});
test("an interrupted authorization retries once", async (t) => {
  const { engine, requests } = await setup(t, "recover");
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.equal(engine.read().status, "playing");
  assert.equal(requests.length, 2);
});
test("a late grant cannot take over the Studio queue", async (t) => {
  const { engine, audio, requests, release } = await setup(t, "late");
  engine.start("afterglow");
  release();
  await settle();
  assert.ok(requests[0].signal.aborted);
  assert.equal(engine.read().id, "afterglow");
  assert.equal(audio[0].src, "/demo/afterglow.wav");
});
test("a pause during authorization keeps the selected position", async (t) => {
  const { engine, audio, release } = await setup(t, "late");
  engine.seek(17);
  engine.pause();
  release();
  await settle();
  assert.equal(engine.read().time, 17);
  assert.equal(engine.read().status, "paused");
  assert.equal(audio[0].src, undefined);
});
