import { createBrowserClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import type { DrawingIdentity, DrawingProfile } from "./ecosystem";
import { publicAuthConfig } from "./publicAuthConfig";

function profile(user: User | null): DrawingProfile | null {
  if (!user) return null;
  const meta = user.user_metadata;
  return {
    id: user.id,
    nickname: typeof meta?.nickname === "string" ? meta.nickname : undefined,
    avatar:
      typeof meta?.avatar_url === "string" && meta.avatar_url.startsWith("https://")
        ? meta.avatar_url
        : undefined,
  };
}
export function getIdentity(): DrawingIdentity | null {
  if (!publicAuthConfig || typeof window === "undefined") return null;
  const auth = createBrowserClient(publicAuthConfig.url, publicAuthConfig.publishableKey).auth;
  return {
    async current() {
      const { data } = await auth.getUser();
      return profile(data.user);
    },
    observe(cb) {
      const { data } = auth.onAuthStateChange((_, session) => cb(profile(session?.user ?? null)));
      return () => data.subscription.unsubscribe();
    },
    async authenticate(mode, email, password) {
      const payload = { email, password };
      const result = mode === "signup" ? await auth.signUp(payload) : await auth.signInWithPassword(payload);
      if (result.error) throw result.error;
      return result.data.session ? "ok" : "confirm";
    },
    async signOut() {
      const { error } = await auth.signOut({ scope: "local" });
      if (error) throw error;
    },
  };
}

// Opt-in only for a reviewed DME origin using the same Drawing ID issuer.
// The gateway revalidates the signed token, including subject and audience.
export async function mediaAccessToken(account: string) {
  if (!publicAuthConfig) throw new Error("Drawing ID unavailable");
  const { auth } = createBrowserClient(publicAuthConfig.url, publicAuthConfig.publishableKey);
  const { data, error } = await auth.getSession();
  if (error || !data.session || data.session.user.id !== account)
    throw new Error("Drawing ID session changed");
  return data.session.access_token;
}
