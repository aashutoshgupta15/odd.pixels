"use client";

import { useEffect, useRef } from "react";
import { pixelWord } from "@/lib/pixel-font";
import { mountSoonWord } from "@/lib/soon-word";

const SOON = "Coming soon";

/** Holds the place for landing pages, which aren't out yet. */
export function LandingPages() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const word = useRef<HTMLDivElement>(null);
  useEffect(() => mountSoonWord(section.current!, canvas.current!, word.current!, SOON), []);

  const { width, path } = pixelWord(SOON);
  return (
    <section className="landing" id="landing-pages" ref={section}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="wrap">
        <div className="head">
          <h2>Landing pages</h2>
          <p>
            <strong>Coming soon.</strong> Whole pages, designed the same way as the components, with
            the code to copy.
          </p>
        </div>
        <div ref={word}>
          <svg viewBox={`0 0 ${width + 2} 7`} aria-hidden="true">
            <path d={path} />
            <rect x={width + 1} y="6" width="0.92" height="0.92" />
          </svg>
        </div>
      </div>
    </section>
  );
}
