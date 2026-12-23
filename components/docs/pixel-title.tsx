import { pixelWord } from "@/lib/pixel-font";

/** A page title in the same pixel letters as the opening screen. */
export function PixelTitle({ children }: { children: string }) {
  return (
    <h1>
      <span className="spoken">{children}</span>
      {children.split(" ").map((word) => {
        const { width, path } = pixelWord(word);
        return (
          <svg key={word} viewBox={`0 0 ${width} 7`} aria-hidden="true">
            <path d={path} />
          </svg>
        );
      })}
    </h1>
  );
}
