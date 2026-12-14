import { useState, type ReactNode } from "react";
import Image from "next/image";
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Play,
  Plus,
  ListMusic,
  Heart,
  Clock3,
  Trash2,
  Pencil,
  Archive,
  AudioWaveform,
  Sun,
  Moon,
  Disc3,
  Music2,
  Check,
} from "lucide-react";
import { DEMO_TRACKS, displayTime, type DemoTrack } from "../lib/demoTracks";
import {
  albums,
  art,
  catalogIds,
  findTrack,
  mixes,
  searchTracks,
  studio,
  tracksFor,
} from "../lib/musicProvider";
import { musicHref } from "../lib/musicNavigation";
import { roomsEnabled, services } from "../lib/ecosystem";
import { Favorite, IconButton, PlayGlyph, Empty, Mark } from "./Primitives";
import { useMusic, usePlayback } from "./MusicState";
import AlbumArt, { Artwork } from "./AlbumArt";
import { WaveView } from "./NowPlayingPanel";
import VibeDiscovery from "./VibeDiscovery";
import { DmeCatalog } from "./DmeCatalog";
import ListeningRooms from "./ListeningRooms";

type Collection = (typeof mixes)[number];
const goDiscover = (
  <a className="secondary" href="#/discover">
    음악 둘러보기
  </a>
);
function Spotlight() {
  const { engine, current, running, status, setPopup } = useMusic();
  const [index, setIndex] = useState(0);
  const features = [DEMO_TRACKS[0], DEMO_TRACKS[3], DEMO_TRACKS[1], DEMO_TRACKS[4]];
  const song = features[index];
  const active = current.id === song.id;
  const on = running && active;
  return (
    <section className={`spotlight slide-${index}`} aria-label="추천 트랙">
      <Image
        key={song.id}
        src={art(index ? song.id : "horizon")}
        alt=""
        unoptimized
        fill
        priority={index === 0}
        className="landscape"
      />
      <div className="spot-copy">
        <div className="eyebrow">
          <AudioLines size={18} strokeWidth={2.5} />
          Spotlight
        </div>
        <h1>
          <a href={musicHref("track", song.id)}>{song.title}</a>
        </h1>
        <div className="meta">
          <a href="#/artist">{song.artist}</a>
          <b>·</b>
          {song.genre}
          <b>·</b>
          {displayTime(song.duration)}
          <span className="demo-tag">DEMO</span>
        </div>
        <div className="actions">
          <button
            type="button"
            className="primary"
            onClick={() => (active ? engine.toggle() : engine.start(song.id))}
          >
            <PlayGlyph on={on} loading={active && status === "loading"} />
            {on ? "일시정지" : "재생"}
          </button>
          <Favorite id={song.id} className="ring" />
          <IconButton
            label={`${song.title} 더보기`}
            className="ring"
            onClick={() => setPopup({ kind: "more", id: song.id })}
          >
            <Ellipsis />
          </IconButton>
        </div>
      </div>
      <div className="slide-controls">
        <div className="steps">
          {features.map((track, i) => (
            <button
              key={track.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-pressed={i === index}
              aria-label={`${track.title} 추천 보기`}
            />
          ))}
        </div>
        <IconButton
          label="이전 추천"
          onClick={() => setIndex((index + features.length - 1) % features.length)}
        >
          <ChevronLeft />
        </IconButton>
        <IconButton label="다음 추천" onClick={() => setIndex((index + 1) % features.length)}>
          <ChevronRight />
        </IconButton>
      </div>
    </section>
  );
}

function Shelf({
  items,
  kind,
  home = false,
}: {
  items: Collection[];
  kind: "mix" | "album";
  home?: boolean;
}) {
  const { engine } = useMusic();
  return (
    <div className={`shelf${home ? " featured" : ""}`}>
      {items.map((item) => (
        <article className="record" key={item.id}>
          <a href={musicHref(kind, item.id)}>
            <Artwork id={item.id} />
            <strong>{item.name}</strong>
            <small>{item.description}</small>
          </a>
          <IconButton
            label={`${item.name} 재생`}
            className="record-play"
            onClick={() => engine.start(item.trackIds[0], item.trackIds)}
          >
            <Play fill="currentColor" />
          </IconButton>
        </article>
      ))}
    </div>
  );
}
function MixSection() {
  const [offset, setOffset] = useState(0);
  return (
    <section className="block">
      <div className="section-head">
        <h2>
          <a href="#/mixes">추천 믹스</a>
        </h2>
        <div className="shelf-controls">
          <IconButton label="이전 믹스" onClick={() => setOffset((offset + mixes.length - 1) % mixes.length)}>
            <ChevronLeft />
          </IconButton>
          <IconButton label="다음 믹스" onClick={() => setOffset((offset + 1) % mixes.length)}>
            <ChevronRight />
          </IconButton>
        </div>
      </div>
      <Shelf items={[...mixes.slice(offset), ...mixes.slice(0, offset)]} kind="mix" home />
    </section>
  );
}
function TrackRows({ items, playlist }: { items: DemoTrack[]; playlist?: string }) {
  const { engine, current, running, setPopup } = useMusic();
  return (
    <div className="songs">
      {items.map((t, i) => {
        const on = t.id === current.id && running;
        const album = albums.find((a) => a.name === t.album);
        return (
          <article className={`song${on ? " active" : ""}`} key={t.id}>
            <button
              type="button"
              className="song-select"
              aria-label={t.title + (on ? " 일시정지" : " 재생")}
              onClick={() =>
                on
                  ? engine.pause()
                  : engine.start(
                      t.id,
                      items.map((x) => x.id),
                    )
              }
            >
              <span className="number">{on ? <AudioLines size={18} /> : String(i + 1).padStart(2, "0")}</span>
              <span className="song-art">
                <AlbumArt track={t} />
                <PlayGlyph on={on} />
              </span>
              <span className="byline">
                <strong>{t.title}</strong>
                <small>{t.artist}</small>
              </span>
            </button>
            <a className="song-album" href={musicHref("album", album?.id)}>
              {t.album}
            </a>
            <span className="song-genre">{t.genre}</span>
            <Favorite id={t.id} />
            <time>{displayTime(t.duration)}</time>
            <IconButton
              label={`${t.title} 메뉴`}
              onClick={() => setPopup({ kind: "more", id: t.id, playlist })}
            >
              <Ellipsis />
            </IconButton>
          </article>
        );
      })}
    </div>
  );
}
function Home() {
  const { library } = useMusic();
  const recent = tracksFor(library.recent);
  return (
    <>
      <Spotlight />
      <MixSection />
      <section className="block">
        <div className="section-head">
          <h2>{recent.length ? "최근 재생" : "스튜디오 트랙"}</h2>
          <a className="text-link" href={recent.length ? "#/recent" : "#/discover"}>
            모두 보기 <ChevronRight size={16} />
          </a>
        </div>
        <TrackRows items={recent.length ? recent : DEMO_TRACKS} />
      </section>
      <section className="block">
        <div className="section-head">
          <h2>앨범 컬렉션</h2>
          <a className="text-link" href="#/albums">
            모두 보기 <ChevronRight size={16} />
          </a>
        </div>
        <Shelf items={albums} kind="album" />
      </section>
    </>
  );
}
function PlayListButton({ ids }: { ids: string[] }) {
  const { engine } = useMusic();
  if (!ids.length) return null;
  return (
    <button type="button" className="primary" onClick={() => engine.start(ids[0], ids)}>
      <Play fill="currentColor" />
      전체 재생
    </button>
  );
}
function SearchView() {
  const { route, term, setTerm, dme } = useMusic();
  const [genre, setGenre] = useState("");
  const [mood, setMood] = useState("");
  const results = searchTracks(term, genre, mood);
  const filter = (field: "genre" | "mood", label: string, value: string, set: (v: string) => void) => (
    <div className="chips">
      <span>{label}</span>
      {["", ...new Set([...DEMO_TRACKS, ...(dme?.tracks ?? [])].map((t) => t[field]).filter(Boolean))].map((item) => (
        <button type="button" key={item} aria-pressed={value === item} onClick={() => set(item)}>
          {item || "전체"}
        </button>
      ))}
    </div>
  );
  return (
    <>
      <h1>{route.view === "search" ? "검색" : "둘러보기"}</h1>
      <p className="muted">Drawing Studio에서 만든 오리지널 데모 {DEMO_TRACKS.length}곡</p>
      <div className="filters">
        {filter("genre", "장르", genre, setGenre)}
        {filter("mood", "분위기", mood, setMood)}
      </div>
      <DmeCatalog genre={genre} mood={mood} />
      <div className="section-head">
        <h2>
          {dme ? "Drawing Studio · " : ""}{term.trim() ? `‘${term.trim()}’ 검색 결과` : "전체 트랙"} <small>{results.length}곡</small>
        </h2>
        <PlayListButton ids={results.map((t) => t.id)} />
      </div>
      {results.length ? (
        <TrackRows items={results} />
      ) : (
        <Empty
          action={
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setTerm("");
                setGenre("");
                setMood("");
              }}
            >
              검색 초기화
            </button>
          }
        >
          일치하는 데모곡이 없어요. 다른 제목이나 장르로 검색해 보세요.
        </Empty>
      )}
      {term.trim() && mixes.some((m) => m.name.toLowerCase().includes(term.trim().toLowerCase())) && (
        <section className="block">
          <h2>믹스</h2>
          <Shelf
            items={mixes.filter((m) => m.name.toLowerCase().includes(term.trim().toLowerCase()))}
            kind="mix"
          />
        </section>
      )}
    </>
  );
}

function Detail({ kind }: { kind: "album" | "mix" | "playlist" }) {
  const { library, route, setPopup } = useMusic();
  const playlist = kind === "playlist";
  const item = (playlist ? library.playlists : kind === "mix" ? mixes : albums).find(
    (p) => p.id === route.id,
  );
  if (!item) return <Empty action={goDiscover}>이 목록을 찾지 못했어요.</Empty>;
  const tracks = tracksFor(item.trackIds);
  const cover = playlist ? tracks[0]?.artwork : item.id;
  return (
    <>
      <div className="detail-head">
        {cover ? (
          <Artwork id={cover} />
        ) : (
          <div className="art blank-art">
            <Music2 size={42} />
          </div>
        )}
        <div>
          <div className="eyebrow">
            {{ playlist: "내 플레이리스트", mix: "Drawing Mix", album: "Album" }[kind]}
          </div>
          <h1>{item.name}</h1>
          <p className="muted">
            {playlist ? "이 브라우저에 저장됨" : "Drawing Studio · 데모"} · {tracks.length}곡 ·{" "}
            {displayTime(tracks.reduce((n, t) => n + t.duration, 0))}
          </p>
          <div className="actions">
            <PlayListButton ids={item.trackIds} />
            {playlist && (
              <>
                <IconButton label="이름 변경" onClick={() => setPopup({ kind: "edit", id: item.id })}>
                  <Pencil />
                </IconButton>
                <IconButton
                  label="플레이리스트 삭제"
                  onClick={() => setPopup({ kind: "remove", id: item.id })}
                >
                  <Trash2 />
                </IconButton>
              </>
            )}
          </div>
        </div>
      </div>
      {tracks.length ? (
        <TrackRows items={tracks} playlist={playlist ? item.id : undefined} />
      ) : (
        <Empty action={goDiscover}>곡 메뉴에서 이 플레이리스트에 음악을 추가해 보세요.</Empty>
      )}
    </>
  );
}

function LibraryView() {
  const { library, route, setPopup } = useMusic();
  const hub = route.view === "library";
  const create = (
    <button type="button" className="primary" onClick={() => setPopup({ kind: "create" })}>
      <Plus />새 플레이리스트
    </button>
  );
  return (
    <>
      <h1>{hub ? "내 보관함" : "플레이리스트"}</h1>
      <p className="muted">이 브라우저에 저장한 음악이에요.</p>
      {hub && (
        <div className="library-links">
          <a href="#/liked">
            <Heart />
            좋아요 표시한 곡 <small>{library.liked.length}곡</small>
          </a>
          <a href="#/recent">
            <Clock3 />
            최근 재생 <small>{library.recent.length}곡</small>
          </a>
        </div>
      )}
      <div className="section-head lists-head">
        <h2>
          내 플레이리스트 <small>{library.playlists.length}</small>
        </h2>
        <div className="actions">
          <IconButton label="백업 및 가져오기" onClick={() => setPopup({ kind: "backup" })}>
            <Archive />
          </IconButton>
          {create}
        </div>
      </div>
      {library.playlists.length ? (
        <div className="shelf">
          {library.playlists.map((p) => (
            <a key={p.id} href={musicHref("playlist", p.id)} className="record">
              {p.trackIds.length ? (
                <Artwork id={p.trackIds[0]} />
              ) : (
                <div className="art blank-art">
                  <ListMusic size={42} />
                </div>
              )}
              <strong>{p.name}</strong>
              <small>{p.trackIds.length}곡</small>
            </a>
          ))}
        </div>
      ) : (
        <Empty>아직 플레이리스트가 없어요. 새 플레이리스트를 만들어 보세요.</Empty>
      )}
      {hub && library.recent.length > 0 && (
        <section className="block">
          <h2>최근 재생</h2>
          <TrackRows items={tracksFor(library.recent)} />
        </section>
      )}
    </>
  );
}

export function ServiceLinks() {
  const { setPopup } = useMusic();
  return (
    <div className="link-list">
      <a href={musicHref("home")} onClick={() => setPopup(null)}>
        <Mark />
        Drawing Music <Check size={16} />
      </a>
      {services.map((service) =>
        service.url ? (
          <a key={service.name} href={service.url} target="_blank" rel="noreferrer">
            {service.name}
            <small>새 탭에서 열기</small>
          </a>
        ) : (
          <div key={service.name}>
            {service.name}
            <small>미연결</small>
          </div>
        ),
      )}
    </div>
  );
}
function Settings() {
  const { library, setLibrary, setPopup, setNotice } = useMusic();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="prose">
      <h1>설정</h1>
      <h2>화면 테마</h2>
      <div className="chips">
        {[false, true].map((light) => (
          <button
            type="button"
            key={String(light)}
            aria-pressed={library.light === light}
            onClick={() => setLibrary((old) => ({ ...old, light }))}
          >
            {light ? <Sun size={17} /> : <Moon size={17} />}
            {light ? "라이트" : "다크"}
          </button>
        ))}
      </div>
      <h2>보관함과 개인정보</h2>
      <p>
        좋아요, 플레이리스트, 최근 재생, 대기열과 재생 위치는 이 기기의 브라우저에서 Drawing ID별로 분리돼요. 게스트 데이터는 따로 유지하며 다른 Drawing 서비스로 청취 활동을 전송하지 않아요.
      </p>
      <div className="actions">
        <button type="button" className="secondary" onClick={() => setPopup({ kind: "backup" })}>
          <Archive size={16} />
          백업 및 가져오기
        </button>
        {library.recent.length > 0 && !confirm && (
          <button type="button" className="secondary" onClick={() => setConfirm(true)}>
            최근 재생 지우기
          </button>
        )}
        {confirm && (
          <>
            <button type="button" className="secondary" onClick={() => setConfirm(false)}>
              취소
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setLibrary((old) => ({ ...old, recent: [] }));
                setConfirm(false);
                setNotice("최근 재생 기록을 지웠어요.");
              }}
            >
              기록 삭제 확인
            </button>
          </>
        )}
      </div>
      <h2>키보드</h2>
      <p>
        Space로 재생하거나 멈춰요. Ctrl 또는 ⌘와 K를 함께 누르면 검색창으로 이동해요. Esc로 열린 창을 닫을 수
        있어요.
      </p>
    </div>
  );
}
function TrackDetail() {
  const { route, engine, setPopup } = useMusic();
  const track = findTrack(route.id);
  if (!track) return <Empty action={goDiscover}>찾을 수 없는 곡이에요.</Empty>;
  const related = DEMO_TRACKS.filter(
    (t) => t.id !== track.id && (t.album === track.album || t.genre === track.genre || t.mood === track.mood),
  );
  return (
    <>
      <div className="detail-head">
        <AlbumArt track={track} />
        <div>
          <div className="eyebrow">
            <AudioWaveform size={18} />
            Demo track
          </div>
          <h1>{track.title}</h1>
          <p>
            <a href="#/artist">{track.artist}</a> ·{" "}
            <a href={musicHref("album", albums.find((a) => a.name === track.album)?.id)}>{track.album}</a>
          </p>
          <p className="muted">
            {track.genre} · {track.bpm} BPM · {displayTime(track.duration)}
          </p>
          <div className="actions">
            <button type="button" className="primary" onClick={() => engine.start(track.id)}>
              <Play fill="currentColor" />
              재생
            </button>
            <Favorite id={track.id} />
            <IconButton label="곡 메뉴" onClick={() => setPopup({ kind: "more", id: track.id })}>
              <Ellipsis />
            </IconButton>
          </div>
        </div>
      </div>
      <p className="muted">
        {studio.resolve(track.id)?.license} · {studio.resolve(track.id)?.origin}
      </p>
      <section className="block">
        <h2>관련 트랙</h2>
        <TrackRows items={related} />
      </section>
    </>
  );
}
function Rooms() {
  const { current, engine } = useMusic();
  const { time, status } = usePlayback();
  const demo = findTrack(current.id);
  if (!demo) return <Empty action={goDiscover}>함께 듣기는 Drawing Studio 데모만 지원해요.</Empty>;
  return (
    <ListeningRooms
      track={demo}
      progress={time}
      playing={status === "playing"}
      onRemotePlayback={engine.syncRoom}
    />
  );
}
export default function ListeningHub(): ReactNode {
  const { route, library, engine, like, ready } = useMusic();
  const view = route.view;
  if (!ready && view !== "home") return <output>보관함을 불러오는 중…</output>;
  switch (view) {
    case "home":
      return <Home />;
    case "search":
    case "discover":
      return <SearchView key={view} />;
    case "playlist":
    case "album":
    case "mix":
      return <Detail kind={view} />;
    case "albums":
    case "mixes":
      return (
        <>
          <h1>{view === "albums" ? "앨범" : "믹스"}</h1>
          <p className="muted">Drawing Studio의 데모곡으로 구성했어요.</p>
          <Shelf items={view === "albums" ? albums : mixes} kind={view === "albums" ? "album" : "mix"} />
        </>
      );
    case "library":
    case "playlists":
      return <LibraryView />;
    case "recent":
    case "liked": {
      const ids = library[view];
      return (
        <>
          <div className="section-head">
            <h1>{view === "liked" ? "좋아요 표시한 곡" : "최근 재생"}</h1>
            <PlayListButton ids={ids} />
          </div>
          {ids.length ? (
            <TrackRows items={tracksFor(ids)} />
          ) : (
            <Empty action={goDiscover}>
              {view === "liked" ? "하트를 눌러 좋아하는 곡을 모아 보세요." : "아직 재생한 곡이 없어요."}
            </Empty>
          )}
        </>
      );
    }
    case "for-you":
      return (
        <VibeDiscovery
          tracks={DEMO_TRACKS}
          liked={library.liked}
          recent={library.recent}
          onPlay={(t) => engine.start(t.id)}
          onLike={like}
        />
      );
    case "visualizer":
      return <WaveView />;
    case "track":
      return <TrackDetail />;
    case "artist":
      return (
        <>
          <div className="eyebrow">
            <Disc3 size={18} />
            Artist
          </div>
          <h1>Drawing Studio</h1>
          <p className="muted">드뮤직 오리지널 데모 프로젝트</p>
          <PlayListButton ids={catalogIds} />
          <TrackRows items={DEMO_TRACKS} />
        </>
      );
    case "settings":
      return <Settings />;
    case "rooms":
      return roomsEnabled ? (
        <Rooms />
      ) : (
        <Empty action={goDiscover}>함께 듣기는 아직 활성화되지 않았어요.</Empty>
      );
    case "about":
      return (
        <div className="prose">
          <Mark />
          <h1>Drawing Music</h1>
          <h2>Music is more than sound.</h2>
          <p>
            Drawing Studio의 오리지널 데모곡을 듣고 나만의 음악을 모으는 공간이에요. 현재 {DEMO_TRACKS.length}
            곡은 모두 코드로 직접 합성한 연주곡이에요.
          </p>
          <p>
            각 믹스는 위 데모곡을 분위기에 맞게 선곡한 목록이에요. 커버는 이 프로젝트를 위해 생성한
            이미지예요.
          </p>
          <a className="secondary" href="#/settings">
            저장 및 개인정보 설정
          </a>
        </div>
      );
    case "connection":
      return (
        <div className="prose">
          <h1>Drawing 연결</h1>
          <ServiceLinks />
          <p>연결된 서비스는 별도 탭에서 열려요. 청취 활동 공유와 통합 알림은 아직 지원하지 않아요.</p>
        </div>
      );
  }
}
