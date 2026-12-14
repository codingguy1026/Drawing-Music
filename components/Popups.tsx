import { useState } from "react";
import { Disc3, Plus, Trash2, ListPlus, Music2, UserRound, Info } from "lucide-react";
import { useMusic } from "./MusicState";
import { FullPlayer } from "./NowPlayingPanel";
import { Modal, Empty } from "./Primitives";
import { ServiceLinks } from "./ListeningHub";
import MusicSidebar from "./MusicSidebar";
import { albums, catalogIds, findTrack } from "../lib/musicProvider";
import { DEMO_TRACKS } from "../lib/demoTracks";
import { musicHref } from "../lib/musicNavigation";
import AlbumArt from "./AlbumArt";
import PlaylistTransfer from "./PlaylistTransfer";
import MetadataPlaylistImport from "./MetadataPlaylistImport";

function ListForm({ id, track }: { id?: string; track?: string }) {
  const { library, updateList, addLists, setPopup, setNotice } = useMusic();
  const [name, setName] = useState(library.playlists.find((p) => p.id === id)?.name ?? "");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const title = name.trim();
        if (!title) return;
        if (id) {
          updateList(id, { name: title });
          setNotice("이름을 변경했어요.");
        } else {
          const newId = addLists([{ name: title, trackIds: track ? [track] : [] }]);
          if (!track) window.location.hash = musicHref("playlist", newId);
          setNotice(track ? "새 플레이리스트에 곡을 추가했어요." : "플레이리스트를 만들었어요.");
        }
        setPopup(null);
      }}
    >
      <label>
        플레이리스트 이름
        <input
          maxLength={50}
          value={name}
          placeholder="나만의 플레이리스트"
          required
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <button className="primary" type="submit" disabled={!name.trim()}>
        {id ? "저장" : "만들기"}
      </button>
    </form>
  );
}
export function Popups() {
  const { popup, setPopup, setNotice, library, setLibrary, engine, updateList, addLists, current } =
    useMusic();
  if (!popup) return null;
  const close = () => setPopup(null);
  const notify = (message: string) => {
    setNotice(message);
    close();
  };
  switch (popup.kind) {
    case "mobile":
      return (
        <Modal close={close} title="Drawing Music" className="drawer">
          <MusicSidebar />
        </Modal>
      );
    case "full":
      return (
        <Modal close={close} title="현재 재생" className="full">
          <FullPlayer />
        </Modal>
      );
    case "services":
      return (
        <Modal close={close} title="Drawing 서비스">
          <ServiceLinks />
        </Modal>
      );
    case "notifications":
      return (
        <Modal close={close} title="알림센터">
          <Empty>새 알림이 없어요.</Empty>
          <p className="muted">Drawing 통합 알림은 아직 연결되지 않았어요.</p>
        </Modal>
      );
    case "backup":
      return (
        <Modal close={close} title="백업 및 가져오기" className="portability">
          <PlaylistTransfer playlists={library.playlists} knownTrackIds={catalogIds} onImport={addLists} />
          <MetadataPlaylistImport tracks={DEMO_TRACKS} onImport={addLists} />
        </Modal>
      );
    case "add":
      return (
        <Modal close={close} title="플레이리스트에 추가">
          <p className="muted">{findTrack(popup.id)?.title}</p>
          <div className="link-list">
            {library.playlists.map((p) => {
              const added = p.trackIds.includes(popup.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={added}
                  onClick={() => {
                    updateList(p.id, { trackIds: [...p.trackIds, popup.id] });
                    notify("플레이리스트에 추가했어요.");
                  }}
                >
                  <Music2 size={18} />
                  {p.name}
                  <small>{added ? "추가됨" : `${p.trackIds.length}곡`}</small>
                </button>
              );
            })}
            <button type="button" onClick={() => setPopup({ kind: "create", track: popup.id })}>
              <Plus size={18} />새 플레이리스트
            </button>
          </div>
        </Modal>
      );
    case "edit":
    case "create":
      return (
        <Modal close={close} title={popup.kind === "create" ? "새 플레이리스트" : "이름 변경"}>
          <ListForm
            id={popup.kind === "edit" ? popup.id : undefined}
            track={popup.kind === "create" ? popup.track : undefined}
          />
        </Modal>
      );
    case "remove":
      return (
        <Modal close={close} title="플레이리스트 삭제">
          <p>‘{library.playlists.find((p) => p.id === popup.id)?.name}’ 목록을 이 브라우저에서 삭제할까요?</p>
          <div className="actions">
            <button type="button" className="secondary" onClick={close}>
              취소
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setLibrary((old) => ({ ...old, playlists: old.playlists.filter((p) => p.id !== popup.id) }));
                notify("플레이리스트를 삭제했어요.");
                window.location.hash = musicHref("playlists");
              }}
            >
              삭제
            </button>
          </div>
        </Modal>
      );
    case "more": {
      const track = findTrack(popup.id);
      if (!track) return null;
      const playlist = library.playlists.find((p) => p.id === popup.playlist);
      return (
        <Modal close={close} title="곡 메뉴">
          <div className="menu-song">
            <AlbumArt track={track} />
            <div>
              <h3>{track.title}</h3>
              <small>{track.artist}</small>
            </div>
          </div>
          <div className="link-list">
            {track.id !== current.id && (
              <button
                type="button"
                onClick={() => {
                  engine.playNext(track.id);
                  notify("다음 곡으로 설정했어요.");
                }}
              >
                <ListPlus />
                다음에 재생
              </button>
            )}
            <button type="button" onClick={() => setPopup({ kind: "add", id: track.id })}>
              <Plus />
              플레이리스트에 추가
            </button>
            <a href={musicHref("track", track.id)} onClick={close}>
              <Info />곡 상세 정보
            </a>
            <a href={musicHref("album", albums.find((a) => a.name === track.album)?.id)} onClick={close}>
              <Disc3 />
              앨범 보기
            </a>
            <a href={musicHref("artist")} onClick={close}>
              <UserRound />
              아티스트 보기
            </a>
            {playlist && (
              <button
                type="button"
                onClick={() => {
                  updateList(playlist.id, {
                    trackIds: playlist.trackIds.filter((item) => item !== track.id),
                  });
                  notify("플레이리스트에서 곡을 뺐어요.");
                }}
              >
                <Trash2 />이 플레이리스트에서 제거
              </button>
            )}
          </div>
        </Modal>
      );
    }
  }
}
