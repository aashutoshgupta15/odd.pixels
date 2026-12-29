"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { HeartIcon } from "@/components/site/heart";
import { usePause } from "@/components/site/pause";
import { ShapeTitle } from "@/components/site/shape-title";
import { Showcase } from "@/components/site/showcase";
import { TickIcon } from "@/components/site/used";
import { findComponents } from "@/lib/components";
import { favourites, used } from "@/lib/lists";
import { shapeFor } from "@/lib/title-shapes";

/** The title of the page, and every released component, playing by itself, with a search box. */
export function Library({ title, children }: { title: string; children: ReactNode }) {
  const { paused, take, button } = usePause();
  const [typed, setTyped] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const stand = useRef<HTMLDivElement>(null);
  const words = typed.trim();
  const lists = { favourites: favourites.useAll(), used: used.useAll() };
  const [only, setOnly] = useState<keyof typeof lists | null>(null);
  // A filter keeps what it started with, so a heart tapped by mistake can be tapped back.
  const [kept, setKept] = useState<readonly string[]>([]);
  const found = findComponents(words).filter(
    ({ slug }) => !only || kept.includes(slug) || lists[only].includes(slug),
  );

  function filter(list: keyof typeof lists) {
    setOnly(only === list ? null : list);
    setKept(lists[list]);
  }

  /** Moves the search box up when it's low on the screen, so the results show under it. */
  function makeRoom() {
    const form = search.current!.form!;
    const { top } = form.getBoundingClientRect();
    // With enough room, what the title turns into stays in sight too.
    const above = top - stand.current!.getBoundingClientRect().top;
    const roomy = matchMedia("(min-width: 1101px) and (prefers-reduced-motion: no-preference)");
    const both = roomy.matches && above < innerHeight * 0.45;
    if (top >= 0 && top <= Math.max(innerHeight * 0.3, both ? above + 32 : 0)) return;
    (both ? stand.current! : form).scrollIntoView();
  }

  // The slash key goes to the search box, unless someone is already typing.
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as Element).closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      search.current!.focus({ preventScroll: true });
      makeRoom();
    }
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  return (
    <>
      <ShapeTitle
        title={title}
        shape={shapeFor(words, findComponents(words))}
        searching={!!words}
        paused={paused}
        stand={stand}
      >
        {children}
      </ShapeTitle>
      <section className="library" aria-label="Every component">
        <div className="tools">
          <form className="search" role="search" onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="search">Search components</label>
            <input
              ref={search}
              id="search"
              type="search"
              placeholder="Try button, payment or code"
              autoComplete="off"
              spellCheck={false}
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                makeRoom();
              }}
              onKeyDown={(e) => e.key === "Escape" && setTyped("")}
            />
            <span role="status">{(words || only) && `${found.length} found`}</span>
          </form>
          <div className="lists" role="group" aria-label="Your components">
            <button
              className="only"
              type="button"
              aria-pressed={only === "favourites"}
              data-saved={only === "favourites" || undefined}
              onClick={() => filter("favourites")}
            >
              <HeartIcon />
              Favourites
            </button>
            <button
              className="only"
              type="button"
              aria-pressed={only === "used"}
              data-used={only === "used" || undefined}
              onClick={() => filter("used")}
            >
              <TickIcon />
              Used
            </button>
          </div>
          {button}
        </div>
        {found.length > 0 ? (
          <ul className="grid">
            {found.map((entry) => (
              <Showcase key={entry.slug} entry={entry} paused={paused} take={take} />
            ))}
          </ul>
        ) : (
          <div className="nothing">
            {!only ? (
              <>
                <h3>Nothing for “{words}” yet.</h3>
                <p>
                  Try another word, or <Link href="/#connect">tell me what you’d like to see</Link>.
                </p>
              </>
            ) : words ? (
              <>
                <h3>
                  Nothing for “{words}”{" "}
                  {only === "used" ? "among the ones you’ve used" : "in your favourites"}.
                </h3>
                <p>Try another word, or look through every component.</p>
              </>
            ) : only === "used" ? (
              <>
                <h3>Nothing used yet.</h3>
                <p>
                  When you copy a component’s code, it’s listed here. The list stays in this
                  browser.
                </p>
              </>
            ) : (
              <>
                <h3>No favourites yet.</h3>
                <p>Tap the heart on a component you like. It’s saved here, in this browser.</p>
              </>
            )}
            <button
              className="pause"
              type="button"
              onClick={() => {
                setTyped("");
                setOnly(null);
                search.current?.focus();
              }}
            >
              Show all components
            </button>
          </div>
        )}
      </section>
    </>
  );
}
