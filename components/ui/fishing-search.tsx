"use client";

// Fishing search from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useId, useRef } from "react";

export interface Catch {
  id: string;
  title: string;
  detail?: string;
}

interface FishingSearchOptions<T extends Catch = Catch> {
  /** Everything that can be found. */
  items?: T[];
  /** Called with the result someone picks. */
  onSelect?: (item: T) => void;
  onQueryChange?: (query: string) => void;
  /** Your own matching, or false when `items` already are the results. */
  filter?: ((item: T, query: string) => boolean) | false;
  /** Set it while your server is looking. */
  loading?: boolean;
  /** The words when nothing is found. */
  emptyText?: (query: string) => string;
  emptyHint?: string;
  /** Holds everything still. */
  paused?: boolean;
}

const TAU = Math.PI * 2;
const ROWS = 5;
const ROW = 64;
/** The top of the first row, and the surface of the water. */
const FIRST = 178;
const SEA = 148;
const H = FIRST + ROWS * ROW + 58;
/** Below this width, everything moves closer together. */
const NARROW = 440;

const INK = "#24102E";
const CREAM = "#FFF3D9";
const RED = "#D7263D";
const YELLOW = "#FFC93C";
const WATER = "#F9C23C";
const GREEN = "#0E8A5F";
const TEAL = "#17907A";
const PINK = "#F0569A";
const SKY = "#17A2B8";
const BLUE = "#2B3A9B";

type Pen = CanvasRenderingContext2D;
type Point = [x: number, y: number];

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const middle = (row: number) => FIRST + row * ROW + ROW / 2;

/** Rolls the same numbers for the same name, so a result keeps its fish. */
function dice(name: string) {
  let n = 2166136261;
  for (let i = 0; i < name.length; i++) n = Math.imul(n ^ name.charCodeAt(i), 16777619);
  return () => {
    n = Math.imul(n ^ (n >>> 15), 2246822519);
    n = Math.imul(n ^ (n >>> 13), 3266489917);
    n ^= n >>> 16;
    return (n >>> 0) / 4294967296;
  };
}

/** A value on a spring: it is pulled to where it should be, and carries its own speed. */
class Spring {
  p: number;
  v = 0;
  pull: number;
  drag: number;
  constructor(p: number, pull: number, drag: number) {
    this.p = p;
    this.pull = pull;
    this.drag = drag;
  }
  /** With `still`, it is there at once. */
  to(goal: number, dt: number, still = false) {
    if (still) {
      this.p = goal;
      this.v = 0;
    }
    for (let left = still ? 0 : dt; left > 0; left -= 0.008) {
      const h = Math.min(left, 0.008);
      this.v += ((goal - this.p) * this.pull - this.v * this.drag) * h;
      this.p += this.v * h;
    }
  }
}

// ---- Drawing with ink. Everything here is painted once.

/** Pixels in a painting for each one in the picture. */
const FINE = 3;
const FISH = { w: 132, h: 72 };

function sheet(w: number, h: number) {
  const page = document.createElement("canvas");
  page.width = w * FINE;
  page.height = h * FINE;
  const c = page.getContext("2d")!;
  c.scale(FINE, FINE);
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = INK;
  return [page, c] as const;
}

function line(c: Pen, x: number, y: number, x2: number, y2: number, wide: number) {
  c.lineWidth = wide;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.stroke();
}

/** Strokes the same path twice: a thick line with a thin one inside. */
function twice(c: Pen, path: Path2D, outer: [string, number], inner: [string, number]) {
  for (const [color, wide] of [outer, inner]) {
    c.strokeStyle = color;
    c.lineWidth = wide;
    c.stroke(path);
  }
}

function disc(c: Pen, x: number, y: number, r: number, color: string, ink = 0) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = color;
  c.fill();
  if (!ink) return;
  c.lineWidth = ink;
  c.stroke();
}

/** Patterns for the bands on a fish, each one from the painted walls of Mithila. */
type Fill = (c: Pen, x: number, w: number, tint: string) => void;
const scales: Fill = (c, x, w, tint) => {
  for (let row = 0; row < 12; row++) {
    for (let i = -1; i < w / 7 + 1; i++) {
      c.beginPath();
      c.arc(x + i * 7 + (row % 2) * 3.5, -30 + row * 5.4, 4, 0, Math.PI);
      c.fillStyle = row % 2 ? tint : CREAM;
      c.fill();
      c.lineWidth = 0.9;
      c.stroke();
    }
  }
};
const stripes: Fill = (c, x, w, tint) => {
  c.fillStyle = tint;
  c.fillRect(x, -36, w, 72);
  for (let i = 2; i < w; i += 2.8) line(c, x + i, -36, x + i - 3, 36, 0.9);
};
const triangles: Fill = (c, x, w, tint) => {
  c.fillStyle = CREAM;
  c.fillRect(x, -36, w, 72);
  c.fillStyle = tint;
  c.lineWidth = 0.9;
  for (let y = -36; y < 36; y += 8) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + w, y + 4);
    c.lineTo(x, y + 8);
    c.closePath();
    c.fill();
    c.stroke();
  }
};
const dots: Fill = (c, x, w, tint) => {
  c.fillStyle = tint;
  c.fillRect(x, -36, w, 72);
  for (let y = -33; y < 36; y += 6.4) {
    for (let i = 3; i < w; i += 6.4) {
      disc(c, x + i, y + (Math.round(i / 6.4) % 2) * 3.2, 1.9, CREAM, 0.7);
    }
  }
};
const threads: Fill = (c, x, w, tint) => {
  c.fillStyle = tint;
  c.fillRect(x, -36, w, 72);
  c.save();
  c.strokeStyle = CREAM;
  for (let i = -40; i < w + 40; i += 5.4) {
    line(c, x + i, -36, x + i + 36, 36, 1);
    line(c, x + i, 36, x + i + 36, -36, 1);
  }
  c.restore();
};
const FILLS = [scales, stripes, triangles, dots, threads];

/** The body, the tail and the fins. */
const COLORS = [
  [RED, YELLOW, TEAL],
  [BLUE, PINK, YELLOW],
  [GREEN, "#F26B21", RED],
  [PINK, BLUE, TEAL],
  ["#F26B21", SKY, BLUE],
  [SKY, RED, PINK],
  ["#6B2FA0", YELLOW, "#F26B21"],
];

interface Fish {
  art: HTMLCanvasElement;
  /** How far the nose is from the middle. */
  nose: number;
}

/** Paints one fish, looking right. */
function paintFish(name: string): Fish {
  const roll = dice(name);
  roll();
  const [art, c] = sheet(FISH.w, FISH.h);
  c.translate(FISH.w / 2 + 8, FISH.h / 2);
  const colors = COLORS[Math.floor(roll() * COLORS.length)];
  const [body, second, fin] = colors;
  const long = 41 + roll() * 6;
  const tall = 17 + roll() * 8;
  const fat = 0.62 + roll() * 0.22;

  /** A fan of lines between two edges, for the tail and the fins. */
  const fan = (root: Point, from: Point, to: Point, swell: Point, color: string, lines: number) => {
    c.beginPath();
    c.moveTo(...root);
    c.lineTo(...from);
    c.quadraticCurveTo(...swell, ...to);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 1.7;
    c.stroke();
    for (let i = 1; i < lines; i++) {
      const t = i / lines;
      const s = 1 - t;
      const at = (k: 0 | 1) => s * s * from[k] + 2 * s * t * swell[k] + t * t * to[k];
      line(c, ...root, mix(root[0], at(0), 0.9), mix(root[1], at(1), 0.9), 0.9);
    }
  };
  const split = 12 * (0.3 + roll() * 0.5);
  for (const up of [-1, 1]) {
    fan(
      [4 - long, 0],
      [-long - 23, 21 * up],
      [-long - 13, up],
      [-long - 14, split * up],
      second,
      6,
    );
  }
  fan([12, -tall * 0.6], [-20, -tall * 0.72], [13, -tall * 0.86], [-14, -tall - 18], fin, 9);
  fan([2, tall * 0.6], [-14, tall + 9], [2, tall + 3], [-2, tall + 12], fin, 5);

  const shape = new Path2D();
  const steps = 32;
  for (let i = 0; i < steps * 2 + 2; i++) {
    const up = i <= steps ? -1 : 1;
    const u = (up < 0 ? i : steps * 2 + 1 - i) / steps;
    const thick = Math.sin(Math.PI * u ** fat) ** 0.85 * tall + Math.max(1 - u * 2, 0) * 3.6;
    shape.lineTo(mix(-long, long, u), up * thick);
  }
  shape.closePath();

  c.save();
  c.clip(shape);
  c.fillStyle = body;
  c.fillRect(-60, -40, 120, 80);
  const neck = long * 0.32;
  let kind = -1;
  for (let x = 9 - long; x < neck - 6;) {
    const w = Math.min(13 + roll() * 11, neck - x);
    const next = Math.floor(roll() * FILLS.length);
    // Never the same pattern twice in a row.
    kind = next === kind ? (next + 1) % FILLS.length : next;
    c.save();
    c.beginPath();
    c.rect(x, -40, w, 80);
    c.clip();
    FILLS[kind](c, x, w, colors[Math.floor(roll() * 3)]);
    c.restore();
    line(c, x, -40, x, 40, 1.8);
    c.strokeStyle = CREAM;
    line(c, x - 2, -40, x - 2, 40, 1.6);
    c.strokeStyle = INK;
    x += w;
  }
  const head = new Path2D();
  head.moveTo(neck, -40);
  head.quadraticCurveTo(neck + 9, 0, neck, 40);
  const face = new Path2D(head);
  face.lineTo(60, 40);
  face.lineTo(60, -40);
  c.fillStyle = body;
  c.fill(face);
  c.lineWidth = 2;
  c.stroke(head);
  c.restore();
  twice(c, shape, [INK, 4.6], [CREAM, 1.7]);
  c.strokeStyle = INK;

  const [ex, ey] = [long * 0.6, -tall * 0.16];
  disc(c, ex, ey, 7.2, CREAM, 1.5);
  disc(c, ex, ey, 4.6, second, 1.5);
  disc(c, ex, ey, 2.6, INK, 1.5);
  disc(c, ex + 1, ey - 1.1, 0.95, "#FFFFFF");
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(long - 3, tall * 0.02 + 1, 5, Math.PI * 0.55, Math.PI * 1.05);
  c.stroke();
  return { art, nose: long + 8 };
}

/** The boot hangs from its loop, which is at 122, 18. */
function paintBoot() {
  const [art, c] = sheet(140, 150);
  c.translate(122, 18);
  const leather = new Path2D(
    "M4 10L-46 14C-44 40-46 56-58 66C-74 78-98 76-102 96C-103 104-98 108-90 108L-2 106C4 90 0 40 4 10Z",
  );
  c.fillStyle = INK;
  c.beginPath();
  c.roundRect(-105, 104, 106, 13, 4);
  c.fill();
  c.fillRect(-32, 106, 31, 19);
  c.save();
  c.clip(leather);
  c.fillStyle = "#A6432B";
  c.fillRect(-120, 0, 140, 130);
  c.save();
  c.beginPath();
  c.rect(-60, 0, 80, 34);
  c.clip();
  c.translate(-20, 12);
  triangles(c, -40, 70, TEAL);
  c.restore();
  line(c, -60, 35, 20, 31, 2);
  // Stitches and creases.
  c.save();
  c.strokeStyle = YELLOW;
  c.setLineDash([4, 4]);
  c.lineWidth = 1.8;
  c.stroke(new Path2D("M-22 38Q-26 72-10 100M-104 98L0 96"));
  c.restore();
  c.lineWidth = 1.4;
  for (const y of [54, 62, 70]) {
    c.beginPath();
    c.moveTo(-54, y + 4);
    c.quadraticCurveTo(-42, y - 3, -30, y + 3);
    c.stroke();
  }
  // The toe cap and a patch.
  c.fillStyle = "#D96A3B";
  c.beginPath();
  c.ellipse(-94, 104, 25, 26, 0, 0, TAU);
  c.fill();
  c.stroke();
  c.fillStyle = PINK;
  c.fillRect(-26, 58, 21, 21);
  c.lineWidth = 1.5;
  c.strokeRect(-26, 58, 21, 21);
  for (const x of [-26, -5]) {
    for (const y of [58, 79]) line(c, x - 3, y - 3, x + 3, y + 3, 1.4);
  }
  c.restore();
  twice(c, leather, [INK, 4], [CREAM, 1.2]);
  // Laces that have given up.
  const laces = new Path2D("M-47 40C-66 38-62 58-76 50M-49 48C-60 54-68 68-80 62");
  twice(c, laces, [INK, 4.4], [CREAM, 2]);
  c.strokeStyle = INK;
  c.lineWidth = 3;
  c.beginPath();
  c.ellipse(-1, 5, 5, 8, 0.1, 0, TAU);
  c.stroke();
  return art;
}

/** A piece of water that fits next to itself. */
function paintWaves() {
  const [art, c] = sheet(72, 44);
  c.strokeStyle = "#E39A14";
  c.lineWidth = 1.5;
  for (let row = -1; row < 3; row++) {
    for (let i = -1; i < 3; i++) {
      const x = i * 72 + (row & 1) * 36 + 18;
      for (const r of [5, 10, 15]) {
        c.beginPath();
        c.ellipse(x, row * 22 + 20, r * 1.15, r * 0.52, 0, Math.PI * 1.08, Math.PI * 1.92);
        c.stroke();
      }
    }
  }
  return art;
}

/** A result, as a fish that swims to its row. */
interface Swimmer extends Fish {
  id: string;
  x: Spring;
  y: Spring;
  row: number;
  /** Seconds until it sets off. */
  wait: number;
  leaving: boolean;
  beat: number;
}

/** The fish that was picked, and how many seconds ago. */
interface Prize extends Fish {
  x: number;
  y: number;
  at: number;
  wet: boolean;
}

/** Whether every word is somewhere in the title or the detail. */
const has = (item: Catch, query: string) => {
  const text = `${item.title} ${item.detail ?? ""}`.toLowerCase();
  return query.split(/\s+/).every((word) => text.includes(word));
};

/**
 * Makes `box` a search box in a boat. After changing `options`, send a "refresh" event to `box`.
 * Returns a function that removes it.
 */
export function mountFishingSearch<T extends Catch>(
  box: HTMLElement,
  options: FishingSearchOptions<T> = {},
): () => void {
  const canvas = box.querySelector("canvas")!;
  const c = canvas.getContext("2d")!;
  const deck = box.querySelector<HTMLElement>("[data-deck]")!;
  const field = box.querySelector("input")!;
  const clear = box.querySelector("button")!;
  const list = box.querySelector("ul")!;
  const nothing = box.querySelector<HTMLElement>("[data-empty]")!;
  const status = box.querySelector<HTMLElement>('[role="status"]')!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;

  // ---- The search.
  let words = "";
  let open = true;
  let found: T[] = [];
  let shown: T[] = [];
  let active = 0;
  let empty = false;
  const rows = new Map<string, HTMLLIElement>();

  // ---- The sea.
  let width = 0;
  let shoal: Swimmer[] = [];
  /** Fish that swim about while nobody is searching. */
  const wild = [0, 1, 2, 3].map((i) => ({
    ...paintFish(`wild ${i * 7 + 3}`),
    x: 90 + i * 170,
    y: middle(i) + 14,
    pace: 16 + i * 6,
    here: 1,
  }));
  const boot = paintBoot();
  const waves = c.createPattern(paintWaves(), "repeat")!;
  const depth = new Spring(SEA + 34, 95, 13);
  const sway = new Spring(0, 60, 5);
  const bend = new Spring(0, 170, 9);
  const rock = new Spring(0, 30, 3);
  const bob = new Spring(0, 130, 6);
  let prize: Prize | undefined;
  /** A boot that fell off the hook. */
  let lost: { x: number; y: number; vy: number; turn: number } | undefined;
  /** Seconds since nothing was found. */
  let sunk = 0;
  let rings: { x: number; at: number; big: number }[] = [];
  let drops: { x: number; y: number; vx: number; vy: number; r: number }[] = [];
  /** How still the water is behind the words. */
  let smooth = 0;
  let time = 0;
  let last = 0;
  let frame = 0;
  let seen = false;

  const narrow = () => width < NARROW;
  const size = () => (narrow() ? 0.72 : 0.92);
  /** The end of the rod. */
  const tip = (): Point => [width - 40 - bend.p * 0.25, 22 + bend.p];
  /** Where a fish waits: the one that is selected has its nose at the hook. */
  function place(s: Swimmer) {
    const near = width - 52 - s.nose * size();
    if (s.row === active && !prize) return near;
    return near - (narrow() ? 10 : 20);
  }

  // ---- The list. It is made here, because it changes with every letter.
  function mark(line: HTMLElement, text: string) {
    const at = text.toLowerCase().indexOf(words);
    line.textContent = text;
    if (!words || at < 0) return;
    const found = document.createElement("mark");
    found.style.cssText = `background:none;color:inherit;text-decoration:underline ${RED} 3px;text-underline-offset:3px`;
    found.textContent = text.slice(at, at + words.length);
    line.replaceChildren(text.slice(0, at), found, text.slice(at + words.length));
  }
  function makeRow() {
    const row = document.createElement("li");
    row.setAttribute("role", "option");
    row.style.cssText = `display:flex;flex-direction:column;justify-content:center;box-sizing:border-box;height:${ROW}px;cursor:pointer`;
    for (let i = 0; i < 2; i++) {
      const line = document.createElement("span");
      line.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
      row.append(line);
    }
    if (!calm.matches && !options.paused) {
      row.animate(
        { opacity: [0, 1], transform: ["translateX(-14px)", "none"] },
        { duration: 450, delay: 120, easing: "ease-out", fill: "backwards" },
      );
    }
    return row;
  }
  function fitRow(row: HTMLElement, selected: boolean) {
    const [title, detail] = row.children as unknown as HTMLElement[];
    row.style.padding = narrow() ? "0 140px 0 8px" : "0 166px 0 16px";
    row.setAttribute("aria-selected", String(selected));
    title.style.fontSize = narrow() ? "17px" : "19px";
    title.style.lineHeight = "24px";
    title.style.fontWeight = selected ? "800" : "600";
    detail.style.display = detail.textContent ? "" : "none";
    detail.style.fontSize = "15px";
    detail.style.lineHeight = "20px";
  }

  /** Looks for what was typed, and tells the list, the fish and screen readers. */
  function update() {
    const { items = [], filter = has, loading } = options;
    const was = { empty, words };
    words = open ? field.value.trim().toLowerCase() : "";
    found = !words ? [] : filter ? items.filter((item) => filter(item, words)) : items;
    shown = found.slice(0, ROWS);
    active = clamp(active, 0, Math.max(shown.length - 1, 0));
    empty = !!words && !loading && !found.length;

    for (const [id, row] of rows) {
      if (shown.some((item) => item.id === id)) continue;
      row.remove();
      rows.delete(id);
    }
    shown.forEach((item, i) => {
      const row = rows.get(item.id) ?? makeRow();
      rows.set(item.id, row);
      row.id = `${list.id}-${i}`;
      mark(row.children[0] as HTMLElement, item.title);
      row.children[1].textContent = item.detail ?? "";
      fitRow(row, i === active);
      if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
    });
    field.setAttribute("aria-expanded", String(shown.length > 0));
    if (shown.length) field.setAttribute("aria-activedescendant", `${list.id}-${active}`);
    else field.removeAttribute("aria-activedescendant");
    clear.style.display = field.value ? "grid" : "none";

    if (empty) {
      const query = field.value.trim();
      const text = options.emptyText?.(query) ?? `Nothing bites on “${query}”`;
      nothing.children[0].textContent = text;
      nothing.children[1].textContent =
        options.emptyHint ?? "Try a shorter word, or check the spelling.";
    }
    nothing.style.display = empty ? "block" : "none";
    if (empty && !was.empty && !calm.matches && !options.paused) {
      nothing.animate(
        { opacity: [0, 1], transform: ["translateX(-14px)", "none"] },
        { duration: 450, delay: 600, easing: "ease-out", fill: "backwards" },
      );
    }
    let say = "";
    if (words && loading) say = "Searching";
    else if (empty) say = "No results";
    else if (words) {
      say = `${found.length} ${found.length === 1 ? "result" : "results"}`;
      if (found.length > ROWS) say += `, first ${ROWS} shown`;
    }
    if (status.textContent !== say) status.textContent = say;

    // ---- What it means for the fish.
    if (words && words !== was.words) {
      prize = undefined;
      depth.v += 160;
      bob.v += 90;
      ripple(tip()[0], 1);
    }
    if (empty && !was.empty) sunk = 0;
    if (!empty && was.empty && sunk > 0.5) {
      lost = { x: tip()[0] + sway.p, y: depth.p, vy: 30, turn: sway.p * 0.02 };
    }
    for (const s of shoal) {
      s.row = shown.findIndex((item) => item.id === s.id);
      s.leaving = s.row < 0;
    }
    let fresh = 0;
    shown.forEach((item, row) => {
      if (shoal.some((s) => s.id === item.id && !s.leaving)) return;
      shoal.push({
        id: item.id,
        ...paintFish(item.title),
        x: new Spring(-90, 46, 10.5),
        y: new Spring(middle(row), 90, 13),
        row,
        wait: calm.matches ? 0 : fresh++ * 0.07,
        leaving: false,
        beat: row * 1.7,
      });
    });
    wake();
  }

  function look() {
    open = true;
    active = 0;
    update();
    options.onQueryChange?.(field.value);
  }
  function choose(row: number) {
    const item = shown[row];
    if (!item) return;
    const it = shoal.find((s) => s.id === item.id && !s.leaving);
    if (it) {
      const { art, nose } = it;
      // Its first moments are for swimming to the hook.
      prize = { art, nose, x: it.x.p, y: it.y.p, at: calm.matches ? 99 : 0, wet: true };
      shoal = shoal.filter((s) => s !== it);
    }
    field.value = item.title;
    open = false;
    update();
    options.onSelect?.(item);
  }
  function select(row: number) {
    if (row === active || !shown[row]) return;
    active = row;
    shown.forEach((item, i) => fitRow(rows.get(item.id)!, i === active));
    field.setAttribute("aria-activedescendant", `${list.id}-${active}`);
    wake();
  }

  // ---- Movement.
  function ripple(x: number, big: number) {
    if (!calm.matches) rings.push({ x, at: 0, big });
  }
  function splash(x: number) {
    ripple(x, 2.2);
    for (let i = 0; i < 22; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.7;
      const v = 140 + Math.random() * 190;
      drops.push({
        x,
        y: SEA,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        r: 2 + Math.random() * 3.4,
      });
    }
  }

  function moveHook(dt: number, still: boolean) {
    let deep = SEA + 34;
    let load = 0;
    if (prize) {
      if (prize.at < 1.05) {
        deep = prize.at < 0.2 ? prize.y : 62;
        load = 16;
      }
    } else if (empty) {
      const before = sunk;
      sunk += dt;
      const bitten = still || sunk > 0.55;
      deep = bitten ? FIRST + 112 : H - 46;
      load = bitten ? 13 : 0;
      if (bitten && before <= 0.55) sway.v += 160;
    } else if (shown.length) deep = middle(active) - 8;
    else if (words) {
      const search = options.loading ? Math.sin(time * 7) * 9 : 0;
      deep = Math.min(SEA + 44 + words.length * 24, H - 90) + search;
    }
    depth.to(deep, dt, still);
    bend.to(load, dt, still);
    sway.to(still ? 0 : Math.sin(time * 0.9) * 2.4, dt, still);
    rock.to(still ? 0 : Math.sin(time * 0.8) * 0.4 - load * 0.02, dt, still);
    bob.to(0, dt, still);
  }

  /** Swims to the hook, comes up out of the water, and jumps into the boat. */
  function movePrize(it: Prize, dt: number) {
    const before = it.at;
    it.at += dt;
    const hook = tip()[0] + sway.p;
    if (it.at < 0.2) it.x = mix(it.x, hook - it.nose + 4, ease(it.at / 0.2));
    else if (it.at < 1.05) {
      it.x = hook;
      it.y = depth.p + it.nose;
      if (it.wet && depth.p < SEA - 20) {
        it.wet = false;
        splash(hook - 6);
        sway.v -= 130;
      }
    } else if (before < 1.05) {
      rock.v += 7;
      bend.v -= 260;
    }
    if (it.at > 1.45 && before <= 1.45) rock.v -= 11;
  }

  function moveFish(dt: number, still: boolean) {
    for (const s of shoal) {
      s.wait -= dt;
      if (s.wait > 0) continue;
      s.x.to(s.leaving ? width + 120 : place(s), dt, still);
      if (!s.leaving) s.y.to(middle(s.row), dt, still);
      s.beat += dt * (5 + Math.min(Math.abs(s.x.v) * 0.05, 16));
    }
    shoal = shoal.filter((s) => !s.leaving || s.x.p < width + 80);
    const quiet = !words;
    for (const w of wild) {
      w.here += (Number(quiet) - w.here) * (still ? 1 : Math.min(dt * 5, 1));
      w.x += dt * w.pace * (quiet ? 1 : 9);
      if (w.x > width + 90) w.x = quiet ? -90 : width + 90;
    }
  }

  function moveWater(dt: number, still: boolean) {
    const goal = Number(shown.length > 0 || empty);
    smooth += (goal - smooth) * (still ? 1 : 1 - Math.exp(-dt * 5));
    if (lost) {
      lost.vy += 260 * dt;
      lost.y += lost.vy * dt;
      lost.turn -= dt * 1.1;
      if (still || lost.y > H + 40) lost = undefined;
    }
    for (const ring of rings) ring.at += dt;
    rings = rings.filter((ring) => ring.at < 1);
    for (const drop of drops) {
      drop.vy += 760 * dt;
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;
    }
    drops = drops.filter((drop) => drop.y < SEA + 6);
  }

  function tick(at: number) {
    frame = 0;
    if (signal.aborted || !width) return;
    const still = calm.matches;
    const dt = options.paused || !last ? 0 : Math.min((at - last) / 1000, 0.034);
    last = at;
    time += dt;
    moveHook(dt, still);
    if (prize) movePrize(prize, dt);
    moveFish(dt, still);
    moveWater(dt, still);
    draw(still);
    if (options.paused || still) last = 0;
    else wake();
  }
  function wake() {
    if (seen && !signal.aborted) frame ||= requestAnimationFrame(tick);
  }

  // ---- The picture.
  /** A fish in thin slices, so that its tail can beat. */
  function swim(
    fish: Fish,
    x: number,
    y: number,
    beat: number,
    grow = size(),
    strong = 1,
    turn = 0,
  ) {
    const { w, h } = FISH;
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(grow, grow);
    for (let i = 0; i < w; i += 3) {
      const back = 1 - i / w;
      const dy = Math.sin(beat - back * 3.4) * back * back * 8 * strong;
      c.drawImage(fish.art, i * FINE, 0, 3 * FINE, h * FINE, i - w / 2 - 8, dy - h / 2, 3.35, h);
    }
    c.restore();
  }

  function surface(offset: number, lift: number) {
    const path = new Path2D();
    const n = Math.max(Math.round((width - 8) / 46), 4);
    const wide = (width - 8) / n;
    const y = SEA + lift;
    path.moveTo(4, y);
    for (let i = 0; i < n; i++) {
      const tall = 9 + Math.sin(time * 1.4 + i * 0.9 + offset) * 3.5;
      path.quadraticCurveTo(4 + (i + 0.5) * wide, y + tall, 4 + (i + 1) * wide, y);
    }
    return path;
  }

  function draw(still: boolean) {
    const scale = Math.min(devicePixelRatio || 1, 2.5);
    const [w, h] = [Math.round(width * scale), Math.round(H * scale)];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.lineCap = c.lineJoin = "round";
    drawWater();
    const caught = prize && prize.at > 1.05 ? prize : undefined;
    if (caught) drawCaught(caught);
    drawBoat(still);
    drawRod();
    drawLine(still);
    drawFront();
  }

  function drawWater() {
    const water = surface(0, 0);
    water.lineTo(width - 4, H - 32);
    water.quadraticCurveTo(width - 4, H - 4, width - 32, H - 4);
    water.lineTo(32, H - 4);
    water.quadraticCurveTo(4, H - 4, 4, H - 32);
    water.closePath();
    c.fillStyle = WATER;
    c.fill(water);
    c.save();
    c.clip(water);
    waves.setTransform(new DOMMatrix().translate((time * 7) % 72, SEA + 14).scale(1 / FINE));
    c.fillStyle = waves;
    c.fillRect(0, 0, width, H);
    if (smooth > 0.01) {
      const calmer = c.createLinearGradient(0, 0, width * 0.72, 0);
      calmer.addColorStop(0, `rgba(249,194,60,${smooth})`);
      calmer.addColorStop(0.6, `rgba(249,194,60,${smooth * 0.9})`);
      calmer.addColorStop(1, "rgba(249,194,60,0)");
      c.fillStyle = calmer;
      c.fillRect(0, SEA + 12, width, H);
    }
    drawStem(26, 30, true, 6);
    drawStem(58, 16, false, 8);
    drawStem(width * 0.46, 14, false, -4);
    drawStem(width - 96, 18, false, -6);
    drawStem(width - 60, 34, true, 4);
    for (const fish of wild) {
      if (fish.here < 0.02) continue;
      c.globalAlpha = fish.here;
      swim(fish, fish.x, fish.y + Math.sin(time + fish.pace) * 5, time * 5 + fish.pace, 0.72);
    }
    c.globalAlpha = 1;
    for (const s of shoal) {
      const y = s.y.p + Math.sin(time * 1.6 + s.beat * 0.1) * 1.6;
      swim(s, s.x.p, y, s.beat, size(), s.leaving ? 1.6 : 1);
    }
    if (lost) drawBoot(lost.x, lost.y, lost.turn);
    c.restore();
  }

  /** A lotus or a leaf, on the bottom. */
  function drawStem(x: number, tall: number, flower: boolean, lean: number) {
    const [tx, ty] = [x + lean + Math.sin(time * 0.8 + x) * 4, H - tall];
    const stem = new Path2D();
    stem.moveTo(x, H);
    stem.quadraticCurveTo(x, H - tall * 0.6, tx, ty);
    twice(c, stem, [INK, 6], [GREEN, 3]);
    c.save();
    c.translate(tx, ty);
    c.strokeStyle = INK;
    c.lineWidth = 1.8;
    if (flower) {
      for (const [turn, color] of [
        [-1.15, RED],
        [1.15, RED],
        [-0.62, PINK],
        [0.62, PINK],
        [0, CREAM],
      ] as const) {
        c.save();
        c.rotate(turn);
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(0, 4);
        c.quadraticCurveTo(10, -8, 0, -22);
        c.quadraticCurveTo(-10, -8, 0, 4);
        c.fill();
        c.stroke();
        c.restore();
      }
    } else {
      c.fillStyle = GREEN;
      c.beginPath();
      c.ellipse(0, 0, 21, 9, lean * 0.01, 0, TAU);
      c.fill();
      c.stroke();
      c.strokeStyle = CREAM;
      for (let i = -2; i <= 2; i++) line(c, 0, 5, i * 7, -5 + Math.abs(i) * 1.6, 1.1);
    }
    c.restore();
  }

  function drawBoot(x: number, y: number, turn: number) {
    c.save();
    c.translate(x - 4, y + 9);
    c.rotate(turn);
    c.drawImage(boot, -122, -18, 140, 150);
    c.restore();
  }

  /** The catch jumps into the boat, and then looks out of it. */
  function drawCaught(it: Prize) {
    const go = clamp((it.at - 1.05) / 0.4);
    const [x, y] = [14 + (width - 100) * 0.3, 74];
    if (go === 1) {
      swim(it, x, y + Math.sin(time * 2.2) * 2.5, time * 6, size(), 1, -1.1);
      return;
    }
    const high = Math.sin(go * Math.PI);
    swim(
      it,
      mix(width - 40, x, go),
      mix(62 + it.nose, y, go) - high * 40,
      time * 24,
      size(),
      1.3,
      mix(-Math.PI / 2, -1.1, go) - high * 1.5,
    );
  }

  function drawBoat(still: boolean) {
    const right = width - 86;
    const center = (14 + right) / 2;
    const lift = still ? 0 : Math.sin(time * 1.4) * 1.2;
    const turn = (rock.p * Math.PI) / 180;
    // The input rides along.
    deck.style.transform = `translateY(${lift}px) rotate(${turn}rad)`;
    c.save();
    c.translate(center, 118 + lift);
    c.rotate(turn);
    c.translate(-center, -118);
    const hull = new Path2D(
      `M14 46C22 74 34 82 52 84L${right - 38} 84C${right - 20} 82 ${right - 8} 74 ${right} 46` +
        `C${right + 6} 92 ${right - 14} 160 ${right - 58} 166L72 166C28 160 8 92 14 46Z`,
    );
    c.fillStyle = RED;
    c.fill(hull);
    c.save();
    c.clip(hull);
    c.fillStyle = BLUE;
    c.fillRect(0, 142, width, 30);
    c.strokeStyle = INK;
    line(c, 0, 142, width, 142, 2);
    // A row of petals on each end.
    for (const [x, way] of [
      [29, 1],
      [right - 15, -1],
    ]) {
      [YELLOW, CREAM, SKY, PINK].forEach((color, i) => {
        c.save();
        c.translate(x + way * i * 1.6, 78 + i * 16);
        c.rotate(way * -0.2);
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(0, -8);
        c.quadraticCurveTo(9, 0, 0, 8);
        c.quadraticCurveTo(-9, 0, 0, -8);
        c.fill();
        c.stroke();
        c.restore();
      });
    }
    c.restore();
    twice(c, hull, [INK, 5], [CREAM, 1.7]);
    c.strokeStyle = INK;
    disc(c, 14, 43, 6.5, YELLOW, 2.4);
    disc(c, right, 43, 6.5, YELLOW, 2.4);
    c.restore();
  }

  function drawRod() {
    const [tx, ty] = tip();
    const from: Point = [width - 128, 96];
    const via: Point = [width - 100, 26 + bend.p * 0.2];
    const at = (t: number): Point => [
      (1 - t) ** 2 * from[0] + 2 * t * (1 - t) * via[0] + t * t * tx,
      (1 - t) ** 2 * from[1] + 2 * t * (1 - t) * via[1] + t * t * ty,
    ];
    for (const [color, extra] of [
      [INK, 3.4],
      [TEAL, 0],
    ] as const) {
      c.strokeStyle = color;
      for (let i = 0; i < 24; i++) {
        line(c, ...at(i / 24), ...at((i + 1) / 24), mix(6.5, 2, i / 24) + extra);
      }
    }
    for (const t of [0.24, 0.46, 0.66, 0.84]) disc(c, ...at(t), mix(3.4, 1.7, t), YELLOW);
  }

  /** The line with its float, whatever hangs on it, and the hook. */
  function drawLine(still: boolean) {
    const [tx, ty] = tip();
    const [hx, hy] = [tx + sway.p, depth.p];
    const thread = new Path2D();
    thread.moveTo(tx, ty);
    thread.quadraticCurveTo(tx - sway.p * 0.6, (ty + hy) / 2, hx, hy);
    twice(c, thread, [CREAM, 3.8], [INK, 1.6]);
    if (hy > SEA + 20) {
      const [x, y] = [mix(tx, hx, 0.3), SEA + 2 + bob.p];
      const float = new Path2D();
      float.ellipse(x, y, 8, 10, 0, 0, TAU);
      c.fillStyle = CREAM;
      c.fill(float);
      c.save();
      c.clip(float);
      c.fillStyle = RED;
      c.fillRect(x - 9, y - 11, 18, 10);
      c.restore();
      c.lineWidth = 2;
      c.stroke(float);
    }
    if (prize && prize.at < 0.2) swim(prize, prize.x, prize.y, time * 26, size(), 1.4);
    else if (prize && prize.at < 1.05) {
      const up = ease((prize.at - 0.12) / 0.2);
      const back = (1 - up) * prize.nose;
      const turn = (-Math.PI / 2) * up;
      swim(prize, prize.x - back, prize.y - back, time * 26, size(), 1.4, turn);
    }
    if (empty && (still || sunk > 0.5)) drawBoot(hx, hy, sway.p * 0.012);
    const hook = new Path2D();
    hook.moveTo(hx, hy - 6);
    hook.lineTo(hx, hy + 8);
    hook.arc(hx - 6, hy + 8, 6, 0, Math.PI);
    hook.lineTo(hx - 9.5, hy + 5);
    twice(c, hook, [CREAM, 6], [INK, 2.6]);
  }

  /** The waves in front of the boat, rings and drops. */
  function drawFront() {
    twice(c, surface(2.2, 1), [INK, 7], [CREAM, 3.4]);
    c.strokeStyle = INK;
    c.lineWidth = 2;
    for (const { x, at, big } of rings) {
      const grow = Math.sqrt(big);
      c.globalAlpha = 1 - at;
      c.beginPath();
      c.ellipse(x, SEA + 7, (10 + at * 26) * grow, (3 + at * 5) * grow, 0, 0, TAU);
      c.stroke();
    }
    c.globalAlpha = 1;
    for (const drop of drops) disc(c, drop.x, drop.y, drop.r, WATER, 1.6);
  }

  // ---- The hand and the keyboard.
  /** The row under the pointer, or -1. */
  function rowAt(e: MouseEvent) {
    if (e.isTrusted && !list.contains(e.target as Node)) return -1;
    const { top, height } = box.getBoundingClientRect();
    // The box can be shown smaller or larger than it is.
    return Math.floor((((e.clientY - top) * box.offsetHeight) / height - FIRST) / ROW);
  }
  box.addEventListener("pointermove", (e) => select(rowAt(e)), { signal });
  box.addEventListener("click", (e) => choose(rowAt(e)), { signal });
  // Picking a result doesn't take the cursor out of the input.
  list.addEventListener("mousedown", (e) => e.preventDefault(), { signal });
  field.addEventListener("input", look, { signal });
  field.addEventListener("focus", () => (field.style.outline = `3px solid ${YELLOW}`), { signal });
  field.addEventListener("blur", () => (field.style.outline = "none"), { signal });
  field.addEventListener(
    "keydown",
    (e) => {
      if (e.isComposing) return;
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (step && shown.length) select((active + step + shown.length) % shown.length);
      else if (e.key === "Enter" && shown.length) choose(active);
      else if (e.key === "Escape" && field.value) {
        field.value = "";
        look();
      } else return;
      e.preventDefault();
    },
    { signal },
  );
  clear.addEventListener(
    "click",
    (e) => {
      field.value = "";
      look();
      if (e.isTrusted) field.focus();
    },
    { signal },
  );
  box.addEventListener("refresh", update, { signal });

  // ---- The page around it.
  const sizes = new ResizeObserver(() => {
    if (width === box.clientWidth || !box.clientWidth) return;
    width = box.clientWidth;
    deck.style.left = narrow() ? "36px" : "52px";
    deck.style.right = narrow() ? "108px" : "124px";
    shown.forEach((item, i) => fitRow(rows.get(item.id)!, i === active));
    for (const s of shoal) if (!s.leaving) s.x.p = place(s);
    wake();
  });
  const sight = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) wake();
    else {
      cancelAnimationFrame(frame);
      frame = last = 0;
    }
  });
  sizes.observe(box);
  sight.observe(box);
  calm.addEventListener("change", wake, { signal });
  update();

  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    sizes.disconnect();
    sight.disconnect();
    list.replaceChildren();
  };
}

/* React */

export function FishingSearch<T extends Catch>({
  label,
  items,
  onSelect,
  onQueryChange,
  defaultQuery = "",
  placeholder = label,
  filter,
  loading = false,
  emptyText,
  emptyHint,
  paused = false,
  className,
  style,
}: FishingSearchOptions<T> & {
  /** What people search for. Read by screen readers, and shown while the input is empty. */
  label: string;
  items: T[];
  defaultQuery?: string;
  placeholder?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  // The search reads this as it goes.
  const live = useRef<FishingSearchOptions<T>>({});
  useEffect(() => {
    const words = { emptyText, emptyHint };
    Object.assign(live.current, {
      items,
      onSelect,
      onQueryChange,
      filter,
      loading,
      paused,
      ...words,
    });
  });
  useEffect(() => mountFishingSearch(box.current!, live.current), []);
  useEffect(() => {
    box.current!.dispatchEvent(new Event("refresh"));
  }, [items, filter, loading, paused, emptyText, emptyHint]);
  return (
    <div
      ref={box}
      data-slot="fishing-search"
      className={className}
      style={{
        position: "relative",
        width: 620,
        maxWidth: "100%",
        height: H,
        overflow: "hidden",
        color: INK,
        fontSize: 19,
        fontWeight: 600,
        lineHeight: 1.3,
        letterSpacing: "-0.01em",
        textAlign: "left",
        ...style,
      }}
    >
      <canvas
        aria-hidden="true"
        style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%" }}
      />
      <div
        data-deck=""
        style={{
          position: "absolute",
          left: 52,
          right: 124,
          top: 88,
          height: 48,
          transformOrigin: "50% 30px",
        }}
      >
        <input
          type="text"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded="false"
          aria-controls={`${id}-list`}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={placeholder}
          defaultValue={defaultQuery}
          style={{
            boxSizing: "border-box",
            width: "100%",
            height: "100%",
            margin: 0,
            padding: "0 44px 0 14px",
            border: `2px solid ${INK}`,
            borderRadius: 12,
            outline: "none",
            background: CREAM,
            color: "inherit",
            font: "inherit",
            letterSpacing: "inherit",
          }}
        />
        <button
          type="button"
          aria-label="Clear"
          style={{
            position: "absolute",
            right: 0,
            top: 0,
            display: "none",
            placeItems: "center",
            width: 44,
            height: "100%",
            padding: 0,
            border: 0,
            borderRadius: 12,
            background: "none",
            color: "inherit",
            cursor: "pointer",
          }}
        >
          <svg
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="m3 3 10 10M13 3 3 13" />
          </svg>
        </button>
      </div>
      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label={label}
        style={{
          position: "absolute",
          left: 12,
          right: 12,
          top: FIRST,
          margin: 0,
          padding: 0,
          listStyle: "none",
        }}
      />
      <div
        data-empty=""
        style={{
          position: "absolute",
          left: 28,
          top: FIRST + 12,
          display: "none",
          width: "min(56%, 250px)",
        }}
      >
        <p
          style={{
            margin: 0,
            color: "inherit",
            fontSize: 21,
            fontWeight: 800,
            overflowWrap: "anywhere",
          }}
        />
        <p style={{ margin: "6px 0 0", color: "inherit", fontSize: 16, lineHeight: 1.5 }} />
      </div>
      <span
        role="status"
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
  );
}
