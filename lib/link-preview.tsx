import { ImageResponse } from "next/og";
import { pixelWord } from "@/lib/pixel-font";
import { site } from "@/lib/site";

export const size = { width: 1200, height: 630 };

/** The picture shown when a page is shared: its title in pixels, and one line under it. */
export function linkPreview(title: string, line: string) {
  const words = title.split(" ").map(pixelWord);
  const widest = Math.max(...words.map(({ width }) => width));
  const pixel = Math.min(1040 / widest, 330 / (words.length * 9 - 2), 16);
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: 80,
        background: "#000",
        color: "#eee",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: pixel * 2 }}>
        {words.map(({ width, path }, i) => (
          <svg key={i} width={width * pixel} height={7 * pixel} viewBox={`0 0 ${width} 7`}>
            <path d={path} fill="#eee" />
          </svg>
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 36 }}>
        <span>{line}</span>
        <span style={{ color: "#fc4c01" }}>{`${site.name} by ${site.author}`}</span>
      </div>
    </div>,
    size,
  );
}
