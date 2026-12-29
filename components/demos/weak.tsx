"use client";

import { useState } from "react";
import type { DemoProps } from "@/components/demos";
import { Weak } from "@/components/ui/weak";
import type { Play } from "@/lib/hand";
import { filled, placeOf } from "./parts";

export function WeakDemo({ values, paused }: DemoProps) {
  const [password, setPassword] = useState("");
  return (
    <Weak
      value={password}
      onChange={setPassword}
      speed={10 ** Number(values.speed)}
      label={String(values.label)}
      // a name of its own, so that nobody's browser offers to save what they try here
      name="try-a-password"
      paused={paused}
      style={filled}
    />
  );
}

/** Types a weak password, makes it better until it is steel, and drops the ball on it. */
export const playWeak: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  const input = root.querySelector("input")!;
  const word = () => root.querySelector("[role=status] i")!.textContent;
  await hand.wait(1500);
  await hand.move(...placeOf(root, "[data-field] button"), 900);
  await hand.wait(200);
  if (input.type === "password") hand.tap("[data-field] button");
  await hand.move(0.72, 0.68, 600);
  await hand.type("monkey", 190);
  await hand.wait(1500);
  // up with the ball, and down again on jelly
  await hand.move(0.5, 0.4, 700);
  await hand.drag(0.53, 0.14, 700);
  await hand.wait(1800);
  await hand.move(0.8, 0.66, 600);
  await hand.type(" juggles", 170);
  await hand.until(() => word() !== "weak. ");
  await hand.wait(1600);
  await hand.type(" 9 kiwis", 170);
  await hand.wait(2000);
  // the same on steel
  await hand.move(0.51, 0.34, 700);
  await hand.drag(0.47, 0.12, 600);
  await hand.wait(1900);
  await hand.move(0.84, 0.7, 700);
  for (let text = input.value; text;) {
    text = text.slice(0, -1);
    input.value = text;
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await hand.wait(60);
  }
  await hand.wait(1300);
};
