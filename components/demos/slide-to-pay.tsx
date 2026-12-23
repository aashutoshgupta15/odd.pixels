import { SlideToPay } from "@/components/ui/slide-to-pay";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

export function SlideToPayDemo({ values, paused, pretend }: DemoProps) {
  return (
    <div className="paper" style={{ containerType: "inline-size", paddingBottom: "4%" }}>
      <SlideToPay
        amount={String(values.amount)}
        label={String(values.label)}
        heading={String(values.heading)}
        symbol={String(values.symbol)}
        resetAfter={pretend ? 3200 : 5000}
        paused={paused}
        style={{
          fontFamily: "var(--body)",
          textAlign: "left",
          fontSize: pretend ? "clamp(10px, 3.6cqi, 32px)" : "clamp(10px, 3.6cqi, 26px)",
        }}
      />
    </div>
  );
}

/** Waits for the bill, tugs at the coin, changes its mind, then pays and watches the receipt. */
export const playSlideToPay: Play = async (hand) => {
  await hand.move(0.19, 0.6, 1500);
  await hand.wait(500);
  await hand.drag(0.42, 0.62, 700);
  await hand.wait(300);
  await hand.move(0.19, 0.6, 900);
  await hand.wait(250);
  await hand.drag(0.88, 0.62, 1500);
  await hand.move(0.62, 0.9, 900);
  await hand.wait(4700);
};
