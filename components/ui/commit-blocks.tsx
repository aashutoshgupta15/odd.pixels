"use client";

// Commit blocks from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

/** `date` is YYYY-MM-DD. */
export type Day = { date: string; count: number };

interface CommitBlocksOptions {
  /** One entry for each day, oldest first, without gaps. */
  days?: Day[];
  /** The heading, or a function that gets the total and returns it. */
  title?: string | ((total: number) => string);
  /** What is counted: one of them, and many. */
  unit?: [one: string, many: string];
  /** Set it to false to show the finished graph at once. */
  animate?: boolean;
  /** Called when a day is clicked. */
  onSelect?: (day: Day) => void;
  /** Called when the longest streak has landed. */
  onDone?: () => void;
  /** The language of the dates and numbers. */
  locale?: string;
  paused?: boolean;
}

/** Turns the contributionCalendar of GitHub's GraphQL API into days. */
export const fromGitHub = (calendar: {
  weeks: { contributionDays: { date: string; contributionCount: number }[] }[];
}): Day[] =>
  calendar.weeks.flatMap((week) =>
    week.contributionDays.map((day) => ({ date: day.date, count: day.contributionCount })),
  );

const TAU = Math.PI * 2;
const QUARTER = Math.PI / 2;
const SOFT = "#AEB9C6";
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return x - Math.floor(x);
};
/** An 8-day streak, but a 9-day streak. */
const an = (n: number) => (/^(8|(11|18)$)/.test(String(n)) ? "an" : "a");
type Pen = CanvasRenderingContext2D;
const across = (c: Pen, x0: number, x1: number, ...colors: string[]) => {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
};

// ---- the year
type Cell = { i: number; w: number; d: number; level: number; count: number; streak: number };
type Piece = {
  cells: Cell[];
  start: number;
  long: number;
  /** The middle of its place: day, week. */
  to: [number, number];
  turns: number;
  shift: number;
  low: number;
};
const at = (date: string) => new Date(`${date}T12:00:00Z`);
const middleOf = (cells: Cell[]): [w: number, d: number] =>
  cells.length
    ? [
        cells.reduce((n, cell) => n + cell.w, 0) / cells.length,
        cells.reduce((n, cell) => n + cell.d, 0) / cells.length,
      ]
    : [0, 3];

const build = (days: Day[]) => {
  const busy = days
    .map((d) => d.count)
    .filter(Boolean)
    .sort((a, b) => a - b);
  const mark = (q: number) => busy[Math.floor(busy.length * q)] ?? 1;
  const [a, b, c] = [mark(0.25), mark(0.5), mark(0.78)];
  const first = at(days[0].date).getUTCDay();
  const streaks: Cell[][] = [];
  const cells = days.map(({ count }, i) => {
    const level = !count ? 0 : count <= a ? 1 : count <= b ? 2 : count <= c ? 3 : 4;
    const [w, d] = [Math.floor((i + first) / 7), (i + first) % 7];
    const cell: Cell = { i, w, d, level, count, streak: -1 };
    if (count) {
      if (!i || !days[i - 1].count) streaks.push([]);
      streaks.at(-1)!.push(cell);
      cell.streak = streaks.length - 1;
    }
    return cell;
  });
  const longest = streaks.reduce(
    (best, s, i) => (s.length > (streaks[best]?.length ?? 0) ? i : best),
    0,
  );
  const weeks = cells.at(-1)!.w + 1;
  const grid = new Map(cells.map((cell) => [cell.w * 7 + cell.d, cell]));
  const get = (w: number, d: number) => (d < 0 || d > 6 ? undefined : grid.get(w * 7 + d));

  // the year is cut into pieces that can be dropped from above
  const taken = new Set<Cell>();
  const open = (cell?: Cell): cell is Cell =>
    !!cell && !!cell.level && cell.streak !== longest && !taken.has(cell);
  const pieces: Piece[] = [];
  let clock = 0.9;
  for (const seed of cells) {
    if (!open(seed)) continue;
    const piece = [seed];
    taken.add(seed);
    const n = pieces.length;
    const want = [2, 3, 4, 4, 4, 5][Math.floor(rnd(n * 3.1) * 6)];
    while (piece.length < want) {
      const near = piece
        .flatMap(({ w, d }) => [get(w, d + 1), get(w, d - 1), get(w + 1, d)])
        .filter(open)
        .filter(
          (cell) => cell.w <= seed.w + 1 && (cell.w === seed.w || !open(get(cell.w - 1, cell.d))),
        );
      if (!near.length) break;
      const cell = near[Math.floor(rnd(n * 7 + piece.length) * near.length)];
      piece.push(cell);
      taken.add(cell);
    }
    // the first ones take their time, and then it goes faster and faster
    const slow = Math.exp(-n / 13);
    const [ws, ds] = [piece.map((p) => p.w), piece.map((p) => p.d)];
    pieces.push({
      cells: piece,
      start: clock,
      long: 0.3 + slow * 0.62,
      to: [(Math.min(...ds) + Math.max(...ds)) / 2, (Math.min(...ws) + Math.max(...ws)) / 2],
      turns: slow > 0.12 ? Math.floor(rnd(n * 5) * 3) - 1 : 0,
      shift: slow > 0.12 ? Math.round((rnd(n * 9) - 0.5) * 5) : 0,
      low: Math.min(...ws),
    });
    clock += 0.085 + slow * 0.52;
  }
  // a line is full when all seven days of a week have something
  const full = Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => get(w, d)).every((cell) => cell?.level),
  );
  const months: { w: number; date: Date }[] = [];
  days.forEach((day, i) => {
    if (i && day.date.slice(0, 7) !== days[i - 1].date.slice(0, 7))
      months.push({ w: cells[i].w + (cells[i].d ? 1 : 0), date: at(day.date) });
  });
  const end = pieces.at(-1);
  const built = (end ? end.start + end.long : 0.5) + 0.55;
  let best = 0;
  days.forEach((day, i) => {
    if (day.count > days[best].count) best = i;
  });
  return {
    days,
    cells,
    get,
    weeks,
    pieces,
    full,
    months,
    streaks,
    longest,
    gold: streaks[longest] ?? [],
    times: {
      built,
      zoomed: built + 1,
      down: built + 1.85,
      drop: built + 2.75,
      done: built + 3.2,
    },
    best,
    total: days.reduce((n, d) => n + d.count, 0),
  };
};

// ---- one tile, painted once for each colour
const GREEN = [
  ["#1C232C", "#171D25", "#0F141A"],
  ["#1E7A44", "#0F5A2E", "#07371B"],
  ["#2FA257", "#167F3E", "#0A5027"],
  ["#55D572", "#2BAE4D", "#127435"],
  ["#B4FFBE", "#56E070", "#1FA045"],
];
const GOLD = [
  GREEN[0],
  ["#D79A3A", "#B0721A", "#6E410A"],
  ["#EDB44A", "#CE8C22", "#85530E"],
  ["#FFD166", "#EFAC2E", "#A56912"],
  ["#FFF3B8", "#FFD04A", "#CC8A16"],
];
const tile = (px: number, [hi, mid, lo]: string[], flat: boolean) => {
  const node = document.createElement("canvas");
  node.width = node.height = px;
  const c = node.getContext("2d")!;
  c.scale(px / 48, px / 48);
  const square = (gap: number, r: number) => {
    c.beginPath();
    c.roundRect(gap, gap, 48 - gap * 2, 48 - gap * 2, r);
  };
  if (flat) {
    c.fillStyle = mid;
    square(3.4, 8);
    c.fill();
    c.strokeStyle = "rgba(255,255,255,.055)";
    c.lineWidth = 1.5;
    square(3.8, 7.4);
    c.stroke();
    return node;
  }
  c.fillStyle = lo;
  square(2.6, 9);
  c.fill();
  let g = c.createLinearGradient(0, 2, 0, 42);
  g.addColorStop(0, hi);
  g.addColorStop(0.3, mid);
  g.addColorStop(1, mid);
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(2.6, 2.6, 42.8, 38, 9);
  c.fill();
  // a shallow dish that catches the light from below
  g = c.createLinearGradient(0, 9, 0, 35);
  g.addColorStop(0, lo);
  g.addColorStop(0.5, mid);
  g.addColorStop(1, hi);
  c.globalAlpha = 0.55;
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(10, 9, 28, 25, 6);
  c.fill();
  c.globalAlpha = 0.75;
  c.strokeStyle = hi;
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(4, 14);
  c.quadraticCurveTo(4, 4, 13, 3.6);
  c.lineTo(35, 3.6);
  c.quadraticCurveTo(44, 4, 44, 14);
  c.stroke();
  c.globalAlpha = 0.9;
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.ellipse(11, 8.2, 3.6, 1.7, -0.5, 0, TAU);
  c.fill();
  return node;
};

// ---- small wooden sounds, off until someone wants them
const studio = () => {
  const ac = new AudioContext();
  const out = ac.createGain();
  out.gain.value = 0.7;
  out.connect(ac.createDynamicsCompressor()).connect(ac.destination);
  const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const tone = (
    from: number,
    to: number,
    long: number,
    loud: number,
    wait = 0,
    type: OscillatorType = "sine",
  ) => {
    const t = ac.currentTime + wait;
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + long * 0.5);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(loud, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0004, t + long);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + long);
  };
  const puff = (hz: number, long: number, loud: number) => {
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noise;
    const filter = ac.createBiquadFilter();
    filter.frequency.value = hz;
    const g = ac.createGain();
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.0004, t + long);
    src.connect(filter).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + long);
  };
  return {
    wake: () => void ac.resume().catch(() => {}),
    close: () => void ac.close().catch(() => {}),
    /** A piece lands. */
    land: (n: number) => {
      tone(250 + (n % 7) * 26, 140, 0.09, 0.26);
      puff(2200, 0.035, 0.16);
    },
    /** A week is full. */
    line: (n: number) =>
      [0, 4, 7, 12].forEach((step, i) => {
        const hz = 523 * 2 ** ((step + (n % 5) * 2) / 12);
        tone(hz, hz, 0.34, 0.09, i * 0.045, "triangle");
      }),
    /** Something heavy lands. */
    slam: (big: number) => {
      tone(120, 34, 0.5, 0.9 * big);
      puff(700, 0.4 * big, 0.6 * big);
    },
  };
};

const ICONS = {
  loud: "M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.300a8 8 0 0 1 0 11.400",
  quiet: "m16 9.500 5 5M21 9.500l-5 5",
};

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  size: number;
  color: string;
};
type Shot = { t: number; w: number; d: number; big: number };

/** Drops the blocks inside `box`. Returns a function that removes everything again. */
export function mountCommitBlocks(box: HTMLElement, options: CommitBlocksOptions = {}) {
  const find = <T extends Element>(selector: string) => box.querySelector<T>(selector)!;
  const heading = find<HTMLElement>("[data-title]");
  const facts = find<HTMLElement>("[data-facts]");
  const loud = find<HTMLButtonElement>("[data-sound]");
  const again = find<HTMLButtonElement>("[data-again]");
  const node = find<HTMLCanvasElement>("canvas");
  const c = node.getContext("2d")!;
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;
  const blank: Day[] = [{ date: new Date().toISOString().slice(0, 10), count: 0 }];

  let it = build(blank);
  let locale = "en";
  let names: string[] = [];
  let weekdays: string[] = [];
  let font = "sans-serif";
  let sound: ReturnType<typeof studio> | undefined;
  let quiet = true;
  let art: { green: HTMLCanvasElement[]; gold: HTMLCanvasElement[] } | undefined;
  let [w, h, dpr, frame, last] = [0, 0, 1, 0, 0];
  let [seen, met] = [false, false];

  // what has happened so far, in seconds
  let t = 0;
  let done = false;
  /** It was paused before it began, so it shows the end until it may start. */
  let held = false;
  let fast = false;
  let hover: number | null = null;
  let pick: { cells: Cell[]; t: number; hit: boolean } | null = null;
  let sparks: Spark[] = [];
  let shots: Shot[] = [];
  let [score, shown, cam, shake, lines, lineAt, landed] = [0, 0, 0, 0, 0, -9, 0];
  let [fell, slammed] = [false, false];
  const down = new Set<number>(); // the days that have landed
  let flash = new Float32Array();
  let lit = new Float32Array();
  let rise = new Float32Array();

  const number = (n: number) => n.toLocaleString(locale);
  const name = (date: Date, how: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString(locale, { ...how, timeZone: "UTC" });
  const amount = (n: number) => {
    const [one, many] = options.unit ?? ["contribution", "contributions"];
    return n ? `${number(n)} ${n === 1 ? one : many}` : `No ${many}`;
  };
  const heard = () => (quiet ? undefined : sound);

  // ---- the words
  const say = () => {
    const parts: HTMLElement[] = [];
    const add = (words: string, color = "", bold = "") => {
      const part = document.createElement("span");
      part.textContent = words;
      part.style.color = color;
      if (bold) {
        const strong = document.createElement("b");
        strong.textContent = bold;
        strong.style.color = "#FFFFFF";
        part.append(strong);
      }
      parts.push(part);
      return part;
    };
    const cell = hover === null ? undefined : it.cells[hover];
    if (cell) {
      add("", "", amount(cell.count));
      add(name(at(it.days[cell.i].date), { weekday: "short", month: "long", day: "numeric" }));
      const run = it.streaks[cell.streak]?.length ?? 0;
      if (run > 1)
        add(
          `Part of ${an(run)} ${run}-day streak`,
          cell.streak === it.longest ? "#FFD04A" : "#7CF08E",
        );
    } else if (done && it.total) {
      add("Full weeks ", "", number(it.full.filter(Boolean).length));
      const { date, count } = it.days[it.best];
      const best = add("Busiest day ", "", number(count));
      best.append(` on ${name(at(date), { month: "short", day: "numeric" })}`);
      add("Click a day to lift its streak").style.marginInlineStart = w >= 560 ? "auto" : "";
    } else if (!done) add("One line is one week. Hold to drop faster");
    facts.replaceChildren(...parts);
    const i = hover ?? it.days.length - 1;
    node.setAttribute("aria-valuemax", String(it.days.length));
    node.setAttribute("aria-valuenow", String(i + 1));
    node.setAttribute(
      "aria-valuetext",
      `${name(at(it.days[i].date), { weekday: "short", month: "long", day: "numeric" })}, ${amount(it.days[i].count)}`,
    );
  };
  const mark = () => {
    loud.setAttribute("aria-pressed", String(!quiet));
    loud.querySelector("path:last-child")!.setAttribute("d", quiet ? ICONS.quiet : ICONS.loud);
  };

  const reset = (end: boolean) => {
    sparks = [];
    shots = [];
    score = shown = cam = shake = lines = landed = t = 0;
    lineAt = -9;
    fell = slammed = end;
    pick = null;
    fast = false;
    hover = null;
    down.clear();
    flash = new Float32Array(it.weeks).fill(-9);
    lit = new Float32Array(it.cells.length).fill(-9);
    rise = new Float32Array(it.cells.length);
    if (end) {
      for (const cell of it.cells) if (cell.level) down.add(cell.i);
      t = it.times.done + 9;
      landed = it.pieces.length;
      score = shown = it.total;
      lines = it.full.filter(Boolean).length;
    }
    done = end;
    box.dataset.done = String(done);
    say();
  };
  const restart = () => {
    held = !!options.paused;
    reset(held || options.animate === false || less.matches);
    wake();
  };

  // ---- where the board is: a tower while it is built, a graph once it lies down
  const pose = () => {
    const { times, weeks } = it;
    const wide = w >= 560;
    const S = Math.min((h - 40) / 10.6, wide ? 38 : (w - 156) / 7);
    const zoom = ease((t - times.built) / (times.zoomed - times.built));
    const tip = clamp((t - times.zoomed) / (times.down - times.zoomed)) ** 2.7;
    const after = t - times.down;
    const bounce = after > 0 ? Math.abs(Math.sin(after * 11)) * Math.exp(-after * 6.5) * 0.05 : 0;
    const turn = (tip - bounce) * QUARTER;
    const small = Math.min((h - 46) / weeks, S);
    const label = wide ? 34 : 0;
    const f = Math.min((w - (wide ? 48 : 24) - label) / weeks, 17);
    const k = mix(mix(S, small, zoom), f, tip ** 4);
    const floor = mix(h - 24, h * 0.59 + f * 3.5, tip);
    const high = Math.abs(Math.cos(turn)) * (weeks / 2) * k + Math.abs(Math.sin(turn)) * 3.5 * k;
    const stand = mix(w / 2, Math.max(w * 0.13, small * 4 + 12), zoom);
    return {
      wide,
      S,
      zoom,
      tip,
      turn,
      k,
      f,
      floor,
      cx: mix(stand, (w + label) / 2, tip),
      cy: floor - high + cam * S * (1 - zoom),
    };
  };
  type Pose = ReturnType<typeof pose>;
  const spot = (p: Pose, week: number, day: number) => {
    const [x, y] = [(day - 3) * p.k, -(week - (it.weeks - 1) / 2) * p.k];
    const [cos, sin] = [Math.cos(p.turn), Math.sin(p.turn)];
    return [p.cx + cos * x - sin * y, p.cy + sin * x + cos * y];
  };
  /** A tile looks the same after a quarter turn, so the light can stay on top while it tips. */
  const stamp = (
    sprite: HTMLCanvasElement,
    x: number,
    y: number,
    size: number,
    turn: number,
    alpha = 1,
  ) => {
    const part = turn / QUARTER - Math.floor(turn / QUARTER + 1e-6);
    if (part < 0.002 || part > 0.998) {
      c.globalAlpha = alpha;
      c.drawImage(sprite, x - size / 2, y - size / 2, size, size);
      c.globalAlpha = 1;
      return;
    }
    c.save();
    c.translate(x, y);
    c.rotate(part * QUARTER);
    c.globalAlpha = alpha;
    c.drawImage(sprite, -size / 2, -size / 2, size, size);
    c.rotate(-QUARTER);
    c.globalAlpha = alpha * ease((part - 0.3) / 0.6);
    c.drawImage(sprite, -size / 2, -size / 2, size, size);
    c.restore();
  };
  const burst = (x: number, y: number, n: number, power: number, colors: string[], wide = 0) => {
    for (let i = 0; i < n && sparks.length < 420; i++) {
      const a = -Math.PI * Math.random();
      const v = power * (0.3 + Math.random());
      sparks.push({
        x: x + (Math.random() - 0.5) * wide,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.8,
        life: 0.35 + Math.random() * 0.6,
        age: 0,
        size: 1.5 + Math.random() * 3.5,
        color: colors[i % colors.length],
      });
    }
  };

  // ---- what happens
  const land = (piece: Piece, p: Pose) => {
    for (const cell of piece.cells) {
      down.add(cell.i);
      lit[cell.i] = t;
      score += cell.count;
      if (piece.cells.some((o) => o.d === cell.d && o.w < cell.w)) continue;
      const [x, y] = spot(p, cell.w, cell.d);
      if (y < h) burst(x, y + p.k / 2, 5, 70, ["#7CF08E", "#C9D6E2", "#39D353"], p.k);
    }
    shake = Math.max(shake, 1.6 + piece.cells.length * 0.5);
    shots.push({ t, w: piece.low, d: piece.to[0], big: 0.06 });
    heard()?.land(landed);
    for (const row of new Set(piece.cells.map((cell) => cell.w))) {
      if (!it.full[row]) continue;
      if (!Array.from({ length: 7 }, (_, d) => it.get(row, d)!.i).every((i) => down.has(i)))
        continue;
      flash[row] = lineAt = t;
      heard()?.line(lines);
      lines++;
      shake = 5;
      for (let d = 0; d < 7; d++) {
        const [x, y] = spot(p, row, d);
        burst(x, y, 6, 190, ["#FFFFFF", "#9BF6A8", "#57F287"]);
      }
    }
  };
  const physics = (dt: number) => {
    const { pieces, times, weeks, gold } = it;
    t += dt * (fast && t < times.built ? 5 : 1);
    const p = pose();
    for (; landed < pieces.length; landed++) {
      const piece = pieces[landed];
      if (t < piece.start + piece.long) break;
      land(piece, p);
    }
    if (!fell && t > times.down) {
      fell = true;
      shake = 13;
      shots.push({ t, w: weeks, d: 3, big: 0.75 });
      heard()?.slam(0.6);
      const half = (weeks / 2) * p.f;
      for (let i = 0; i < 26; i++)
        burst(
          mix(p.cx - half, p.cx + half, i / 25),
          p.floor,
          4,
          110,
          ["#8B98A6", "#C9D6E2", "#3F4B58"],
          20,
        );
    }
    if (!slammed && t > times.done) {
      slammed = true;
      for (const cell of gold) {
        down.add(cell.i);
        lit[cell.i] = t;
        score += cell.count;
      }
      for (const row of new Set(gold.map((cell) => cell.w)))
        if (it.full[row]) {
          lines++;
          flash[row] = t;
        }
      if (gold.length) {
        const [week, day] = middleOf(gold);
        shake = 20;
        shots.push({ t, w: week, d: day, big: 1.5 });
        const [x, y] = spot(p, week, day);
        burst(x, y + p.k * 3, 90, 340, ["#FFD04A", "#FFF3B8", "#FFFFFF", "#57F287"], p.k * 6);
        heard()?.slam(1);
        heard()?.line(3);
      }
      done = true;
      box.dataset.done = "true";
      say();
      options.onDone?.();
    }
    if (pick) {
      const age = t - pick.t;
      if (!pick.hit && age > 0.66) {
        pick.hit = true;
        const [week, day] = middleOf(pick.cells);
        const big = clamp(0.35 + pick.cells.length * 0.06, 0, 1.4);
        shots.push({ t, w: week, d: day, big });
        shake = 4 + big * 9;
        const [x, y] = spot(p, week, day);
        burst(
          x,
          y + p.k,
          10 + pick.cells.length * 2,
          130 + big * 130,
          pick.cells[0].streak === it.longest ? ["#FFD04A", "#FFF3B8"] : ["#57F287", "#C9FFD2"],
          p.k * 3,
        );
        heard()?.slam(0.3 + big * 0.4);
      }
      if (age > 1) pick = null;
    }
    shots = shots.filter((s) => t - s.t < 1.6);
    shake *= Math.exp(-dt * 8.5);
    if (shake < 0.05) shake = 0;
    shown += (score - shown) * (1 - Math.exp(-dt * 11));
    if (Math.abs(score - shown) < 0.6) shown = score;
    // the camera follows the top of the tower
    let top = 0;
    for (let i = Math.min(landed, pieces.length - 1); i >= 0 && i > landed - 6; i--)
      top = Math.max(top, pieces[i].low);
    const goal = clamp(top - 3.6, 0, Math.max(weeks - 8, 0));
    cam += (goal - cam) * (1 - Math.exp(-dt * (fast ? 16 : 5)));
    for (const s of sparks) {
      s.age += dt;
      s.vy += 620 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    sparks = sparks.filter((s) => s.age < s.life);
    for (let i = 0; i < rise.length; i++) {
      const to = hover === i ? 1 : 0;
      if (rise[i] === to) continue;
      rise[i] = Math.abs(to - rise[i]) < 0.01 ? to : mix(rise[i], to, 1 - Math.exp(-dt * 20));
    }
  };
  /** Tiles jump when something heavy lands beside them. */
  const jump = (cell: Cell) => {
    let y = 0;
    for (const s of shots) {
      const far = Math.hypot(cell.w - s.w, (cell.d - s.d) * 0.8);
      const age = t - s.t - far * 0.013;
      if (age > 0)
        y -= s.big * Math.sin(Math.min(age * 15, TAU)) * Math.exp(-age * 5 - far * 0.045);
    }
    return Math.min(y, 0.12);
  };

  // ---- the picture
  const text = (
    words: string,
    x: number,
    y: number,
    size: number,
    weight: number,
    color: string,
    align: CanvasTextAlign = "left",
  ) => {
    c.font = `${weight} ${size}px ${font}`;
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(words, x, y);
  };
  const paintBack = (p: Pose, away: number, ground: number) => {
    // the ground
    c.fillStyle = across(
      c,
      0,
      w,
      "rgba(125,240,142,0)",
      "rgba(160,190,215,.55)",
      "rgba(125,240,142,0)",
    );
    c.fillRect(0, ground, w, 1.4);
    if (away <= 0.01) return;
    // the well
    c.globalAlpha = away;
    c.fillStyle = "rgba(3,6,10,.72)";
    c.fillRect(p.cx - 3.5 * p.k - 5, -20, 7 * p.k + 10, ground + 20);
    for (const side of [-1, 1]) {
      const x = p.cx + side * (3.5 * p.k + 9);
      const g = c.createLinearGradient(x - 5, 0, x + 5, 0);
      g.addColorStop(0, "#5D6B7A");
      g.addColorStop(0.3, "#C9D6E2");
      g.addColorStop(0.5, "#5D6B7A");
      g.addColorStop(1, "#252D37");
      c.fillStyle = g;
      c.fillRect(x - 4, -20, 8, ground + 20);
    }
    c.globalAlpha = 1;
  };
  const paintPlaces = (p: Pose, away: number, size: number) => {
    const { k } = p;
    for (const cell of it.cells) {
      const [x, y] = spot(p, cell.w, cell.d);
      if (y < -k || y > h + k) continue;
      stamp(art!.green[0], x, y, size, p.turn, mix(0.5, 1, p.zoom));
      if (cell.streak !== it.longest || down.has(cell.i)) continue;
      // the longest streak keeps its place until the end
      const a = 0.5 + 0.35 * Math.sin(t * 5 - cell.i * 0.5);
      c.save();
      c.translate(x, y);
      c.rotate(p.turn);
      c.strokeStyle = `rgba(255,208,74,${a})`;
      c.fillStyle = `rgba(255,190,60,${a * 0.2})`;
      c.lineWidth = Math.max(k * 0.045, 0.8);
      c.beginPath();
      c.roundRect(-k * 0.4, -k * 0.4, k * 0.8, k * 0.8, k * 0.15);
      c.fill();
      c.stroke();
      c.restore();
    }
    if (away <= 0.01) return;
    // names of the months beside the tower
    c.globalAlpha = away;
    c.textBaseline = "middle";
    const left = p.cx - 3.5 * k;
    it.months.forEach((month, i) => {
      const [, y] = spot(p, month.w, 0);
      if (y < 0 || y > h) return;
      c.fillStyle = "#7D8B99";
      c.fillRect(left - 24, y + k / 2 - 1, 9, 2);
      text(names[i], left - 29, y + k * 0.24, 14, 650, "#C5CED8", "right");
    });
    c.textBaseline = "alphabetic";
    c.globalAlpha = 1;
  };
  const drawn = (p: Pose, cell: Cell, x: number, y: number, s: number, alpha = 1) => {
    const gold = cell.streak === it.longest && t > it.times.down;
    stamp((gold ? art!.gold : art!.green)[cell.level], x, y, s, p.turn, alpha);
    const hot = 1 - (t - lit[cell.i]) / 0.42;
    const beam = 1 - (t - flash[cell.w] - Math.abs(cell.d - 3) * 0.035) / 0.6;
    const white = Math.max(hot > 0 && hot <= 1 ? hot * 0.7 : 0, beam > 0 && beam <= 1 ? beam : 0);
    if (white <= 0.01) return;
    c.save();
    c.translate(x, y);
    c.rotate(p.turn);
    c.globalAlpha = white * alpha;
    c.fillStyle = "#EFFFF2";
    c.beginPath();
    c.roundRect(-s * 0.46, -s * 0.46, s * 0.92, s * 0.92, s * 0.19);
    c.fill();
    c.restore();
  };
  /** Light runs through a full week. */
  const paintLight = (p: Pose) => {
    const { k } = p;
    for (let row = 0; row < it.weeks; row++) {
      const age = (t - flash[row]) / 0.55;
      if (age < 0 || age > 1) continue;
      const [x, y] = spot(p, row, 3);
      const [long, high] = [k * (4 + age * 9), k * (1 - age * 0.8)];
      c.save();
      c.translate(x, y);
      c.rotate(p.turn);
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = (1 - age) ** 1.5;
      c.fillStyle = across(
        c,
        -long,
        long,
        "rgba(170,255,190,0)",
        "rgba(170,255,190,.95)",
        "rgba(170,255,190,0)",
      );
      c.fillRect(-long, -high / 2, long * 2, high);
      c.restore();
    }
  };
  const paintPieces = (p: Pose, size: number) => {
    const { k } = p;
    for (let n = landed; n < it.pieces.length; n++) {
      const piece = it.pieces[n];
      const q = (t - piece.start) / piece.long;
      if (q < 0) break;
      const [tx, ty] = spot(p, piece.to[1], piece.to[0]);
      const from = -k * 2.4;
      const y = mix(from, ty, q ** 2.1);
      const x = tx + piece.shift * k * (1 - ease((q - 0.16) / 0.3));
      const turn = piece.turns * QUARTER * (1 - ease((q - 0.3) / 0.26));
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      // where it will land
      if (piece.long > 0.36)
        for (const cell of piece.cells) {
          const [gx, gy] = spot(p, cell.w, cell.d);
          c.strokeStyle = `rgba(155,246,168,${0.55 * ease(q * 3)})`;
          c.lineWidth = 1.6;
          c.beginPath();
          c.roundRect(gx - k * 0.42, gy - k * 0.42, k * 0.84, k * 0.84, k * 0.16);
          c.stroke();
        }
      const speed = clamp(2.1 * q ** 1.1 * ((ty - from) / piece.long / 1500));
      const spots = piece.cells.map((cell) => {
        const [dx, dy] = [(cell.d - piece.to[0]) * k, -(cell.w - piece.to[1]) * k];
        return [cell, x + cos * dx - sin * dy, y + sin * dx + cos * dy] as const;
      });
      const long = 130 * speed;
      for (const [, sx, sy] of spots) {
        const g = c.createLinearGradient(0, sy - long, 0, sy);
        g.addColorStop(0, "rgba(124,240,142,0)");
        g.addColorStop(1, `rgba(124,240,142,${0.42 * speed})`);
        c.fillStyle = g;
        c.fillRect(sx - k * 0.42, sy - long, k * 0.84, long);
      }
      for (const [cell, sx, sy] of spots) stamp(art!.green[cell.level], sx, sy, size, turn);
    }
  };
  /** Something heavy, that comes from close to the eye. */
  const heavy = (p: Pose, size: number, list: Cell[], lift: number, trail: number) => {
    const [mx, my] = spot(p, ...middleOf(list));
    const grow = 1 + lift * 0.42;
    c.fillStyle = `rgba(0,0,0,${0.5 * (1 - lift * 0.55)})`;
    for (const cell of list) {
      const [x, y] = spot(p, cell.w, cell.d);
      const s = p.k * (0.9 + lift * 0.25);
      c.fillRect(x - s / 2 + lift * 10, y - s / 2 + 3 + lift * 16, s, s);
    }
    for (let i = trail ? 4 : 0; i >= 0; i--)
      for (const cell of list) {
        const [x, y] = spot(p, cell.w, cell.d);
        const up = lift * h * 0.34 + i * trail * 26;
        drawn(p, cell, mx + (x - mx) * grow, my + (y - my) * grow - up, size * grow, i ? 0.13 : 1);
      }
  };
  const paintHover = (p: Pose, near: Cell) => {
    const [x, y] = spot(p, near.w, near.d);
    const up = rise[near.i];
    const most = Math.max(p.k * 1.7, 20);
    const s = mix(p.k, most, up);
    c.fillStyle = "rgba(0,0,0,.5)";
    c.fillRect(x - most / 2 + 3, y - most / 2 + 5, most, most);
    stamp((near.streak === it.longest ? art!.gold : art!.green)[near.level], x, y - up * 4, s, 0);
    c.strokeStyle = "#FFFFFF";
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(x - s / 2, y - up * 4 - s / 2, s, s, most * 0.2);
    c.stroke();
  };
  /** The ground is polished. */
  const paintMirror = (p: Pose, ground: number) => {
    const lying = ease((p.tip - 0.55) / 0.45);
    if (!lying) return;
    const deep = Math.min(p.f * 7 + 6, h - ground);
    const y = ground + 2;
    const from = Math.round((ground - deep) * dpr);
    if (from > 0) {
      c.save();
      c.globalAlpha = 0.34 * lying;
      c.translate(0, y + deep);
      c.scale(1, -1);
      c.drawImage(node, 0, from, node.width, Math.round(deep * dpr), 0, 0, w, deep);
      c.restore();
    }
    const g = c.createLinearGradient(0, y, 0, y + deep);
    g.addColorStop(0, "rgba(15,23,31,0)");
    g.addColorStop(1, "rgba(16,24,32,1)");
    c.fillStyle = g;
    c.fillRect(0, y, w, deep);
  };
  /** Names around the finished graph. */
  const paintNames = (p: Pose) => {
    const { k, wide } = p;
    const lie = ease((t - it.times.down - 0.15) / 0.5);
    if (!lie) return;
    c.globalAlpha = lie;
    let free = -99;
    c.font = `600 ${wide ? 13 : 12}px ${font}`;
    it.months.forEach((month, i) => {
      const [x, y] = spot(p, month.w, 0);
      const left = x - k / 2;
      const long = c.measureText(names[i]).width;
      if (left < free || left + long + 2 > w) return;
      text(names[i], left + 1, y - k / 2 - 8, wide ? 13 : 12, 600, SOFT);
      free = left + long + 8;
    });
    if (wide)
      [1, 3, 5].forEach((d, i) => {
        const [x, y] = spot(p, 0, d);
        text(weekdays[i], x - k / 2 - 8, y + 4.5, 13, 600, SOFT, "right");
      });
    c.globalAlpha = 1;
  };
  /** The longest streak says its number. */
  const paintStreak = (p: Pose) => {
    const { gold, times } = it;
    if (!gold.length || !slammed) return;
    const age = t - times.done;
    const [week, day] = middleOf(gold);
    // rings run out from where it landed
    const ring = age / 0.75;
    if (ring > 0 && ring < 1) {
      const [x, y] = spot(p, week, day);
      const wide = 1 - (1 - ring) ** 3;
      c.strokeStyle = `rgba(255,224,130,${(1 - ring) ** 1.4})`;
      c.lineWidth = 9 * (1 - ring) + 1;
      c.beginPath();
      c.ellipse(x, y, 30 + wide * w * 0.42, 24 + wide * h * 0.36, 0, 0, TAU);
      c.stroke();
    }
    const pop = clamp(age / 0.26);
    const [x, y] = spot(p, week, 0);
    const big = p.wide ? 64 : 48;
    const words = `${number(gold.length)} day${gold.length > 1 ? "s" : ""}`;
    c.font = `850 ${big}px ${font}`;
    const long = c.measureText(words).width;
    const foot = y - p.k / 2 - 25;
    const base = y - p.k / 2 - (p.wide ? 62 : 54);
    c.strokeStyle = "#FFD04A";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x, foot);
    c.lineTo(x, mix(foot, base + 10, ease((age - 0.12) / 0.3)));
    c.stroke();
    c.save();
    c.translate(clamp(x, long / 2 + 20, w - long / 2 - 20), base);
    c.scale(1 + (1 - pop) ** 2 * 1.4, 1 + (1 - pop) ** 2 * 1.4);
    c.globalAlpha = pop;
    text(words, 0, 0, big, 850, "#FFD04A", "center");
    text("Longest streak", 0, -big * 0.86, 15, 650, "#F4E6BE", "center");
    c.restore();
  };
  /** What stands beside the tower while it is built. */
  const paintSides = (p: Pose, away: number) => {
    const side = away * ease(t / 0.4);
    if (side > 0.01) {
      const { wide, S, cx } = p;
      const right = cx + 3.5 * S + 28;
      c.globalAlpha = side;
      text("Next", right, 40, 14, 650, SOFT);
      const next = it.pieces[landed + 1];
      if (next) {
        const s = wide ? 24 : 15;
        const day = Math.min(...next.cells.map((cell) => cell.d));
        const week = Math.max(...next.cells.map((cell) => cell.w));
        for (const { level, d, w: row } of next.cells)
          c.drawImage(art!.green[level], right - 1 + (d - day) * s, 52 + (week - row) * s, s, s);
      }
      text(wide ? "Full weeks" : "Weeks", right, 146, 14, 650, SOFT);
      const hit = clamp(1 - (t - lineAt) / 0.4);
      const color = hit ? "#B4FFBE" : "#FFFFFF";
      text(number(lines), right, 184 + hit * 2, 34 + hit * 12, 850, color);
      if (it.gold.length) {
        text(wide ? "Longest streak" : "Streak", right, 232, 14, 650, SOFT);
        text(wide ? "Lands last" : "Last", right, 254, 16, 750, "#FFD04A");
      }
      if (wide) {
        const [, many] = options.unit ?? ["", "contributions"];
        const left = cx - 3.5 * S - 92;
        text(many[0].toUpperCase() + many.slice(1), left, 40, 14, 650, SOFT, "right");
        text(number(Math.round(shown)), left, 82, 42, 850, "#FFFFFF", "right");
      }
      c.globalAlpha = 1;
    }
    if (!away) return;
    // a soft edge at the top of the well
    const g = c.createLinearGradient(0, 0, 0, 34);
    g.addColorStop(0, `rgba(10,15,22,${0.9 * away})`);
    g.addColorStop(1, "rgba(10,15,22,0)");
    c.fillStyle = g;
    c.fillRect(p.cx - 4 * p.S, 0, 8 * p.S, 34);
  };
  const paint = () => {
    if (!art) return;
    const { times, gold } = it;
    const p = pose();
    const { k } = p;
    const away = 1 - p.zoom;
    const size = k * (k < 9 ? 1.02 : 1);
    const ground = p.floor + cam * p.S * away + 1;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1;
    c.textBaseline = "alphabetic";
    const back = c.createLinearGradient(0, 0, 0, h);
    back.addColorStop(0, "#0A0F16");
    back.addColorStop(1, "#111922");
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);
    const halo = c.createRadialGradient(w / 2, h * 0.72, 0, w / 2, h * 0.72, w * 0.5);
    halo.addColorStop(0, "rgba(46,160,67,.17)");
    halo.addColorStop(1, "rgba(46,160,67,0)");
    c.fillStyle = halo;
    c.fillRect(0, 0, w, h);

    c.save();
    c.translate(Math.sin(t * 71) * shake * 0.45, Math.cos(t * 83) * shake * 0.6);
    paintBack(p, away, ground);
    paintPlaces(p, away, size);
    const up = new Set(pick?.cells.map((cell) => cell.i));
    for (const cell of it.cells) {
      if (!down.has(cell.i) || up.has(cell.i) || hover === cell.i) continue;
      const [x, y] = spot(p, cell.w, cell.d);
      if (y > -k && y < h + k) drawn(p, cell, x, y + jump(cell) * k, size);
    }
    paintLight(p);
    paintPieces(p, size);
    const drop = (t - times.drop) / (times.done - times.drop);
    if (gold.length && !slammed && drop > 0)
      heavy(p, size, gold, (1 - drop ** 2.6) * 2.1, drop ** 1.6);
    if (pick) {
      const age = t - pick.t;
      const lift = age < 0.5 ? ease(age / 0.42) : 1 - clamp((age - 0.5) / 0.16) ** 2;
      heavy(p, size, pick.cells, lift * 0.62, age > 0.5 && age < 0.66 ? 0.5 : 0);
    }
    if (hover !== null && !up.has(hover)) paintHover(p, it.cells[hover]);
    for (const s of sparks) {
      c.globalAlpha = clamp(1 - s.age / s.life);
      c.fillStyle = s.color;
      c.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
    }
    c.globalAlpha = 1;
    paintMirror(p, ground);
    paintNames(p);
    paintStreak(p);
    c.restore();
    paintSides(p, away);
  };

  const tick = (now: number) => {
    frame = 0;
    if (!seen || !art) return;
    const go = met && !options.paused;
    const dt = last && go ? clamp((now - last) / 1000, 0, 0.05) : 0;
    last = now;
    if (dt) physics(dt);
    paint();
    const idle =
      done &&
      t > it.times.done + 1.8 &&
      !pick &&
      !sparks.length &&
      !shots.length &&
      !shake &&
      shown === score &&
      rise.every((r, i) => r === (hover === i ? 1 : 0));
    if (idle || !go) last = 0;
    else frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const measure = () => {
    [w, h] = [node.clientWidth, node.clientHeight];
    if (!w || !h) return;
    dpr = Math.min(devicePixelRatio || 1, 2);
    [node.width, node.height] = [Math.round(w * dpr), Math.round(h * dpr)];
    const px = Math.round(44 * dpr);
    art = {
      green: GREEN.map((colors, i) => tile(px, colors, !i)),
      gold: GOLD.map((colors, i) => tile(px, colors, !i)),
    };
    say();
    wake();
  };

  // ---- a hand. Places are worked out by hand, because a parent may have been scaled
  const choose = (i: number | null) => {
    if (hover === i) return;
    hover = i;
    say();
    wake();
  };
  /** The day under the pointer, null if there is none, and undefined away from the graph. */
  const seek = (event: PointerEvent) => {
    if (event.isTrusted && event.target !== node) return undefined;
    const { left, top, width } = node.getBoundingClientRect();
    const scale = width / w || 1;
    const [x, y] = [(event.clientX - left) / scale, (event.clientY - top) / scale];
    if (x < 0 || y < 0 || x > w || y > h) return undefined;
    if (!done) return null;
    const p = pose();
    const week = Math.round((x - p.cx) / p.k + (it.weeks - 1) / 2);
    const day = Math.round((y - p.cy) / p.k + 3);
    if (day < -1 || day > 7 || week < -1 || week > it.weeks) return null;
    return it.get(clamp(week, 0, it.weeks - 1), clamp(day, 0, 6)) ?? null;
  };
  /** The whole streak of a day goes up and comes down again. */
  const slam = (cell: Cell) => {
    if (pick || !done || options.paused) return;
    options.onSelect?.(it.days[cell.i]);
    if (cell.streak < 0 || less.matches) return;
    pick = { cells: it.streaks[cell.streak], t, hit: false };
    wake();
  };
  const slow = () => {
    fast = false;
  };
  box.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button || options.paused) return;
      const cell = seek(event);
      if (cell === undefined) return;
      if (!done) {
        fast = true;
        return;
      }
      choose(cell?.i ?? null);
      if (cell) slam(cell);
    },
    { signal },
  );
  box.addEventListener(
    "pointermove",
    (event) => {
      const cell = seek(event);
      if (cell === undefined) slow();
      node.style.cursor = cell?.level ? "pointer" : "";
      if (done && event.pointerType !== "touch") choose(cell?.i ?? null);
    },
    { signal },
  );
  box.addEventListener("pointerup", slow, { signal });
  box.addEventListener("pointercancel", slow, { signal });
  box.addEventListener(
    "pointerleave",
    (event) => {
      slow();
      // a finger always leaves, and the day it chose stays
      if (event.pointerType !== "touch") choose(null);
    },
    { signal },
  );
  node.addEventListener(
    "keydown",
    (event) => {
      const enter = event.key === "Enter" || event.key === " ";
      const end = it.days.length - 1;
      const by = {
        ArrowLeft: -7,
        ArrowRight: 7,
        ArrowUp: -1,
        ArrowDown: 1,
        Home: -end,
        End: end,
      }[event.key];
      if (event.key === "Escape") return choose(null);
      if (!enter && by === undefined) return;
      event.preventDefault();
      if (!done) fast = enter;
      else if (by === undefined) {
        if (!event.repeat) slam(it.cells[hover ?? end]);
      } else if (hover === null) choose(by === -end ? 0 : end);
      else choose(clamp(hover + by, 0, end));
    },
    { signal },
  );
  node.addEventListener("keyup", slow, { signal });
  loud.addEventListener(
    "click",
    () => {
      quiet = !quiet;
      if (!quiet)
        try {
          sound ??= studio();
          sound.wake();
        } catch {
          // it falls without sound
        }
      mark();
    },
    { signal },
  );
  again.addEventListener("click", restart, { signal });
  for (const one of [node, loud, again]) {
    one.addEventListener(
      "focus",
      () => {
        if (one.matches(":focus-visible")) one.style.outline = "2px solid #FFFFFF";
      },
      { signal },
    );
    one.addEventListener("blur", () => (one.style.outline = "none"), { signal });
  }
  node.addEventListener(
    "blur",
    () => {
      slow();
      choose(null);
    },
    { signal },
  );

  /** Reads the options again. */
  let days: Day[] | undefined;
  let animate: boolean | undefined;
  const update = () => {
    const next = options.days ?? [];
    const fresh = !days || next !== days || options.animate !== animate;
    if (!days || next !== days) it = build(next.length ? next : blank);
    days = next;
    animate = options.animate;
    locale = options.locale ?? "en";
    font = getComputedStyle(box).fontFamily;
    names = it.months.map(({ date }) => name(date, { month: "short" }));
    // the first of January 2023 was a Sunday
    weekdays = [2, 4, 6].map((d) => name(new Date(Date.UTC(2023, 0, d)), { weekday: "short" }));
    const { title } = options;
    heading.textContent =
      typeof title === "function"
        ? title(it.total)
        : (title ?? `${amount(it.total)} in the last year`);
    if (fresh || (held && !options.paused)) restart();
    else say();
    wake();
  };

  const size = new ResizeObserver(() => {
    if (node.clientWidth !== w || node.clientHeight !== h) measure();
  });
  const view = new IntersectionObserver(
    ([entry]) => {
      seen = entry.isIntersecting;
      if (entry.intersectionRatio > 0.25) met = true;
      last = 0;
      if (seen) wake();
      else slow();
    },
    { threshold: [0, 0.3] },
  );
  mark();
  update();
  measure();
  size.observe(node);
  view.observe(node);
  less.addEventListener("change", () => less.matches && restart(), { signal });
  box.addEventListener("refresh", update, { signal });
  // Web fonts can arrive late: paint the names again once they are here.
  document.fonts?.load(`800 20px ${font}`).then(
    () => !signal.aborted && wake(),
    () => {},
  );

  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    size.disconnect();
    view.disconnect();
    sound?.close();
    sound = undefined;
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
const icon = {
  viewBox: "0 0 24 24",
  width: 24,
  height: 24,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export function CommitBlocks({
  days,
  title,
  unit,
  animate = true,
  onSelect,
  onDone,
  locale,
  paused = false,
  className,
  style,
}: CommitBlocksOptions & {
  days: Day[];
  className?: string;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLElement>(null);
  // The blocks read this as they fall.
  const live = useRef<CommitBlocksOptions>({});
  useEffect(() => {
    const words = { title, unit, locale };
    Object.assign(live.current, { days, animate, onSelect, onDone, paused, ...words });
  });
  useEffect(() => mountCommitBlocks(box.current!, live.current), []);
  const [one, many] = unit ?? [];
  // A function is often a new one each time, so it is read again when something else changes.
  const words = typeof title === "string" ? title : undefined;
  useEffect(() => {
    box.current!.dispatchEvent(new Event("refresh"));
  }, [days, words, one, many, animate, locale, paused]);
  return (
    <section
      ref={box}
      data-slot="commit-blocks"
      aria-label="Contributions"
      className={className}
      style={{
        boxSizing: "border-box",
        width: 820,
        maxWidth: "100%",
        overflow: "hidden",
        borderRadius: 16,
        background: "#0D1117",
        color: "#C5CED8",
        fontSize: 15,
        fontWeight: 400,
        lineHeight: 1.5,
        letterSpacing: "normal",
        textAlign: "left",
        userSelect: "none",
        WebkitUserSelect: "none",
        ...style,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          minHeight: 44,
          padding: "14px 16px 14px 20px",
        }}
      >
        <div
          data-title=""
          style={{
            flex: 1,
            minWidth: 0,
            color: "#FFFFFF",
            fontSize: 18,
            fontWeight: 700,
            lineHeight: 1.35,
          }}
        />
        <button type="button" data-sound="" aria-label="Sound" aria-pressed="false" style={round}>
          <svg {...icon}>
            <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor" />
            <path d={ICONS.quiet} />
          </svg>
        </button>
        <button type="button" data-again="" aria-label="Drop them again" style={round}>
          <svg {...icon}>
            <path d="M5 12a7 7 0 1 0 2.300-5.200M5 4.500v4h4" />
          </svg>
        </button>
      </div>
      <div style={{ containerType: "inline-size" }}>
        {/* 440 pixels high if it is at least 560 wide, and 400 on a phone */}
        <canvas
          role="slider"
          tabIndex={0}
          aria-label="Days of the year"
          aria-valuemin={1}
          aria-valuenow={1}
          style={{
            display: "block",
            width: "100%",
            height: "clamp(400px, (100cqw - 559px) * 999, 440px)",
            outline: "none",
            outlineOffset: -2,
            touchAction: "manipulation",
          }}
        />
        <div
          data-facts=""
          style={{
            boxSizing: "border-box",
            display: "flex",
            flexWrap: "wrap",
            alignContent: "flex-start",
            gap: "4px 32px",
            minHeight: "clamp(58px, (560px - 100cqw) * 999, 86px)",
            padding: "16px 20px",
          }}
        />
      </div>
    </section>
  );
}
