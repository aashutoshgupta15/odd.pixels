"use client";

import { type Commit, CommitReceipt } from "@/components/ui/commit-receipt";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

const COMMITS: Commit[] = [
  {
    message: "feat(cart): add a gift note",
    additions: 184,
    deletions: 12,
    sha: "9f3c2ab",
    date: "2026-12-22T21:10:00+05:30",
  },
  {
    message: "fix: stop charging twice",
    additions: 9,
    deletions: 31,
    date: "2026-12-22T23:52:00+05:30",
  },
  {
    message: "refactor: delete the old checkout",
    additions: 46,
    deletions: 1208,
    date: "2026-12-23T11:05:00+05:30",
  },
  {
    message: "feat: search that forgives typos",
    additions: 327,
    deletions: 58,
    date: "2026-12-23T16:40:00+05:30",
  },
  {
    message: "fix: the button works again",
    additions: 3,
    deletions: 3,
    date: "2026-12-24T01:17:00+05:30",
  },
  {
    message: "docs: explain the button",
    additions: 61,
    deletions: 4,
    date: "2026-12-24T10:20:00+05:30",
  },
  {
    message: "chore: update everything",
    additions: 212,
    deletions: 190,
    date: "2026-12-24T11:02:00+05:30",
  },
  {
    message: "test: press the button",
    additions: 74,
    deletions: 0,
    date: "2026-12-24T11:30:00+05:30",
  },
];

export function CommitReceiptDemo({ values, paused, pretend }: DemoProps) {
  return (
    <div className={pretend ? "paper desk small" : "paper desk"}>
      <CommitReceipt
        commits={COMMITS}
        shop={String(values.shop)}
        cashier={String(values.cashier)}
        stamp={String(values.stamp).toUpperCase()}
        paused={paused}
        style={{ margin: "0 auto", fontFamily: "var(--display)" }}
      />
    </div>
  );
}

/** Lets it print, tears the paper off by hand, and plays with it a little. */
export const playCommitReceipt: Play = async (hand) => {
  await hand.move(0.72, 0.5, 900);
  await hand.until((till) => till.dataset.phase === "ready");
  await hand.wait(700);
  await hand.move(0.47, 0.3, 900);
  await hand.wait(250);
  await hand.drag(0.74, 0.42, 1300);
  await hand.until((till) => till.dataset.phase === "done");
  await hand.wait(1500);
  await hand.move(0.5, 0.3, 600);
  await hand.drag(0.6, 0.38, 700);
  await hand.wait(2200);
  hand.tap("[data-again]");
};
