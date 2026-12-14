export const MUSIC_VIEWS = [
  "home",
  "albums",
  "album",
  "mixes",
  "mix",
  "for-you",
  "discover",
  "search",
  "library",
  "liked",
  "recent",
  "playlists",
  "playlist",
  "visualizer",
  "rooms",
  "connection",
  "settings",
  "about",
  "track",
  "artist",
] as const;
export type MusicView = (typeof MUSIC_VIEWS)[number];
export type Route = { view: MusicView; id: string };
export const musicHref = (view: MusicView, id?: string) =>
  `#/${view}${id ? `/${encodeURIComponent(id)}` : ""}`;
export function parseRoute(hash: string): Route {
  const [key, slug = ""] = hash.replace(/^#\/?/, "").split(/[?&]/)[0].split("/");
  const token = key === "collection" ? "albums" : key;
  let id = "";
  try {
    id = decodeURIComponent(slug);
  } catch {
    return { view: "home", id: "" };
  }
  return { view: MUSIC_VIEWS.find((v) => v === token) ?? "home", id };
}
