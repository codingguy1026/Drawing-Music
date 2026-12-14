import Image from "next/image";
import type { DemoTrack } from "../lib/demoTracks";
import { art } from "../lib/musicProvider";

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
  track: DemoTrack;
  className?: string;
  compact?: boolean;
  playing?: boolean;
}) {
  return <Artwork id={track.artwork} className={className} />;
}
