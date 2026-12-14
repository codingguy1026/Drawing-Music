import {
  AudioLines,
  Library,
  Heart,
  House,
  Compass,
  Clock3,
  Disc3,
  ListMusic,
  Plus,
  SlidersHorizontal,
  Settings,
  Info,
  Users,
  PanelLeft,
  LayoutGrid,
  Bell,
  Menu,
  Search,
  X,
  Layers3,
  type LucideIcon,
} from "lucide-react";
import { musicHref, type MusicView } from "../lib/musicNavigation";
import { roomsEnabled } from "../lib/ecosystem";
import { useMusic } from "./MusicState";
import { IconButton, Mark } from "./Primitives";
import DrawingIdAuth from "./DrawingIdAuth";
import { Artwork } from "./AlbumArt";

export function Header() {
  const { search, term, setTerm, setPopup, route, setCollapsed, collapsed } = useMusic();
  const visitSearch = () => {
    if (route.view !== "search") window.location.hash = musicHref("search");
  };
  return (
    <header className="global">
      <div className="brandbar">
        <IconButton label="메뉴 열기" className="mobile-open" onClick={() => setPopup({ kind: "mobile" })}>
          <Menu />
        </IconButton>
        <a href="#/home" className="brand" aria-label="Drawing Music 홈">
          <Mark />
          <span>Drawing Music</span>
        </a>
      </div>
      <div className="toolbar">
        <IconButton
          label={collapsed ? "사이드바 펼치기" : "사이드바 접기"}
          onClick={() => setCollapsed(!collapsed)}
          className="collapse"
        >
          <PanelLeft />
        </IconButton>
        <search>
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              visitSearch();
              search.current?.blur();
            }}
          >
            <Search size={19} />
            <input
              type="text"
              ref={search}
              aria-label="통합 검색"
              placeholder="곡, 아티스트, 앨범 검색"
              value={term}
              onChange={(e) => {
                setTerm(e.target.value);
                visitSearch();
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setTerm("");
                  search.current?.blur();
                }
              }}
            />
            {term ? (
              <IconButton
                label="검색어 지우기"
                onClick={() => {
                  setTerm("");
                  search.current?.focus();
                }}
              >
                <X size={17} />
              </IconButton>
            ) : (
              <kbd>Ctrl K</kbd>
            )}
          </form>
        </search>
        <div className="utilities">
          <IconButton label="Drawing 서비스 전환" onClick={() => setPopup({ kind: "services" })}>
            <LayoutGrid />
          </IconButton>
          <IconButton label="알림센터" onClick={() => setPopup({ kind: "notifications" })}>
            <Bell />
          </IconButton>
          <DrawingIdAuth />
        </div>
      </div>
    </header>
  );
}

export default function MusicSidebar() {
  const { route, setPopup, library } = useMusic();
  function item(view: MusicView, label: string, Icon: LucideIcon) {
    const active =
      route.view === view ||
      (route.view === "mix" && view === "mixes") ||
      (route.view === "album" && view === "albums");
    return (
      <a
        href={musicHref(view)}
        key={view}
        title={label}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        onClick={() => setPopup(null)}
      >
        <Icon />
        <span>{label}</span>
      </a>
    );
  }
  return (
    <nav aria-label="주 메뉴" className="nav">
      <section>
        <h2>Discover</h2>
        {item("home", "홈", House)}
        {item("discover", "둘러보기", Compass)}
        {item("mixes", "믹스", Layers3)}
        {item("for-you", "취향 스튜디오", SlidersHorizontal)}
      </section>
      <section>
        <h2>Library</h2>
        {item("library", "내 보관함", Library)}
        {item("recent", "최근 재생", Clock3)}
        {item("liked", "좋아요 표시한 곡", Heart)}
        {item("albums", "앨범", Disc3)}
        <div className="nav-list">
          {item("playlists", "플레이리스트", ListMusic)}
          <IconButton label="플레이리스트 만들기" onClick={() => setPopup({ kind: "create" })}>
            <Plus size={17} />
          </IconButton>
        </div>
        {library.playlists.slice(0, 4).map((p) => (
          <a
            key={p.id}
            title={p.name}
            className="mini-list"
            href={musicHref("playlist", p.id)}
            onClick={() => setPopup(null)}
            aria-current={p.id === route.id ? "page" : undefined}
          >
            {p.trackIds.length ? <Artwork id={p.trackIds[0]} /> : <ListMusic />}
            <span>{p.name}</span>
          </a>
        ))}
      </section>
      <section>
        <h2>Experience</h2>
        {item("visualizer", "사운드 웨이브", AudioLines)}
        {roomsEnabled && item("rooms", "함께 듣기", Users)}
        {item("connection", "Drawing 연결", LayoutGrid)}
      </section>
      <section className="nav-foot">
        {item("settings", "설정", Settings)}
        {item("about", "서비스 정보", Info)}
      </section>
    </nav>
  );
}
