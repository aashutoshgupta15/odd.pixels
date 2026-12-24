"use client";

import { useMemo } from "react";
import { CommitVinyl, type Day } from "@/components/ui/commit-vinyl";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

const random = (seed: number) => {
  const x = Math.sin(seed * 63.7 + 2.9) * 43758.5453;
  return x - Math.floor(x);
};

/** A made-up year up to today, with quiet weekends and louder months. */
function makeYear(busy: number): Day[] {
  const today = new Date();
  return Array.from({ length: 365 }, (_, i) => {
    const day = new Date(
      Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() - 364 + i),
    );
    const quiet = random(i) < (day.getUTCDay() % 6 ? 0.16 : 0.6);
    const mood = 0.7 + 0.5 * Math.sin(i / 24);
    const count = quiet ? 0 : Math.ceil(random(i * 2.7) ** 1.7 * busy * 2.4 * mood);
    return { date: day.toISOString().slice(0, 10), count };
  });
}

export function CommitVinylDemo({ values, paused, pretend }: DemoProps) {
  const busy = Number(values.busy);
  const days = useMemo(() => makeYear(busy), [busy]);
  return (
    <div className={pretend ? "paper desk small" : "paper desk"}>
      <CommitVinyl
        days={days}
        artist={String(values.artist)}
        title={String(values.title)}
        sound={!pretend}
        paused={paused}
        style={{ margin: "0 auto", fontFamily: "var(--display)" }}
      />
    </div>
  );
}

/** Plays the record, scratches it, then lets the last week turn it to gold. */
export const playCommitVinyl: Play = async (hand) => {
  await hand.wait(2600);
  await hand.move(0.09, 0.86, 1000);
  await hand.wait(200);
  hand.tap("[data-play]");
  await hand.wait(4200);
  await hand.move(0.2, 0.56, 900);
  await hand.drag(0.38, 0.62, 700);
  await hand.move(0.24, 0.6, 500);
  await hand.drag(0.36, 0.5, 600);
  await hand.wait(1800);
  await hand.move(0.4, 0.86, 1000);
  await hand.drag(0.728, 0.86, 1500);
  await hand.until((player) => player.dataset.playing === "false");
  await hand.move(0.62, 0.7, 900);
  await hand.wait(5200);
};
