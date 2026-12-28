"use client";

import { useEffect, useState } from "react";
import type { DemoProps } from "@/components/demos";
import { OffTheHook, type HookNotice } from "@/components/ui/off-the-hook";
import type { Play } from "@/lib/hand";
import { filled, placeOf } from "./parts";

const CHANNELS = ["Mail", "Chat", "Calls", "Tasks", "Bank", "News"];
const NEWS: [string, string][] = [
  ["Mail", "Your parcel is on its way"],
  ["Chat", "Are you coming on Friday?"],
  ["Mail", "Your ticket for the 9:40 train"],
  ["Calls", "You missed a call from home"],
  ["Tasks", "Water the plants"],
  ["Bank", "Your rent is paid"],
  ["Chat", "Look at this sunset!"],
  ["News", "It will rain tomorrow"],
  ["Calls", "New voice message, 0:42"],
];

export function OffTheHookDemo({ values, paused, pretend }: DemoProps) {
  const channels = CHANNELS.slice(0, Number(values.channels));
  const [items, setItems] = useState<HookNotice[]>([]);
  const count = channels.length;
  useEffect(() => {
    if (paused) return;
    const list = NEWS.filter(([channel]) => CHANNELS.indexOf(channel) < count);
    // somebody always wants something
    const id = setInterval(
      () =>
        setItems((before) => {
          const n = Number(before.at(-1)?.id ?? 0) + 1;
          const [channel, text] = list[(n - 1) % list.length];
          return [...before.slice(-40), { id: n, channel, text }];
        }),
      pretend ? 1900 : 3600,
    );
    return () => clearInterval(id);
  }, [paused, pretend, count]);
  return (
    <OffTheHook channels={channels} items={items} sound={!pretend} paused={paused} style={filled} />
  );
}

/** Lifts the receiver, looks at what waits on one key, and hangs up again. */
export const playOffTheHook: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  const grip = () => placeOf(root, "[data-spots] button", 0.5, 0.3);
  const missed = (key: number) =>
    root.querySelector(`[data-spots] button:nth-child(${key})`)!.textContent!.includes("missed");
  await hand.move(0.3, 0.75, 700);
  await hand.until(() => !!root.querySelector("li"));
  await hand.wait(700);
  await hand.move(...grip(), 900);
  await hand.wait(200);
  await hand.press(110);
  await hand.wait(1500);
  await hand.until(() => [2, 3, 4].filter(missed).length > 1);
  const key = [3, 2, 4].find(missed)!;
  await hand.move(...placeOf(root, `[data-spots] button:nth-child(${key})`), 1000);
  await hand.wait(300);
  await hand.press(110);
  await hand.wait(2600);
  await hand.move(...grip(), 1000);
  await hand.wait(200);
  await hand.press(110);
  await hand.wait(900);
  await hand.move(0.2, 0.85, 900);
  await hand.wait(3000);
};
