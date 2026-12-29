"use client";

import { useSyncExternalStore } from "react";

const none: readonly string[] = [];

/** A list of components that stays in the visitor's browser, with no account and no server. */
function createList(key: string) {
  let text: string | null = null;
  let slugs = none;
  const watchers = new Set<() => void>();

  /** Reads the list again if it has changed, here or in another tab. */
  function refresh() {
    let now: string | null;
    try {
      now = localStorage.getItem(key);
    } catch {
      return; // storage is blocked: the list lasts until the page closes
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

  /** Puts a component in the list, or takes it out. */
  function set(slug: string, listed: boolean) {
    refresh();
    if (slugs.includes(slug) === listed) return;
    slugs = listed ? [...slugs, slug] : slugs.filter((s) => s !== slug);
    try {
      const next = JSON.stringify(slugs);
      localStorage.setItem(key, next);
      text = next;
    } catch {
      // full or blocked: it still works until the page closes
    }
    watchers.forEach((tell) => tell());
  }

  return {
    set,
    /** Every slug in the list. Empty on the server and until the page has started. */
    useAll: () =>
      useSyncExternalStore(
        watch,
        () => slugs,
        () => none,
      ),
    useHas: (slug: string) =>
      useSyncExternalStore(
        watch,
        () => slugs.includes(slug),
        () => false,
      ),
  };
}

export const favourites = createList("oddpixels:favourites");

/** Components whose code the visitor has copied. */
export const used = createList("oddpixels:used");
