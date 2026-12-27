"use client";

import { useCallback } from "react";
import type { DemoProps } from "@/components/demos";
import { type SkidEvent, SkidSparks, type SkidView } from "@/components/ui/skid-sparks";
import type { Play } from "@/lib/hand";

/** A made-up hour: through town, along the highway, a stop to fill up, and home over the hills. */
const KMH = [
  [0, 12, 28, 34, 41, 22, 38, 46, 52, 64],
  [81, 92, 97, 99, 101, 98, 96, 94, 88, 31],
  [62, 85, 96, 104, 108, 112, 116, 121, 109, 92],
  [58, 14, 0, 0, 26, 48, 57, 62, 55, 49],
  [58, 63, 54, 61, 38, 29, 44, 52, 57, 60],
  [48, 41, 36, 44, 30, 22, 35, 27, 14, 0],
].flat();
const EVENTS: Record<number, SkidEvent & { note: string }> = {
  5: { kind: "brake", force: 0.35, note: "Red light" },
  19: { kind: "brake", force: 0.85, note: "Braked hard for a deer" },
  27: { kind: "speed", force: 0.9, note: "Fastest minute" },
  37: { kind: "drift", force: 0.9, note: "Slid out of a bend" },
  44: { kind: "hit", force: 1, note: "Hit a pothole" },
  55: { kind: "brake", force: 0.4, note: "Stopped for a cat" },
};
/** The pothole made a small hole, and the tyre gets softer. */
const PSI = KMH.map((_, i) => 33 - Math.sin(i / 9) * 0.6 - Math.max(0, i - 43) * 0.4);
const LITRES = KMH.map(
  (_, i) =>
    (i < 33 ? 24 : 52) - KMH.slice(i < 33 ? 0 : 33, i + 1).reduce((sum, v) => sum + v, 0) * 0.006,
);
const RPM = KMH.map((v, i) => (v ? 1100 + v * 21 + ((i * 7) % 5) * 130 : i === 33 ? 0 : 850));
const clock = (i: number) => {
  const all = 8 * 60 + 12 + i;
  return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, "0")}`;
};

const note = (i: number) => EVENTS[i]?.note;
const VIEWS: SkidView[] = [
  { name: "Tyres", shape: "wheel", values: PSI, unit: "psi", min: 26, max: 34, note },
  {
    name: "Fuel",
    shape: "tank",
    values: LITRES,
    unit: "litres",
    max: 55,
    note: (i) => (i === 33 ? "Filled up" : undefined),
  },
  { name: "Engine", shape: "engine", values: RPM, unit: "rpm", max: 4200, note },
  { name: "Trip", shape: "road", values: KMH, unit: "km/h", note },
];

export function SkidSparksDemo({ values, paused }: DemoProps) {
  const rough = Number(values.rough) / 100;
  const events = useCallback(
    (i: number) => EVENTS[i] && { kind: EVENTS[i].kind, force: EVENTS[i].force * rough },
    [rough],
  );
  return (
    <SkidSparks
      views={VIEWS}
      time={clock}
      events={events}
      speed={KMH}
      start={37}
      paused={paused}
      style={{ height: "100%", fontFamily: "var(--body)" }}
    />
  );
}

/** Rolls the tyre into the pothole, then looks at the same hour in the other three tabs. */
export const playSkidSparks: Play = async (hand) => {
  let root!: HTMLElement;
  let field!: HTMLElement;
  await hand.until((one) => {
    root = one;
    field = one.querySelector("[role=slider]")!;
    return !!field;
  });
  /** Moves to a place in the picture, which is 480 by 330 in the middle of its box. */
  const to = (x: number, y: number) => {
    const all = root.getBoundingClientRect();
    const box = field.getBoundingClientRect();
    const scale = Math.min(box.width / 480, box.height / 330);
    return [
      (box.left - all.left + box.width / 2 + (x - 240) * scale) / all.width,
      (box.top - all.top + box.height / 2 + (y - 165) * scale) / all.height,
    ] as const;
  };
  const open = async (i: number) => {
    await hand.move(0.02 + (i - 0.35) * 0.24, 0.9, 900);
    hand.tap(`[role=tab]:nth-child(${i})`);
  };
  /** Rolls the tyre to a minute. Nine pixels are one. */
  const roll = async (minute: number) => {
    const far = minute - Number(field.ariaValueNow);
    if (!far) return;
    const [x, y] = to(220, 190);
    await hand.move(x, y, 900);
    await hand.wait(200);
    await hand.drag(x + (far * 9) / root.clientWidth, y, 300 + Math.abs(far) * 140);
  };

  await hand.wait(3600);
  await roll(44);
  await hand.wait(1900);
  await open(2);
  await hand.wait(2300);
  await hand.move(...to(130, 230), 700);
  await hand.move(...to(264, 190), 1700);
  await hand.wait(1300);
  await open(3);
  await hand.wait(2300);
  await hand.move(...to(222, 175), 800);
  await hand.wait(1500);
  await open(4);
  await hand.wait(3200);
  await hand.move(...to(331, 166), 900);
  await hand.wait(1800);
  await hand.move(...to(280, 120), 900);
  await hand.wait(1800);
  await open(1);
  await hand.wait(2300);
  await roll(37);
};
