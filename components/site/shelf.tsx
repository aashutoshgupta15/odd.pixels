"use client";

import { useState } from "react";
import { Showcase } from "@/components/site/showcase";
import { components } from "@/lib/components";

/** Every released component, playing by itself, on the first page. */
export function Shelf() {
  const [paused, setPaused] = useState(false);
  const [take, setTake] = useState(0);

  function toggle() {
    if (paused) setTake(take + 1);
    setPaused(!paused);
  }

  return (
    <section className="shelf" id="components">
      <div className="wrap">
        <div className="head">
          <h2>The first three are ready</h2>
          <div>
            <p>
              Watch them work here, then open one to try it yourself and copy the code. More will
              follow, one at a time.
            </p>
            <button className="pause" type="button" onClick={toggle}>
              {paused ? "Play the demos" : "Pause the demos"}
            </button>
          </div>
        </div>
        <ul className="grid">
          {components.map((entry) => (
            <Showcase key={entry.slug} entry={entry} paused={paused} take={take} />
          ))}
        </ul>
      </div>
    </section>
  );
}
