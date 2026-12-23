import type { ComponentType } from "react";
import type { Values } from "@/lib/usage";
import { SpotlightCardDemo } from "./spotlight-card";

/** One live demo for each component, by slug. */
export const demos: Record<string, ComponentType<{ values: Values }>> = {
  "spotlight-card": SpotlightCardDemo,
};

export function Demo({ slug, values }: { slug: string; values: Values }) {
  const Live = demos[slug];
  return (
    <div className="demo">
      <Live values={values} />
    </div>
  );
}
