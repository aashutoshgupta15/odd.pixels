"use client";

import type { DemoProps } from "@/components/demos";
import { Gulp, type GulpFile, type GulpOptions } from "@/components/ui/gulp";
import type { Play } from "@/lib/hand";
import { filled, says } from "./parts";

const SAMPLES: GulpFile[] = [
  { name: "holiday.jpg", size: 6.4e6 },
  { name: "movie.mp4", size: 340e6 },
  { name: "song.wav", size: 48e6 },
  { name: "thesis.pdf", size: 12e6 },
];
/** The ones whose upload has failed once. The second try goes through. */
const failed = new WeakSet<object>();

/** An upload that isn't one: nothing leaves the browser. */
const pretendToSend: GulpOptions["onUpload"] = (file, { progress, signal }) =>
  new Promise<void>((done, fail) => {
    const seconds = 3 + Math.log2(1 + file.size / 1e6) * 0.7;
    const breaks = file.name === "song.wav" && !failed.has(file);
    let part = 0;
    const clock = setInterval(() => {
      part += (0.1 / seconds) * (0.4 + Math.random() * 1.2);
      progress(part);
      if (breaks && part > 0.45) {
        clearInterval(clock);
        failed.add(file);
        fail(new Error("lost the connection. Try it again."));
      } else if (part >= 1) {
        clearInterval(clock);
        failed.delete(file);
        done();
      }
    }, 100);
    signal.addEventListener("abort", () => clearInterval(clock));
  });

export function GulpDemo({ values, paused }: DemoProps) {
  const limit = Number(values.limit);
  return (
    <Gulp
      onUpload={pretendToSend}
      check={(file) => (file.size > limit * 1e6 ? `is too big. The limit is ${limit} MB.` : null)}
      samples={SAMPLES}
      paused={paused}
      style={filled}
    />
  );
}

/** Feeds it a photo, offers a movie that is too big, and gives it a song that comes up again. */
export const playGulp: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  /** The middle of a sample card. */
  const card = (n: number): [number, number] => {
    const { clientWidth: w, clientHeight: h } = root;
    const foot = root.querySelector<HTMLElement>("[data-foot]")!.offsetHeight;
    // as the component fits its picture into the box
    const unit = Math.min((h - foot) / 7.65, w / 8.15);
    return [0.5 + ((n - 1.5) * 1.36 * unit) / w, 0.5 + (2.7 * unit - foot / 2) / h];
  };
  const mouth: [number, number] = [card(1)[0] - 0.02, 0.13];
  await hand.wait(2200);
  await hand.move(...card(0), 1000);
  await hand.wait(250);
  await hand.drag(...mouth, 1300);
  await hand.move(0.7, 0.62, 800);
  await hand.wait(1500);
  await hand.move(...card(1), 900);
  await hand.wait(200);
  await hand.drag(mouth[0] + 0.03, mouth[1] + 0.12, 1300);
  await hand.wait(900);
  await hand.move(...card(2), 800);
  await hand.wait(250);
  await hand.press(100);
  await hand.move(0.8, 0.66, 700);
  await hand.until(says(root, "connection"));
  await hand.wait(1700);
  await hand.move(...card(2), 800);
  await hand.press(100);
  await hand.move(0.86, 0.7, 700);
  await hand.until(says(root, "song.wav is uploaded"));
  await hand.wait(4200);
};
