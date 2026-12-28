import type { DemoProps } from "@/components/demos";
import { bicycle, WordsThatPoint } from "@/components/ui/words-that-point";
import type { Play } from "@/lib/hand";

export function WordsThatPointDemo({ values, paused }: DemoProps) {
  return (
    <WordsThatPoint
      text={String(values.text)}
      drawing={bicycle}
      paused={paused}
      style={{ height: "100%", fontFamily: "var(--body)" }}
    />
  );
}

/** Points at three words and at a wheel, and then the bike rides away and comes back. */
export const playWordsThatPoint: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return !!one.querySelector("[data-field]");
  });
  /** Moves to a place in an element, from 0 to 1. */
  const to = async (selector: string, x: number, y: number, ms: number) => {
    const all = root.getBoundingClientRect();
    const box = root.querySelector(selector)!.getBoundingClientRect();
    const left = (box.left - all.left + box.width * x) / all.width;
    await hand.move(left, (box.top - all.top + box.height * y) / all.height, ms);
  };
  await hand.wait(4700);
  await to("[data-part=pedal]", 0.5, 0.6, 1000);
  await hand.wait(2600);
  await to("[data-part=brake]", 0.5, 0.6, 800);
  await hand.wait(2300);
  await to("[data-part=bell]", 0.5, 0.6, 700);
  await hand.wait(1900);
  await to("[data-field]", 0.5, 0.99, 900);
  await hand.wait(700);
  await to("[data-part='!']", 0.5, 0.6, 1000);
  await hand.wait(700);
  await hand.press(120);
  await hand.wait(700);
  await to("[data-field]", 0.5, 0.99, 900);
  await hand.wait(5200);
};
