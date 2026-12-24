"use client";

import { useMemo, useState } from "react";
import { CommitSkyline, type Day } from "@/components/ui/commit-skyline";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

const random = (seed: number) => {
  const x = Math.sin(seed * 91.7 + 4.1) * 43758.5453;
  return x - Math.floor(x);
};

/** A made-up year up to today, with quiet weekends, a holiday and two busy spells. */
function makeYear(busy: number): Day[] {
  const today = new Date();
  return Array.from({ length: 365 }, (_, i) => {
    const day = new Date(
      Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() - 364 + i),
    );
    const weekend = day.getUTCDay() % 6 === 0;
    const holiday = i > 96 && i < 108;
    const season =
      0.65 + 0.45 * Math.sin(i / 31) + (i > 236 && i < 262 ? 1.1 : 0) + (i > 330 ? 0.75 : 0);
    const free = random(i) < (weekend ? 0.62 : 0.14);
    const count = holiday || free ? 0 : Math.ceil(random(i * 3.3) ** 1.6 * busy * 2.4 * season);
    return { date: day.toISOString().slice(0, 10), count };
  });
}

const dayName = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en", { day: "numeric", month: "long" });

export function CommitSkylineDemo({ values, paused, pretend }: DemoProps) {
  const busy = Number(values.busy);
  const days = useMemo(() => makeYear(busy), [busy]);
  const [picked, setPicked] = useState<Day | null>(null);
  const city = (
    <CommitSkyline
      days={days}
      unit={[String(values.one), String(values.many)]}
      onDayClick={setPicked}
      paused={paused}
      style={{ margin: "0 auto", fontFamily: "var(--display)" }}
    />
  );
  if (pretend) return <div className="paper desk small">{city}</div>;
  return (
    <div className="paper desk">
      <div>
        {city}
        <p className="picked" role="status">
          {picked
            ? `You picked ${dayName(picked.date)}. In your app, this can open that day.`
            : "Pick a window."}
        </p>
      </div>
    </div>
  );
}

/** Looks around the year, cuts the power for a moment, then looks at the month and the week. */
export const playCommitSkyline: Play = async (hand) => {
  await hand.wait(4600);
  await hand.move(0.3, 0.6, 1100);
  await hand.move(0.72, 0.56, 2200);
  await hand.wait(900);
  await hand.move(0.9, 0.08, 900);
  hand.tap("[data-lights]");
  await hand.wait(1100);
  hand.tap("[data-lights]");
  await hand.wait(3600);
  hand.tap("[value=month]");
  await hand.move(0.62, 0.6, 1500);
  await hand.wait(3000);
  hand.tap("[value=week]");
  await hand.move(0.4, 0.55, 1500);
  await hand.wait(3200);
  hand.tap("[value=year]");
};
