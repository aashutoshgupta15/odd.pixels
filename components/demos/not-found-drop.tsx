"use client";

import { useEffect, useRef, useState } from "react";
import type { DemoProps } from "@/components/demos";
import { NotFoundDrop } from "@/components/ui/not-found-drop";
import type { Play } from "@/lib/hand";

/** Nobody leaves the site from here: once it has arrived, it starts again. */
export function NotFoundDropDemo({ values, paused }: DemoProps) {
  const box = useRef<HTMLDivElement>(null);
  const [home, setHome] = useState(false);
  useEffect(() => {
    if (!home || paused) return;
    const timer = setTimeout(() => {
      setHome(false);
      box.current!.firstElementChild!.dispatchEvent(new Event("restart"));
    }, 1600);
    return () => clearTimeout(timer);
  }, [home, paused]);
  return (
    <div ref={box} style={{ height: "100%" }}>
      <NotFoundDrop
        message={String(values.message)}
        linkLabel={String(values.link)}
        duration={Number(values.seconds) * 1000}
        onHome={() => setHome(true)}
        paused={paused}
        style={{ height: "100%", border: "1px solid #212121", fontFamily: "var(--body)" }}
      />
    </div>
  );
}

/** Pulls the 0 down until it lets go, then watches the fall home. */
export const playNotFoundDrop: Play = async (hand) => {
  await hand.until((page) => page.dataset.state === "waiting");
  await hand.wait(1500);
  await hand.move(0.5, 0.63, 1300);
  await hand.wait(500);
  await hand.drag(0.5, 0.95, 900);
  await hand.move(0.8, 1.05, 900);
  await hand.until((page) => page.dataset.state === "home");
};
