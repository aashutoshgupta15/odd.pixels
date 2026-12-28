import type { CSSProperties } from "react";

/** The dark button at the bottom of a demo. */
export const pill: CSSProperties = {
  height: 48,
  padding: "0 clamp(16px, 9px + 2vw, 24px)",
  border: 0,
  borderRadius: 24,
  background: "#141210",
  color: "#FFFFFF",
  font: "600 17px/1 var(--body)",
  letterSpacing: "normal",
  cursor: "pointer",
};

/** Fills the box of a demo. */
export const filled: CSSProperties = {
  height: "100%",
  aspectRatio: "auto",
  fontFamily: "var(--body)",
};

/** Where a part of a component is, for the pretend hand. */
export function placeOf(root: HTMLElement, selector: string, x = 0.5, y = 0.5): [number, number] {
  const all = root.getBoundingClientRect();
  const box = root.querySelector(selector)!.getBoundingClientRect();
  return [
    (box.left - all.left + box.width * x) / all.width,
    (box.top - all.top + box.height * y) / all.height,
  ];
}

/** If the words at the bottom have this text in them. */
export const says = (root: HTMLElement, text: string) => () =>
  !!root.querySelector("[role=status]")!.textContent!.includes(text);
