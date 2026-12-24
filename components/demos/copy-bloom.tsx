import { CopyBloom } from "@/components/ui/copy-bloom";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

export function CopyBloomDemo({ values, paused, pretend }: DemoProps) {
  return (
    <div className="paper" style={{ padding: "0 24px" }}>
      <CopyBloom
        text={String(values.text)}
        doneLabel={String(values.doneLabel)}
        resetAfter={Number(values.show) * 1000}
        paused={paused}
        copy={pretend ? () => true : undefined}
      />
    </div>
  );
}

/** Copies the text, and steps aside to watch the flower open and close. */
export const playCopyBloom: Play = async (hand) => {
  await hand.until((button) => button.dataset.state === "idle");
  await hand.move(0.5, 0.53, 1000);
  await hand.wait(300);
  await hand.press(120);
  await hand.move(0.86, 0.88, 600);
  await hand.wait(1500);
  await hand.until((button) => button.dataset.state === "idle");
  await hand.wait(1200);
};
