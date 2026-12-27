"use client";

import { type ReactNode, useMemo } from "react";
import type { DemoProps } from "@/components/demos";
import { Marbled, MissingOTabs } from "@/components/ui/missing-o-tabs";
import type { Play } from "@/lib/hand";

const COLORS = [
  { color: "#F4EFE6" },
  { color: "#FFC83D" },
  { color: "#2F5BFF", ink: "#FFFFFF" },
  { color: "#FF9EC4" },
];

/** What a small, made-up bakery has to say. */
const PAGES = [
  { title: "Good dough, slow mornings", text: "Open from seven until the shelf is empty." },
  { title: "Four loaves, one oven", text: "Sourdough, rye, focaccia and a very big bun." },
  { title: "Born on a food cart", text: "Now with a door, a roof and room for two." },
  { title: "Order before noon", text: "We bake it tonight. You pick it up tomorrow." },
];

const page = (i: number): ReactNode => (
  <div style={{ padding: "0 5cqw 5cqh" }}>
    <h2
      style={{
        maxWidth: "11em",
        margin: 0,
        fontFamily: "inherit",
        fontSize: "clamp(30px, min(8.4cqw, 17cqh), 92px)",
        fontWeight: 900,
        lineHeight: 0.98,
        letterSpacing: "-0.035em",
        textAlign: "start",
      }}
    >
      <Marbled>{PAGES[i].title}</Marbled>
    </h2>
    <p
      style={{
        margin: "4cqh 0 0",
        fontSize: "clamp(15px, 1.7cqw, 20px)",
        fontWeight: 500,
        lineHeight: 1.45,
        textAlign: "start",
      }}
    >
      {PAGES[i].text}
    </p>
  </div>
);

export function MissingOTabsDemo({ values, paused }: DemoProps) {
  const words = String(values.words);
  const tabs = useMemo(() => {
    const labels = words
      .split(",")
      .map((word) => word.trim())
      .filter(Boolean);
    const all = labels.length ? labels.slice(0, 6) : ["Home"];
    return all.map((label, i) => ({ label, page: page(i % 4), ...COLORS[i % 4] }));
  }, [words]);
  return (
    <MissingOTabs
      tabs={tabs}
      paused={paused}
      style={{ height: "100%", border: "1px solid #212121", fontFamily: "var(--body)" }}
    />
  );
}

/** Opens the last page, then the ones on the way back, and throws the marble once. */
export const playMissingOTabs: Play = async (hand) => {
  await hand.until((root) => !!root.querySelector("[role=tab]"));
  await hand.wait(1700);
  await hand.move(0.9, 0.17, 1200);
  await hand.wait(350);
  await hand.press(110);
  await hand.wait(2700);
  await hand.move(0.36, 0.17, 900);
  await hand.wait(300);
  await hand.press(110);
  await hand.wait(2700);
  await hand.move(0.62, 0.17, 700);
  await hand.wait(300);
  await hand.press(110);
  await hand.wait(2700);
  await hand.move(0.1, 0.17, 1000);
  await hand.wait(300);
  await hand.press(110);
  await hand.move(0.4, 0.8, 900);
  await hand.wait(1600);
};
