import type { ComponentType } from "react";
import type { Play } from "@/lib/hand";
import type { Values } from "@/lib/usage";
import { HoldToScribbleDemo, playHoldToScribble } from "./hold-to-scribble";
import { SpotlightCardDemo, playSpotlightCard } from "./spotlight-card";

/** One live demo for each component, by slug. */
export const demos: Record<string, ComponentType<{ values: Values }>> = {
  "spotlight-card": SpotlightCardDemo,
  "hold-to-scribble": HoldToScribbleDemo,
};

/** How each demo plays by itself on the first page, by slug. */
export const plays: Record<string, Play> = {
  "spotlight-card": playSpotlightCard,
  "hold-to-scribble": playHoldToScribble,
};

export function Demo({ slug, values }: { slug: string; values: Values }) {
  const Live = demos[slug];
  return (
    <div className="demo">
      <Live values={values} />
    </div>
  );
}
