"use client";

// Commit metro from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

export type Commit = {
  sha: string;
  /** The first parent is the line it stays on, the second is the branch that was merged. */
  parents: string[];
  message: string;
  author?: string;
  /** ISO date. */
  date?: string;
  url?: string;
  additions?: number;
  deletions?: number;
  /** A release, such as "v2.0". */
  tag?: string;
  /** Only needed for branches that are not merged. Others take their name from the merge. */
  branch?: string;
};

interface CommitMetroOptions {
  /** In any order. About 15 to 60 commits make a good map. */
  commits?: Commit[];
  repo?: string;
  /** The name of the first line. */
  trunk?: string;
  /** Called when somebody opens a station. */
  onSelect?: (commit: Commit) => void;
  /** The language of the dates and numbers. */
  locale?: string;
  paused?: boolean;
}

/** Turns the answer of GitHub's GET /repos/{owner}/{repo}/commits into commits. */
export const fromGitHub = (
  list: {
    sha: string;
    html_url?: string;
    parents: { sha: string }[];
    commit: { message: string; author?: { name?: string; date?: string } | null };
  }[],
): Commit[] =>
  list.map(({ sha, html_url, parents, commit }) => ({
    sha,
    url: html_url,
    parents: parents.map((p) => p.sha),
    message: commit.message,
    author: commit.author?.name,
    date: commit.author?.date,
  }));

const COLORS = [
  "#1F883D",
  "#0969DA",
  "#E4572E",
  "#8250DF",
  "#C98A00",
  "#CF2D7B",
  "#0B8A8F",
  "#7A5230",
];
const SLOT = 112;
const LANE = 94;
const HILL = 90;
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};

// ---- history to lines
type Point = [x: number, y: number];
type Line = {
  name: string;
  color: string;
  stops: number[];
  from: number;
  to: number;
  lane: number;
  points: Point[];
  path: string;
  open: boolean;
};
type Stop = {
  i: number;
  commit: Commit;
  line: number;
  x: number;
  y: number;
  cross: boolean;
  title: string;
  text: string[];
  above: boolean;
};
const branchOf = (message: string) =>
  /^Merge pull request #\d+ from [^/\s]+\/(\S+)/.exec(message)?.[1] ??
  /^Merge (?:remote-tracking )?branch '([^']+)'/.exec(message)?.[1];
/** "feat(cart): add a gift note" is shown as "Add a gift note". */
const nameOf = (message: string) => {
  const first = message.split("\n")[0].trim();
  const branch = branchOf(first);
  // a pull request has its title on a later line
  const title =
    branch &&
    message
      .split("\n")
      .slice(1)
      .find((l) => l.trim())
      ?.trim();
  if (branch) return title || `Merge ${branch.split("/").at(-1)!.replace(/[-_]/g, " ")}`;
  const plain = first.replace(/^\w+(\([^)]*\))?!?:\s*/, "");
  return plain.charAt(0).toUpperCase() + plain.slice(1);
};
const wrap = (text: string, wide: number, most: number) => {
  const rows = [""];
  for (const word of text.split(/\s+/)) {
    const row = rows.at(-1)!;
    if (!row || row.length + word.length < wide)
      rows[rows.length - 1] = row ? `${row} ${word}` : word;
    else rows.push(word);
  }
  if (rows.length > most)
    rows.splice(most - 1, rows.length, `${rows[most - 1].slice(0, wide - 2).trimEnd()}…`);
  return rows.map((row) => (row.length > wide + 3 ? `${row.slice(0, wide)}…` : row));
};
/** Corners are rounded, as on every metro map. */
const smooth = (corners: Point[]) => {
  const at = corners.filter(
    (p, i) => !i || Math.hypot(p[0] - corners[i - 1][0], p[1] - corners[i - 1][1]) > 0.5,
  );
  let path = `M${at[0]}`;
  const points: Point[] = [at[0]];
  const to = (x: number, y: number) => {
    const [px, py] = points.at(-1)!;
    const n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 4));
    for (let k = 1; k <= n; k++) points.push([mix(px, x, k / n), mix(py, y, k / n)]);
  };
  for (let i = 1; i < at.length; i++) {
    const [a, b, c] = [at[i - 1], at[i], at[i + 1]];
    if (!c) {
      path += `L${b}`;
      to(...b);
      break;
    }
    const [ab, bc] = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])];
    const r = Math.min(22, ab / 2, bc / 2);
    const p: Point = [b[0] + ((a[0] - b[0]) / ab) * r, b[1] + ((a[1] - b[1]) / ab) * r];
    const q: Point = [b[0] + ((c[0] - b[0]) / bc) * r, b[1] + ((c[1] - b[1]) / bc) * r];
    path += `L${p}Q${b} ${q}`;
    to(...p);
    for (let k = 1; k <= 6; k++) {
      const t = k / 6;
      points.push([
        (1 - t) ** 2 * p[0] + 2 * t * (1 - t) * b[0] + t * t * q[0],
        (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * b[1] + t * t * q[1],
      ]);
    }
  }
  return { path, points };
};
const survey = (input: Commit[], trunk: string) => {
  // parents come before their children
  const byId = new Map(input.map((c) => [c.sha, c]));
  const order: Commit[] = [];
  const seen = new Set<string>();
  const old = [...byId.values()].sort((a, b) =>
    a.date && b.date ? Date.parse(a.date) - Date.parse(b.date) : 0,
  );
  for (const start of old) {
    const stack = [start];
    while (stack.length) {
      const c = stack.at(-1)!;
      if (seen.has(c.sha)) stack.pop();
      else {
        const next = c.parents
          .map((p) => byId.get(p))
          .filter((p): p is Commit => !!p && !seen.has(p.sha));
        if (next.length) stack.push(...next);
        else {
          seen.add(c.sha);
          order.push(c);
          stack.pop();
        }
      }
    }
  }
  const index = new Map(order.map((c, i) => [c.sha, i]));
  const owner = new Int16Array(order.length).fill(-1);
  const lines: Line[] = [];
  const follow = (start: number, name: string, to: number) => {
    const stops: number[] = [];
    let i = start;
    let from = -1;
    while (i >= 0) {
      if (owner[i] >= 0) {
        from = i;
        break;
      }
      owner[i] = lines.length;
      stops.unshift(i);
      i = index.get(order[i].parents[0]) ?? -1;
    }
    if (stops.length)
      lines.push({
        name,
        color: COLORS[lines.length % COLORS.length],
        stops,
        from,
        to,
        lane: 0,
        points: [],
        path: "",
        open: to < 0 && lines.length > 0,
      });
  };
  const child = new Set(order.flatMap((c) => c.parents));
  const heads = order.map((c, i) => [c, i] as const).filter(([c]) => !child.has(c.sha));
  const main = [...heads].reverse().find(([c]) => !c.branch || c.branch === trunk) ?? heads.at(-1)!;
  follow(main[1], trunk, -1);
  let unnamed = 0;
  for (let k = 0; k < lines.length; k++)
    for (const i of [...lines[k].stops].reverse())
      for (const parent of order[i].parents.slice(1)) {
        const p = index.get(parent);
        if (p !== undefined && owner[p] < 0)
          follow(p, branchOf(order[i].message) ?? order[p].branch ?? `branch ${++unnamed}`, i);
      }
  for (const [c, i] of [...heads].reverse())
    if (owner[i] < 0) follow(i, c.branch ?? `branch ${++unnamed}`, -1);

  // every line gets a lane that is free from its first station to its last
  const busy = new Map<number, [number, number][]>();
  for (const line of lines
    .slice(1)
    .sort((a, b) => (a.from < 0 ? a.stops[0] : a.from) - (b.from < 0 ? b.stops[0] : b.from))) {
    const span: [number, number] = [
      line.from < 0 ? line.stops[0] : line.from,
      line.to < 0 ? line.stops.at(-1)! + 1 : line.to,
    ];
    for (const lane of [-1, 1, -2, 2, -3, 3, -4, 4]) {
      const taken = busy.get(lane) ?? [];
      if (taken.some(([a, b]) => span[0] < b && span[1] > a)) continue;
      line.lane = lane;
      busy.set(lane, [...taken, span]);
      break;
    }
  }
  // the whole town leans up and down where no line branches off
  const last = order.length - 1;
  const used = new Set(lines.flatMap(({ from, to }) => [from, to - 1]));
  const hills: [gap: number, by: number][] = [];
  const pattern = [1, 1, -1, -1, -1, 1, 1];
  for (let g = 3; g < last - 1; g++)
    if (!used.has(g) && g - (hills.at(-1)?.[0] ?? -9) > 3)
      hills.push([g, pattern[hills.length % pattern.length] * HILL]);
  const ground = (x: number) =>
    hills.reduce((y, [g, by]) => y + by * clamp((x - (g + 0.5) * SLOT + HILL / 2) / HILL), 0);
  const height = (line: Line, x: number) => ground(x) + line.lane * LANE;
  for (const line of lines) {
    const corners: Point[] = [];
    const [first, end] = [line.stops[0], line.stops.at(-1)!];
    let [x0, x1] = [first * SLOT, end * SLOT];
    if (line.from >= 0) {
      const parent = lines[owner[line.from]];
      const x = line.from * SLOT;
      const away = Math.min(Math.abs(height(line, x) - height(parent, x)), SLOT - 22);
      corners.push([x, height(parent, x)], [x + 10, height(parent, x)]);
      x0 = x + 10 + away;
    } else if (line.lane) x0 -= SLOT * 0.5;
    let after: Point[] = [];
    if (line.to >= 0) {
      const target = lines[owner[line.to]];
      const x = line.to * SLOT;
      const away = Math.min(Math.abs(height(line, x) - height(target, x)), SLOT - 22);
      after = [
        [x - 10, height(target, x)],
        [x, height(target, x)],
      ];
      x1 = x - 10 - away;
    }
    corners.push([x0, height(line, x0)]);
    for (const [g] of hills)
      for (const x of [(g + 0.5) * SLOT - HILL / 2, (g + 0.5) * SLOT + HILL / 2])
        if (x > x0 && x < x1) corners.push([x, height(line, x)]);
    corners.push([x1, height(line, x1)], ...after);
    Object.assign(line, smooth(corners));
  }
  // ---- stations, and a place for each name where nothing runs through it
  const cross = new Set(lines.flatMap(({ from, to }) => [from, to]));
  const taken: [number, number, number, number][] = [];
  const stops: Stop[] = order.map((commit, i) => {
    const line = lines[owner[i]];
    const title = nameOf(commit.message);
    const [x, y] = [i * SLOT, height(line, i * SLOT)];
    return {
      i,
      commit,
      line: owner[i],
      x,
      y,
      cross: cross.has(i),
      title,
      text: wrap(title, 13, 3),
      above: line.lane < 0,
    };
  });
  for (const stop of stops) {
    const tall = stop.text.length * 16;
    const wide = Math.max(...stop.text.map((row) => row.length)) * 3.7 + 3;
    const box = (above: boolean): [number, number, number, number] =>
      above
        ? [stop.x - wide, stop.y - 20 - tall, stop.x + wide, stop.y - 17]
        : [stop.x - wide, stop.y + 17, stop.x + wide, stop.y + 20 + tall];
    const cost = (above: boolean) => {
      const [a, b, c, d] = box(above);
      let sum = above === stop.above ? 0 : 0.5;
      for (const line of lines)
        for (const [px, py] of line.points)
          if (px > a - 7 && px < c + 7 && py > b - 7 && py < d + 7) sum++;
      for (const [e, f, g, h] of taken) if (a < g && c > e && b < h && d > f) sum += 12;
      return sum;
    };
    stop.above = cost(true) < cost(false);
    taken.push(box(stop.above));
  }
  const ys = lines.flatMap((line) => line.points.map((p) => p[1]));
  return {
    lines,
    stops,
    owner,
    last,
    top: Math.min(...ys) - 84,
    bottom: Math.max(...ys) + 84,
    left: -90,
    right: last * SLOT + 110,
  };
};
type Town = ReturnType<typeof survey>;

// ---- a ride: one way through the map
type Ride = {
  points: Point[];
  at: number[];
  colors: string[];
  stops: { i: number; s: number }[];
  long: number;
};
const ride = (town: Town, via: number[]): Ride => {
  const { lines, stops } = town;
  const points: Point[] = [];
  const colors: string[] = [];
  const on: number[] = [];
  const add = (k: number, x0: number, x1: number) => {
    for (const p of lines[k].points)
      if (p[0] >= x0 - 0.01 && p[0] <= x1 + 0.01) {
        points.push(p);
        colors.push(lines[k].color);
      }
  };
  /** A line, and the detours that start on it. */
  const run = (
    k: number,
    x0: number,
    x1: number,
    first = lines[k].stops[0],
    end = lines[k].stops.at(-1)!,
  ) => {
    let x = x0;
    let i = first;
    const trips = via
      .filter(
        (v) =>
          lines[v].from >= 0 &&
          town.owner[lines[v].from] === k &&
          lines[v].from >= first &&
          lines[v].from <= end,
      )
      .sort((a, b) => lines[a].from - lines[b].from);
    for (const v of trips) {
      const { from, to } = lines[v];
      if (from < i || (to >= 0 && town.owner[to] !== k)) continue;
      add(k, x, stops[from].x);
      on.push(...lines[k].stops.filter((q) => q >= i && q <= from));
      run(v, -1e9, 1e9);
      if (to < 0) return;
      [x, i] = [stops[to].x, to];
    }
    add(k, x, x1);
    on.push(...lines[k].stops.filter((q) => q >= i && q <= end));
  };
  run(0, -1e9, 1e9);
  const at = [0];
  for (let i = 1; i < points.length; i++)
    at.push(
      at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]),
    );
  let k = 0;
  const list = [...new Set(on)].map((i) => {
    while (k < points.length - 1 && points[k][0] < stops[i].x - 0.5) k++;
    return { i, s: at[k] };
  });
  return { points, at, colors, stops: list, long: at.at(-1)! };
};
const along = ({ points, at }: Ride, s: number) => {
  let [low, high] = [0, at.length - 1];
  const want = clamp(s, 0, at[high]);
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (at[mid] <= want) low = mid;
    else high = mid;
  }
  const t = at[high] > at[low] ? (want - at[low]) / (at[high] - at[low]) : 0;
  const [a, b] = [points[low], points[high]];
  return {
    x: mix(a[0], b[0], t),
    y: mix(a[1], b[1], t),
    turn: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI,
    k: low,
  };
};
/** A way that takes this line, with the lines it hangs on. */
const wayTo = ({ lines, owner }: Town, k: number) => {
  const via: number[] = [];
  for (let n = k; n > 0 && !via.includes(n); n = lines[n].from >= 0 ? owner[lines[n].from] : 0)
    via.push(n);
  return via;
};

// ---- the parts of the picture
type Attributes = Record<string, string | number>;
const draw = (name: string, attributes: Attributes = {}, ...children: (Element | string)[]) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name) as SVGElement;
  for (const key in attributes) node.setAttribute(key, String(attributes[key]));
  node.append(...children);
  return node;
};
const page = (
  name: string,
  style: Partial<CSSStyleDeclaration>,
  ...children: (Node | string)[]
) => {
  const node = document.createElement(name);
  Object.assign(node.style, style);
  node.append(...children);
  return node;
};
const PLAY =
  "M8 5.200v13.600a.8.8 0 0 0 1.200.7l11-6.800a.8.8 0 0 0 0-1.400l-11-6.800a.8.8 0 0 0-1.200.7z";
const HOLD = "M7 5.500h3.400v13H7zM13.600 5.500H17v13h-3.400z";
const GROUND = "#F4F1E9";
const DARK = "#0D1117";
const CARS = 3;
const CAR = 27;
type Train = { node: SVGElement; cars: { car: SVGElement; paint: SVGElement }[] };
/** Three cars. The first one has a lamp, if there is a light for it. */
const trainOf = (beam?: string): Train => {
  const cars = Array.from({ length: CARS }, (_, k) => {
    const first = k === 0;
    const paint = draw("rect", { x: -11, y: -6.5, width: 22, height: 13, rx: first ? 5.2 : 3 });
    const car = draw(
      "g",
      {},
      draw("rect", { x: -12.5, y: -8, width: 25, height: 16, rx: first ? 6.5 : 4, fill: DARK }),
      paint,
      draw("rect", {
        x: -8,
        y: -3.2,
        width: first ? 11 : 16,
        height: 6.4,
        rx: 2,
        fill: DARK,
        opacity: 0.86,
      }),
    );
    if (beam && first) car.append(draw("path", { d: "M12 -5L42 -15V15L12 5Z", fill: beam }));
    return { car, paint };
  });
  return { node: draw("g", {}, ...cars.map(({ car }) => car)), cars };
};
/** Zones from one release to the next, two parks and a river. */
const landscape = ({ stops, top, bottom, left, right }: Town, id: string) => {
  const tags = stops.filter((stop) => stop.commit.tag);
  const river = `M${left + 200} ${top - 500}V${top + 40}L${left + 420} ${top + 260}H${left + 900}L${left + 1130} ${bottom - 40}H${right - 620}L${right - 330} ${top + 150}V${top - 500}`;
  const zones = tags.flatMap((stop, k) => {
    if (k % 2) return [];
    const x = k ? tags[k - 1].x + SLOT / 2 : left - 2000;
    const size = { width: stop.x + SLOT / 2 - x, height: bottom - top + 4000 };
    return [draw("rect", { x, y: top - 2000, ...size, fill: "#EAE5D8" })];
  });
  const trees = Array.from({ length: 22 }, (_, k) => {
    const [cx, cy] =
      k < 8
        ? [left + 640 + ((k * 83) % 250) + (k % 3) * 14, top - 10 + ((k * 47) % 110)]
        : k < 15
          ? [left + 1340 + ((k * 97) % 260), bottom - 90 + ((k * 41) % 70)]
          : [left - 60 + ((k * 71) % 190), bottom - 66 + ((k * 37) % 60)];
    return draw("circle", { cx, cy, r: 7 + (k % 3) * 2.5 });
  });
  const water = (stroke: string, wide: number, more: Attributes = {}) =>
    draw("path", {
      d: river,
      fill: "none",
      stroke,
      "stroke-width": wide,
      "stroke-linejoin": "round",
      ...more,
    });
  const words = { "font-style": "italic", "font-weight": 600 };
  return [
    ...zones,
    draw(
      "g",
      { fill: "#CFE5C0" },
      draw("path", { d: `M${left + 560} ${top - 60}h330l70 70v90l-60 60h-250l-90-90z` }),
      draw("path", { d: `M${left + 1330} ${bottom - 190}h280l80 80v170h-440v-170z` }),
      draw("path", { d: `M${right - 200} ${bottom - 170}h500v400h-600v-300z` }),
      draw("path", { d: `M${left - 600} ${bottom - 130}h760l70 70v320h-830z` }),
    ),
    draw("g", { fill: "#A9CC93" }, ...trees),
    water("#A8D5EC", 62, { id }),
    water("#BDE2F4", 40),
    draw(
      "text",
      { ...words, dy: 5, "font-size": 17, fill: "#2C6E92", "letter-spacing": 2.5 },
      draw("textPath", { href: `#${id}`, startOffset: 590 }, "River Upstream"),
    ),
    draw(
      "text",
      {
        ...words,
        x: left + 725,
        y: top - 20,
        "font-size": 15,
        fill: "#3F7030",
        "text-anchor": "middle",
      },
      "Cache Park",
    ),
    ...tags.map((stop) =>
      draw("path", {
        d: `M${stop.x + SLOT / 2} ${top - 2000}V${bottom + 2000}`,
        stroke: "#BDB5A2",
        "stroke-width": 2,
        "stroke-dasharray": "3 9",
        "stroke-linecap": "round",
        opacity: 0.95,
      }),
    ),
  ];
};
const blank: Commit[] = [{ sha: "0000000", parents: [], message: "Nothing here yet" }];

/** Builds the map in `box` and lets a train go. Returns a function that removes it again. */
export function mountCommitMetro(box: HTMLElement, options: CommitMetroOptions = {}) {
  const find = <T extends Element>(selector: string) => box.querySelector<T>(selector)!;
  const heading = find<HTMLElement>("[data-repo]");
  const runner = find<HTMLButtonElement>("[data-run]");
  const whole = find<HTMLButtonElement>("[data-map]");
  const lamps = find<HTMLCanvasElement>("canvas");
  const spoken = find<HTMLElement>("[data-here]");
  const board = find<HTMLElement>("[data-board]");
  const chips = find<HTMLElement>("[data-lines]");
  const c = lamps.getContext("2d")!;
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;
  const id = `metro-${Math.random().toString(36).slice(2)}`;
  const view = draw("svg", { role: "group", "aria-label": "Map of commits" });
  view.style.cssText = "position:absolute;inset:0;display:block;width:100%;height:100%";
  board.append(view);

  let town = survey(blank, "main");
  let world!: SVGElement;
  let names!: SVGElement;
  let signs!: SVGElement;
  let crowd!: SVGElement;
  let train!: Train;
  let others: Train[] = [];
  let ways: Ride[] = [];
  let tour: number[] = [];
  let intro: Animation[] = [];
  /** What gets thicker when the map is far away. */
  let strokes: { node: SVGElement; name: string; size: number }[] = [];
  let plates: { node: SVGElement; at: Point; dy: number }[] = [];
  let tracks: SVGElement[] = [];
  let spots: SVGElement[] = [];
  let dots: SVGElement[] = [];
  let card: HTMLElement | null = null;
  let ping: SVGElement | null = null;

  let [w, h, frame, last, time] = [0, 0, 0, 0, 0];
  let [seen, met] = [false, false];
  let way!: Ride;
  // the train: where it is, how fast it goes, the next stop on the way
  let [s, v, next, wait] = [0, 0, 0, 0];
  /** The station that was called, if there is one. */
  let goal: number | null = null;
  let going = true;
  let done = false;
  let mode: "ride" | "map" | "free" = "map";
  let picked: number | null = null;
  let here = 0;
  let taking: number | null = null;
  const cam = { x: 0, y: 0, z: 0 };
  let drag: { x: number; y: number; far: number } | null = null;
  let thick = 0;

  // ---- the sign on the platform is made of small lamps
  let said = "";
  let words: { data: Uint8Array; wide: number } | null = null;
  let [scroll, lampsNow] = [0, ""];
  const say = (text: string) => {
    if (said === text) return;
    said = text;
    scroll = 0;
    words = null;
  };
  const shine = (dt: number) => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const [sw, sh] = [lamps.clientWidth, lamps.clientHeight];
    if (!sw) return;
    const pitch = 2.5;
    const [cols, rows] = [Math.floor(sw / pitch), Math.floor(sh / pitch)];
    if (!words) {
      const node = document.createElement("canvas");
      const pen = node.getContext("2d", { willReadFrequently: true })!;
      const font = `700 13px ${getComputedStyle(box).fontFamily}`;
      pen.font = font;
      const wide = Math.ceil(pen.measureText(said).width) + 4;
      [node.width, node.height] = [wide, rows];
      pen.font = font;
      pen.fillStyle = "#FFFFFF";
      pen.textBaseline = "middle";
      pen.fillText(said, 1, rows / 2 + 0.5);
      const { data } = pen.getImageData(0, 0, wide, rows);
      words = { data: Uint8Array.from({ length: wide * rows }, (_, i) => data[i * 4 + 3]), wide };
      lampsNow = "";
    }
    const { data, wide } = words;
    const over = wide > cols - 4;
    if (over && !less.matches) scroll += dt * 34;
    const shift = over ? Math.floor(Math.max(0, scroll - 26)) % (wide + 40) : 0;
    const state = [shift, sw, sh, dpr].join();
    if (state === lampsNow) return;
    lampsNow = state;
    [lamps.width, lamps.height] = [Math.round(sw * dpr), Math.round(sh * dpr)];
    c.scale(dpr, dpr);
    const paths = [new Path2D(), new Path2D(), new Path2D()];
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        let q = x - 3 + shift;
        if (over && q >= wide + 40) q -= wide + 40;
        const on = q >= 0 && q < wide ? data[y * wide + q] : 0;
        const [cx, cy, r] = [(x + 0.5) * pitch, (y + 0.5) * pitch, on > 60 ? 1.08 : 0.72];
        const path = paths[on > 105 ? 2 : on > 60 ? 1 : 0];
        path.moveTo(cx + r, cy);
        path.arc(cx, cy, r, 0, 7);
      }
    ["#20252C", "#A86A0C", "#FFB31A"].forEach((color, i) => {
      c.fillStyle = color;
      c.fill(paths[i]);
    });
  };

  // ---- the buttons
  const mark = () => {
    const moving = going && !done && mode !== "map";
    runner.setAttribute("aria-label", moving ? "Stop the train" : "Start the train");
    runner.querySelector("path")!.setAttribute("d", moving ? HOLD : PLAY);
    whole.setAttribute("aria-pressed", String(mode === "map"));
    whole.style.background = mode === "map" ? "#FFFFFF" : "#21262D";
    whole.style.color = mode === "map" ? DARK : "#FFFFFF";
    tracks.forEach((node, k) => {
      node.style.opacity = taking === null || taking === k || k === 0 ? "1" : "0.28";
    });
    for (const chip of chips.children as HTMLCollectionOf<HTMLElement>) {
      const on = taking === Number(chip.dataset.line);
      chip.setAttribute("aria-pressed", String(on));
      chip.style.background = on ? "#FFFFFF" : "#21262D";
      chip.style.color = on ? DARK : "#FFFFFF";
    }
    spots.forEach((node, i) => {
      node.setAttribute("tabindex", i === here ? "0" : "-1");
      node.setAttribute("aria-pressed", String(i === picked));
    });
    box.dataset.state = done ? "done" : picked !== null ? "station" : mode;
  };
  const look = (to: typeof mode) => {
    mode = to;
    mark();
    wake();
  };
  const run = (on: boolean) => {
    going = on;
    mark();
    wake();
  };
  const arrive = (i: number) => {
    here = i;
    spoken.textContent = town.stops[i].title;
    mark();
  };
  const depart = (via: number[], from = 0) => {
    way = ride(town, via);
    [s, v, wait, goal, done] = [from, 0, 0.4, null, false];
    next = way.stops.findIndex((q) => q.s >= from - 1);
    if (next < 0) next = way.stops.length - 1;
  };

  // ---- the sign of a station
  const close = () => {
    const back = card?.contains(document.activeElement);
    card?.remove();
    ping?.remove();
    card = ping = null;
    if (back) spots[here]?.focus({ preventScroll: true });
  };
  const open = (i: number) => {
    close();
    const { commit, title, cross, line } = town.stops[i];
    const { color, name } = town.lines[line];
    const locale = options.locale ?? "en";
    const shut = page(
      "button",
      {
        display: "grid",
        flexShrink: "0",
        placeItems: "center",
        width: "44px",
        height: "44px",
        padding: "0",
        border: "0",
        borderRadius: "50%",
        outline: "none",
        outlineOffset: "-4px",
        background: "transparent",
        color: "#FFFFFF",
        cursor: "pointer",
      },
      draw(
        "svg",
        {
          viewBox: "0 0 24 24",
          width: 24,
          height: 24,
          fill: "none",
          stroke: "currentColor",
          "stroke-width": 2.4,
          "stroke-linecap": "round",
          "aria-hidden": "true",
        },
        draw("path", { d: "m7 7 10 10M17 7 7 17" }),
      ),
    ) as HTMLButtonElement;
    shut.type = "button";
    shut.dataset.close = "";
    shut.setAttribute("aria-label", "Close");
    ring(shut, "#FFFFFF");
    shut.addEventListener("click", () => choose(null));
    const facts = page("div", {
      display: "flex",
      flexWrap: "wrap",
      gap: "4px 16px",
      marginTop: "8px",
      color: "#4A525C",
      fontSize: "14px",
    });
    const strong = { color: "#1B1F24", fontWeight: "700" };
    if (commit.author) facts.append(page("span", {}, commit.author));
    if (commit.date)
      facts.append(
        page(
          "span",
          {},
          new Date(commit.date).toLocaleDateString(locale, {
            month: "short",
            day: "numeric",
            year: "numeric",
            timeZone: "UTC",
          }),
        ),
      );
    if (commit.additions !== undefined)
      facts.append(
        page(
          "span",
          strong,
          page("span", { color: "#1A7F37" }, `+${commit.additions.toLocaleString(locale)}`),
          " ",
          page("span", { color: "#C4232F" }, `−${(commit.deletions ?? 0).toLocaleString(locale)}`),
        ),
      );
    const sha = commit.sha.slice(0, 7);
    if (/^https?:/.test(commit.url ?? "")) {
      const link = page(
        "a",
        { ...strong, color: "#0757B8", outline: "none", textUnderlineOffset: "2px" },
        sha,
      ) as HTMLAnchorElement;
      link.href = commit.url!;
      ring(link, "#0757B8");
      facts.append(link);
    } else facts.append(page("span", strong, sha));
    const clip = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
    const top = page(
      "div",
      {
        display: "flex",
        alignItems: "center",
        gap: "8px",
        height: "44px",
        paddingLeft: "16px",
        background: color,
        color: "#FFFFFF",
      },
      page("span", {
        boxSizing: "border-box",
        flexShrink: "0",
        width: "16px",
        height: "16px",
        border: "4px solid",
        borderRadius: "50%",
      }),
      page("div", { ...clip, flex: "1", minWidth: "0", fontWeight: "700" }, name),
    );
    if (cross)
      top.append(
        page(
          "span",
          { flexShrink: "0", fontSize: "14px", fontWeight: "600" },
          commit.parents.length > 1 ? "Merge" : "Branches off",
        ),
      );
    top.append(shut);
    card = page(
      "div",
      {
        position: "absolute",
        right: "12px",
        bottom: "12px",
        left: "12px",
        maxWidth: "520px",
        margin: "0 auto",
        overflow: "hidden",
        borderRadius: "12px",
        background: "#FFFFFF",
        color: "#1B1F24",
        boxShadow: "0 14px 36px -10px rgba(20,20,30,.55)",
        cursor: "auto",
      },
      top,
      page(
        "div",
        { padding: "12px 16px 14px" },
        page(
          "div",
          { fontSize: "21px", fontWeight: "800", lineHeight: "1.25", overflowWrap: "anywhere" },
          title,
        ),
        facts,
      ),
    );
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", title);
    board.append(card);
    ping = draw("circle", { r: 13, fill: "none", stroke: color, "stroke-width": 3 });
    dots[i].prepend(ping);
    if (less.matches) return;
    card.animate([{ transform: "translateY(calc(100% + 14px)) rotate(-1.5deg)" }, {}], {
      duration: 420,
      easing: "cubic-bezier(.2,1.2,.4,1)",
    });
    ping.animate([{}, { transform: "scale(2.5)", opacity: 0 }], {
      duration: 1300,
      easing: "ease-out",
      iterations: Infinity,
    });
  };
  const choose = (i: number | null) => {
    if (i === null) {
      close();
      picked = goal = null;
      if (mode === "free") mode = "ride";
      run(true);
      return;
    }
    const { line, commit } = town.stops[i];
    const via = wayTo(town, line);
    const at = ride(town, via).stops.find((q) => q.i === i)?.s ?? 0;
    // the train comes into the station that was called
    depart(via, less.matches ? at : Math.max(0, at - 250));
    [goal, v, wait] = [i, 330, 0];
    next = Math.max(
      way.stops.findIndex((q) => q.i === i),
      0,
    );
    taking = line || null;
    picked = i;
    mode = "ride";
    arrive(i);
    open(i);
    run(!less.matches);
    options.onSelect?.(commit);
  };
  const restart = () => {
    close();
    picked = taking = null;
    depart(tour);
    mode = "ride";
    run(true);
  };

  // ---- a new map
  /** A ring that is only there for the keyboard. */
  function ring(one: HTMLElement, color: string) {
    one.addEventListener(
      "focus",
      () => {
        if (one.matches(":focus-visible")) one.style.outline = `2px solid ${color}`;
      },
      { signal },
    );
    one.addEventListener("blur", () => (one.style.outline = "none"), { signal });
  }
  const station = (one: Stop) => {
    const { color, name } = town.lines[one.line];
    const { x, y, cross, commit, above, text, title } = one;
    const dot = draw("circle", { fill: "#FFFFFF", stroke: cross ? DARK : color });
    strokes.push(
      { node: dot, name: "r", size: cross ? 11 : 6.6 },
      { node: dot, name: "stroke-width", size: cross ? 4.4 : 3.6 },
    );
    const inside = draw("g", {}, dot);
    if (commit.tag) inside.append(draw("circle", { r: 4.6, fill: DARK }));
    dots.push(inside);
    const halo = draw("circle", { r: 17, fill: "none", stroke: DARK, "stroke-width": 3 });
    halo.style.opacity = "0";
    const label = draw(
      "text",
      {
        "text-anchor": "middle",
        "font-size": 13.5,
        "font-weight": cross ? 750 : 600,
        fill: "#1B1F24",
        stroke: GROUND,
        "stroke-width": 4,
        "stroke-linejoin": "round",
        "paint-order": "stroke",
      },
      ...text.map((row, n) =>
        draw("tspan", { x: 0, y: above ? -24 - (text.length - 1 - n) * 16 : 33 + n * 16 }, row),
      ),
    );
    const spot = draw(
      "g",
      {
        transform: `translate(${x} ${y})`,
        role: "button",
        "data-station": one.i,
        "aria-label": `${title}, ${name}${cross ? ", interchange" : ""}`,
      },
      draw("circle", { r: 24, fill: "transparent" }),
      halo,
      label,
    );
    spot.style.outline = "none";
    spot.style.cursor = "pointer";
    if (commit.tag) {
      const wide = commit.tag.length * 9.2 + 16;
      spot.append(
        draw(
          "g",
          { transform: `translate(0 ${above ? 32 : -32})` },
          draw("rect", { x: -wide / 2, y: -12, width: wide, height: 24, rx: 12, fill: DARK }),
          draw(
            "text",
            {
              "text-anchor": "middle",
              y: 4.8,
              "font-size": 14,
              "font-weight": 750,
              fill: "#FFFFFF",
            },
            commit.tag,
          ),
        ),
      );
    }
    const underline = (on: boolean) => (label.style.textDecoration = on ? "underline" : "");
    spot.addEventListener("pointerenter", () => underline(true));
    spot.addEventListener("pointerleave", () => underline(false));
    spot.addEventListener("focus", () => {
      if (!spot.matches(":focus-visible")) return;
      halo.style.opacity = "1";
      // its name can't be read from far away
      if (mode !== "map" || picked !== null) return;
      Object.assign(aim, { x, y });
      look("free");
    });
    spot.addEventListener("blur", () => (halo.style.opacity = "0"));
    spots.push(spot);
    return draw("g", { transform: `translate(${x} ${y})` }, inside);
  };
  const track = (line: Line) => {
    const last = line.points.at(-1)!;
    const both = { d: line.path, fill: "none", "stroke-linejoin": "round" };
    const edge = draw("path", { ...both, stroke: GROUND });
    const color = draw("path", {
      ...both,
      pathLength: 1,
      stroke: line.color,
      "stroke-linecap": "round",
    });
    strokes.push(
      { node: edge, name: "stroke-width", size: 18 },
      { node: color, name: "stroke-width", size: 11 },
    );
    const node = draw("g", {});
    node.style.transition = "opacity .3s";
    // it is still under construction
    if (line.open)
      node.append(
        draw("path", {
          d: `M${last}h${SLOT * 0.86}`,
          stroke: line.color,
          "stroke-width": 9,
          "stroke-dasharray": "10 8",
        }),
        draw("path", {
          d: `M${last[0] + SLOT * 0.86} ${last[1] - 13}v26`,
          stroke: line.color,
          "stroke-width": 7,
          "stroke-linecap": "round",
        }),
      );
    node.append(edge, color);
    return node;
  };
  const plate = (line: Line, k: number) => {
    const wide = line.name.length * 7.4 + 18;
    const node = draw(
      "g",
      {},
      draw("rect", {
        x: k ? -wide / 2 : -wide,
        y: -11,
        width: wide,
        height: 22,
        rx: 11,
        fill: line.color,
        stroke: GROUND,
        "stroke-width": 2,
      }),
      draw(
        "text",
        {
          x: k ? 0 : -wide / 2,
          y: 4.6,
          "text-anchor": "middle",
          "font-size": 13,
          "font-weight": 700,
          fill: "#FFFFFF",
        },
        line.name,
      ),
    );
    const at = line.points[Math.floor(line.points.length * (k ? 0.5 : 0.985))];
    plates.push({ node, at, dy: line.lane < 0 ? -21 : 21 });
    return node;
  };
  const chip = (line: Line, k: number) => {
    const node = page(
      "button",
      {
        display: "flex",
        flexShrink: "0",
        alignItems: "center",
        gap: "8px",
        height: "44px",
        padding: "0 14px",
        border: "0",
        borderRadius: "99px",
        outline: "none",
        outlineOffset: "-2px",
        font: "inherit",
        fontSize: "14px",
        fontWeight: "600",
        whiteSpace: "nowrap",
        cursor: "pointer",
      },
      page("span", {
        width: "24px",
        height: "10px",
        borderRadius: "99px",
        // a line under construction is dashed here too
        background: line.open
          ? `repeating-linear-gradient(90deg,${line.color} 0 5px,transparent 5px 9px)`
          : line.color,
      }),
      line.name,
    ) as HTMLButtonElement;
    node.type = "button";
    node.dataset.line = String(k);
    ring(node, "#8B96A3");
    node.addEventListener("click", () => {
      if (options.paused) return;
      close();
      picked = null;
      taking = k || null;
      const via = k ? wayTo(town, k) : [];
      const from = line.from >= 0 ? line.from : line.stops[0];
      depart(via, k ? (ride(town, via).stops.find((q) => q.i === from)?.s ?? 0) : 0);
      mode = "ride";
      run(true);
    });
    return node;
  };
  const build = () => {
    const { lines, stops, owner } = town;
    close();
    [strokes, plates, spots, dots] = [[], [], [], []];
    intro.forEach((one) => one.cancel());
    intro = [];
    tracks = lines.map(track);
    const stations = stops.map(station);
    train = trainOf(`url(#${id}-beam)`);
    others = lines.map(() => trainOf());
    ways = lines.map((_, k) => ride(town, wayTo(town, k)));
    names = draw("g", {}, ...spots);
    signs = draw("g", { "aria-hidden": "true" }, ...lines.map(plate));
    signs.style.pointerEvents = "none";
    crowd = draw("g", { "aria-hidden": "true" }, ...others.map(({ node }) => node));
    crowd.style.cssText = "opacity:0;transition:opacity .5s;pointer-events:none";
    train.node.setAttribute("aria-hidden", "true");
    train.node.style.pointerEvents = "none";
    // the newest branch at the bottom, the trunk on top
    const under = [...tracks].reverse();
    world = draw(
      "g",
      {},
      ...landscape(town, id),
      ...under,
      ...stations,
      train.node,
      crowd,
      signs,
      names,
    );
    const light = draw(
      "linearGradient",
      { id: `${id}-beam` },
      draw("stop", { offset: 0, "stop-color": "#FFD45C", "stop-opacity": 0.85 }),
      draw("stop", { offset: 1, "stop-color": "#FFD45C", "stop-opacity": 0 }),
    );
    view.replaceChildren(draw("defs", {}, light), world);
    const row = lines.map((line, k) => [line, k] as const);
    row.sort(([a], [b]) => a.stops[0] - b.stops[0]);
    chips.replaceChildren(...row.map(([line, k]) => chip(line, k)));

    // the first ride sees as many lines as it can
    tour = [];
    let x = -1;
    lines
      .map((line, k) => [line, k] as const)
      .slice(1)
      .filter(([{ from, to }]) => from >= 0 && to >= 0 && !owner[from] && !owner[to])
      .sort(([a], [b]) => a.from - b.from)
      .forEach(([line, k]) => {
        if (line.from < x) return;
        tour.push(k);
        x = line.to;
      });
    [time, thick, picked, taking, mode, going] = [0, 0, null, null, "map", !less.matches];
    cam.z = 0;
    depart(tour);
    arrive(way.stops[0].i);
    if (options.paused || less.matches) time = less.matches ? 9 : 0;
    else opening();
  };
  /** The lines are drawn, and the stations pop up along them. */
  const opening = () => {
    const end = Math.max(town.last, 1);
    town.lines.forEach((line, k) => {
      const path = tracks[k].lastElementChild as SVGElement;
      path.style.strokeDasharray = "1";
      const one = path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
        duration: 1500,
        delay: 100 + (line.stops[0] / end) * 500,
        easing: "cubic-bezier(.5,.1,.2,1)",
        fill: "backwards",
      });
      one.finished.then(
        () => (path.style.strokeDasharray = ""),
        () => {},
      );
      intro.push(one);
    });
    dots.forEach((dot, i) =>
      intro.push(
        dot.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], {
          duration: 400,
          delay: 500 + (i / end) * 1100,
          easing: "cubic-bezier(.3,1.6,.5,1)",
          fill: "backwards",
        }),
      ),
    );
    hold();
  };
  /** The opening waits until somebody is there to see it. */
  const hold = () => {
    const wait = !met || !!options.paused;
    for (const one of intro)
      if (wait && one.playState === "running") one.pause();
      else if (!wait && one.playState === "paused") one.play();
  };

  // ---- everything that moves
  const aim = { x: 0, y: 0 };
  const drive = (dt: number) => {
    if (!going || done) return;
    if (wait > 0) {
      wait -= dt;
      return;
    }
    const { stops, lines } = town;
    const stop = way.stops[next];
    const left = stop.s - s;
    const top = Math.min(goal === null ? 275 : 420, Math.sqrt(1040 * Math.max(left, 0)) + 6);
    v = v < top ? Math.min(top, v + 420 * dt) : top;
    s = Math.min(stop.s, s + v * dt);
    if (left > 0.6) return;
    [s, v] = [stop.s, 0];
    if (goal === stop.i) going = false;
    else if (next === way.stops.length - 1) {
      // the end of the line: the whole town comes into view
      done = true;
      const { line, title } = stops[stop.i];
      say(
        lines[line].open
          ? "This line is still under construction"
          : `Last stop, ${title}. All change, please`,
      );
      if (mode === "ride") mode = "map";
    } else {
      next++;
      wait = stops[stop.i].cross ? 0.42 : 0.24;
    }
    arrive(stop.i);
  };
  const put = ({ cars }: Train, on: Ride, at: number, size: number, back = false) =>
    cars.forEach(({ car, paint }, k) => {
      const from = at + (back ? 1 : -1) * k * CAR * size;
      const { x, y, turn, k: part } = along(on, from);
      const angle = turn + (back ? 180 : 0);
      car.setAttribute("transform", `translate(${x} ${y}) rotate(${angle}) scale(${size})`);
      car.style.opacity = back || from >= -1 ? "1" : "0";
      if (paint.getAttribute("fill") !== on.colors[part])
        paint.setAttribute("fill", on.colors[part]);
    });
  /** Returns true once the camera has arrived. */
  const paint = (dt: number) => {
    const { left, right, top, bottom, stops } = town;
    const all = {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      z: Math.min((w - 28) / (right - left), (h - 28) / (bottom - top)),
    };
    const near = Math.max(w < 560 ? 0.92 : 1, all.z);
    if (!cam.z) Object.assign(cam, all);
    const p = along(way, s);
    const side = left + w / 2 / near;
    const want =
      mode === "map"
        ? all
        : mode === "ride"
          ? {
              x: clamp(p.x + (w < 560 ? 26 : 70), side, Math.max(right - w / 2 / near, side)),
              y: p.y + (goal === null ? 0 : 58),
              z: near,
            }
          : { ...aim, z: near };
    const k = less.matches ? 1 : drag ? 0.6 : 1 - Math.exp(-dt * (mode === "map" ? 2.8 : 3.6));
    // the size changes evenly on a logarithmic scale
    cam.z = Math.exp(mix(Math.log(cam.z), Math.log(want.z), k));
    cam.x = mix(cam.x, want.x, k);
    cam.y = mix(cam.y, want.y, k);
    world.setAttribute(
      "transform",
      `translate(${w / 2} ${h / 2}) scale(${cam.z}) translate(${-cam.x} ${-cam.y})`,
    );
    const far = near > all.z ? 1 - clamp((cam.z - all.z) / (near - all.z)) : 0;
    names.style.opacity = String(ease((0.62 - far) / 0.3));
    signs.style.opacity = String(ease((far - 0.72) / 0.25));
    const wide = mix(1, clamp(0.78 / all.z, 1, 2.9), far ** 1.5);
    if (wide !== thick) {
      thick = wide;
      for (const { node, name, size } of strokes) node.setAttribute(name, String(size * wide));
      for (const { node, at, dy } of plates)
        node.setAttribute("transform", `translate(${at}) scale(${1 / all.z}) translate(0 ${dy})`);
    }
    const big = mix(1, clamp(0.62 / all.z, 1, 2.2), far ** 1.5);
    // rush hour, once the ride is over
    const rush = done && mode !== "ride";
    train.node.style.opacity = !rush && time > 1.2 ? "1" : "0";
    crowd.style.opacity = rush ? "1" : "0";
    put(train, way, s, big);
    if (rush)
      others.forEach((one, n) => {
        const run = Math.max(ways[n].long - CAR * CARS * big, 1);
        const q = ((less.matches ? 0 : time * 260) + n * 610) % (run * 2);
        const back = q > run;
        put(one, ways[n], back ? run * 2 - q : q + CAR * big * (CARS - 1), big, back);
      });
    if (!done) {
      const { title } = stops[way.stops[next].i];
      say(v === 0 && Math.abs(way.stops[next].s - s) < 1 ? title : `Next stop: ${title}`);
    }
    return (
      Math.abs(cam.z - want.z) + Math.abs(cam.x - want.x) * 0.01 + Math.abs(cam.y - want.y) * 0.01 <
      0.004
    );
  };
  const tick = (now: number) => {
    frame = 0;
    if (!seen || !w) return;
    const go = met && !options.paused;
    const dt = last && go ? clamp((now - last) / 1000, 0, 0.05) : 0;
    last = now;
    const before = time;
    time += dt;
    // after the opening, the camera goes to the train
    if (before < 2.1 && time >= 2.1 && mode === "map" && picked === null) look("ride");
    if (time > 2.6) drive(dt);
    const still = paint(dt);
    shine(dt);
    const long = words && words.wide * 2.5 > lamps.clientWidth - 10 && !less.matches;
    const rush = done && !less.matches;
    if (!go || (still && time > 3 && !drag && !rush && !long && (!going || done))) last = 0;
    else frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  // ---- a hand on the map. Places are worked out by hand, because a parent may have been scaled
  const scaled = () => board.getBoundingClientRect().width / w || 1;
  /** Is it on the map, and not on the sign of a station? */
  const onMap = (event: MouseEvent) => {
    if (event.isTrusted) return view.contains(event.target as Node);
    const r = board.getBoundingClientRect();
    const [x, y] = [event.clientX, event.clientY];
    return x > r.left && x < r.right && y > r.top && y < r.bottom;
  };
  const drop = () => {
    // a click that ends a drag does not open a station
    if (drag && drag.far < 6) drag = null;
    else setTimeout(() => (drag = null));
    board.style.cursor = "grab";
  };
  box.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button || options.paused || !onMap(event)) return;
      drag = { x: event.clientX, y: event.clientY, far: 0 };
    },
    { signal },
  );
  box.addEventListener(
    "pointermove",
    (event) => {
      if (!drag) return;
      const scale = scaled() * cam.z;
      const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
      drag.far += Math.hypot(dx, dy);
      [drag.x, drag.y] = [event.clientX, event.clientY];
      if (drag.far < 6) return;
      if (event.isTrusted && !board.hasPointerCapture(event.pointerId))
        board.setPointerCapture(event.pointerId);
      board.style.cursor = "grabbing";
      if (mode !== "free") Object.assign(aim, { x: cam.x, y: cam.y });
      aim.x = clamp(aim.x - dx / scale, town.left, town.right);
      aim.y = clamp(aim.y - dy / scale, town.top, town.bottom);
      if (mode !== "free") look("free");
      wake();
    },
    { signal },
  );
  box.addEventListener("pointerup", drop, { signal });
  box.addEventListener("pointercancel", drop, { signal });
  box.addEventListener(
    "click",
    (event) => {
      if (drag || options.paused || !onMap(event)) return;
      const spot = event.isTrusted && (event.target as Element).closest("[data-station]");
      if (spot && mode !== "map") return choose(Number(spot.getAttribute("data-station")));
      const r = board.getBoundingClientRect();
      const x = ((event.clientX - r.left) / scaled() - w / 2) / cam.z + cam.x;
      const y = ((event.clientY - r.top) / scaled() - h / 2) / cam.z + cam.y;
      const away = (one: Stop) => Math.hypot(one.x - x, one.y - y);
      const near = town.stops.reduce((a, b) => (away(b) < away(a) ? b : a));
      if (away(near) * cam.z < 24) choose(near.i);
    },
    { signal },
  );
  view.addEventListener(
    "keydown",
    (event) => {
      const spot = (event.target as Element).closest("[data-station]");
      if (!spot || options.paused) return;
      const { lines, stops, last } = town;
      const now = stops[Number(spot.getAttribute("data-station"))];
      const line = lines[now.line];
      const k = line.stops.indexOf(now.i);
      const beside = (way: 1 | -1) =>
        stops
          .filter((q) => (q.y - now.y) * way > 20 && q.line !== now.line)
          .sort((a, b) => Math.abs(a.x - now.x) - Math.abs(b.x - now.x))[0]?.i;
      const to = {
        Enter: now.i,
        " ": now.i,
        ArrowRight: line.stops[k + 1] ?? (line.to >= 0 ? line.to : undefined),
        ArrowLeft: line.stops[k - 1] ?? (line.from >= 0 ? line.from : undefined),
        ArrowUp: beside(-1),
        ArrowDown: beside(1),
        Home: 0,
        End: last,
      }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      choose(to);
      spots[to].focus({ preventScroll: true });
    },
    { signal },
  );
  box.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && picked !== null) choose(null);
    },
    { signal },
  );
  runner.addEventListener(
    "click",
    () => {
      if (options.paused) return;
      if (done) restart();
      else if (picked !== null) choose(null);
      else if (mode === "map") {
        mode = "ride";
        run(true);
      } else run(!going);
    },
    { signal },
  );
  whole.addEventListener(
    "click",
    () => {
      close();
      picked = goal = null;
      look(mode === "map" ? "ride" : "map");
    },
    { signal },
  );
  ring(runner, "#FFFFFF");
  ring(whole, "#FFFFFF");

  /** Reads the options again. */
  let [commits, trunk]: [Commit[] | undefined, string] = [undefined, ""];
  const update = () => {
    heading.textContent = options.repo ?? "your/repo";
    const list = options.commits?.length ? options.commits : blank;
    if (list !== commits || (options.trunk ?? "main") !== trunk) {
      commits = list;
      trunk = options.trunk ?? "main";
      town = survey(list, trunk);
      build();
    } else if (picked !== null) open(picked);
    if (!intro.length && !time && !options.paused && !less.matches) opening();
    hold();
    wake();
  };
  const measure = () => {
    [w, h] = [board.clientWidth, board.clientHeight];
    thick = 0;
    chips.style.flexWrap = w < 560 ? "nowrap" : "wrap";
    wake();
  };
  const size = new ResizeObserver(measure);
  const eye = new IntersectionObserver(
    ([entry]) => {
      seen = entry.isIntersecting;
      if (entry.intersectionRatio > 0.25) met = true;
      last = 0;
      hold();
      if (seen) wake();
    },
    { threshold: [0, 0.3] },
  );
  update();
  measure();
  // the first picture is there before the page is shown
  if (w) {
    paint(0);
    shine(0);
  }
  size.observe(board);
  eye.observe(board);
  box.addEventListener("refresh", update, { signal });
  less.addEventListener(
    "change",
    () => {
      if (!less.matches) return;
      intro.forEach((one) => one.finish());
      time = Math.max(time, 9);
      run(false);
    },
    { signal },
  );
  // Web fonts can arrive late: light the sign again once they are here.
  document.fonts?.load(`700 13px ${getComputedStyle(box).fontFamily}`).then(
    () => {
      words = null;
      if (!signal.aborted) wake();
    },
    () => {},
  );

  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    size.disconnect();
    eye.disconnect();
    close();
    view.remove();
    chips.replaceChildren();
  };
}

/* React */

const round: CSSProperties = {
  display: "grid",
  flexShrink: 0,
  placeItems: "center",
  width: 44,
  height: 44,
  padding: 0,
  border: 0,
  borderRadius: "50%",
  outline: "none",
  outlineOffset: 2,
  background: "#21262D",
  color: "#FFFFFF",
  cursor: "pointer",
};

export function CommitMetro({
  commits,
  repo,
  trunk,
  onSelect,
  locale,
  paused = false,
  className,
  style,
}: CommitMetroOptions & {
  commits: Commit[];
  className?: string;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLElement>(null);
  // The metro reads this as it runs.
  const live = useRef<CommitMetroOptions>({});
  useEffect(() => {
    Object.assign(live.current, { commits, repo, trunk, onSelect, locale, paused });
  });
  useEffect(() => mountCommitMetro(box.current!, live.current), []);
  useEffect(() => {
    box.current!.dispatchEvent(new Event("refresh"));
  }, [commits, repo, trunk, locale, paused]);
  return (
    <section
      ref={box}
      data-slot="commit-metro"
      aria-label="Commit history"
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: 820,
        maxWidth: "100%",
        overflow: "hidden",
        borderRadius: 16,
        background: "#0D1117",
        color: "#FFFFFF",
        fontSize: 15,
        fontWeight: 500,
        lineHeight: 1.4,
        letterSpacing: "normal",
        textAlign: "left",
        ...style,
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", gap: 8, padding: "14px 16px 12px 20px" }}
      >
        <div
          data-repo=""
          style={{
            flex: 1,
            minWidth: 0,
            overflow: "hidden",
            fontSize: 18,
            fontWeight: 700,
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        />
        <button type="button" data-run="" aria-label="Start the train" style={round}>
          <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
            <path d={PLAY} />
          </svg>
        </button>
        <button type="button" data-map="" aria-label="Whole map" aria-pressed="true" style={round}>
          <svg
            viewBox="0 0 24 24"
            width="24"
            height="24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 4 3.500 6.200v13.600L9 17.600l6 2.400 5.500-2.200V4.200L15 6.400 9 4zM9 4v13.600M15 6.400V20" />
          </svg>
        </button>
      </div>
      <div
        style={{
          margin: "0 16px 12px",
          padding: "8px 12px",
          borderRadius: 8,
          background: "#07090C",
          boxShadow: "inset 0 0 0 1px #2B323B",
        }}
      >
        <canvas aria-hidden="true" style={{ display: "block", width: "100%", height: 45 }} />
        <span
          data-here=""
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            overflow: "hidden",
            clipPath: "inset(50%)",
            whiteSpace: "nowrap",
          }}
        />
      </div>
      <div
        data-board=""
        style={{
          position: "relative",
          height: 420,
          overflow: "hidden",
          background: GROUND,
          cursor: "grab",
          touchAction: "pan-y",
          userSelect: "none",
          WebkitUserSelect: "none",
        }}
      />
      <div
        data-lines=""
        role="group"
        aria-label="Lines"
        style={{
          display: "flex",
          gap: 8,
          overflowX: "auto",
          padding: "12px 16px",
          scrollbarWidth: "none",
        }}
      />
    </section>
  );
}
