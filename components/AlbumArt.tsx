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
  if (track.coverUrl) {
    return (
      <Image
        src={track.coverUrl}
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
