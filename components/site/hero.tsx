"use client";

import { useEffect, useRef } from "react";
import { mountHeroWord } from "@/lib/hero-word";
import { repoUrl, site } from "@/lib/site";

export function Hero() {
  const hero = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const letters = useRef<HTMLDivElement>(null);
  const intro = useRef<HTMLDivElement>(null);
  const odd = useRef<HTMLButtonElement>(null);
  const say = useRef<HTMLParagraphElement>(null);

  useEffect(
    () =>
      mountHeroWord({
        hero: hero.current!,
        canvas: canvas.current!,
        column: column.current!,
        stage: stage.current!,
        letters: letters.current!,
        intro: intro.current!,
        odd: odd.current!,
        say: say.current!,
      }),
    [],
  );

  return (
    <section className="hero" ref={hero}>
      <canvas
        ref={canvas}
        role="img"
        aria-label="Oddpixels, spelled in large square pixels with one missing"
      />
      <div className="wrap" ref={column}>
        <header className="bar">
          <span>Interfaces, interactions &amp; other experiments</span>
          <nav aria-label="Main">
            <a href="#components">Components</a>
            <a href="#landing-pages">Landing pages</a>
            <a href={repoUrl}>GitHub</a>
          </nav>
        </header>
        <div className="stage" ref={stage}>
          <div ref={letters} />
          <button
            className="odd"
            ref={odd}
            type="button"
            aria-label="Loose pixel. Use the arrow keys to move it into the gap."
          >
            <i />
          </button>
          <div className="intro" ref={intro}>
            <h1>A little different. By&nbsp;design.</h1>
            <p>
              Original interface components and experiments by{" "}
              <a href={site.linkedin} rel="me">
                {site.author}&nbsp;
                <svg viewBox="0 0 9 9" role="img" aria-label="on LinkedIn">
                  <path d="M0 0h9v9H0zM2 2v1h1V2zM2 4v3h1V4zM4 4v3h1V5h1v2h1V4z" />
                </svg>
              </a>
              . Free and open source.
            </p>
          </div>
        </div>
        <div className="soon">
          <p ref={say} aria-live="polite">
            One pixel is out of place. Drag it home.
          </p>
        </div>
      </div>
    </section>
  );
}
