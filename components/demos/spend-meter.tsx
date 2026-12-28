"use client";

import { useState } from "react";
import type { DemoProps } from "@/components/demos";
import { SpendMeter } from "@/components/ui/spend-meter";
import type { Play } from "@/lib/hand";
import { filled, pill, placeOf } from "./parts";

export function SpendMeterDemo({ values, paused, pretend }: DemoProps) {
  const [spent, setSpent] = useState(pretend ? 48.7 : 46.8);
  const [busy, setBusy] = useState(false);
  const [cut, setCut] = useState(false);
  const [rate, limit] = [Number(values.rate), Number(values.limit)];
  // so much that the limit is about eight seconds away
  const spike = Math.max(600, Math.round((limit - spent) * 45) * 10);
  return (
    <SpendMeter
      spent={spent}
      rate={busy ? spike : rate}
      limit={limit}
      onSwitch={(on, why) => setCut(!on && why === "limit")}
      sound={!pretend}
      paused={paused}
      style={filled}
    >
      <button
        type="button"
        onClick={() => {
          if (cut) {
            // the first cents of the month
            setSpent(0.1 + Math.random() / 2);
            setCut(false);
          }
          setBusy(!cut && !busy);
        }}
        style={pill}
      >
        {cut ? "New month" : busy ? "Calm down" : "Traffic spike"}
      </button>
    </SpendMeter>
  );
}

/** Sends a lot of traffic, waits until the meter cuts it off, and starts a new month. */
export const playSpendMeter: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  const on = (now: boolean) => () =>
    root.querySelector("[role=switch]")!.ariaChecked === String(now);
  await hand.wait(1800);
  await hand.move(...placeOf(root, "[data-more] button"), 1000);
  await hand.wait(300);
  hand.tap("[data-more] button");
  await hand.wait(500);
  await hand.move(0.86, 0.62, 900);
  await hand.until(on(false));
  await hand.wait(1900);
  await hand.move(...placeOf(root, "[data-more] button"), 900);
  await hand.wait(300);
  hand.tap("[data-more] button");
  await hand.wait(1500);
  await hand.move(...placeOf(root, "[role=switch]"), 900);
  await hand.wait(200);
  await hand.press(110);
  await hand.wait(2600);
};
