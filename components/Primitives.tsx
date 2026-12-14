import { X, Pause, Play, Heart, LoaderCircle, Music2 } from "lucide-react";
import { useEffect, useRef, type ReactNode, type ButtonHTMLAttributes } from "react";
import { useMusic } from "./MusicState";

export function IconButton({
  label,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" className={`icon ${className}`} aria-label={label} title={label} {...props}>
      {children}
    </button>
  );
}
export function Modal({
  title,
  children,
  close,
  className = "",
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = ref.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className={`modal ${className}`}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal-pad">
        <div className="section-head">
          <h2>{title}</h2>
          <IconButton label="닫기" onClick={close}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Favorite({ id, className = "" }: { id: string; className?: string }) {
  const { like, library } = useMusic();
  const liked = library.liked.includes(id);
  return (
    <IconButton
      label={liked ? "좋아요 취소" : "좋아요"}
      aria-pressed={liked}
      className={`favorite ${className}`}
      onClick={() => like(id)}
    >
      <Heart fill={liked ? "currentColor" : "none"} />
    </IconButton>
  );
}
export function PlayGlyph({ on, loading = false }: { on: boolean; loading?: boolean }) {
  if (loading) return <LoaderCircle className="spin" />;
  return on ? <Pause fill="currentColor" /> : <Play className="play-icon" fill="currentColor" />;
}
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <Music2 size={32} />
      <p>{children}</p>
      {action}
    </div>
  );
}
export function Mark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 38 36"
      className="mark"
      fill="none"
      stroke="currentColor"
      strokeWidth="4.8"
      strokeLinecap="round"
    >
      <path d="M4 15v8M11.5 8v20M19 3v30M26.5 10v16M34 15v6" />
    </svg>
  );
}
