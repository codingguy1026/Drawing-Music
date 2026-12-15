import { AudioLines, ListPlus } from "lucide-react";
import { displayTime } from "../lib/demoTracks";
import { matchingTracks } from "../lib/musicProvider";
import { PlaybackInfo } from "./NowPlayingPanel";
import AlbumArt from "./AlbumArt";
import { useMusic } from "./MusicState";
import { IconButton, PlayGlyph } from "./Primitives";

export function DmeCatalog({ genre, mood }: { genre: string; mood: string }) {
  const { dme, dmeError, quality, selectQuality, engine, current, running, term } = useMusic();
  if (!process.env.NEXT_PUBLIC_DME_ORIGIN) return null;
  if (dmeError)
    return <output className="muted">DME에 연결할 수 없어요. Studio 데모는 계속 들을 수 있어요.</output>;
  if (!dme) return <output className="muted">DME 카탈로그를 불러오는 중…</output>;
  const results = matchingTracks(dme.tracks, term, genre, mood).filter((track) => dme.resolve(track.id));
  return (
    <section className="block" aria-label="DME 음원">
      <div className="section-head">
        <h2>
          Drawing Media Engine <small>{results.length}곡</small>
        </h2>
      </div>
      <div className="chips">
        <span>AAC 음질</span>
        {(["standard", "high"] as const).map((q) => (
          <button key={q} type="button" aria-pressed={q === quality} onClick={() => selectQuality(q)}>
            {q === "standard" ? "Standard" : "High"}
          </button>
        ))}
      </div>
      {current.id.startsWith("dme:") && <PlaybackInfo />}
      {!results.length && <p className="muted">현재 조건에서 재생할 수 있는 DME 음원이 없어요.</p>}
      <div className="songs">
        {results.map((track, index) => {
          const selected = current.id === track.id;
          const on = selected && running;
          return (
            <article key={track.id} className={on ? "song active" : "song"}>
              <button
                type="button"
                className="song-select"
                aria-label={track.title + (on ? " 일시정지" : " 재생")}
                onClick={() =>
                  selected
                    ? engine.toggle()
                    : engine.start(
                        track.id,
                        results.map((t) => t.id),
                      )
                }
              >
                <span className="number">{on ? <AudioLines size={18} /> : index + 1}</span>
                <span className="song-art">
                  <AlbumArt track={track} />
                  <PlayGlyph on={on} />
                </span>
                <span className="byline">
                  <strong>{track.title}</strong>
                  <small>{track.artist}</small>
                </span>
              </button>
              <span className="song-album">{track.album}</span>
              <span className="song-genre">{track.genre}</span>
              <span aria-hidden="true" />
              <time>{displayTime(track.duration)}</time>
              <IconButton
                label={`${track.title} 다음에 재생`}
                disabled={selected}
                onClick={() => engine.playNext(track.id)}
              >
                <ListPlus />
              </IconButton>
            </article>
          );
        })}
      </div>
    </section>
  );
}
