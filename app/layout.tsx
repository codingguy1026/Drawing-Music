import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import "./drawing-id.css";
import "./liner.css";
import "./player.css";
import "./responsive.css";
import { MusicState } from "../components/MusicState";

export const metadata: Metadata = {
  title: "Drawing Music",
  description:
    "Music is more than sound. Drawing Studio의 오리지널 데모를 감상하고 나만의 플레이리스트를 만들어 보세요.",
};
export const viewport: Viewport = { themeColor: "#101012", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <MusicState>{children}</MusicState>
      </body>
    </html>
  );
}
