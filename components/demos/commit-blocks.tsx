"use client";

import { useMemo } from "react";
import { CommitBlocks, type Day } from "@/components/ui/commit-blocks";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

const random = (seed: number) => {
  const x = Math.sin(seed * 41.3 + 5.1) * 43758.5453;
  return x - Math.floor(x);
};

/** A made-up year up to today, with quiet weekends and one very long streak. */
function makeYear(busy: number): Day[] {
  const today = new Date();
  return Array.from({ length: 365 }, (_, i) => {
    const day = new Date(
      Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() - 364 + i),
    );
    const streak = i > 205 && i < 229;
    const quiet = random(i) < (day.getUTCDay() % 6 ? 0.17 : 0.52);
    const mood = 0.8 + 0.5 * Math.sin(i / 31);
    const count = quiet && !streak ? 0 : Math.ceil(random(i * 2.7) ** 1.7 * busy * 2.4 * mood);
    return { date: day.toISOString().slice(0, 10), count };
  });
}

export function CommitBlocksDemo({ values, paused, pretend }: DemoProps) {
  const busy = Number(values.busy);
  const days = useMemo(() => makeYear(busy), [busy]);
  return (
    <div className={pretend ? "paper desk small" : "paper desk"}>
      <CommitBlocks
        days={days}
        paused={paused}
        style={{ margin: "0 auto", fontFamily: "var(--display)" }}
      />
    </div>
  );
}

/** Holds to drop the year faster, then lifts two streaks out of the graph and starts over. */
export const playCommitBlocks: Play = async (hand) => {
  await hand.move(0.72, 0.62, 900);
  await hand.wait(5200);
  await hand.press(3000);
  await hand.until((blocks) => blocks.dataset.done === "true");
  await hand.wait(2200);
  await hand.move(0.3, 0.63, 900);
  await hand.wait(500);
  await hand.press(80);
  await hand.wait(1700);
  await hand.move(0.62, 0.62, 900);
  await hand.wait(400);
  await hand.press(80);
  await hand.wait(2600);
  hand.tap("[data-again]");
};
