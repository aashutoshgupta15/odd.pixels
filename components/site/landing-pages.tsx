import { pixelWord } from "@/lib/pixel-font";

/** Holds the place for landing pages, which aren't out yet. */
export function LandingPages() {
  const { width, path } = pixelWord("Coming soon");
  return (
    <section className="landing" id="landing-pages">
      <div className="wrap">
        <div className="head">
          <h2>Landing pages</h2>
          <p>
            <strong>Coming soon.</strong> Whole pages, designed the same way as the components, with
            the code to copy.
          </p>
        </div>
        <svg viewBox={`0 0 ${width + 2} 7`} aria-hidden="true">
          <path d={path} />
          <rect x={width + 1} y="6" width="0.92" height="0.92" />
        </svg>
      </div>
    </section>
  );
}
