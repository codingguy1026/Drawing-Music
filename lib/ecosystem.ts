/** Drawing Music's internal ports. No endpoint, database shape or SSO token is shared here. */
export type DrawingProfile = { id: string; nickname?: string; avatar?: string };
export interface DrawingIdentity {
  current(): Promise<DrawingProfile | null>;
  observe(cb: (user: DrawingProfile | null) => void): () => void;
  authenticate(mode: "login" | "signup", email: string, password: string): Promise<"ok" | "confirm">;
  signOut(): Promise<void>;
}
export type MusicCard = {
  kind: "track" | "album" | "artist" | "playlist";
  id: string;
  title: string;
  href: string;
  artwork?: string;
};
export type Activity = { audience: "friends" | "public"; expiresAt: number; track: MusicCard };
export interface DrawingPorts {
  verse?: {
    share(card: MusicCard, universeId?: string): Promise<void>;
    setActivity(activity: Activity | null): Promise<void>;
  };
  tv?: { videosFor(trackId: string): Promise<{ title: string; url: string }[]> };
  games?: { soundtrack(gameId: string): Promise<MusicCard[]> };
  notifications?: { list(): Promise<{ id: string; label: string; read: boolean }[]> };
}
export const ports: DrawingPorts = {};
export function serviceURL(value: string | undefined) {
  if (!value) return null;
  try {
    const u = new URL(value.trim());
    return u.protocol === "https:" && !u.username && !u.password && !u.search && !u.hash
      ? u.toString()
      : null;
  } catch {
    return null;
  }
}
export const services = [
  { name: "Drawing Verse", url: serviceURL(process.env.NEXT_PUBLIC_DRAWING_VERSE_URL) },
  { name: "Drawing TV", url: serviceURL(process.env.NEXT_PUBLIC_DRAWING_TV_URL) },
  { name: "Drawing Games", url: serviceURL(process.env.NEXT_PUBLIC_DRAWING_GAMES_URL) },
];
export const isPreview = process.env.NEXT_PUBLIC_MUSIC_PREVIEW === "true";
export const roomsEnabled = !isPreview && process.env.NEXT_PUBLIC_MUSIC_ROOMS === "true";
