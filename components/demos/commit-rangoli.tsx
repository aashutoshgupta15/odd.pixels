"use client";

import { useMemo } from "react";
import { CommitRangoli, type Day } from "@/components/ui/commit-rangoli";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

const random = (seed: number) => {
  const x = Math.sin(seed * 57.9 + 1.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A made-up year up to today, with quiet weekends and louder months. */
function makeYear(busy: number): Day[] {
  const today = new Date();
  return Array.from({ length: 365 }, (_, i) => {
    const day = new Date(
      Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() - 364 + i),
    );
    const quiet = random(i) < (day.getUTCDay() % 6 ? 0.16 : 0.5);
    const mood = 0.8 + 0.5 * Math.sin(i / 27);
    const count = quiet ? 0 : Math.ceil(random(i * 2.7) ** 1.7 * busy * 2.4 * mood);
    return { date: day.toISOString().slice(0, 10), count };
  });
}

export function CommitRangoliDemo({ values, paused, pretend }: DemoProps) {
  const busy = Number(values.busy);
  const days = useMemo(() => makeYear(busy), [busy]);
  return (
    <div className={pretend ? "paper desk small" : "paper desk"}>
      <CommitRangoli
        days={days}
        paused={paused}
        style={{ margin: "0 auto", fontFamily: "var(--display)" }}
      />
    </div>
  );
}

/** Waits for the lamps, smudges the powder with a finger, and tries other colours. */
export const playCommitRangoli: Play = async (hand) => {
  await hand.move(0.74, 0.86, 900);
  await hand.until((rangoli) => rangoli.dataset.done === "true");
  await hand.wait(2600);
  await hand.move(0.4, 0.42, 900);
  await hand.drag(0.6, 0.55, 900);
  await hand.wait(1700);
  await hand.move(0.62, 0.32, 700);
  await hand.wait(900);
  await hand.move(0.64, 0.95, 800);
  hand.tap('[data-powder="festival"]');
  await hand.wait(2600);
  hand.tap('[data-powder="peacock"]');
  await hand.wait(2600);
  hand.tap('[data-powder="green"]');
  await hand.wait(1600);
  hand.tap("[data-again]");
};
