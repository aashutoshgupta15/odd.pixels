"use client";

import { useEffect, useState } from "react";
import { type Note, SecondThoughts } from "@/components/ui/second-thoughts";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

const NOTES: Note[] = [
  { id: "logo", title: "Make the logo bigger", detail: "Third time this week" },
  { id: "final", title: "Rename final-v7-final", detail: "It is never the final one" },
  { id: "centre", title: "Learn to centre a div", detail: "By Friday" },
  { id: "dark", title: "Add dark mode", detail: "To the dark mode" },
];

export function SecondThoughtsDemo({ values, paused, pretend }: DemoProps) {
  const all = pretend ? NOTES.slice(0, 3) : NOTES;
  const [notes, setNotes] = useState(all);
  const refill = pretend ? notes.length < all.length : notes.length === 0;

  // On the page, new notes come in once they have all been deleted.
  useEffect(() => {
    if (!refill || paused) return;
    const timer = setTimeout(() => setNotes(all), pretend ? 1600 : 2600);
    return () => clearTimeout(timer);
  });

  const list = (
    <SecondThoughts
      notes={notes}
      onDelete={(note) => setNotes((now) => now.filter((one) => one.id !== note.id))}
      duration={pretend ? 5500 : Number(values.seconds) * 1000}
      hint={String(values.hint)}
      paused={paused}
      style={{ margin: "0 auto", fontFamily: "var(--body)" }}
    />
  );
  return <div className={pretend ? "paper desk small" : "paper desk"}>{list}</div>;
}

/** Deletes a note, thinks again and undoes it, then lets another one roll all the way down. */
export const playSecondThoughts: Play = async (hand) => {
  await hand.wait(500);
  await hand.move(0.885, 0.16, 1500);
  await hand.wait(250);
  await hand.press(120);
  hand.tap("li:nth-child(1) [data-delete]");
  await hand.move(0.72, 0.86, 1000);
  await hand.wait(1500);
  await hand.move(0.845, 0.637, 900);
  await hand.wait(150);
  await hand.press(120);
  hand.tap("[data-undo]");
  await hand.wait(1700);
  await hand.move(0.885, 0.316, 900);
  await hand.wait(250);
  await hand.press(120);
  hand.tap("li:nth-child(2) [data-delete]");
  await hand.move(0.45, 0.9, 1200);
  await hand.until((list) => list.querySelectorAll("li").length === 2);
  await hand.until((list) => list.querySelectorAll("li").length === 3);
  await hand.wait(1500);
};
