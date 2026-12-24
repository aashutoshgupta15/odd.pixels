"use client";

import { type Commit, CommitMetro } from "@/components/ui/commit-metro";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

/** A made-up history: name, parents, message, and what else there is to say. */
const HISTORY: [sha: string, parents: string, message: string, more?: Partial<Commit>][] = [
  ["a1", "", "First commit"],
  ["a2", "a1", "feat: sell one thing"],
  ["a3", "a2", "feat: sell two things"],
  ["b1", "a3", "feat(cart): add a cart"],
  ["b2", "b1", "fix: the cart keeps its things"],
  ["a4", "a3", "docs: say what this is"],
  ["b3", "b2", "feat(cart): add a gift note"],
  ["a5", "a4 b3", "Merge branch 'cart'"],
  ["c1", "a5", "feat: search the shop"],
  ["d1", "a5", "style: make it dark"],
  ["c2", "c1", "feat: forgive typos"],
  ["a6", "a5", "chore: release", { tag: "v1.0" }],
  ["d2", "d1", "style: darker"],
  ["a7", "a6 d2", "Merge branch 'dark-mode'"],
  ["c3", "c2", "perf: search in no time"],
  ["a8", "a7 c3", "Merge branch 'search'"],
  ["a9", "a8", "fix: the button works again"],
  ["e1", "a9", "feat(pay): pay by phone"],
  ["a10", "a9", "chore: release", { tag: "v2.0" }],
  ["e2", "e1", "fix(pay): only charge once"],
  ["f1", "a10", "feat: teach the shop to fly", { branch: "moon-shot" }],
  ["e3", "e2", "test(pay): buy a very big cake"],
  ["a11", "a10 e3", "Merge branch 'payments'"],
  ["f2", "f1", "feat: land it again", { branch: "moon-shot" }],
  ["a12", "a11", "docs: thank the coffee"],
];
const rnd = (n: number) => {
  const x = Math.sin(n * 91.7 + 4.2) * 43758.5453;
  return x - Math.floor(x);
};
const shaOf = (name: string) =>
  Math.floor(rnd([...name].reduce((n, letter) => n * 31 + letter.charCodeAt(0), 1)) * 0xfffffff)
    .toString(16)
    .padStart(7, "0");
const COMMITS: Commit[] = HISTORY.map(([name, parents, message, more], i) => ({
  sha: shaOf(name),
  parents: parents.split(" ").filter(Boolean).map(shaOf),
  message,
  date: new Date(Date.UTC(2026, 9, 1 + i * 3, 10)).toISOString(),
  additions: Math.ceil(rnd(i) ** 2 * 400) + 1,
  deletions: Math.floor(rnd(i + 50) ** 3 * 200),
  ...more,
}));

export function CommitMetroDemo({ values, paused, pretend }: DemoProps) {
  return (
    <div className={pretend ? "paper desk small" : "paper desk"}>
      <CommitMetro
        commits={COMMITS}
        repo={String(values.repo)}
        paused={paused}
        style={{ margin: "0 auto", fontFamily: "var(--display)" }}
      />
    </div>
  );
}

/** Rides along for a while, looks at the whole map, and calls the train to a station. */
export const playCommitMetro: Play = async (hand) => {
  let over = false;
  await hand.move(0.8, 0.8, 900);
  await hand.until((metro) => {
    over = metro.dataset.state === "done";
    return over || metro.dataset.state === "ride";
  });
  if (over) hand.tap("[data-run]");
  await hand.wait(7500);
  await hand.move(0.945, 0.075, 900);
  hand.tap("[data-map]");
  await hand.wait(1900);
  await hand.move(0.6, 0.5, 800);
  hand.tap("[data-map]");
  await hand.wait(5200);
  await hand.drag(0.42, 0.54, 900);
  await hand.wait(900);
  await hand.move(0.33, 0.95, 700);
  hand.tap('[data-lines] [data-line="2"]');
  await hand.wait(5200);
  hand.tap('[data-lines] [data-line="2"]');
  await hand.wait(900);
};
