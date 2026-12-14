"use client";
import { Header, default as MusicSidebar } from "../components/MusicSidebar";
import ListeningHub from "../components/ListeningHub";
import { PlayerBar, NowPlayingPanel, PlaybackError } from "../components/NowPlayingPanel";
import { Popups } from "../components/Popups";
import { useMusic } from "../components/MusicState";

export default function MusicHome() {
  const { library, notice, storageIssue, collapsed, main, panel } = useMusic();
  return (
    <div className={`shell${library.light ? " light" : ""}${collapsed ? " collapsed" : ""}`}>
      <button
        type="button"
        className="skip"
        onClick={(event) => {
          event.preventDefault();
          main.current?.focus();
        }}
      >
        본문으로 건너뛰기
      </button>
      <Header />
      <aside className="sidebar">
        <MusicSidebar />
      </aside>
      <main ref={main} id="content" tabIndex={-1}>
        <div className="page">
          {storageIssue && (
            <p role="alert" className="warning">
              기기에 저장할 수 없어요. 이번 변경 사항은 새로고침하면 사라질 수 있어요.
            </p>
          )}
          <ListeningHub />
        </div>
      </main>
      {panel && <NowPlayingPanel />}
      <PlayerBar />
      <Popups />
      <output className="toast" hidden={!notice}>
        {notice}
      </output>
      <PlaybackError />
    </div>
  );
}
