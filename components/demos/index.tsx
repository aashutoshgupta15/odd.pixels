import type { ComponentType } from "react";
import type { Play } from "@/lib/hand";
import type { Values } from "@/lib/usage";
import { HoldToScribbleDemo, playHoldToScribble } from "./hold-to-scribble";
import { LostMap404Demo, playLostMap404 } from "./lost-map-404";
import { SpotlightCardDemo, playSpotlightCard } from "./spotlight-card";

/** One live demo for each component, by slug. */
export const demos: Record<string, ComponentType<{ values: Values; paused?: boolean }>> = {
  "spotlight-card": SpotlightCardDemo,
  "hold-to-scribble": HoldToScribbleDemo,
  "lost-map-404": LostMap404Demo,
};

/** How each demo plays by itself on the first page, by slug. */
export const plays: Record<string, Play> = {
  "spotlight-card": playSpotlightCard,
  "hold-to-scribble": playHoldToScribble,
  "lost-map-404": playLostMap404,
};

/** `paused` stops demos that move by themselves. The others only move when they are used. */
export function Demo({ slug, values, paused }: { slug: string; values: Values; paused?: boolean }) {
  const Live = demos[slug];
  return (
    <div className="demo">
      <Live values={values} paused={paused} />
    </div>
  );
}
