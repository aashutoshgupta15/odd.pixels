import { HoldToDelete } from "@/components/ui/hold-to-delete";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

export function HoldToDeleteDemo({ values }: DemoProps) {
  return (
    <div className="paper">
      <HoldToDelete
        label={String(values.label)}
        hold={Number(values.seconds) * 1000}
        resetAfter={3400}
      />
    </div>
  );
}

/** Lets go once, so every grain flies back, and then holds on until nothing is left. */
export const playHoldToDelete: Play = async (hand) => {
  await hand.until((button) => button.dataset.state === "idle");
  await hand.move(0.56, 0.52, 900);
  await hand.wait(300);
  await hand.press(1150);
  await hand.wait(1500);
  await hand.press(2600);
  await hand.move(0.8, 0.84, 900);
  await hand.until((button) => button.dataset.state === "idle");
  await hand.wait(1300);
};
