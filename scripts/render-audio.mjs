// Render our own demo scores once per build. No samples, external binaries or network.
import { mkdirSync, writeFileSync } from "node:fs";
import { DEMO_TRACKS } from "../lib/demoTracks.ts";

const rate = 22050;
const tau = 2 * Math.PI;
const output = new URL("../public/demo/", import.meta.url);
mkdirSync(output, { recursive: true });

function wave(signal) {
  const bytes = Buffer.alloc(44 + signal.length * 2);
  bytes.write("RIFF");
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  let peak = 0;
  for (const sample of signal) peak = Math.max(peak, Math.abs(sample));
  if (!peak || !Number.isFinite(peak)) throw Error("Invalid demo render");
  const peaks = Array(160).fill(0);
  for (let i = 0; i < signal.length; i++) {
    const sample = Math.round((signal[i] * 25600) / peak);
    const bin = Math.floor((i * peaks.length) / signal.length);
    peaks[bin] = Math.max(peaks[bin], Math.abs(sample));
    bytes.writeInt16LE(sample, i * 2 + 44);
  }
  return { bytes, peaks: peaks.map((n) => Math.round((n * 100) / 25600)) };
}

function render(track, index) {
  const out = new Float32Array(rate * track.duration);
  const beat = 60 / track.bpm;
  const { notes, genre } = track;
  const soft = genre === "Ambient" || genre === "Cinematic";
  const lofi = genre === "Lo-fi";
  let seed = 1823 * (index + 1);
  const random = () => {
    seed = Math.imul(seed, 16807) >>> 0;
    return seed / 2147483648 - 1;
  };
  function voice(start, length, amp, synth) {
    const offset = Math.round(start * rate);
    const samples = Math.min(Math.floor(rate * length), out.length - offset);
    for (let i = 0; i < samples; i++) {
      const time = i / rate;
      out[offset + i] += amp * synth(time) * Math.min(1, (length - time) * 25);
    }
  }
  // Four related chords, with a low pedal, overlapping pads and a bell-like lead.
  for (let n = 0; n * beat < track.duration; n++) {
    const t = n * beat;
    const part = Math.floor(n / 16) % 4;
    const root = notes[[0, 2, 1, 7][Math.floor(n / 8) % 4]] / 2;
    if (n % 4 === 0) {
      for (const ratio of [0.5, 1, 1.5, 2.003]) {
        const w = tau * root * ratio;
        voice(t, 6 * beat, 0.105, (s) => Math.sin(w * s) * Math.sin((Math.PI * s) / (6 * beat)));
      }
    }
    const hz = notes[(n + (part === 2 ? 4 : 0)) % notes.length];
    if (!(part === 3 && n % 4 > 1)) {
      const length = soft ? 2.5 : 1.25;
      const w = tau * hz;
      voice(
        t + (lofi && n % 2 ? 0.045 : 0),
        length,
        n % 4 ? 0.23 : 0.29,
        (s) =>
          Math.min(1, s * 70) *
          Math.exp((-5 * s) / length) *
          (Math.sin(w * s + 0.15 * Math.sin(2 * w * s)) + 0.19 * Math.sin(2.004 * w * s)),
      );
      if (part === 2 || (!soft && n % 2)) {
        voice(t + beat / 2, beat, 0.08, (s) => Math.min(1, s * 120) * Math.exp(-7 * s) * Math.sin(2 * w * s));
      }
    }
    if (!soft && part !== 3) {
      if (n % 2 === 0 || !lofi) {
        voice(
          t,
          0.36,
          0.32,
          (s) => Math.sin(tau * (48 * s + 1.7 * (1 - Math.exp(-48 * s)))) * Math.exp(-11 * s),
        );
      }
      voice(t + beat / 2, 0.12, 0.042, (s) => random() * Math.exp(-46 * s));
      if (n % 4 === 2) voice(t, 0.22, 0.09, (s) => random() * Math.exp(-24 * s));
      voice(
        t,
        beat * 0.85,
        0.135,
        (s) => Math.min(1, 60 * s) * Math.sin(tau * root * 0.5 * s) * Math.exp(-2 * s),
      );
    }
  }
  const delay = Math.round(rate * beat * 0.75);
  for (let i = 0; i < out.length; i++) {
    if (i >= delay) out[i] += out[i - delay] * (soft ? 0.34 : 0.18);
    out[i] *= Math.min(1, i / (0.05 * rate), (out.length - i) / (rate * 3));
  }
  return wave(out);
}

DEMO_TRACKS.forEach((track, i) => {
  const { bytes, peaks } = render(track, i);
  writeFileSync(new URL(`${track.id}.wav`, output), bytes);
  writeFileSync(new URL(`${track.id}.json`, output), JSON.stringify(peaks));
});
console.log(`Rendered ${DEMO_TRACKS.length} original demo recordings and peak envelopes.`);
