// Read-only smoke test against a local DME server containing reviewed demo audio.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { DmeProvider } from "../lib/dmeProvider.ts";

function decode(program, args, options) {
  try {
    return execFileSync(program, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
  } catch {
    throw new Error("DME HTTP decode failed");
  }
}
const port = Number(process.argv[2] || 8051);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Expected a loopback port");
const origin = `http://127.0.0.1:${port}`;
const provider = await DmeProvider.load(origin);
assert.ok(provider.tracks.length > 0, "Register the Studio recordings first.");
for (const track of provider.tracks) {
  const path = `${origin}/api/v1/media/${track.id.slice(4)}`;
  const waveform = await fetch(provider.resolve(track.id).peaks);
  assert.equal((await waveform.json()).length, 160);
  if (track.coverUrl) {
    const cover = await fetch(track.coverUrl);
    assert.ok(cover.ok && cover.headers.get("content-type") === "image/webp");
    await cover.body.cancel();
  }
  for (const profile of ["standard", "high"]) {
    provider.setQuality(profile);
    const source = await provider.resolve(track.id).authorize();
    const playback = await (await fetch(`${path}/playback?profile=${profile}`)).json();
    assert.equal(new URL(source.url).pathname, new URL(playback.url, origin).pathname);
    assert.ok(new URL(source.url).searchParams.has("ticket"));
    assert.equal(source.variant.bitrate, playback.variant.bitrate);
    const response = await fetch(source.url, {
      headers: { Range: "bytes=0-31", Origin: "http://localhost:3000" },
    });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:3000");
    assert.equal((await response.arrayBuffer()).byteLength, 32);
    const pcm = decode(
      "ffmpeg",
      [
        "-nostdin",
        "-v",
        "error",
        "-xerror",
        "-protocol_whitelist",
        "http,tcp",
        "-ss",
        String(track.duration / 2),
        "-i",
        source.url,
        "-t",
        "0.5",
        "-ar",
        "16000",
        "-ac",
        "1",
        "-f",
        "s16le",
        "pipe:1",
      ],
      { timeout: 15000 },
    );
    assert.equal(pcm.length, 16000);
    assert.ok(pcm.some((value) => value !== 0));
    console.log(`${track.title} / ${profile} / decoded at ${track.duration / 2}s`);
  }
}
