"use client";
import { useState, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { isPreview, type DrawingProfile } from "../lib/ecosystem";
import { getIdentity } from "../lib/identity";
import { Modal } from "./Primitives";
import { art } from "../lib/musicProvider";

export default function DrawingIdAuth() {
  const [user, setUser] = useState<DrawingProfile | null>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [auth, setAuth] = useState<ReturnType<typeof getIdentity>>(null);
  useEffect(() => {
    try {
      const client = getIdentity();
      setAuth(client);
      if (!client) return;
      let active = true;
      const unsubscribe = client.observe((profile) => {
        if (active) setUser(profile);
      });
      client
        .current()
        .then((profile) => {
          if (active) setUser(profile);
        })
        .catch(() => {});
      if (new URLSearchParams(window.location.search).get("drawing_id") === "failed") {
        setMessage("Drawing ID 연결에 실패했어요. 다시 로그인해 주세요.");
        setOpen(true);
      }
      return () => {
        active = false;
        unsubscribe();
      };
    } catch {
      setMessage("Drawing ID 설정을 확인해 주세요.");
    }
  }, []);
  return (
    <>
      <button
        type="button"
        className="avatar"
        aria-label="프로필 및 Drawing ID"
        title={user?.nickname ?? "Drawing ID"}
        onClick={() => {
          setMessage("");
          setOpen(true);
        }}
      >
        <span
          style={{ backgroundImage: `url("${user?.avatar ?? art("avatar")}"),url("${art("avatar")}")` }}
        />
        <ChevronDown size={16} />
      </button>
      {open && (
        <Modal
          className="account"
          title="Drawing ID"
          close={() => {
            if (!busy) setOpen(false);
          }}
        >
          {!auth ? (
            <p>
              {isPreview
                ? "게스트 미리보기예요. 로그인 없이 모든 데모곡을 감상할 수 있어요."
                : "Drawing ID에 연결할 수 없어 게스트로 이용 중이에요."}
            </p>
          ) : user ? (
            <>
              <h3>{user.nickname || "Drawing ID 사용자"}</h3>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await auth.signOut();
                    setUser(null);
                    setOpen(false);
                  } catch {
                    setMessage("로그아웃하지 못했어요. 다시 시도해 주세요.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                이 서비스에서 로그아웃
              </button>
            </>
          ) : (
            <>
              {process.env.NEXT_PUBLIC_DRAWING_SSO_ENABLED === "true" && (
                <a className="secondary" href="/api/drawing-id/start">
                  Drawing ID로 계속하기
                </a>
              )}
              <div className="chips">
                {(["login", "signup"] as const).map((option) => (
                  <button
                    type="button"
                    key={option}
                    aria-pressed={mode === option}
                    disabled={busy}
                    onClick={() => {
                      setMode(option);
                      setMessage("");
                    }}
                  >
                    {option === "login" ? "로그인" : "회원가입"}
                  </button>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (busy) return;
                  const form = new FormData(e.currentTarget);
                  setBusy(true);
                  setMessage("");
                  try {
                    const result = await auth.authenticate(
                      mode,
                      String(form.get("email")).trim(),
                      String(form.get("password")),
                    );
                    if (result === "confirm") setMessage("이메일에서 가입 확인을 마쳐 주세요.");
                    else setOpen(false);
                  } catch {
                    setMessage(
                      mode === "login"
                        ? "이메일과 비밀번호 또는 네트워크 연결을 확인해 주세요."
                        : "가입에 실패했어요. 입력한 정보와 연결 상태를 확인해 주세요.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label>
                  이메일
                  <input required type="email" name="email" autoComplete="email" maxLength={254} />
                </label>
                <label>
                  비밀번호
                  <input
                    required
                    type="password"
                    name="password"
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    minLength={mode === "signup" ? 8 : undefined}
                  />
                </label>
                <button className="primary" type="submit" disabled={busy}>
                  {busy ? "처리 중…" : mode === "login" ? "로그인" : "Drawing ID 만들기"}
                </button>
              </form>
            </>
          )}
          {message && <output>{message}</output>}
          <p className="muted">
            보관함과 재생 기록은 이 브라우저에만 저장되며, 같은 기기의 다른 사용자에게도 보일 수 있어요.
          </p>
        </Modal>
      )}
    </>
  );
}
