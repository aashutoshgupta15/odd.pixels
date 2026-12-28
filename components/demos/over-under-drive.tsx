"use client";

import { useState } from "react";
import type { DemoProps } from "@/components/demos";
import { type Level, OverUnderDrive } from "@/components/ui/over-under-drive";
import type { Play } from "@/lib/hand";
import { filled, placeOf } from "./parts";

const START = 500;
const TRIP = { arrival: "18:24", minutes: 12, km: 5.4 };

export function OverUnderDriveDemo({ values, paused, pretend }: DemoProps) {
  const [distance, setDistance] = useState(START - 60);
  const [take, setTake] = useState<Level>("under");
  const [level, setLevel] = useState<Level>();
  return (
    <OverUnderDrive
      distance={distance}
      onDistance={(metres) => {
        setDistance(metres);
        // before the split there is only one road
        if (metres >= 0) setLevel(undefined);
        if (pretend && metres === START) setTake("under");
      }}
      take={take}
      onTake={setTake}
      level={level}
      onLevel={setLevel}
      over={String(values.over)}
      under={String(values.under)}
      trip={TRIP}
      paused={paused}
      style={filled}
    />
  );
}

/** Drives, flicks up to the flyover before the split, and falls back to the road below after it. */
export const playOverUnderDrive: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  const play = "[data-bar] > button";
  const past = (metres: number) => () =>
    Number(root.querySelector<HTMLInputElement>("input")!.value) >= metres;
  await hand.wait(900);
  await hand.move(...placeOf(root, play), 900);
  await hand.wait(200);
  hand.tap(play);
  await hand.wait(500);
  await hand.move(0.72, 0.62, 900);
  await hand.until(past(-230));
  await hand.drag(0.74, 0.32, 420);
  await hand.until(past(105));
  await hand.move(0.72, 0.42, 500);
  await hand.drag(0.73, 0.72, 420);
  await hand.until(past(215));
  await hand.wait(2200);
};
