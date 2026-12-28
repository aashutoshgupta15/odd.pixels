"use client";

import { useSyncExternalStore } from "react";

// Favourites stay in the visitor's browser: a list of slugs, with no account and no server.
const key = "oddpixels:favourites";
const none: readonly string[] = [];

let text: string | null = null;
let slugs = none;
const watchers = new Set<() => void>();

/** Reads the list again if it has changed, here or in another tab. */
function refresh() {
  let now: string | null;
  try {
    now = localStorage.getItem(key);
  } catch {
    return; // storage is blocked: favourites last until the page closes
  }
  if (now === text) return;
  text = now;
  try {
    const list: unknown = JSON.parse(now ?? "[]");
    slugs = Array.isArray(list) ? list.filter((slug) => typeof slug === "string") : none;
  } catch {
    slugs = none;
  }
}

function announce() {
  refresh();
  watchers.forEach((tell) => tell());
}

function watch(tell: () => void) {
  if (!watchers.size) {
    refresh();
    addEventListener("storage", announce);
    // a page that comes back with the back button may have missed a change
    addEventListener("pageshow", announce);
  }
  watchers.add(tell);
  return () => {
    watchers.delete(tell);
    if (watchers.size) return;
    removeEventListener("storage", announce);
    removeEventListener("pageshow", announce);
  };
}

/** Saves a component, or takes it out again. */
export function toggleFavourite(slug: string) {
  refresh();
  slugs = slugs.includes(slug) ? slugs.filter((s) => s !== slug) : [...slugs, slug];
  try {
    const next = JSON.stringify(slugs);
    localStorage.setItem(key, next);
    text = next;
  } catch {
    // full or blocked: it still works until the page closes
  }
  watchers.forEach((tell) => tell());
}

/** The saved slugs. Empty on the server and until the page has started. */
export function useFavourites() {
  return useSyncExternalStore(
    watch,
    () => slugs,
    () => none,
  );
}

export function useIsFavourite(slug: string) {
  return useSyncExternalStore(
    watch,
    () => slugs.includes(slug),
    () => false,
  );
}
