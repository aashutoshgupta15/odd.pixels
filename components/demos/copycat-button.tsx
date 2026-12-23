import { CopycatButton } from "@/components/ui/copycat-button";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

export function CopycatButtonDemo({ values, paused, pretend }: DemoProps) {
  return (
    <div className="paper" style={{ containerType: "inline-size", paddingBottom: "6%" }}>
      <CopycatButton
        value={String(values.value)}
        resetAfter={Number(values.show) * 1000}
        paused={paused}
        copy={pretend ? () => true : undefined}
        style={{
          fontFamily: "var(--body)",
          fontSize: pretend ? "clamp(13px, 5.4cqi, 26px)" : "clamp(13px, 4.2cqi, 30px)",
        }}
      />
    </div>
  );
}

/** Lets the cat watch the hand, copies the text, copies it again, and wanders off. */
export const playCopycatButton: Play = async (hand) => {
  await hand.move(0.2, 0.3, 1200);
  await hand.move(0.24, 0.66, 1000);
  await hand.wait(300);
  await hand.press(120);
  await hand.wait(1700);
  await hand.press(120);
  await hand.wait(1400);
  await hand.move(0.44, 0.9, 1000);
  await hand.wait(2600);
};
