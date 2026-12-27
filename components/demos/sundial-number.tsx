"use client";

import { useCallback, useState } from "react";
import type { DemoProps } from "@/components/demos";
import { SundialNumber } from "@/components/ui/sundial-number";
import type { Play } from "@/lib/hand";

/** The dial shows the next ten hours. */
const HOURS = 10;
const clock = (t: number) =>
  new Date(Date.now() + t * HOURS * 3600000).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
const empty = (t: number) => `Off at ${clock(t)}`;

export function SundialNumberDemo({ values, paused }: DemoProps) {
  const [saving, setSaving] = useState(false);
  const value = Number(values.value);
  // saving power makes it last more than twice as long
  const loss = Number(values.loss) * HOURS * (saving ? 0.4 : 1);
  const forecast = useCallback((t: number) => value - loss * t, [value, loss]);
  return (
    <SundialNumber
      label={String(values.label)}
      unit="%"
      value={value}
      forecast={forecast}
      time={clock}
      empty={empty}
      doubt={Number(values.doubt) / 100}
      paused={paused}
      style={{ height: "100%", maxHeight: "none", aspectRatio: "auto", fontFamily: "var(--body)" }}
    >
      <button
        type="button"
        role="switch"
        aria-checked={saving}
        onClick={() => setSaving(!saving)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          minHeight: 44,
          padding: "0 16px",
          border: 0,
          borderRadius: 22,
          background: "rgb(0 0 0 / 0.24)",
          color: "inherit",
          font: "600 15px/1 var(--body)",
          cursor: "pointer",
        }}
      >
        Save power
        <span
          aria-hidden
          style={{
            width: 36,
            height: 22,
            boxSizing: "border-box",
            padding: 3,
            borderRadius: 11,
            background: saving ? "#FFFFFF" : "rgb(255 255 255 / 0.3)",
            transition: "background 0.2s",
          }}
        >
          <span
            style={{
              display: "block",
              width: 16,
              height: 16,
              borderRadius: "50%",
              background: saving ? "#2F8155" : "#FFFFFF",
              transform: saving ? "translateX(14px)" : "none",
              transition: "transform 0.2s",
            }}
          />
        </span>
      </button>
    </SundialNumber>
  );
}

/** Turns the shadow until the light goes out, then saves power, and there is something left. */
export const playSundialNumber: Play = async (hand) => {
  await hand.until((root) => !!root.querySelector("[role=slider]"));
  await hand.wait(3300);
  await hand.move(0.527, 0.567, 1000);
  await hand.wait(250);
  await hand.drag(0.611, 0.514, 1500);
  await hand.wait(1700);
  await hand.move(0.59, 0.88, 900);
  await hand.wait(200);
  hand.tap("[role=switch]");
  await hand.wait(1900);
  await hand.move(0.6, 0.52, 800);
  await hand.wait(200);
  await hand.drag(0.41, 0.535, 2000);
  await hand.wait(1000);
  await hand.drag(0.548, 0.56, 1300);
  await hand.wait(900);
  await hand.move(0.59, 0.88, 800);
  hand.tap("[role=switch]");
  await hand.wait(1800);
};
