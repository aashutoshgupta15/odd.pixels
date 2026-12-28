"use client";

import { useState } from "react";
import { toggleFavourite, useIsFavourite } from "@/lib/favourites";

/** A heart in pixels. It fills up when it's inside something with `data-saved`. */
export function HeartIcon() {
  return (
    <svg className="heart" viewBox="0 0 9 8" shapeRendering="crispEdges" aria-hidden="true">
      <path className="full" d="M1 1h2v1h3v-1h2v3h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z" />
      <path d="M1 0h2v1h-2zM6 0h2v1h-2zM0 1h1v3h-1zM3 1h1v1h-1zM5 1h1v1h-1zM8 1h1v3h-1zM4 2h1v1h-1zM1 4h1v1h-1zM7 4h1v1h-1zM2 5h1v1h-1zM6 5h1v1h-1zM3 6h1v1h-1zM5 6h1v1h-1zM4 7h1v1h-1z" />
    </svg>
  );
}

/** Saves a component in the visitor's browser. On a card it's only the heart. */
export function Heart({ slug, name, words }: { slug: string; name: string; words?: boolean }) {
  const saved = useIsFavourite(slug);
  // Hearts that were already saved are simply full when the page opens. Only a tap plays.
  const [tapped, setTapped] = useState(false);

  return (
    <button
      className={words ? "keep words" : "keep"}
      type="button"
      aria-label={words ? undefined : `Favourite ${name}`}
      aria-pressed={words ? undefined : saved}
      data-saved={saved || undefined}
      data-tapped={tapped || undefined}
      onClick={() => {
        setTapped(true);
        toggleFavourite(slug);
      }}
    >
      <HeartIcon />
      {words && (saved ? "In your favourites" : "Add to favourites")}
    </button>
  );
}
