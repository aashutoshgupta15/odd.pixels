import { HoldToScribble } from "@/components/ui/hold-to-scribble";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

export function HoldToScribbleDemo({ values, pretend }: DemoProps) {
  const size = "clamp(26px, 3vw, 36px)";
  return (
    <div className="paper">
      <HoldToScribble
        label={String(values.label)}
        duration={Number(values.duration)}
        resetAfter={3600}
        // on a card it leaves room at both sides
        style={{ fontSize: pretend ? `min(${size}, var(--wide) * 0.085px)` : size }}
      />
    </div>
  );
}

/** Waits for the pencil to finish drawing, holds the button until it is gone, and moves away. */
export const playHoldToScribble: Play = async (hand) => {
  await hand.until((button) => button.dataset.phase === "idle");
  await hand.move(0.56, 0.54, 900);
  await hand.wait(200);
  await hand.press(2100);
  await hand.move(0.8, 0.84, 900);
  await hand.wait(2000);
};
