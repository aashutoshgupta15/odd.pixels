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
        <ul className="grid">
          {components.map((entry) => (
            <Showcase key={entry.slug} entry={entry} paused={paused} take={take} />
          ))}
        </ul>
      </div>
    </section>
  );
}
