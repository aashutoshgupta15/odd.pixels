"use client";

import { useState } from "react";

/** A button that stops the demos on a page. Give `paused` and `take` to each showcase. */
export function usePause() {
  const [paused, setPaused] = useState(false);
  const [take, setTake] = useState(0);

  function toggle() {
    if (paused) setTake(take + 1);
    setPaused(!paused);
  }

  const button = (
    <button className="pause" type="button" onClick={toggle}>
      {paused ? "Play the demos" : "Pause the demos"}
    </button>
  );
  return { paused, take, button };
}
