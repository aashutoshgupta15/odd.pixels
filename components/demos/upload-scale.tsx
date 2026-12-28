"use client";

import { useRef } from "react";
import type { DemoProps } from "@/components/demos";
import { UploadScale } from "@/components/ui/upload-scale";
import type { Play } from "@/lib/hand";
import { filled, pill, placeOf, says } from "./parts";

const SAMPLES: [string, number][] = [
  ["holiday.jpg", 6.4],
  ["report.pdf", 1.8],
  ["song.wav", 9.5],
  ["movie.mp4", 16.2],
  ["notes.txt", 0.2],
  ["poster.png", 4.1],
];
/** A file that only says it is this big. */
const sample = (n: number) => {
  const [name, size] = SAMPLES[n % SAMPLES.length];
  return Object.defineProperty(new File(["."], name), "size", { value: size * 1e6 });
};

export function UploadScaleDemo({ values, paused, pretend }: DemoProps) {
  const next = useRef(0);
  return (
    <UploadScale limit={Number(values.limit)} sound={!pretend} paused={paused} style={filled}>
      <button
        type="button"
        onClick={(e) => {
          // the same as a drop, but without the visitor's files
          const data = new DataTransfer();
          Object.defineProperty(data, "types", { value: ["Files"] });
          Object.defineProperty(data, "files", { value: [sample(next.current++)] });
          e.currentTarget.dispatchEvent(
            new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }),
          );
        }}
        style={pill}
      >
        Sample
      </button>
    </UploadScale>
  );
}

/** Puts three files on the scale and one that is too much, and takes them off again. */
export const playUploadScale: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  const files = () => root.querySelectorAll("[data-spots] button").length;
  await hand.wait(900);
  await hand.move(...placeOf(root, "[data-more] button"), 1000);
  await hand.wait(200);
  for (let i = 1; i <= 3; i++) {
    await hand.press(90);
    hand.tap("[data-more] button");
    await hand.until(() => files() === i);
    await hand.wait(800);
  }
  await hand.press(90);
  hand.tap("[data-more] button");
  await hand.until(says(root, "too much"));
  await hand.move(0.62, 0.8, 900);
  await hand.wait(3400);
  while (files()) {
    await hand.move(...placeOf(root, "[data-spots] button:last-child"), 700);
    await hand.wait(250);
    const before = files();
    await hand.press(90);
    await hand.wait(700);
    if (files() === before) hand.tap("[data-spots] button:last-child");
  }
  // the last two samples, so that the next round starts with the first one
  await hand.move(...placeOf(root, "[data-more] button"), 800);
  for (let i = 1; i <= 2; i++) {
    await hand.press(90);
    hand.tap("[data-more] button");
    await hand.until(() => files() === i);
    await hand.wait(700);
  }
  while (files()) {
    hand.tap("[data-spots] button:last-child");
    await hand.wait(400);
  }
  await hand.wait(700);
};
