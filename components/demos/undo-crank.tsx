"use client";

import type { DemoProps } from "@/components/demos";
import { UndoCrank, useUndo } from "@/components/ui/undo-crank";
import type { Play } from "@/lib/hand";
import { filled, placeOf } from "./parts";

const HISTORY = [
  "Party",
  "Party on Friday",
  "Party on Friday at 8",
  "Dinner on Friday at 8",
  "Dinner on Friday at 8 with cake",
];

export function UndoCrankDemo({ paused, pretend }: DemoProps) {
  const text = useUndo(HISTORY);
  return (
    <UndoCrank
      steps={text.steps}
      index={text.index}
      onIndex={text.go}
      sound={!pretend}
      paused={paused}
      style={filled}
    >
      <input
        aria-label="Invitation"
        value={text.value}
        onChange={(e) => text.set(e.target.value)}
        onKeyDown={text.onKeyDown}
        style={{
          boxSizing: "border-box",
          width: "100%",
          height: 52,
          padding: "0 22px",
          border: 0,
          borderRadius: 26,
          background: "#FBF9F5",
          color: "#141210",
          font: "600 clamp(16px, 13px + 0.7vw, 20px)/1 var(--body)",
          letterSpacing: "normal",
        }}
      />
    </UndoCrank>
  );
}

/** Types two more words, undoes them click by click, and winds them back on. */
export const playUndoCrank: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  const input = root.querySelector("input")!;
  const write = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  const type = async (words: string) => {
    for (const letter of words) {
      // so that React hears it too
      write.call(input, input.value + letter);
      input.dispatchEvent(new InputEvent("input", { bubbles: true }));
      await hand.wait(110);
    }
  };
  const knob = () => placeOf(root, "[role=slider]", 0.5, 0.6);
  await hand.wait(900);
  await hand.move(...placeOf(root, "input", 0.7), 900);
  await hand.press(90);
  await type(" and");
  await type(" music");
  await hand.wait(900);
  // back, one click for each edit
  const places: [number, number][] = [];
  for (let i = 0; i < 5; i++) {
    await hand.move(...knob(), i ? 380 : 900);
    places.push(knob());
    await hand.press(90);
    await hand.wait(380);
  }
  places.push(knob());
  await hand.wait(900);
  // and forward again, around the reel
  for (const place of [3, 1, 0]) {
    await hand.move(...knob(), 420);
    await hand.drag(...places[place], place ? 700 : 420);
    await hand.wait(250);
  }
  await hand.wait(1700);
  // the next round starts with the same words
  for (let i = 0; i < 9 && input.value !== HISTORY.at(-1); i++) {
    await hand.move(...knob(), 500);
    await hand.press(90);
    await hand.wait(450);
  }
};
