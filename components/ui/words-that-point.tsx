"use client";

// Words that point from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useMemo, useRef, type CSSProperties } from "react";

export type Point = [number, number];
/** One line of a drawing. All colors have six digits, such as #1C1B2E. */
export interface Line {
  points: Point[];
  width?: number;
  /** In the color of the paper. */
  paper?: boolean;
  /** Another color than the part, and one that it changes to along the way. "paper" is the color of the paper. */
  color?: string;
  to?: string;
  /** Wound with thread, like a wrapped tube. The number moves the windings along. */
  wound?: number;
  /** A flat shape instead of a line, this strong. */
  fill?: number;
}
export interface Part<S> {
  color: string;
  /** The color at the end of the thread, if it changes. */
  to?: string;
  /** Higher lies on top. */
  z?: number;
  /** The thread arrives at the first point of the first line. */
  lines: (state: S) => Line[];
}
export interface Drawing<S> {
  width: number;
  height: number;
  parts: Record<string, Part<S>>;
  /** What can change in the drawing, such as the turn of a wheel. */
  state: () => S;
  /** One step in time. `on` is the part somebody points at. Says if something still moves. */
  step: (state: S, on: string | null, dt: number) => boolean;
  /** The drawing went this far, on its way out or in. */
  ride?: (state: S, dx: number) => void;
}
export interface WordsThatPointOptions<S> {
  drawing: Drawing<S>;
  /** The color of the paper, with six digits. */
  paper?: string;
  /** Holds everything still. */
  paused?: boolean;
}

type Box = { l: number; r: number; t: number; b: number };
/** For a part: where its underline is, the gaps between the words it goes through, and the side it leaves on. */
type Route = { line: [Point, Point]; gaps: Point[]; side: number };

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const TAU = Math.PI * 2;
const PAPER = "#F6F7F9";
/** The part name of a word that sends the drawing away. */
const LEAVE = "!";
/** Seconds for the threads to run out, and when the drawing comes back in after it left. */
const [DRAW, ENTER] = [4.1, 2.15];

/** A soft curve from a to b that leaves and arrives in the given directions. */
function curve(a: Point, da: Point, b: Point, db: Point, pull: number): Point[] {
  const h = Math.max(13, Math.hypot(b[0] - a[0], b[1] - a[1]) * pull);
  const p = [a[0] + da[0] * h, a[1] + da[1] * h];
  const q = [b[0] - db[0] * h, b[1] - db[1] * h];
  return Array.from({ length: 22 }, (_, i) => {
    const [t, u] = [i / 21, 1 - i / 21];
    const at = (k: 0 | 1) =>
      u ** 3 * a[k] + 3 * u * u * t * p[k] + 3 * u * t * t * q[k] + t ** 3 * b[k];
    return [at(0), at(1)];
  });
}
const length = (p: Point[]) =>
  p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
/** The piece of a line between two lengths. */
function piece(p: Point[], from: number, to: number): Point[] {
  const out: Point[] = [];
  let s = 0;
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) || 1e-6;
    const [a, b] = [(from - s) / d, (to - s) / d];
    if (b <= 0) break;
    if (a < 1) {
      const at = (t: number): Point => [mix(p[i - 1][0], p[i][0], t), mix(p[i - 1][1], p[i][1], t)];
      if (!out.length) out.push(at(Math.max(0, a)));
      out.push(at(Math.min(1, b)));
    }
    s += d;
  }
  return out;
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** The HTML for a text with [words] in it. Each of them is a button that points at its part. */
export function pointed(text: string): string {
  const word = (_: string, inside: string) => {
    const [shown, part = shown] = inside.split("|");
    return `<button type="button" data-part="${part}">${shown}</button>`;
  };
  return escape(text).replace(/\[([^\]]+)\]/g, word);
}

const STYLE = `
[data-words] { display: flex; flex-direction: column; justify-content: center; container-type: inline-size; user-select: none; -webkit-user-select: none }
[data-words] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none }
[data-words] > p { position: relative; flex: none; width: 100%; max-width: 19.5em; box-sizing: border-box; margin: 0 auto; padding: 0.85em 0.8em 0.5em }
:where([data-words] > p) { font-size: clamp(18px, 5cqw, 38px); font-weight: 600; line-height: 1.5; letter-spacing: -0.02em; text-align: start }
[data-words] > p button { margin: 0; padding: 0; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit; letter-spacing: inherit; text-shadow: inherit; white-space: nowrap; cursor: pointer; outline: 0 solid; outline-offset: 4px; transition: color 0.2s; -webkit-tap-highlight-color: transparent }
[data-words] > p button:focus-visible { outline-width: 3px }
[data-words] > p button:disabled { cursor: inherit }
[data-words] > [data-field] { position: relative; flex: 0 1 auto; min-height: 0; width: 100%; -webkit-tap-highlight-color: transparent }`;

/**
 * A text and its drawing, made of the same threads. The underline of a word runs out of the sentence, finds its way
 * between the other words, and draws the thing the word stands for. Point at a word and its part moves. Point at a part
 * and its word answers.
 *
 * `root` holds a <p>. In it, [pedal] is the part of the drawing with that name, [this|pedal] is another word for it, and
 * [go|!] lets the drawing ride away with all its threads. After you change the options, send `root` a "refresh" event.
 * Returns a function that takes everything away again.
 */
export function mountWordsThatPoint<S>(
  root: HTMLElement,
  options: WordsThatPointOptions<S>,
): () => void {
  const { drawing } = options;
  const text = root.querySelector("p")!;
  if (!text.querySelector("[data-part]")) text.innerHTML = pointed(text.textContent);
  const buttons = [...text.querySelectorAll<HTMLButtonElement>("[data-part]")];
  const partOf = (button: HTMLElement) => button.dataset.part!;
  for (const one of buttons)
    one.disabled = partOf(one) !== LEAVE && !Object.hasOwn(drawing.parts, partOf(one));
  const known = buttons.filter((one) => !one.disabled);
  const names = [...new Set(known.map(partOf))].filter((name) => name !== LEAVE);

  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const quiet = () => calm.matches || !!options.paused;
  const style = document.createElement("style");
  style.textContent = STYLE;
  const sheet = document.createElement("canvas");
  sheet.ariaHidden = "true";
  const field = document.createElement("div");
  field.dataset.field = "";
  field.style.aspectRatio = `${drawing.width} / ${drawing.height}`;
  root.prepend(style, sheet);
  root.append(field);
  root.dataset.words = "";
  const pen = sheet.getContext("2d")!;

  const state = drawing.state();
  /** The part somebody points at, and the one before. */
  let on: string | null = null;
  let before: string | null = null;
  /** The part itself was pointed at, so the message runs up to the word. */
  let back = false;
  let since = 9;
  let start = 0;
  /** Seconds since the drawing left, how far it is, and how much it nods. */
  let ride = -1;
  let far = 0;
  let lean = 0;
  let off = 0;
  let touch = false;
  let frame = 0;
  let last = 0;
  let ready = false;
  let seen = false;
  /** Where the drawing is on the card, and how big. */
  const at = { k: 1, x: 0, y: 0 };
  const pale = new Map(names.map((name) => [name, 0]));
  let routes = new Map<string, Route>();

  let paper = PAPER;
  let ground = [0, 0, 0];
  const paint = (hex: string) =>
    hex === "paper" ? ground : [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const dress = () => {
    paper = options.paper ?? PAPER;
    ground = paint(paper);
    // the threads behind the text keep a little distance from it
    const around = [-3, 0, 3].flatMap((x) => [-3, 0, 3].map((y) => [x, y]));
    text.style.textShadow = around
      .filter(([x, y]) => x || y)
      .map(([x, y]) => (x && y ? [x / 1.5, y / 1.5] : [x, y]))
      .map(([x, y]) => `${x}px ${y}px 0 ${paper}`)
      .join();
  };

  const measure = () => {
    const o = root.getBoundingClientRect();
    const zoom = o.width / root.offsetWidth || 1;
    const wide = root.clientWidth;
    at.k = Math.min(field.clientWidth / drawing.width, field.clientHeight / drawing.height) || 0.1;
    at.x = field.offsetLeft + (field.clientWidth - drawing.width * at.k) / 2;
    at.y = field.offsetTop + (field.clientHeight - drawing.height * at.k) / 2;
    const [left, top] = [o.left / zoom + root.clientLeft, o.top / zoom + root.clientTop];
    const rect = (r: DOMRect): Box => ({
      l: r.left / zoom - left,
      r: r.right / zoom - left,
      t: r.top / zoom - top,
      b: r.bottom / zoom - top,
    });
    // every word of the text, line by line
    const rows: Box[][] = [];
    const walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      for (const word of (node.textContent ?? "").matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const box = rect(range.getBoundingClientRect());
        const row = rows.find((one) => Math.abs(one[0].t - box.t) < 8);
        if (row) row.push(box);
        else rows.push([box]);
      }
    }
    rows.sort((a, b) => a[0].t - b[0].t);
    const free = rows.map((row) => {
      row.sort((a, b) => a.l - b.l);
      const xs = [row[0].l - 11];
      row.forEach((box, i) => {
        if (i && box.l - row[i - 1].r > 2.5) xs.push((box.l + row[i - 1].r) / 2);
      });
      // next to a short line there is room for many
      for (let x = row[row.length - 1].r + 13; x < wide - 8; x += 22) xs.push(x);
      return {
        y: (row[0].t + row[0].b) / 2 + 1,
        xs: xs.filter((x) => x > 6 && x < wide - 6),
        used: new Set<number>(),
      };
    });
    routes = new Map();
    // the lowest words choose first, their way is the shortest
    for (const name of [...names].reverse()) {
      const word = rect(known.find((one) => partOf(one) === name)!.getBoundingClientRect());
      const goal = drawing.parts[name].lines(state)[0].points[0][0] * at.k + at.x;
      const y = word.t + (word.b - word.t) * 0.95;
      const row = free.findIndex((one) => Math.abs(one.y - (word.t + word.b) / 2) < 10);
      let x = Math.abs(goal - word.l) < Math.abs(goal - word.r) ? word.l : word.r;
      const gaps: Point[] = [];
      for (const one of free.slice(row + 1)) {
        if (!one.xs.length) continue;
        const cost = (gap: number) =>
          Math.abs(gap - x) + Math.abs(gap - goal) * 0.3 + (one.used.has(gap) ? 70 : 0);
        const gap = one.xs.reduce((a, b) => (cost(b) < cost(a) ? b : a));
        one.used.add(gap);
        gaps.push([gap, one.y]);
        x = gap;
      }
      const side = (gaps[0]?.[0] ?? goal) < (word.l + word.r) / 2 ? -1 : 1;
      const ends: [Point, Point] = [
        [word.l, y],
        [word.r, y],
      ];
      routes.set(name, { line: side > 0 ? ends : [ends[1], ends[0]], gaps, side });
    }
  };

  /** From the drawing to the card. */
  const place = ([x, y]: Point): Point => {
    // it nods over its front
    const [px, py] = [drawing.width * 0.72, drawing.height * 0.94];
    const [dx, dy] = [x - px, y - py];
    const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
    return [
      (px + dx * cos - dy * sin) * at.k + at.x + far,
      (py + dx * sin + dy * cos) * at.k + at.y,
    ];
  };
  /** The way from a word to the first line of its part. */
  const thread = (name: string, into: Point[]): Point[] => {
    const { line, gaps, side } = routes.get(name)!;
    const [end, then] = [into[0], into[1] ?? into[0]];
    const l = Math.hypot(then[0] - end[0], then[1] - end[1]) || 1;
    const out: Point[] = [...line];
    let from = line[1];
    let way: Point = [side, 0];
    for (const gap of gaps) {
      out.push(...curve(from, way, gap, [0, 1], 0.55));
      [from, way] = [gap, [0, 1]];
    }
    out.push(...curve(from, way, end, [(then[0] - end[0]) / l, (then[1] - end[1]) / l], 0.42));
    return out;
  };

  const trace = (p: Point[]) => {
    pen.beginPath();
    p.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  };
  const stroke = (p: Point[], color: string | CanvasGradient, width: number) => {
    if (p.length < 2) return;
    trace(p);
    pen.strokeStyle = color;
    pen.lineWidth = width;
    pen.stroke();
  };
  /** A color on its way to the color of the paper, and to black before that. */
  const tint = (hex: string, faded: number, dark = 0) =>
    `rgb(${paint(hex)
      .map((n, i) => Math.round(mix(n * (1 - dark), ground[i], faded)))
      .join(" ")})`;
  /** A color, or two that melt into each other from one corner of the line to the other. */
  const melt = (
    p: Point[],
    from: string,
    to: string | undefined,
    faded: number,
    dark = 0,
    flat = false,
  ) => {
    if (!to) return tint(from, faded, dark);
    let [l, t, r, b] = [1e9, 1e9, -1e9, -1e9];
    for (const [x, y] of p) {
      [l, r] = [Math.min(l, x), Math.max(r, x)];
      [t, b] = [Math.min(t, y), Math.max(b, y)];
    }
    const both = pen.createLinearGradient(l, t, r, flat ? t : b);
    both.addColorStop(0.1, tint(from, faded, dark));
    both.addColorStop(0.9, tint(to, faded, dark));
    return both;
  };
  /** A round cord in the light: dark at its edge, windings, and a gloss on the upper left. */
  const cord = (
    p: Point[],
    from: string,
    to: string | undefined,
    width: number,
    faded: number,
    wound?: number,
  ) => {
    if (p.length < 2) return;
    stroke(p, melt(p, from, to, faded, 0.36), width);
    pen.save();
    pen.translate(-width * 0.035, -width * 0.06);
    stroke(p, melt(p, from, to, faded), width * 0.8);
    pen.restore();
    if (wound !== undefined) {
      const step = Math.max(2.6, width * 0.36);
      pen.save();
      pen.lineCap = "butt";
      pen.setLineDash([step * 0.34, step * 0.66]);
      pen.lineDashOffset = -wound;
      stroke(p, `rgb(0 0 20 / ${0.34 * (1 - faded)})`, width * 0.9);
      pen.restore();
    }
    pen.save();
    pen.translate(-width * 0.13, -width * 0.18);
    stroke(p, `rgb(255 255 255 / ${0.52 * (1 - faded * 0.8)})`, width * 0.2);
    pen.restore();
  };

  /** The thread of a part, from its word to the drawing. */
  const drawThread = (name: string, string: Point[], a: number, b: number, faded: number) => {
    if (b <= a) return;
    const { color } = drawing.parts[name];
    const thick = clamp(5.2 * at.k, 3.4, 5.4);
    const p = piece(string, a, b);
    stroke(p, paper, thick + 5); // it lies over the threads before it
    cord(p, color, undefined, thick * 0.92, faded);
    if (name !== before || since >= 0.5 || start < 1 || ride >= 0) return;
    // the message
    const t = ease(clamp(since / 0.42));
    const s = (back ? 1 - t : t) * length(string);
    const bump = Math.sin(Math.PI * clamp(t, 0.02, 0.98)) ** 0.5;
    stroke(piece(string, s - 26 * at.k, s + 26 * at.k), tint(color, faded), thick * 2.3 * bump);
  };
  /** A part, as far as its thread has come. */
  const drawPart = (part: Part<S>, lines: Line[], left: number, faded: number) => {
    for (const line of lines) {
      if (left <= 0) return;
      const { points } = line;
      const from = line.color ?? part.color;
      const to = line.to ?? (line.color ? undefined : part.to);
      if (line.fill) {
        trace(points);
        pen.globalAlpha = line.fill * (start < 1 ? clamp(left / 400) : 1);
        pen.fillStyle = melt(points, from, to, faded, 0, true);
        pen.fill();
        pen.globalAlpha = 1;
        continue;
      }
      const size = length(points);
      const p = left >= size ? points : piece(points, 0, left);
      const width = Math.max(0.8, (line.width ?? 5) * at.k * 1.04);
      if (line.paper) stroke(p, paper, width);
      else if ((line.width ?? 5) < 3.2) stroke(p, melt(points, from, to, faded), width);
      else
        cord(p, from, to, width, faded, line.wound === undefined ? undefined : line.wound * at.k);
      left -= size;
    }
  };
  const draw = () => {
    const dense = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(root.clientWidth * dense);
    const h = Math.round(root.clientHeight * dense);
    if (sheet.width !== w || sheet.height !== h) [sheet.width, sheet.height] = [w, h];
    pen.setTransform(dense, 0, 0, dense, 0, 0);
    pen.clearRect(0, 0, root.clientWidth, root.clientHeight);
    pen.lineCap = pen.lineJoin = "round";
    // the part somebody points at lies on top
    const height = (name: string) => (drawing.parts[name].z ?? 0) + (name === on ? 99 : 0);
    const all = [...names]
      .sort((a, b) => height(a) - height(b))
      .map((name) => {
        const i = names.indexOf(name);
        const part = drawing.parts[name];
        const lines = part.lines(state).map((one) => ({ ...one, points: one.points.map(place) }));
        const string = thread(name, lines[0].points);
        const size = length(string);
        const rest = lines.reduce((sum, one) => sum + length(one.points), 0);
        // at first, each thread runs out of its word, and goes on until the part is there
        const run =
          start < 1 ? ease(clamp((start * DRAW - i * 0.36) / 1.9)) * (size + rest) : Infinity;
        return { i, name, part, lines, string, size, run, faded: pale.get(name)! * 0.8 };
      });
    for (const { i, name, string, size, run, faded } of all) {
      let [a, b] = [0, Math.min(run, size)];
      if (ride >= ENTER) b = ease(clamp((ride - ENTER - 1.15 - i * 0.07) / 0.85)) * size;
      else if (ride >= 0) a = ease(clamp((ride - 0.75 - i * 0.045) / 0.6)) * (size + 1);
      drawThread(name, string, a, b, faded);
    }
    for (const { part, lines, run, size, faded } of all) drawPart(part, lines, run - size, faded);
  };

  /** Out on one side, and in from the other. */
  const travel = (dt: number) => {
    const was = far;
    const { k } = at;
    const span = root.clientWidth + drawing.width * k * 0.2;
    ride += dt;
    if (ride < 0.38) [far, lean] = [-20 * k * ease(ride / 0.38), -0.03 * ease(ride / 0.38)];
    else if (ride < ENTER) {
      const go = clamp((ride - 0.38) / 1.35);
      far = -20 * k + (span + 20 * k) * go ** 2.4;
      lean = -0.09 * Math.sin(Math.PI * clamp(go * 1.5)) - 0.03 * (1 - clamp(go * 3));
    } else {
      // it brakes, and nods
      far = -span * (1 - clamp((ride - ENTER) / 1.15)) ** 2.3;
      const stop = ride - ENTER - 0.72;
      lean = stop > 0 ? 0.075 * Math.exp(-stop * 4.2) * Math.sin(Math.min(stop * 9, 40)) : 0;
      if (ride > ENTER + 2.7) [ride, far, lean] = [-1, 0, 0];
    }
    if (Math.abs(far - was) < span) drawing.ride?.(state, (far - was) / k);
  };
  const tick = (time: number) => {
    frame = 0;
    const dt = last ? clamp((time - last) / 1000, 0.001, 0.04) : 1 / 60;
    last = time;
    const still = quiet();
    if (still) [start, ride, far, lean, since] = [1, -1, 0, 0, 9];
    start = Math.min(1, start + dt / DRAW);
    since += dt;
    let busy = start < 1 || since < 0.5;
    for (const name of names) {
      const goal = on && on !== LEAVE && on !== name ? 1 : 0;
      const now = pale.get(name)!;
      const next = Math.abs(goal - now) < 0.01 || still ? goal : mix(goal, now, Math.exp(-dt * 13));
      pale.set(name, next);
      if (next !== goal) busy = true;
    }
    if (ride >= 0) {
      busy = true;
      travel(dt);
    } else {
      // it can hardly wait
      const want = on === LEAVE && !still ? -9 * at.k : 0;
      far = Math.abs(want - far) > 0.05 ? mix(want, far, Math.exp(-dt * 14)) : want;
      lean = (far / at.k) * 0.0022;
      if (far !== want) busy = true;
    }
    if (!still) {
      // the part moves when the message is there
      const heard = start >= 1 && ride < 0 && (back || since > 0.34) ? on : null;
      if (drawing.step(state, heard, dt) || heard !== on) busy = true;
    }
    draw();
    if (busy && !still && seen) frame = requestAnimationFrame(tick);
    else last = 0;
  };
  const wake = () => {
    if (!frame && ready && seen) frame = requestAnimationFrame(tick);
  };

  /** Tells the words which part is pointed at. */
  const say = () => {
    for (const one of known) {
      const is = partOf(one) === on && on !== LEAVE;
      if (partOf(one) !== LEAVE) one.ariaPressed = String(is);
      one.style.color = is ? drawing.parts[on!].color : "";
    }
    field.style.cursor = on ? "pointer" : "";
  };
  const point = (part: string | null, up = false) => {
    if (options.paused) return;
    clearTimeout(off);
    if (part === on) return;
    if (part === null) {
      off = window.setTimeout(() => {
        on = null;
        say();
        wake();
      }, 90);
      return;
    }
    on = before = part;
    back = up;
    since = 0;
    say();
    wake();
  };
  const leave = () => {
    if (ride >= 0 || start < 1 || quiet()) return;
    ride = 0;
    wake();
  };
  /** The part of the drawing that is the closest to a place on the card. */
  const find = (x: number, y: number) => {
    let best: string | null = null;
    let near = touch ? 24 : 15;
    for (const name of names)
      for (const line of drawing.parts[name].lines(state)) {
        if (line.paper || line.fill) continue;
        const p = line.points.map(place);
        for (let i = 1; i < p.length; i++) {
          const [ax, ay] = p[i - 1];
          const [dx, dy] = [p[i][0] - ax, p[i][1] - ay];
          const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
          const d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
          if (d < near) [best, near] = [name, d];
        }
      }
    return best;
  };
  /** What is at the pointer: a word, or a part of the drawing. */
  const under = (e: MouseEvent) => {
    const word = known.find((one) =>
      [...one.getClientRects()].some(
        (r) =>
          e.clientX >= r.left &&
          e.clientX <= r.right &&
          e.clientY >= r.top &&
          e.clientY <= r.bottom,
      ),
    );
    if (word) return { part: partOf(word), up: false };
    if (start < 1 || ride >= 0) return { part: null, up: true };
    const o = root.getBoundingClientRect();
    const zoom = o.width / root.offsetWidth || 1;
    const x = (e.clientX - o.left) / zoom - root.clientLeft;
    const y = (e.clientY - o.top) / zoom - root.clientTop;
    return { part: y > field.offsetTop ? find(x, y) : null, up: true };
  };
  root.addEventListener("pointerdown", (e) => (touch = e.pointerType === "touch"), listen);
  root.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch") return;
      touch = false;
      const { part, up } = under(e);
      point(part, up);
    },
    listen,
  );
  root.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && point(null), listen);
  root.addEventListener(
    "click",
    (e) => {
      // a click from the keyboard has no place
      const button = (e.target as Element).closest<HTMLElement>("[data-part]");
      const { part, up } = button ? { part: partOf(button), up: false } : under(e);
      if (part === LEAVE) {
        // the whole drawing goes, so no part is pale
        if (on !== LEAVE) point(null);
        return leave();
      }
      const again = part === on && since > 0.4 && (touch || !e.detail);
      point(again ? null : part, up);
    },
    listen,
  );
  text.addEventListener(
    "focusin",
    (e) => {
      const button = e.target as HTMLElement;
      if (button.matches("[data-part]:focus-visible")) point(partOf(button));
    },
    listen,
  );
  text.addEventListener("focusout", () => point(null), listen);
  calm.addEventListener("change", wake, listen);
  root.addEventListener("refresh", () => (dress(), wake()), listen);

  dress();
  say();
  let alive = true;
  const sizes = new ResizeObserver(() => {
    measure();
    wake();
  });
  const eyes = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    wake();
  });
  eyes.observe(root);
  // the way between the words depends on the font. One of the list can be missing, and the others still have to load
  const { fontFamily, fontWeight } = getComputedStyle(text);
  const fonts = fontFamily
    .split(",")
    .map((one) => document.fonts.load(`${fontWeight} 30px ${one}`));
  Promise.allSettled(fonts).then(() => {
    if (!alive) return;
    ready = true;
    measure();
    sizes.observe(root);
    wake();
  });

  return () => {
    alive = false;
    signal.abort();
    clearTimeout(off);
    cancelAnimationFrame(frame);
    sizes.disconnect();
    eyes.disconnect();
    for (const node of [style, sheet, field]) node.remove();
    delete root.dataset.words;
  };
}

/* A drawing: a cruiser, wound from the threads of the words. Its wheels are string art, each one thread. Its parts
   really work: the pedal drives the chain, and the chain the back wheel. */

interface Bike {
  crank: number;
  back: number;
  front: number;
  drive: number;
  roll: number;
  spin: number;
  grip: number;
  hold: number;
  ring: number;
  sit: number;
  fall: number;
  far: number;
  wind: number;
  wave: number;
  light: number;
}
const BACK: Point = [132, 184];
const FRONT: Point = [428, 184];
const CRANK: Point = [268, 196];
const [R, TYRE] = [84, 15];

const toward = (a: number, b: number, dt: number, fast: number) => mix(b, a, Math.exp(-dt * fast));
/** A point on a circle. */
const around = ([x, y]: Point, r: number, a: number): Point => [
  x + Math.cos(a) * r,
  y + Math.sin(a) * r,
];
const arc = (middle: Point, r: number, from: number, to: number, n = 40): Point[] =>
  Array.from({ length: n + 1 }, (_, i) => around(middle, r, from + ((to - from) * i) / n));
/** A soft line through all points. */
const bend = (...p: Point[]): Point[] => {
  const out: Point[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b] = [p[Math.max(0, i - 1)], p[i]];
    const [c, d] = [p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    for (let q = 0; q < 10; q++) {
      const t = q / 10;
      const one = (k: 0 | 1) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      out.push([one(0), one(1)]);
    }
  }
  return [...out, p[p.length - 1]];
};
/** One thread from pin to pin around a circle. The straight lines make round shapes by themselves. */
const strings = (middle: Point, r: number, turn: number, pins: number, jump: number): Point[] =>
  Array.from({ length: pins + 1 }, (_, i) => around(middle, r, turn + (i * jump * TAU) / pins));
/** A flower in one line. */
const flower = (middle: Point, r: number, deep: number, petals: number, turn: number): Point[] =>
  Array.from({ length: petals * 12 + 1 }, (_, i) => {
    const a = (i / (petals * 12)) * TAU;
    return around(middle, r * (1 - deep + deep * Math.cos(a * petals)), a + turn);
  });

interface Look {
  dark: string;
  mid: string;
  pop: string;
  petals: number;
  pins: [number, number];
  inner: [number, number];
}
const wheel = (middle: Point, turn: number, start: number, way: 1 | -1, look: Look): Line[] => [
  {
    points: arc(middle, R, start, start + TAU * way, 90),
    width: TYRE,
    wound: turn * R * way,
  },
  { points: arc(middle, R - 2, 0, TAU, 60), fill: 0.09 },
  {
    points: strings(middle, R - 9, turn, ...look.pins),
    width: 1.25,
    color: look.dark,
    to: look.mid,
  },
  {
    points: strings(middle, R - 9, turn, ...look.inner),
    width: 1.5,
    color: look.pop,
    to: look.mid,
  },
  { points: arc(middle, R - 10, 0, TAU, 60), width: 3.4, color: look.mid, to: look.dark },
  { points: flower(middle, 27, 0.36, look.petals, turn), width: 4.2, color: look.pop },
  { points: arc(middle, 6.5, 0, TAU, 20), width: 6, color: look.dark },
];

const frameLines = ({ sit, wind, wave, light }: Bike): Line[] => {
  const grip: Point = [313, 27];
  // ribbons on the grip: they hang, and fly back when it rides
  const ribbons = ["#F0247F", "#FFB300", "#00A6F0", "#07A566"].map((color, i): Line => {
    const p = Array.from({ length: 7 }, (_, q): Point => {
      const t = q / 6;
      const a = Math.PI / 2 + 0.16 * (i - 1.5) + wind * (1.32 - i * 0.13) + t * wind * 0.2;
      const flap = Math.sin(wave * 9 - t * 5 + i * 1.3) * t * (1.2 + wind * 7);
      const d = t * (34 + i * 4);
      return [
        grip[0] + Math.cos(a) * d - Math.sin(a) * flap,
        grip[1] + Math.sin(a) * d + Math.cos(a) * flap,
      ];
    });
    return { points: bend(...p), width: 3.6, color };
  });
  const beam: Point[] = [
    [414, 48],
    [660, 4],
    [660, 178],
    [414, 61],
  ];
  const saddle: Point[] = [
    [170, 60 + sit],
    [186, 71 + sit],
    [214, 74 + sit],
    [240, 69 + sit],
    [262, 71 + sit],
  ];
  const shadow = ([x]: Point): Line => ({
    points: arc([0, 0], 1, 0, TAU, 30).map(([a, b]): Point => [x + a * 74, 279 + b * 4]),
    fill: 0.13,
    color: "#1C1B2E",
  });
  return [
    { points: bend(...saddle), width: 19, wound: 0, color: "#E8291C", to: "#FF7A1F" },
    ...(light > 0.02 ? [{ points: beam, fill: 0.42 * light, color: "#FFD23D", to: "paper" }] : []),
    { points: bend([222, 78 + sit], [232, 118], [250, 160], CRANK), width: 8.5, wound: 0 },
    // two long curves carry everything
    {
      points: bend([366, 82], [326, 100], [276, 112], [226, 118], [172, 142], BACK),
      width: 10.5,
      wound: 0,
    },
    {
      points: bend([372, 104], [342, 146], [308, 182], CRANK, [222, 203], [174, 198], BACK),
      width: 9.5,
      wound: 0,
    },
    {
      points: arc(BACK, R + TYRE + 2, -2.5, -0.62, 40),
      width: 7,
      color: "#4A3F8F",
      to: "#1C1B2E",
      wound: 0,
    },
    { points: bend([358, 58], [368, 90], [384, 128], [402, 158], FRONT), width: 10.5, wound: 0 },
    { points: bend([360, 62], [372, 44], [374, 26], [356, 15], [334, 17], grip), width: 7 },
    { points: bend([341, 16], [326, 20], grip), width: 11, color: "#E8291C", wound: 0 },
    ...ribbons,
    { points: bend([364, 68], [382, 62], [396, 55]), width: 6 },
    { points: arc([404, 54], 9, 0, TAU, 24), width: 9 },
    { points: arc([408, 54], 5, 0, TAU, 20), width: 6, color: "#FFC21F" },
    { points: arc(BACK, 5, 0, TAU, 16), width: 6, color: "#F6F7F9" },
    { points: arc(FRONT, 5, 0, TAU, 16), width: 6, color: "#F6F7F9" },
    shadow(BACK),
    shadow(FRONT),
  ];
};
const chainLines = ({ crank }: Bike): Line[] => {
  const [big, small, x] = [30, 14, 210];
  const slope = (CRANK[1] - big - BACK[1] + small) / (CRANK[0] - BACK[0]);
  const top: Point = [x, BACK[1] - small + slope * (x - BACK[0])];
  const loop: Point[] = [
    top,
    ...arc(BACK, small, -Math.PI / 2, -Math.PI * 1.5, 14),
    ...arc(CRANK, big, Math.PI / 2, -Math.PI / 2, 24),
    top,
  ];
  const lines: Line[] = [{ points: loop, width: 7.4 }];
  // the links, so that one can see it run
  const step = 11;
  let next = step - ((((crank * big) % step) + step) % step);
  for (let i = 1; i < loop.length; i++) {
    const [a, b] = [loop[i - 1], loop[i]];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (; next < d; next += step) {
      const p: Point = [mix(a[0], b[0], next / d), mix(a[1], b[1], next / d)];
      lines.push({ points: [p, [p[0] + 0.1, p[1]]], width: 3.1, color: "#5A3200" });
    }
    next -= d;
  }
  return lines;
};
const pedalLines = ({ crank }: Bike): Line[] => {
  const ends = [around(CRANK, 44, crank), around(CRANK, 44, crank + Math.PI)];
  const flat = ([x, y]: Point, half: number): Point[] => [
    [x - half, y],
    [x + half, y],
  ];
  return [
    { points: arc(CRANK, 21, 0, TAU, 30), width: 4.6 },
    { points: strings(CRANK, 20, crank, 13, 5), width: 1.7 },
    { points: ends, width: 7.5 },
    { points: arc(CRANK, 4.5, 0, TAU, 14), width: 6, color: "#FFC21F" },
    ...ends.flatMap((end): Line[] => [
      { points: flat(end, 14), width: 11.5, wound: 0 },
      { points: flat(end, 7), width: 4, color: "#FFC21F" },
    ]),
  ];
};
const brakeLines = ({ grip }: Bike): Line[] => {
  const up = 12 * (1 - grip);
  const top = -Math.PI / 2;
  const pad = arc(FRONT, R + TYRE / 2 + 5 + up, top - 0.36, top + 0.02, 10);
  return [
    { points: bend([362, 31], [345, 36 - grip * 6], [324, 44 - grip * 9]), width: 5.6 },
    { points: bend([362, 31], [398, 30], [428, 48], [430, 66 - up * 0.3], pad[6]), width: 4 },
    { points: pad, width: 11, wound: 0 },
  ];
};
const bellLines = ({ ring }: Bike): Line[] => {
  const tilt = Math.sin(ring * 34) * Math.min(1, ring * 1.6) * 0.32;
  const middle: Point = [358, 3];
  const dome = arc(middle, 13, Math.PI + tilt, TAU + tilt, 18);
  const lines: Line[] = [
    { points: [around(middle, 15, -Math.PI / 2 + tilt), ...dome.slice(9)], width: 6 },
    { points: [...dome, dome[0]], fill: 1, color: "#12B873", to: "#07935A" },
    { points: [...dome, ...dome.slice(0, 3)], width: 6 },
    {
      points: [
        [358, 6],
        [358, 13],
      ],
      width: 5,
    },
  ];
  if (ring <= 0.05) return lines;
  const far = 25 + 10 * ((ring * 3.2) % 1);
  const long = 8 * Math.min(1, ring * 2);
  for (const a of [-2.75, -2.2, -0.95, -0.4]) {
    const points = [far, far + long].map((r) => around([358, 0], r, a));
    lines.push({ points, width: 4.6 });
  }
  return lines;
};

/** The parts are: back wheel, front wheel, bike, chain, pedal, brake and bell. Only the ones in the text are drawn. */
export const bicycle: Drawing<Bike> = {
  width: 560,
  height: 290,
  state: () => ({
    crank: 0.5,
    back: 0.3,
    front: 0.9,
    drive: 0,
    roll: 0,
    spin: 0,
    grip: 0,
    hold: 0,
    ring: 0,
    sit: 0,
    fall: 0,
    far: 0,
    wind: 0,
    wave: 0,
    light: 0,
  }),
  parts: {
    "back wheel": {
      color: "#1748FF",
      to: "#00B7F5",
      lines: (s) =>
        wheel(BACK, s.back, Math.PI, -1, {
          dark: "#1231C9",
          mid: "#00A6F0",
          pop: "#FFB300",
          petals: 8,
          pins: [47, 20],
          inner: [25, 7],
        }),
    },
    "front wheel": {
      color: "#F0247F",
      to: "#FF7A1F",
      lines: (s) =>
        wheel(FRONT, s.front, 0, 1, {
          dark: "#C5126B",
          mid: "#FF5A3C",
          pop: "#7A35F2",
          petals: 6,
          pins: [48, 17],
          inner: [31, 9],
        }),
    },
    bike: { color: "#1C1B2E", to: "#4A3F8F", z: 1, lines: frameLines },
    chain: { color: "#F09A00", to: "#FFC21F", z: 2, lines: chainLines },
    pedal: { color: "#E8291C", to: "#FF5A3C", z: 3, lines: pedalLines },
    brake: { color: "#7A35F2", to: "#A56BFF", z: 3, lines: brakeLines },
    bell: { color: "#07935A", to: "#24D38A", z: 3, lines: bellLines },
  },
  step: (s, part, dt) => {
    const drives = part === "pedal" || part === "chain";
    s.drive = toward(s.drive, drives ? 4.4 : 0, dt, drives ? 5 : 4);
    s.crank += s.drive * dt;
    // the back wheel rolls on when nobody pedals
    const back = part === "back wheel";
    s.roll = Math.max(s.drive * 2.15, toward(s.roll, back ? 6 : 0, dt, back ? 4 : 1.7));
    s.back += s.roll * dt;
    // the brake: first the wheel turns, then the pads take it
    const brakes = part === "brake";
    s.hold = brakes ? s.hold + dt : 0;
    if (brakes && s.hold < 0.5) s.spin = toward(s.spin, 8, dt, 12);
    const pull = brakes && s.hold > 0.5 ? 1 : 0;
    s.grip = toward(s.grip, pull, dt, pull ? 11 : 9);
    if (part === "front wheel") s.spin = toward(s.spin, 6, dt, 4);
    else if (!brakes) s.spin = toward(s.spin, 0, dt, 1.7);
    s.spin *= Math.exp(-dt * 11 * s.grip);
    s.front += s.spin * dt;
    s.ring = part === "bell" ? s.ring + dt : 0;
    // somebody gets on
    s.fall += ((part === "bike" ? 9 : 0) - s.sit) * 260 * dt - s.fall * 9 * dt;
    s.sit += s.fall * dt;
    // the ribbons feel the ride, and the lamp goes on for it
    const speed = s.far / dt;
    s.far = 0;
    s.wind = toward(s.wind, clamp(speed / 420, -0.3), dt, 7);
    s.wave += dt * (0.4 + Math.abs(s.wind) * 2);
    const lit = part === LEAVE || speed > 20;
    s.light = toward(s.light, lit ? 1 : 0, dt, lit ? 14 : 3);
    const still =
      s.drive < 0.01 &&
      s.roll < 0.02 &&
      s.spin < 0.02 &&
      s.grip < 0.01 &&
      Math.abs(s.wind) < 0.004 &&
      s.light < 0.01 &&
      Math.abs(s.sit) + Math.abs(s.fall) < 0.05;
    if (still && !part)
      Object.assign(s, { drive: 0, roll: 0, spin: 0, grip: 0, sit: 0, fall: 0, wind: 0, light: 0 });
    return !!part || !still;
  },
  ride: (s, dx) => {
    s.far += dx;
    s.back += dx / R;
    s.front += dx / R;
    s.crank += dx / R / 2.15;
  },
};

/* React */

export interface WordsThatPointProps<S> extends WordsThatPointOptions<S> {
  /** [pedal] is a part of the drawing, [this|pedal] is another word for it, and [go|!] lets the drawing ride away. */
  text: string;
  className?: string;
  style?: CSSProperties;
}

export function WordsThatPoint<S>({
  text,
  drawing,
  paper = PAPER,
  paused = false,
  className,
  style,
}: WordsThatPointProps<S>) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<WordsThatPointOptions<S>>({ drawing, paper, paused });
  const words = useMemo(() => ({ __html: pointed(text) }), [text]);

  useEffect(() => {
    Object.assign(live.current, { drawing, paper, paused });
  });
  useEffect(() => mountWordsThatPoint(root.current!, live.current), [words, drawing]);
  useEffect(() => {
    root.current!.dispatchEvent(new Event("refresh"));
  }, [paper, paused]);

  return (
    <div
      ref={root}
      data-slot="words-that-point"
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: "100%",
        overflow: "hidden",
        background: paper,
        color: "#1C1B2E",
        ...style,
      }}
    >
      <p dangerouslySetInnerHTML={words} />
    </div>
  );
}
