import { useEffect, useState, type CSSProperties } from "react";
import {
  ChevronDown,
  Maximize2,
  ListMusic,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Volume1,
  Shuffle,
  Repeat,
  Repeat1,
  AudioLines,
  X,
  PlusCircle,
  RotateCcw,
} from "lucide-react";
import { displayTime } from "../lib/demoTracks";
import { getDemoLyrics, currentLyricIndex } from "../lib/demoLyrics";
import { studio, type PlayableTrack } from "../lib/musicProvider";
import { musicHref } from "../lib/musicNavigation";
import AlbumArt from "./AlbumArt";
import { useMusic, usePlayback, type Panel } from "./MusicState";
import { IconButton, Favorite, PlayGlyph, Empty } from "./Primitives";

function Slider({
  label,
  value,
  max,
  onChange,
  step = 0.1,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (n: number) => void;
  step?: number;
}) {
  return (
    <input
      className="slider"
      type="range"
      min={0}
      max={max}
      step={step}
      value={value}
      aria-label={label}
      aria-valuetext={
        max === 1 ? `${Math.round(value * 100)}%` : `${displayTime(value)} / ${displayTime(max)}`
      }
      style={{ "--pct": `${(value / max) * 100}%` } as CSSProperties}
      onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
    />
  );
}
function Timeline() {
  const { time } = usePlayback();
  const { engine, current } = useMusic();
  return (
    <div className="timeline">
      <time>{displayTime(time)}</time>
      <Slider label="재생 위치" max={current.duration} value={time} onChange={engine.seek} />
      <time>{displayTime(current.duration)}</time>
    </div>
  );
}
function Transport() {
  const { engine, running, status } = useMusic();
  const { shuffled, repeat } = usePlayback();
  const mode = { off: "꺼짐", all: "전체 반복", one: "한 곡 반복" }[repeat];
  return (
    <div className="transport">
      <IconButton label="셔플" className="shuffle" aria-pressed={shuffled} onClick={engine.shuffle}>
        <Shuffle />
      </IconButton>
      <IconButton label="이전 곡" className="prev" onClick={engine.previous}>
        <SkipBack fill="currentColor" />
      </IconButton>
      <IconButton className="play-main" label={running ? "일시정지" : "재생"} onClick={engine.toggle}>
        <PlayGlyph on={running} loading={status === "loading"} />
      </IconButton>
      <IconButton label="다음 곡" className="next" onClick={engine.next}>
        <SkipForward fill="currentColor" />
      </IconButton>
      <IconButton
        label={`반복 · ${mode}`}
        className="repeat"
        aria-pressed={repeat !== "off"}
        onClick={engine.repeat}
      >
        {repeat === "one" ? <Repeat1 /> : <Repeat />}
      </IconButton>
    </div>
  );
}
function Volume() {
  const { volume, muted } = usePlayback();
  const { engine } = useMusic();
  const silent = volume === 0 || muted;
  return (
    <div className="volume">
      <IconButton label={silent ? "음소거 해제" : "음소거"} onClick={engine.mute}>
        {silent ? <VolumeX /> : volume < 0.5 ? <Volume1 /> : <Volume2 />}
      </IconButton>
      <Slider label="볼륨" max={1} step={0.01} value={muted ? 0 : volume} onChange={engine.setVolume} />
    </div>
  );
}
export function PlayerBar() {
  const { current, setPopup, setPanel, panel } = useMusic();
  const toggle = (p: Panel) => setPanel(p === panel ? null : p);
  return (
    <section className="player" aria-label="음악 플레이어">
      <div className="now">
        <button
          type="button"
          className="now-details"
          aria-label={`${current.title} 재생 정보`}
          onClick={() => toggle("info")}
        >
          <AlbumArt track={current} />
          <span className="byline">
            <strong>{current.title}</strong>
            <small>{current.artist}</small>
          </span>
        </button>
        {studio.resolve(current.id) && <Favorite id={current.id} />}
      </div>
      <div className="play-center">
        <Transport />
        <Timeline />
      </div>
      <div className="player-extra">
        <IconButton
          className="wave-button"
          label="곡 정보와 파형"
          aria-pressed={panel === "info"}
          onClick={() => toggle("info")}
        >
          <AudioLines />
        </IconButton>
        <IconButton label="재생 대기열" aria-pressed={panel === "queue"} onClick={() => toggle("queue")}>
          <ListMusic />
        </IconButton>
        <Volume />
        <IconButton label="전체 화면 플레이어" onClick={() => setPopup({ kind: "full" })}>
          <Maximize2 />
        </IconButton>
      </div>
    </section>
  );
}
export function PlaybackError() {
  const { engine, status } = useMusic();
  const { error } = usePlayback();
  return status === "error" ? (
    <div className="playback-error" role="alert">
      {error}
      <button type="button" onClick={() => engine.play()}>
        <RotateCcw size={16} />
        다시 시도
      </button>
      <IconButton label="오류 닫기" onClick={engine.pause}>
        <X />
      </IconButton>
    </div>
  ) : null;
}
export function PlaybackInfo() {
  const { variant } = usePlayback();
  if (!variant) return null;
  return (
    <p className="muted" data-dme-quality={variant.profile}>
      AAC · {variant.profile === "high" ? "High" : "Standard"} · 실측 {Math.round(variant.bitrate / 1000)}{" "}
      kbps (목표 {Math.round(variant.target_bitrate / 1000)} kbps) · {variant.sample_rate / 1000} kHz
    </p>
  );
}
export function Waveform() {
  const { current, engine } = useMusic();
  const { time } = usePlayback();
  const [result, setResult] = useState<{ id: string; values: number[] }>();
  const url = engine.source(current.id)?.peaks;
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const load = engine.source(current.id)?.loadPeaks;
    const request = load
      ? load(controller.signal)
      : fetch(url, { signal: controller.signal, credentials: "omit", redirect: "error" }).then((r) =>
          r.json(),
        );
    request
      .then((data) => {
        if (!Array.isArray(data) || !data.every((v) => typeof v === "number" && v >= 0 && v <= 100))
          throw Error();
        if (!controller.signal.aborted) setResult({ id: current.id, values: data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ id: current.id, values: [] });
      });
    return () => controller.abort();
  }, [url, current.id, engine]);
  if (!url) return <p className="muted">이 곡을 더 이상 재생할 수 없어요.</p>;
  if (result?.id !== current.id) return <output className="muted">파형을 불러오는 중…</output>;
  if (!result.values.length) return <p className="muted">이 곡의 파형을 불러올 수 없어요.</p>;
  const values = result.values.map((value, index) => ({ x: index * 3, value }));
  return (
    <div className="waveform">
      <svg aria-hidden="true" viewBox="0 0 480 100" preserveAspectRatio="none">
        {values.map(({ x, value }, i) => (
          <rect
            key={x}
            x={x}
            width="2.1"
            rx="1"
            height={value}
            y={(100 - value) / 2}
            fill={i / values.length < time / current.duration ? "var(--accent)" : "currentColor"}
          />
        ))}
      </svg>
      <Slider label="파형에서 재생 위치 변경" max={current.duration} value={time} onChange={engine.seek} />
    </div>
  );
}
function Queue() {
  const { engine, current } = useMusic();
  const { order } = usePlayback();
  const position = order.indexOf(current.id);
  return (
    <div className="queue">
      {order
        .map(engine.track)
        .filter((t): t is PlayableTrack => !!t)
        .map((t, i) => (
          <div key={t.id} className={`queue-item${t.id === current.id ? " active" : ""}`}>
            {i === 0 && position > 0 && <h3>이전 곡</h3>}
            {i === position && <h3>현재 곡</h3>}
            {i === position + 1 && <h3>다음 곡</h3>}
            <button
              type="button"
              onClick={() => (t.id === current.id ? engine.toggle() : engine.choose(t.id))}
            >
              <AlbumArt track={t} />
              <span className="byline">
                <strong>{t.title}</strong>
                <small>{t.artist}</small>
              </span>
              <time>{displayTime(t.duration)}</time>
            </button>
            {t.id !== current.id ? (
              <IconButton label={`${t.title} 대기열에서 삭제`} onClick={() => engine.remove(t.id)}>
                <X size={16} />
              </IconButton>
            ) : (
              <AudioLines size={18} />
            )}
          </div>
        ))}
      {position === order.length - 1 && <p className="muted">대기열의 마지막 곡이에요.</p>}
    </div>
  );
}
function Lyrics() {
  const { current, engine } = useMusic();
  const { time } = usePlayback();
  const lines = getDemoLyrics(current.id);
  const index = currentLyricIndex(lines, time);
  return lines.length ? (
    <div className="lyrics">
      <p>보컬 없는 연주곡에 맞춰 쓴 창작 자막이에요.</p>
      {lines.map((cue, i) => (
        <button
          type="button"
          key={cue.start}
          className={index === i ? "active" : ""}
          onClick={() => engine.seek(cue.start)}
        >
          <time>{displayTime(cue.start)}</time>
          {cue.text}
        </button>
      ))}
    </div>
  ) : (
    <Empty>이 곡에는 자막이 없어요.</Empty>
  );
}
export function NowPlayingPanel() {
  const { panel, setPanel, current, setPopup, engine } = useMusic();
  return (
    <aside className="panel" aria-label="재생 상세">
      <div className="section-head">
        <h2>현재 재생</h2>
        <IconButton label="재생 상세 닫기" onClick={() => setPanel(null)}>
          <X />
        </IconButton>
      </div>
      <div className="chips">
        {(["queue", "info", "lyrics"] as const).map((tab) => (
          <button type="button" key={tab} aria-pressed={panel === tab} onClick={() => setPanel(tab)}>
            {{ queue: "대기열", info: "곡 정보", lyrics: "자막" }[tab]}
          </button>
        ))}
      </div>
      {panel === "queue" ? (
        <Queue />
      ) : (
        <>
          <AlbumArt className="big-cover" track={current} />
          <div className="section-head">
            <h2>{current.title}</h2>
            {studio.resolve(current.id) && <Favorite id={current.id} />}
          </div>
          <p className="muted">{[current.artist, current.album].filter(Boolean).join(" · ")}</p>
          {panel === "lyrics" ? (
            <Lyrics />
          ) : (
            <>
              <Waveform />
              <Timeline />
              <p>
                {[current.genre, current.bpm && `${current.bpm} BPM`, displayTime(current.duration)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <PlaybackInfo />
              <p className="muted">{engine.source(current.id)?.license}</p>
              {studio.resolve(current.id) && (
                <>
                  <a
                    href={musicHref("track", current.id)}
                    onClick={() => setPanel(null)}
                    className="secondary"
                  >
                    곡 상세 정보
                  </a>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setPopup({ kind: "add", id: current.id })}
                  >
                    <PlusCircle size={17} />
                    플레이리스트에 추가
                  </button>
                </>
              )}
            </>
          )}
        </>
      )}
    </aside>
  );
}
export function FullPlayer() {
  const { current, setPopup, running, engine, status } = useMusic();
  const [tab, setTab] = useState<Panel>("info");
  const error = usePlayback().error;
  return (
    <div className="full-player">
      <div className="full-stage">
        <AlbumArt track={current} />
        <div className="section-head">
          <div>
            <h2>{current.title}</h2>
            <p className="muted">{[current.artist, current.album].filter(Boolean).join(" · ")}</p>
          </div>
          {studio.resolve(current.id) && <Favorite id={current.id} />}
        </div>
        <Timeline />
        <Transport />
        {status === "error" && <p role="alert">{error}</p>}
        <div className="full-bottom">
          <Volume />
          <IconButton label="플레이어 축소" onClick={() => setPopup(null)}>
            <ChevronDown />
          </IconButton>
        </div>
      </div>
      <div className="full-side">
        <div className="chips">
          {(["info", "queue", "lyrics"] as const).map((t) => (
            <button type="button" key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {{ info: "파형", queue: "대기열", lyrics: "자막" }[t]}
            </button>
          ))}
        </div>
        {tab === "queue" ? (
          <Queue />
        ) : tab === "lyrics" ? (
          <Lyrics />
        ) : (
          <>
            <Waveform />
            <p>
              {[current.genre, current.bpm && `${current.bpm} BPM`, displayTime(current.duration)]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <PlaybackInfo />
            <p className="muted">{engine.source(current.id)?.license}</p>
            <button type="button" className="secondary" onClick={() => engine.seek(0)}>
              <RotateCcw size={16} />
              {running ? "처음부터 재생" : "처음으로"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
export function WaveView() {
  const { current } = useMusic();
  return (
    <section className="wave-view">
      <h1>사운드 웨이브</h1>
      <p className="muted">음원에서 측정한 구간별 최대 진폭이에요. 파형을 눌러 원하는 위치로 이동하세요.</p>
      <AlbumArt track={current} />
      <h2>{current.title}</h2>
      <p>{current.artist}</p>
      <Waveform />
      <Timeline />
      <Transport />
    </section>
  );
}
