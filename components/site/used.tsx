"use client";

import { used } from "@/lib/lists";

/** A tick in pixels. */
export function TickIcon() {
  return (
    <svg className="tick" viewBox="0 0 9 8" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M8 1h1v2h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-1h1v1h1v1h1v-1h1v-1h1v-1h1v-1h1z" />
    </svg>
  );
}

/** Shows on a card once the visitor has copied the component's code. */
export function UsedMark({ slug }: { slug: string }) {
  if (!used.useHas(slug)) return null;
  return (
    <span className="mark" role="img" aria-label="You’ve used this" title="You’ve used this">
      <TickIcon />
    </span>
  );
}

/** Copying the code ticks this by itself. It can also be ticked, or cleared, by hand. */
export function UsedButton({ slug }: { slug: string }) {
  const ticked = used.useHas(slug);
  return (
    <button
      className="keep words"
      type="button"
      data-used={ticked || undefined}
      onClick={() => used.set(slug, !ticked)}
    >
      <TickIcon />
      {ticked ? "Used by you" : "Mark as used"}
    </button>
  );
}
