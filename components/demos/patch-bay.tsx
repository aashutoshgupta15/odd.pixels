"use client";

import { useEffect, useState } from "react";
import type { DemoProps } from "@/components/demos";
import { PatchBay, type PatchLink } from "@/components/ui/patch-bay";
import type { Play } from "@/lib/hand";
import { filled, pill, placeOf, says } from "./parts";

const APPS = ["Mail", "Chat", "Calendar", "Drive", "Tasks", "Notes", "Forms", "Design"];
/** The one that is signed out at first, so that there is something to push. */
const LOST = "Drive";
const LINKS: PatchLink[] = [
  ["Mail", "Calendar"],
  ["Drive", "Tasks"],
];

export function PatchBayDemo({ values, paused, pretend }: DemoProps) {
  const [links, setLinks] = useState(LINKS);
  const [login, setLogin] = useState<"out" | "asks" | "in">("out");
  useEffect(() => {
    if (login !== "asks" || paused) return;
    // pretends to be the window where people sign in
    const id = setTimeout(() => setLogin("in"), 1100);
    return () => clearTimeout(id);
  }, [login, paused]);

  return (
    <PatchBay
      apps={APPS.slice(0, Number(values.apps)).map((name) => ({
        id: name,
        name,
        expired: name === LOST && login !== "in",
      }))}
      links={links}
      onLinks={setLinks}
      onSignIn={() => setLogin("asks")}
      sound={!pretend}
      paused={paused}
      style={filled}
    >
      <button
        type="button"
        onClick={() => {
          setLinks(LINKS);
          setLogin("out");
        }}
        style={pill}
      >
        Start over
      </button>
    </PatchBay>
  );
}

/** Signs in again, pulls a cable from one app to another, and takes it away with two clicks. */
export const playPatchBay: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  /** The upper part of a tile, where its name is. */
  const tile = (app: number) => placeOf(root, `[data-spots] button:nth-child(${app})`, 0.5, 0.3);
  await hand.wait(1100);
  await hand.move(...tile(4), 1100);
  await hand.wait(300);
  await hand.press(110);
  await hand.until(says(root, "is back"));
  await hand.wait(1100);
  await hand.move(...tile(2), 900);
  await hand.wait(200);
  await hand.drag(...tile(6), 1300);
  await hand.wait(1700);
  await hand.press(110);
  await hand.wait(300);
  await hand.move(...tile(2), 1000);
  await hand.wait(300);
  await hand.press(110);
  await hand.wait(1800);
  await hand.move(...placeOf(root, "[data-more] button"), 900);
  await hand.wait(200);
  hand.tap("[data-more] button");
  await hand.wait(1200);
};
