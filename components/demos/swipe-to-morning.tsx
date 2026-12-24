import { SwipeToMorning } from "@/components/ui/swipe-to-morning";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

export function SwipeToMorningDemo({ values, paused, pretend }: DemoProps) {
  return (
    <div className="paper" style={{ padding: "0 min(24px, 4%)" }}>
      <SwipeToMorning
        label={String(values.label)}
        doneLabel={String(values.doneLabel)}
        resetAfter={pretend ? 5200 : 7000}
        paused={paused}
        style={{ fontFamily: "var(--display)" }}
      />
    </div>
  );
}

/** Watches the words being written, draws a line under them, and pulls the squeegee across. */
export const playSwipeToMorning: Play = async (hand) => {
  await hand.until((glass) => glass.dataset.state === "ready");
  await hand.move(0.42, 0.63, 1500);
  await hand.wait(700);
  await hand.drag(0.76, 0.6, 700);
  await hand.wait(300);
  await hand.move(0.2, 0.5, 900);
  await hand.wait(250);
  await hand.drag(0.9, 0.5, 2300);
  await hand.move(0.8, 0.84, 900);
  await hand.wait(2600);
};
