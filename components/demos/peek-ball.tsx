"use client";

import { useMemo } from "react";
import type { DemoProps } from "@/components/demos";
import { PROJECTS } from "@/components/demos/peek-ball-covers";
import { PeekBall } from "@/components/ui/peek-ball";
import type { Play } from "@/lib/hand";

export function PeekBallDemo({ values, paused, pretend }: DemoProps) {
  const many = Number(values.projects);
  const items = useMemo(() => PROJECTS.slice(0, many), [many]);
  return (
    <PeekBall
      items={items}
      auto={pretend ? 0 : Number(values.auto)}
      paused={paused}
      style={{ height: "100%", border: "1px solid #212121", fontFamily: "var(--body)" }}
    />
  );
}

/** Rolls the ball twice, looks into a project, then splits the ball and goes in through a bubble. */
export const playPeekBall: Play = async (hand) => {
  await hand.until((root) => root.dataset.state === "ball");
  await hand.wait(900);
  await hand.move(0.62, 0.5, 1000);
  await hand.drag(0.4, 0.42, 420);
  await hand.wait(1300);
  await hand.move(0.55, 0.3, 500);
  await hand.drag(0.5, 0.62, 420);
  await hand.wait(1500);
  await hand.move(0.5, 0.44, 600);
  await hand.press(120);
  await hand.until((root) => root.dataset.state === "inside");
  await hand.move(0.93, 0.1, 1400);
  hand.tap("[data-close]");
  await hand.until((root) => root.dataset.state === "ball");
  await hand.wait(300);
  hand.tap("[data-split]");
  await hand.move(0.9, 0.85, 1500);
  await hand.wait(500);
  await hand.move(0.45, 0.72, 900);
  await hand.wait(400);
  await hand.press(120);
  await hand.until((root) => root.dataset.state !== "apart");
  await hand.until((root) => root.dataset.state === "inside" || root.dataset.state === "ball");
  await hand.move(0.93, 0.1, 1200);
  hand.tap("[data-close]");
};
