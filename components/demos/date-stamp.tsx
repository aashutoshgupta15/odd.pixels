import type { DemoProps } from "@/components/demos";
import { DateStamp } from "@/components/ui/date-stamp";
import type { Play } from "@/lib/hand";

export function DateStampDemo({ values, paused, pretend }: DemoProps) {
  return (
    <DateStamp
      title={String(values.title)}
      defaultValue="2026-12-28"
      sound={!pretend}
      paused={paused}
      style={{ height: "100%", aspectRatio: "auto", fontFamily: "var(--body)" }}
    />
  );
}

/** Rolls the day and the month, and prints the date. */
export const playDateStamp: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  /** A place on a band, this many lines above its middle. */
  const on = (band: number, lines: number): [number, number] => {
    const all = root.getBoundingClientRect();
    const box = root.querySelectorAll("[role=spinbutton]")[band].getBoundingClientRect();
    const x = box.left - all.left + box.width * 0.55;
    const y = box.top - all.top + box.height * (0.55 - lines);
    return [x / all.width, y / all.height];
  };
  const stamp = async () => {
    // the knob is above the band in the middle
    await hand.move(...on(1, 4.3), 900);
    await hand.wait(350);
    await hand.press(120);
    await hand.wait(3600);
  };
  await hand.wait(1300);
  await hand.move(...on(0, -0.4), 900);
  await hand.drag(...on(0, 1.4), 700);
  await hand.wait(900);
  await hand.move(...on(1, 0.9), 700);
  for (let i = 0; i < 3; i++) {
    await hand.press(90);
    await hand.wait(420);
  }
  await hand.wait(500);
  await stamp();
  await hand.move(...on(1, -0.4), 900);
  await hand.drag(...on(1, 1.9), 800);
  await hand.wait(900);
  await stamp();
};
