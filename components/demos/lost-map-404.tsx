import { LostMap404 } from "@/components/ui/lost-map-404";
import type { Play } from "@/lib/hand";
import type { Values } from "@/lib/usage";

export function LostMap404Demo({ values, paused }: { values: Values; paused?: boolean }) {
  return (
    <LostMap404
      title={String(values.title)}
      banner={String(values.banner)}
      duration={Number(values.duration)}
      paused={paused}
      homeHref="/#components"
      style={{ height: "100%", minHeight: 0, border: "1px solid #212121" }}
    />
  );
}

/** Watches the drive, throws some paper on the way, and plays it again once the car is home. */
export const playLostMap404: Play = async (hand) => {
  await hand.until((scene) => scene.dataset.phase === "driving");
  await hand.move(0.3, 0.6, 1400);
  await hand.wait(1200);
  await hand.press(120);
  await hand.move(0.72, 0.5, 2600);
  await hand.until((scene) => scene.dataset.phase === "home");
  await hand.wait(1600);
  await hand.press(120);
  await hand.wait(2400);
  hand.tap("button");
  await hand.until((scene) => scene.dataset.phase === "opening");
};
