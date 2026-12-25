"use client";

import { useEffect, useRef, useState } from "react";
import type { DemoProps } from "@/components/demos";
import { NotFoundTunnel } from "@/components/ui/not-found-tunnel";
import type { Play } from "@/lib/hand";

/** Nobody leaves the site from here: once it has arrived, it starts again. */
export function NotFoundTunnelDemo({ values, paused }: DemoProps) {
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
      <NotFoundTunnel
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

/** Takes the right side of the 0 and pulls it open, then watches the walk home. */
export const playNotFoundTunnel: Play = async (hand) => {
  await hand.until((page) => page.dataset.state === "waiting");
  await hand.wait(1500);
  await hand.move(0.62, 0.5, 1300);
  await hand.wait(500);
  await hand.drag(0.87, 0.5, 1100);
  await hand.move(0.8, 1.05, 900);
  await hand.until((page) => page.dataset.state === "home");
};
