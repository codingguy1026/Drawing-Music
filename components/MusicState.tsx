"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { mediaAccessToken } from "../lib/identity";
import { AudioEngine } from "../lib/audioEngine";
import { loadLibrary, storeLibrary, type Library } from "../lib/library";
import { DmeProvider, type DmeQuality } from "../lib/dmeProvider";
import { parseRoute, type Route } from "../lib/musicNavigation";
import { DEMO_TRACKS } from "../lib/demoTracks";
import type { PortablePlaylist } from "./PlaylistTransfer";
import { DrawingIdentityState, useDrawingIdentity } from "./DrawingIdentityState";
import { studio } from "../lib/musicProvider";
import { scopedStorageKey } from "../lib/storageScope";

type Popup =
  | { kind: "create"; track?: string }
  | { kind: "add" | "edit" | "remove" | "more"; id: string; playlist?: string }
  | { kind: "services" | "notifications" | "mobile" | "backup" | "full" };
export type Panel = "queue" | "info" | "lyrics";
const initial: Library = { liked: [], playlists: [], recent: [], light: false };

function useWorkspace(account: string | null) {
  const [library, setLibrary] = useState(initial);
  const [ready, setReady] = useState(false);
  const [storageIssue, setStorageIssue] = useState(false);
  const [popup, setPopup] = useState<Popup | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState("");
  const [route, setRoute] = useState<Route>({ view: "home", id: "" });
  const [term, setTerm] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [engine] = useState(
    () =>
      new AudioEngine(
        (id) =>
          studio.resolve(id) && setLibrary((old) =>
            old.recent[0] === id
              ? old
              : { ...old, recent: [id, ...old.recent.filter((x) => x !== id)].slice(0, 8) },
          ),
        () => setStorageIssue(true),
        studio,
        account,
      ),
  );
  const id = useSyncExternalStore(
    engine.subscribe,
    () => engine.read().id,
    () => DEMO_TRACKS[0].id,
  );
  const status = useSyncExternalStore(
    engine.subscribe,
    () => engine.read().status,
    () => "paused" as const,
  );
  const current = engine.track(id) ?? DEMO_TRACKS[0];
  const [dme, setDme] = useState<DmeProvider | null>(null);
  const [dmeError, setDmeError] = useState(false);
  const [quality, setQuality] = useState<DmeQuality>("standard");
  useEffect(() => {
    const origin = process.env.NEXT_PUBLIC_DME_ORIGIN;
    if (!origin) return;
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10000);
    DmeProvider.load(origin, {
      signal: controller.signal,
      token:
        account && process.env.NEXT_PUBLIC_DME_DRAWING_ID === "true"
          ? () => mediaAccessToken(account)
          : undefined,
    })
      .then((provider) => {
        if (!active) return;
        engine.attach(provider);
        setDme(provider);
      })
      .catch(() => {
        if (active) setDmeError(true);
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [engine, account]);
  function selectQuality(value: DmeQuality) {
    if (!dme || quality === value) return;
    dme.setQuality(value);
    setQuality(value);
    const playback = engine.read();
    if (dme.resolve(playback.id) && ["playing", "loading"].includes(playback.status)) {
      engine.play(playback.id, playback.time);
    }
  }
  const running = status === "playing" || status === "loading";
  const search = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    const sync = () => {
      const next = parseRoute(window.location.hash);
      setRoute(next);
      setPopup(null);
      setPanel(null);
      if (next.view !== "search") setTerm("");
      main.current?.scrollTo(0, 0);
    };
    sync();
    try {
      setLibrary(loadLibrary(localStorage, account));
    } catch {
      setStorageIssue(true);
    }
    setReady(true);
    const cleanup = engine.mount();
    window.addEventListener("hashchange", sync);
    return () => {
      cleanup();
      window.removeEventListener("hashchange", sync);
    };
  }, [engine, account]);

  useEffect(() => {
    if (!ready || storageIssue) return;
    try {
      storeLibrary(library, localStorage, account);
    } catch {
      setStorageIssue(true);
    }
  }, [ready, library, storageIssue, account]);

  useEffect(() => {
    if (!notice) return;
    const handle = window.setTimeout(() => setNotice(""), 2900);
    return () => window.clearTimeout(handle);
  }, [notice]);

  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") {
        setPanel(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.current?.focus();
        search.current?.select();
        return;
      }
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input,button,a,summary,textarea,select,[contenteditable=true]")
      )
        return;
      if (e.metaKey || e.altKey || e.ctrlKey || e.repeat) return;
      if (e.code === "Space") {
        e.preventDefault();
        engine.toggle();
      }
      if (e.key === "/") {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [engine]);
  const like = (track: string) =>
    setLibrary((old) => ({
      ...old,
      liked: old.liked.includes(track) ? old.liked.filter((x) => x !== track) : [track, ...old.liked],
    }));
  const addLists = (items: PortablePlaylist[]) => {
    const lists = items.map((p, i) => ({
      ...p,
      id: `list-${crypto.randomUUID?.() ?? [Date.now(), i, Math.random().toString(36).slice(2)].join("-")}`,
    }));
    setLibrary((old) => ({ ...old, playlists: [...old.playlists, ...lists] }));
    return lists[0]?.id;
  };
  const updateList = (listId: string, changes: Partial<PortablePlaylist>) =>
    setLibrary((old) => ({
      ...old,
      playlists: old.playlists.map((p) => (p.id === listId ? { ...p, ...changes } : p)),
    }));
  return {
    dme, dmeError, quality, selectQuality,
    engine,
    library,
    setLibrary,
    ready,
    storageIssue,
    popup,
    setPopup,
    panel,
    setPanel,
    notice,
    setNotice,
    route,
    term,
    setTerm,
    collapsed,
    setCollapsed,
    current,
    status,
    running,
    search,
    main,
    like,
    addLists,
    updateList,
  };
}
const Context = createContext<ReturnType<typeof useWorkspace> | null>(null);
function AccountWorkspace({ account, children }: { account: string | null; children: ReactNode }) {
  const state = useWorkspace(account);
  return <Context.Provider value={state}>{children}</Context.Provider>;
}
function ScopedWorkspace({ children }: { children: ReactNode }) {
  const { user } = useDrawingIdentity();
  const account = user?.id ?? null;
  // Changing accounts destroys the previous audio transport, routes, dialogs and library state.
  return <AccountWorkspace key={scopedStorageKey("workspace", account)} account={account}>{children}</AccountWorkspace>;
}
export function MusicState({ children }: { children: ReactNode }) {
  return <DrawingIdentityState><ScopedWorkspace>{children}</ScopedWorkspace></DrawingIdentityState>;
}
export function useMusic() {
  const context = useContext(Context);
  if (!context) throw Error("Missing MusicState");
  return context;
}
export function usePlayback() {
  const { engine } = useMusic();
  return useSyncExternalStore(engine.subscribe, engine.read, engine.read);
}
