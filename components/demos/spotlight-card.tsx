import { SpotlightCard } from "@/components/ui/spotlight-card";
import type { Play } from "@/lib/hand";
import type { Values } from "@/lib/usage";

export function SpotlightCardDemo({ values }: { values: Values }) {
  return (
    <SpotlightCard
      radius={Number(values.radius)}
      under={<small>{values.under}</small>}
      style={{ height: "100%" }}
    >
      {values.front}
    </SpotlightCard>
  );
}

/** Looks around with the light, opens the card, reads it, and closes it again. */
export const playSpotlightCard: Play = async (hand) => {
  await hand.move(0.28, 0.62, 1300);
  await hand.move(0.7, 0.66, 1500);
  await hand.move(0.5, 0.82, 700);
  await hand.wait(250);
  await hand.press(140);
  await hand.wait(1900);
  await hand.press(140);
  await hand.wait(700);
  await hand.move(0.84, 0.8, 900);
};
