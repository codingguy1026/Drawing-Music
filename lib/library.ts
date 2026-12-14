import { catalogIds } from "./musicProvider.ts";
import { cleanIds } from "./queue.ts";
import { scopedStorageKey } from "./storageScope.ts";
export type Playlist = { id: string; name: string; trackIds: string[] };
export type Library = { liked: string[]; recent: string[]; playlists: Playlist[]; light: boolean };

export function loadLibrary(storage: Pick<Storage, "getItem">, account: string | null = null): Library {
  function read(key: string) {
    return JSON.parse(storage.getItem(scopedStorageKey(key, account)) ?? "[]");
  }
  const lists: unknown = read("playlists");
  const playlists: Playlist[] = [];
  if (Array.isArray(lists)) {
    for (const item of lists) {
      if (
        item &&
        typeof item.id === "string" &&
        item.id &&
        typeof item.name === "string" &&
        item.name.trim() &&
        !playlists.some((list) => list.id === item.id) &&
        Array.isArray(item.trackIds)
      ) {
        playlists.push({
          id: item.id,
          name: item.name.trim().slice(0, 50),
          trackIds: cleanIds(item.trackIds, catalogIds),
        });
      }
    }
  }
  return {
    playlists,
    liked: cleanIds(read("liked"), catalogIds),
    recent: cleanIds(read("recent"), catalogIds),
    light: storage.getItem(scopedStorageKey("classic-theme", account)) === "light",
  };
}

export function storeLibrary(state: Library, storage: Pick<Storage, "setItem">, account: string | null = null) {
  for (const key of ["liked", "recent", "playlists"] as const)
    storage.setItem(scopedStorageKey(key, account), JSON.stringify(state[key]));
  storage.setItem(scopedStorageKey("classic-theme", account), state.light ? "light" : "dark");
}
