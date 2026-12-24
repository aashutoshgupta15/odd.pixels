import { StretchNumber } from "@/components/ui/stretch-number";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

export function StretchNumberDemo({ values, paused, pretend }: DemoProps) {
  return (
    <div className="paper" style={{ padding: pretend ? "0 16%" : "0 clamp(24px, 8%, 120px)" }}>
      <StretchNumber
        label={String(values.label)}
        max={Number(values.max)}
        step={Number(values.step)}
        defaultValue={42}
        paused={paused}
        style={{ fontFamily: "var(--body)" }}
      />
    </div>
  );
}

/** Stretches the number past its end, pushes it back together, and leaves it in between. */
export const playStretchNumber: Play = async (hand) => {
  await hand.wait(900);
  await hand.move(0.5, 0.55, 900);
  await hand.wait(250);
  await hand.drag(0.97, 0.52, 1300);
  await hand.wait(900);
  await hand.move(0.78, 0.56, 700);
  await hand.wait(150);
  await hand.drag(0.22, 0.58, 1300);
  await hand.wait(500);
  await hand.drag(0.5, 0.55, 900);
  await hand.move(0.72, 0.9, 700);
  await hand.wait(1300);
};
