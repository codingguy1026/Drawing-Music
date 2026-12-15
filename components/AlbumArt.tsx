"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import { art, type PlayableTrack } from "../lib/musicProvider";

export function Artwork({ id, className = "" }: { id: string; className?: string }) {
  return (
    <Image
      className={`art ${className}`}
      src={art(id)}
      alt=""
      width={508}
      height={508}
      unoptimized
      draggable={false}
    />
  );
}
export default function AlbumArt({
  track,
  className = "",
}: {
  track: PlayableTrack;
  className?: string;
  compact?: boolean;
  playing?: boolean;
}) {
  const [cover, setCover] = useState<{ id: string; src: string }>();
  useEffect(() => {
    if (!track.loadCover) return;
    const controller = new AbortController();
    let src: string | undefined;
    track
      .loadCover(controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        src = URL.createObjectURL(blob);
        setCover({ id: track.id, src });
      })
      .catch(() => {
        /* Local artwork stays visible if access expires. */
      });
    return () => {
      controller.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [track]);
  const url = track.coverUrl ?? (cover?.id === track.id ? cover.src : undefined);
  if (url) {
    return (
      <Image
        src={url}
        className={`art ${className}`}
        alt=""
        width={508}
        height={508}
        unoptimized
        draggable={false}
        crossOrigin="anonymous"
        referrerPolicy="no-referrer"
      />
    );
  }
  return <Artwork id={track.artwork} className={className} />;
}
