import { SpotlightCard } from "@/components/ui/spotlight-card";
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
