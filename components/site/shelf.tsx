"use client";

import { useEffect, useRef, useState } from "react";
import { Showcase } from "@/components/site/showcase";
import { findComponents } from "@/lib/components";

/** Every released component, playing by itself, on the first page. */
export function Shelf() {
  const [paused, setPaused] = useState(false);
  const [take, setTake] = useState(0);
  const [typed, setTyped] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const words = typed.trim();
  const found = findComponents(words);

  /** Moves the search box up when it's low on the screen, so the results show under it. */
  function makeRoom() {
    const form = search.current!.form!;
    const { top } = form.getBoundingClientRect();
    if (top < 0 || top > innerHeight * 0.3) form.scrollIntoView();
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

  function toggle() {
    if (paused) setTake(take + 1);
    setPaused(!paused);
  }

  return (
    <section className="shelf" id="components">
      <div className="wrap">
        <div className="head">
          <h2>You hadn’t thought of building it this way.</h2>
          <div>
            <p>
              For designers and developers. Watch each one here, then open it to try it and copy the
              code. It’s free, for personal or paid work, and yours to change.
            </p>
            <button className="pause" type="button" onClick={toggle}>
              {paused ? "Play the demos" : "Pause the demos"}
            </button>
          </div>
        </div>
        <form className="search" role="search" onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="search">Search components</label>
          <input
            ref={search}
            id="search"
            type="search"
            placeholder="Try button, upload or payment"
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              makeRoom();
            }}
            onKeyDown={(e) => e.key === "Escape" && setTyped("")}
          />
          <span role="status">{words && `${found.length} found`}</span>
        </form>
        {found.length > 0 ? (
          <ul className="grid">
            {found.map((entry) => (
              <Showcase key={entry.slug} entry={entry} paused={paused} take={take} />
            ))}
          </ul>
        ) : (
          <div className="nothing">
            <h3>Nothing for “{words}” yet.</h3>
            <p>
              Try another word, or <a href="#connect">tell me what you’d like to see</a>.
            </p>
            <button
              className="pause"
              type="button"
              onClick={() => {
                setTyped("");
                search.current?.focus();
              }}
            >
              Show all components
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
