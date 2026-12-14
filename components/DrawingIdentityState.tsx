"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getIdentity } from "../lib/identity";
import type { DrawingProfile } from "../lib/ecosystem";

type Session = { auth: ReturnType<typeof getIdentity>; user: DrawingProfile | null };
const Context = createContext<Session | null>(null);

export function DrawingIdentityState({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    try {
      const auth = getIdentity();
      if (!auth) setSession({ auth: null, user: null });
      else {
        // The initial auth event resolves the scope before private UI is mounted.
        // Do not race a separate getUser request against a later sign-in/out event.
        unsubscribe = auth.observe((user) => {
          if (active) setSession({ auth, user });
        });
      }
    } catch {
      setFailed(true);
    }
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);
  if (failed) return <main className="page"><p role="alert">Drawing ID 상태를 확인하지 못했어요.</p><button type="button" className="secondary" onClick={() => window.location.reload()}>다시 시도</button></main>;
  if (!session) return <main className="page" aria-busy="true"><p role="status">Drawing Music을 불러오는 중…</p></main>;
  return <Context.Provider value={session}>{children}</Context.Provider>;
}

export function useDrawingIdentity() {
  const session = useContext(Context);
  if (!session) throw Error("Missing DrawingIdentityState");
  return session;
}
