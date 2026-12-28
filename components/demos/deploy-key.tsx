"use client";

import { useEffect, useState } from "react";
import type { DemoProps } from "@/components/demos";
import { DeployKey, type DeployCheck } from "@/components/ui/deploy-key";
import type { Play } from "@/lib/hand";

const NAMES = ["Lint", "Types", "Tests", "Build", "Size", "Docs"];
/** The one that fails the first time, so that there is something to press. */
const FAILS = "Tests";

const fresh = (count: number): DeployCheck[] =>
  NAMES.slice(0, count).map((name, i) => ({ name, state: i ? "waiting" : "running" }));

/** Pretends to be the machine that runs the checks. */
export function DeployKeyDemo({ values, paused, pretend }: DemoProps) {
  const count = Number(values.checks);
  const [checks, setChecks] = useState(() => fresh(count));
  const [tried, setTried] = useState(false);
  const again = (many = count) => {
    setTried(false);
    setChecks(fresh(many));
  };
  if (checks.length !== count) again();

  const running = checks.findIndex((check) => check.state === "running");
  useEffect(() => {
    if (running < 0 || paused) return;
    const id = setTimeout(() => {
      const fails = checks[running].name === FAILS && !tried;
      if (fails) setTried(true);
      setChecks(
        checks.map((check, i) => {
          if (i === running) return { ...check, state: fails ? "failed" : "passed" };
          return i === running + 1 && !fails ? { ...check, state: "running" } : check;
        }),
      );
    }, 1900);
    return () => clearTimeout(id);
  }, [checks, running, tried, paused]);

  return (
    <DeployKey
      checks={checks}
      done={String(values.done)}
      onRetry={(name) =>
        setChecks(checks.map((check) => (check.name === name ? { name, state: "running" } : check)))
      }
      sound={!pretend}
      paused={paused}
      style={{ height: "100%", aspectRatio: "auto", fontFamily: "var(--body)" }}
    >
      <button
        type="button"
        onClick={() => again()}
        style={{
          height: 48,
          padding: "0 clamp(16px, 9px + 2vw, 24px)",
          border: 0,
          borderRadius: 24,
          background: "#141210",
          color: "#FFFFFF",
          font: "600 17px/1 var(--body)",
          letterSpacing: "normal",
          cursor: "pointer",
        }}
      >
        New push
      </button>
    </DeployKey>
  );
}

/** Presses the check that failed, waits for the last tooth, turns the key, and pushes again. */
export const playDeployKey: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  const says = (text: string) => () =>
    !!root.querySelector("[role=status]")!.textContent!.includes(text);
  /** Goes to a part of the machine. */
  const go = async (selector: string, ms: number) => {
    const all = root.getBoundingClientRect();
    const box = root.querySelector(selector)!.getBoundingClientRect();
    const x = (box.left - all.left + box.width * 0.5) / all.width;
    await hand.move(x, (box.top - all.top + box.height * 0.5) / all.height, ms);
  };
  await hand.move(0.45, 0.72, 900);
  await hand.until(says("failed"));
  await hand.wait(700);
  await go("[data-spots] button:nth-child(3)", 800);
  await hand.wait(300);
  await hand.press(110);
  await hand.wait(500);
  await hand.move(0.3, 0.7, 900);
  await hand.until(says("Turn it"));
  await hand.wait(900);
  await go("[data-spots] button:last-child", 900);
  await hand.wait(300);
  await hand.press(110);
  await hand.until(() => !says("Turn it")());
  await hand.wait(2600);
  await go("[data-more] button", 1000);
  await hand.wait(300);
  hand.tap("[data-more] button");
  await hand.wait(1200);
};
