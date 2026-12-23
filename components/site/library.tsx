"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePause } from "@/components/site/pause";
import { Showcase } from "@/components/site/showcase";
import { findComponents } from "@/lib/components";

/** Every released component, playing by itself, with a search box. */
export function Library() {
  const { paused, take, button } = usePause();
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

  return (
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
          <span role="status">{words && `${found.length} found`}</span>
        </form>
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
          <h3>Nothing for “{words}” yet.</h3>
          <p>
            Try another word, or <Link href="/#connect">tell me what you’d like to see</Link>.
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
    </section>
  );
}
