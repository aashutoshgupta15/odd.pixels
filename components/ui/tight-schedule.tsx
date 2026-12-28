"use client";

// Tight schedule from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties } from "react";

export interface Stop {
  id: string;
  name: string;
  /** On a board of 560 by 420. */
  x: number;
  y: number;
  /** Minutes. A longer stay is a bigger peg. */
  stay: number;
}
export interface TightScheduleOptions {
  /** Minutes after midnight. */
  start: number;
  end: number;
  /** Where the day begins and ends. */
  home: Omit<Stop, "stay">;
  stops: Stop[];
  /** The stops of the day, in order. A new list from outside replaces the one on the board. */
  route?: string[];
  /** Minutes on the way for one step on the board. */
  pace?: number;
  /** The words above the time. */
  label?: string;
  onChange?: (route: string[]) => void;
  /** Holds everything still. */
  paused?: boolean;
}

/** The radius of a pin is where the middle of the band lies on it. */
type Pin = { x: number; y: number; r: number; id: string };
/** The place where the band is taken. */
type Hand = {
  /** After this many stops. */
  at: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where the finger is. */
  tx: number;
  ty: number;
  r: number;
  /** How much it is a corner: 0 is still the straight band. */
  w: number;
  /** Where between the two pegs, from 0 to 1. */
  f: number;
  /** With the finger, on its way to a peg, or back into the line. */
  mode: "hand" | "hook" | "free";
  peg?: string;
  /** The day before a peg was pulled off, for when the band snaps. */
  before?: string[];
  quiet?: boolean;
  age: number;
};
type Swing = { x: number; v: number };
type Dot = [number, number];
type Bead = { x: number; y: number; px: number; py: number };

const [W, H] = [560, 420];
const HOME_R = 21;
const TAU = Math.PI * 2;
const [BOARD, HOLE, INK, PAPER] = ["#FFC4D6", "#F2A3BC", "#2A0F1C", "#FFF7EE"];
/** The band when it is loose, and when it is stretched. */
const [RED, HOT] = [
  [222, 26, 48],
  [255, 92, 20],
];
/** The place where the band is taken is a pin too, with this name. */
const HAND = "\0hand";
const BEADS = 110;

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const size = (stay: number) => 11 + stay * 0.19;
const clock = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const hour = Math.floor(m / 60) % 12 || 12;
  return `${hour}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
};
const span = (min: number) => {
  const m = Math.round(Math.abs(min));
  const [h, r] = [Math.floor(m / 60), m % 60];
  return [h && `${h} h`, (r || !h) && `${r} min`].filter(Boolean).join(" ");
};
const same = (a: string[], b: string[]) => a.join("\0") === b.join("\0");

const HALO = [-2, 0, 2]
  .flatMap((x) => [-2, 0, 2].map((y) => (x && y ? [x * 0.75, y * 0.75] : [x, y])))
  .filter(([x, y]) => x || y)
  .map(([x, y]) => `${x}px ${y}px 0 ${BOARD}`)
  .join();
const STYLE = `
[data-tight] { display: flex; flex-direction: column; container-type: inline-size; letter-spacing: normal; text-align: start; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none }
[data-tight] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none }
[data-tight] p { max-width: none; margin: 0; padding: 0; color: inherit; letter-spacing: inherit }
[data-tight] > [data-head] { position: relative; flex: none; display: flex; align-items: end; justify-content: space-between; gap: 12px; padding: calc(24px * var(--u)) calc(28px * var(--u)) 0 }
[data-tight] > [data-head] > p { font-size: max(13px, 16px * var(--u)); font-weight: 600; line-height: 1.25 }
[data-tight] [data-back] { display: block; font-size: calc(46px * var(--u)); font-weight: 800; line-height: 1.1; letter-spacing: -0.045em; white-space: nowrap; font-variant-numeric: tabular-nums }
[data-tight] [data-left] { flex: none; box-sizing: border-box; min-width: 8.4em; margin-bottom: calc(6px * var(--u)); padding: 0.45em 0.9em; border-radius: 9em; background: rgb(255 255 255 / 0.55); font-size: max(13px, 17px * var(--u)); font-weight: 700; line-height: 1.4; text-align: center; white-space: nowrap; transition: background 0.3s, color 0.3s }
[data-tight] [data-left][data-late] { background: #C20F2C; color: #FFFFFF }
[data-tight] > [data-board] { position: relative; flex: 1 1 auto; width: 100%; min-height: 0; aspect-ratio: ${W} / ${H}; -webkit-tap-highlight-color: transparent }
[data-tight] [data-stop] { position: absolute; pointer-events: none }
[data-tight] [data-stop] > button { position: absolute; width: 44px; height: 44px; margin: -22px; padding: 0; border: 0; border-radius: 50%; background: none; outline: 0 solid ${INK}; outline-offset: 3px }
[data-tight] [data-stop] > button:focus-visible { outline-width: 3px }
[data-tight] [data-stop] > p { position: absolute; width: max-content; transform: translateX(-50%); font-size: clamp(11.5px, 15px * var(--k), 18px); font-weight: 700; line-height: 1.15; text-align: center; text-shadow: ${HALO} }
[data-tight] [data-stop] span { display: block }
[data-tight] [data-time] { min-width: 5em; font-weight: 600; font-variant-numeric: tabular-nums; opacity: 0; visibility: hidden; transition: opacity 0.3s, visibility 0.3s }
[data-tight] [data-time][data-on] { opacity: 1; visibility: visible }
[data-tight] [data-time]:empty { display: none }
[data-tight] [data-over] { color: #A80A26 }
[data-tight] > [role=status] { position: relative; flex: none; min-height: 1.3em; padding: 4px calc(28px * var(--u)) calc(24px * var(--u)); font-size: max(13px, 16px * var(--u)); font-weight: 600; line-height: 1.3 }
@container (max-width: 420px) { [data-tight] > [role=status] { min-height: 2.6em } }
[data-tight][data-wide] { display: grid; grid-template: auto minmax(0, 1fr) / calc(310px * var(--u)) minmax(0, 1fr) }
[data-tight][data-wide] > [data-head] { flex-direction: column; align-items: start; justify-content: start; padding-right: 0 }
[data-tight][data-wide] > [data-board] { grid-area: 1 / 2 / 3 / 3; height: 100%; aspect-ratio: auto }
[data-tight][data-wide] > [role=status] { align-self: end; padding-right: 0 }`;

/**
 * A day as a rubber band on a pegboard. Every stop is a peg, and the band goes from home around all of them and back.
 * Pull the band over a peg to add it, pull it off to drop it, or just tap the peg.
 *
 * A loose, thick band has time left. A thin one that trembles is full. Too much, and it snaps: the stop is not added.
 *
 * After you change the options, send `root` a "refresh" event. Returns a function that takes everything away again.
 */
export function mountTightSchedule(root: HTMLElement, options: TightScheduleOptions): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const still = () => reduced.matches || !!options.paused;

  const make = (tag: string, attribute: string, value = "") => {
    const node = document.createElement(tag);
    node.setAttribute(attribute, value);
    return node;
  };
  const style = document.createElement("style");
  style.textContent = STYLE;
  const sheet = make("canvas", "aria-hidden", "true") as HTMLCanvasElement;
  const head = make("div", "data-head");
  const title = document.createElement("p");
  const label = document.createElement("span");
  const big = make("span", "data-back");
  const left = make("span", "data-left");
  title.append(label, big);
  head.append(title, left);
  const board = make("div", "data-board");
  const status = make("p", "role", "status");
  status.textContent = "Pull the band over a stop, or tap it.";
  root.dataset.tight = "";
  root.append(style, sheet, head, board, status);
  const pen = sheet.getContext("2d")!;
  // the holes do not change, so they are drawn once
  const holes = document.createElement("canvas");

  const known = (route: string[]) =>
    [...new Set(route)].filter((id) => options.stops.some((stop) => stop.id === id));
  let given = options.route ?? [];
  let route = known(given);
  let hand: Hand | null = null;
  let down: { id: number; x: number; y: number; peg?: string; moved: boolean } | null = null;
  const side = new Map<string, number>();
  const swing = new Map<string, Swing>();
  const rise = new Map<string, Swing>();
  const when = new Map<string, number>();
  /** The minutes that are left, as the band shows them. They follow the plan without a jump. */
  let shown: number | null = null;
  let drift = 0;
  /** The band opens from home, from 0 to 1. */
  let open = 0;
  let beat = 0;
  let shake = 0;
  /** Seconds since it snapped, where, and the stop that was too much. */
  let snapped = 9;
  let spark = { x: 0, y: 0 };
  let tear = false;
  let thrown: string | null = null;
  let rope: Bead[] | null = null;
  let link = 0;
  let owed = 0;
  let fallen = 0;
  let line: Dot[] = [];
  let frame = 0;
  let last = 0;
  let ready = false;
  let seen = false;
  /** Where the board of 560 by 420 is on the card, and how big. */
  const at = { k: 1, x: 0, y: 0, left: 0, top: 0 };

  const wake = () => {
    if (!frame && ready && seen) frame = requestAnimationFrame(tick);
  };

  /* the plan */

  const pin = (id: string): Pin => {
    const { stops, home } = options;
    if (id === home.id) return { x: home.x, y: home.y, r: HOME_R + 4, id };
    const stop = stops.find((one) => one.id === id)!;
    return { x: stop.x, y: stop.y, r: size(stop.stay) + 4, id };
  };
  /** When it is where, and when it is back. */
  const plan = (list: Pin[]) => {
    const { start, pace = 0.2, stops } = options;
    const stay = new Map(stops.map((stop) => [stop.id, stop.stay]));
    const way = (a: Pin, b: Pin) => Math.hypot(a.x - b.x, a.y - b.y) * pace;
    const times = new Map<string, number>();
    let t = start;
    list.forEach((one, i) => {
      if (!i) return;
      t += way(one, list[i - 1]);
      times.set(one.id, t);
      t += stay.get(one.id) ?? 0;
    });
    return { times, home: t + way(list[list.length - 1], list[0]) };
  };
  const pins = (ids = route) => [options.home.id, ...ids].map(pin);
  const back = (ids: string[]) => plan(pins(ids)).home;
  const into = (i: number, peg: string) => [...route.slice(0, i), peg, ...route.slice(i)];
  /** The plan as it would be if one let go now. */
  const now = () => {
    const list = pins();
    if (hand && hand.mode !== "free")
      list.splice(
        hand.at + 1,
        0,
        hand.peg ? pin(hand.peg) : { x: hand.x, y: hand.y, r: 4, id: HAND },
      );
    return plan(list);
  };

  /* the words */

  const tell = (node: HTMLElement, words: string) => {
    if (node.textContent !== words) node.textContent = words;
  };
  const fade = (node: HTMLElement) => {
    if (!still()) node.animate({ opacity: [0, 1] }, 500);
  };
  const say = (words: string) => {
    tell(status, words);
    fade(status);
  };
  const nameOf = (id: string) => options.stops.find((stop) => stop.id === id)?.name ?? "";
  type Tag = { box: HTMLElement; button?: HTMLElement; text: HTMLElement; time: HTMLElement };
  const tags = new Map<string, Tag>();
  const press = () => {
    for (const [id, { button }] of tags)
      if (button) button.ariaPressed = String(route.includes(id));
  };
  /** Says at a stop how many minutes too many it was. */
  const excess = (peg?: string, min = 0) => {
    for (const old of board.querySelectorAll("[data-over]")) old.remove();
    const tag = peg && tags.get(peg);
    if (!tag) return;
    const over = make("span", "data-over");
    over.textContent = `+${span(min)}`;
    tag.text.append(over);
    fade(over);
  };
  let built = "";
  const build = () => {
    const { home, stops } = options;
    tell(label, options.label ?? `Back at the ${home.name.toLowerCase()}`);
    const key = JSON.stringify([home, stops]);
    if (key === built) return;
    built = key;
    tags.clear();
    board.replaceChildren();
    for (const stop of [home, ...stops]) {
      const box = make("div", "data-stop", stop.id);
      const text = document.createElement("p");
      const time = make("span", "data-time");
      text.append(stop.name, time);
      const tag: Tag = { box, text, time };
      if (stop !== home) {
        const button = make("button", "type", "button");
        button.ariaLabel = `${stop.name}, ${(stop as Stop).stay} minutes`;
        // the pointer is followed on the board, so this one is for the keyboard and for screen readers
        button.addEventListener("click", (e) => e.detail === 0 && !options.paused && tap(stop.id));
        tag.button = button;
        box.append(button);
      }
      box.append(text);
      board.append(box);
      tags.set(stop.id, tag);
    }
    press();
  };

  /* the band and the pegs */

  const save = (next: string[], words: string) => {
    route = next;
    press();
    say(words);
    options.onChange?.([...next]);
  };
  /** A place on the band becomes a peg, or the other way round, and keeps all of its motion. */
  const rename = (from: string, to: string) => {
    for (const map of [side, swing] as Map<string, unknown>[]) {
      if (map.has(from)) map.set(to, map.get(from));
      map.delete(from);
    }
  };
  /** Ends what is still moving, so that the next thing can begin. */
  const settle = () => {
    if (hand?.mode === "hook") take();
    hand = null;
  };
  const snap = (peg?: string) => {
    const late = peg ? back(into(hand!.at, peg)) - options.end : 0;
    spark = { x: hand!.x, y: hand!.y };
    // the day stays as it was, also when a peg was pulled off for this
    if (hand!.before) route = hand!.before;
    [snapped, tear, thrown, shake] = [0, true, peg ?? null, 1];
    say(
      peg
        ? `Snap! ${nameOf(peg)} needs ${span(late)} more than you have.`
        : "Snap! That is too far for one day.",
    );
    excess(peg, late);
    wake();
  };
  /** The band has reached a peg: it holds, or it snaps. */
  const take = () => {
    const { at: i, peg, quiet } = hand!;
    const next = into(i, peg!);
    const free = options.end - back(next);
    if (free < -0.5 && !quiet) return snap(peg);
    rename(HAND, peg!);
    hand = null;
    excess();
    if (quiet) route = next;
    else {
      const rest = free < 10 ? "That is a full day." : `Still ${span(free)} free.`;
      save(next, `${nameOf(peg!)} is in. ${rest}`);
    }
  };
  /** Where the straight band is, between two pegs. */
  const chord = (i: number, f: number) => {
    const list = [...pins(), pin(options.home.id)];
    const [a, b] = [list[i], list[i + 1]];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < 1) return [a.x, a.y];
    // it runs along the edges of the pegs, not through their middles
    const [ra, rb] = [a, b].map((p) => p.r * (side.get(p.id) ?? -1));
    const [ex, ey] = [(b.x - a.x) / d, (b.y - a.y) / d];
    const k = clamp((ra - rb) / d, -0.98, 0.98);
    const q = Math.sqrt(1 - k * k);
    const out = mix(ra, rb, f);
    return [mix(a.x, b.x, f) + (k * ex - q * ey) * out, mix(a.y, b.y, f) + (k * ey + q * ex) * out];
  };
  const share = (i: number, x: number, y: number) => {
    const list = [...pins(), pin(options.home.id)];
    const [a, b] = [list[i], list[i + 1]];
    const d2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    return d2 ? clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / d2, 0.08, 0.92) : 0.5;
  };
  /** Takes the band at a place between two pegs. It starts exactly where the band is. */
  const grab = (i: number, tx: number, ty: number, more: Partial<Hand>) => {
    const f = share(i, tx, ty);
    const [x, y] = chord(i, f);
    swing.set(HAND, { ...(swing.get(pins()[i].id) ?? { x: 0, v: 0 }) });
    side.delete(HAND);
    hand = { at: i, x, y, vx: 0, vy: 0, tx, ty, r: 0, w: 0, f, mode: "hand", age: 0, ...more };
  };
  /** Takes the band off a peg. */
  const lift = (peg: string, more: Partial<Hand>) => {
    const i = route.indexOf(peg);
    const { x, y, r } = pin(peg);
    const before = route;
    rename(peg, HAND);
    route = route.filter((id) => id !== peg);
    const f = share(i, x, y);
    hand = { at: i, x, y, vx: 0, vy: 0, tx: x, ty: y, r, w: 1, f, mode: "hand", age: 0, before };
    Object.assign(hand, more);
  };
  const out = (peg: string) => {
    const free = options.end - back(route);
    excess();
    save(route, `${nameOf(peg)} is out. Now ${span(free)} ${free < -0.5 ? "too late" : "free"}.`);
  };
  const tap = (peg: string) => {
    if (snapped < 1.2) return;
    settle();
    if (snapped < 1) return;
    if (route.includes(peg)) {
      lift(peg, { mode: "free" });
      out(peg);
    } else {
      // where it costs the least
      let [best, cost] = [0, Infinity];
      for (let i = 0; i <= route.length; i++) {
        const t = back(into(i, peg));
        if (t < cost) [best, cost] = [i, t];
      }
      const { x, y } = pin(peg);
      grab(best, x, y, { mode: "hook", peg });
    }
    wake();
  };

  /** The band around the pins: straight from peg to peg, and round where it lies on one. */
  const band = (list: Pin[], slack: number, hum: number, dt: number): Dot[] => {
    const n = list.length;
    if (n < 2) {
      const [p] = list;
      return Array.from({ length: 49 }, (_, i) => [
        p.x + Math.cos((i / 48) * TAU) * p.r,
        p.y + Math.sin((i / 48) * TAU) * p.r,
      ]);
    }
    const sides = list.map((p, i) => {
      const [a, b] = [list[(i + n - 1) % n], list[(i + 1) % n]];
      const turn = (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x);
      const want = turn >= -1e-6 ? -1 : 1;
      const was = side.get(p.id) ?? want;
      const done = still() || Math.abs(want - was) < 0.003;
      const is = done ? want : mix(want, was, Math.exp(-dt * 13));
      side.set(p.id, is);
      return is;
    });
    const legs = list.map((a, i) => {
      const j = (i + 1) % n;
      const b = list[j];
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1e-3;
      const [ex, ey] = [(b.x - a.x) / d, (b.y - a.y) / d];
      const [ra, rb] = [a.r * sides[i], b.r * sides[j]];
      const k = clamp((ra - rb) / d, -0.98, 0.98);
      const q = Math.sqrt(1 - k * k);
      const [nx, ny] = [k * ex - q * ey, k * ey + q * ex];
      const [from, to] = [
        [a.x + nx * ra, a.y + ny * ra],
        [b.x + nx * rb, b.y + ny * rb],
      ];
      return { nx, ny, d, id: a.id, from, to };
    });
    /** How far a part hangs out and swings, at t along it. */
    const hang = (d: number, id: string, t: number) => {
      const s = Math.sin(Math.PI * t);
      return (
        -(s * s * 0.45 + s * 0.55) * slack * clamp(d / 170, 0, 1.3) +
        s * (swing.get(id)?.x ?? 0) * clamp(d / 200) +
        Math.sin(TAU * t) * hum
      );
    };
    const held = hand ? list.findIndex((p) => p.id === HAND) : -1;
    const dots: Dot[] = [];
    legs.forEach((leg, i) => {
      const first = held > 0 && i === held - 1;
      const second = held > 0 && i === held;
      const many = 28;
      for (let q = 0; q <= many; q++) {
        const t = q / many;
        let o = hang(leg.d, leg.id, t);
        if (first || second) {
          // a band that was just taken still hangs as one piece, and becomes two little by little
          const [d1, d2] = [legs[held - 1].d, legs[held].d];
          const part = d1 / (d1 + d2);
          const along = first ? t * part : part + t * (1 - part);
          o = mix(hang(d1 + d2, legs[held - 1].id, along), o, hand!.w);
        }
        dots.push([
          mix(leg.from[0], leg.to[0], t) + leg.nx * o,
          mix(leg.from[1], leg.to[1], t) + leg.ny * o,
        ]);
      }
      // around the next peg
      const j = (i + 1) % n;
      const [p, next] = [list[j], legs[j]];
      const [r, g] = [p.r * Math.abs(sides[j]), Math.sign(sides[j]) || 1];
      if (r < 0.5) return;
      const from = Math.atan2(leg.ny * g, leg.nx * g);
      let by = (Math.atan2(next.ny * g, next.nx * g) - from) * -g;
      by = ((by % TAU) + TAU) % TAU;
      if (by > 5.6) by = 0;
      const steps = Math.ceil(by * 9);
      for (let q = 1; q < steps; q++) {
        const a = from - g * by * (q / steps);
        dots.push([p.x + Math.cos(a) * r, p.y + Math.sin(a) * r]);
      }
    });
    dots.push(dots[0]);
    return dots;
  };

  /* the picture */

  /** A line without corners through the middle of all its parts. */
  const flow = (p: Dot[], shut: boolean) => {
    const half = (a: Dot, b: Dot): Dot => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const end = p[p.length - 1];
    pen.beginPath();
    pen.moveTo(...(shut ? half(p[0], p[1]) : p[0]));
    for (let i = 1; i < p.length - 1; i++) pen.quadraticCurveTo(...p[i], ...half(p[i], p[i + 1]));
    if (shut) pen.quadraticCurveTo(...end, ...half(p[0], p[1]));
    else pen.lineTo(...end);
  };
  const rubber = (p: Dot[], width: number, stress: number, shut: boolean) => {
    const color = (dark: number) =>
      `rgb(${RED.map((n, i) => Math.round(mix(n, HOT[i], stress) * dark)).join(" ")})`;
    pen.lineCap = pen.lineJoin = "round";
    const pass = (dx: number, dy: number, w: number, look: string) => {
      pen.save();
      pen.translate(dx, dy);
      flow(p, shut);
      pen.lineWidth = w;
      pen.strokeStyle = look;
      pen.stroke();
      pen.restore();
    };
    pass(5, 8, width, "rgb(150 24 70 / 0.22)");
    pass(0, 0, width, color(0.66));
    pass(-width * 0.05, -width * 0.1, width * 0.78, color(1));
    pass(-width * 0.13, -width * 0.2, width * 0.17, `rgb(255 255 255 / ${0.55 - stress * 0.1})`);
    // rubber that is pulled too far gets little tears, and they open slowly
    const hurt = clamp((stress - 0.84) / 0.16);
    if (hurt <= 0.01 || !shut) return;
    pen.strokeStyle = BOARD;
    pen.lineWidth = 1.8 * clamp(hurt * 2);
    for (let i = 9; i < p.length - 2; i += 16) {
      const [a, b] = [p[i], p[i + 1]];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const g = (i / 16) % 2 < 1 ? 1 : -1;
      const [nx, ny] = [(-(b[1] - a[1]) / d) * g, ((b[0] - a[0]) / d) * g];
      const deep = width * (0.55 - 0.55 * hurt);
      pen.beginPath();
      pen.moveTo(a[0] + nx * width * 0.6, a[1] + ny * width * 0.6);
      pen.lineTo(a[0] + nx * deep, a[1] + ny * deep);
      pen.stroke();
    }
  };
  const disc = (x: number, y: number, r: number, look: string, on = pen) => {
    on.beginPath();
    on.arc(x, y, Math.max(0, r), 0, TAU);
    on.fillStyle = look;
    on.fill();
  };

  let face = "";
  const measure = () => {
    const [w, h] = [root.clientWidth, root.clientHeight];
    if (!w || !h) return;
    const wide = w > 700 && w / h > 1.5;
    if (wide) root.dataset.wide = "";
    else delete root.dataset.wide;
    const u = wide ? clamp(h / 480, 0.8, 1.25) : clamp(Math.min(w, h) / W, 0.64, 1.25);
    root.style.setProperty("--u", u.toFixed(3));
    at.k = Math.min(board.clientWidth / W, board.clientHeight / H) || 0.1;
    [at.left, at.top] = [(board.clientWidth - W * at.k) / 2, (board.clientHeight - H * at.k) / 2];
    [at.x, at.y] = [board.offsetLeft + at.left, board.offsetTop + at.top];
    root.style.setProperty("--k", at.k.toFixed(4));
    const { home, stops } = options;
    for (const stop of [home, ...stops]) {
      const { box, text } = tags.get(stop.id)!;
      const x = at.left + stop.x * at.k;
      box.style.left = `${x}px`;
      box.style.top = `${at.top + stop.y * at.k}px`;
      // below its peg, and never over the edge
      const r = stop === home ? HOME_R : size((stop as Stop).stay);
      text.style.top = `${(r + (stop.y > H * 0.6 ? 20 : 11)) * at.k}px`;
      const half = text.offsetWidth / 2 + 6;
      const most = Math.max(half, board.clientWidth - half);
      text.style.left = `${clamp(x, half, most) - x}px`;
    }

    const dense = Math.min(devicePixelRatio || 1, 2);
    sheet.width = holes.width = Math.round(w * dense);
    sheet.height = holes.height = Math.round(h * dense);
    const b = holes.getContext("2d")!;
    b.setTransform(at.k * dense, 0, 0, at.k * dense, at.x * dense, at.y * dense);
    const [mx, my] = [at.left / at.k, at.top / at.k];
    for (let x = 20 - 40 * Math.floor((mx + 14) / 40); x < W + mx - 5; x += 40)
      for (let y = 10 - 40 * Math.floor((my + 4) / 40); y < H + my - 5; y += 40) {
        disc(x, y, 4.4, HOLE, b);
        disc(x + 0.8, y + 1.2, 3.3, "#F8B5CA", b);
      }
  };

  /** Moves the taken place of the band. Returns true while there is one. */
  const pull = (h: Hand, spare: number, dt: number, calm: boolean) => {
    const soft = (speed: number) => (calm ? 1 : 1 - Math.exp(-dt * speed));
    h.age += dt;
    // where it wants to be, how strong it is pulled there, and how much it swings
    let [gx, gy, k, damp, gr, gw] = [h.tx, h.ty, 1500, 70, 4, 1];
    const p = h.peg ? pin(h.peg) : null;
    if (p) [gx, gy, gr] = [p.x, p.y, p.r];
    if (h.mode === "hand" && p) [k, damp] = [430, 34];
    if (h.mode === "hook") [k, damp] = [230, 24];
    if (h.mode === "free") {
      [gx, gy] = chord(h.at, h.f);
      [k, damp, gr, gw] = [330, 13, route.length ? 0 : HOME_R + 4, 0];
    }
    // the pull builds up, so that nothing starts with a jerk
    const begin = ease(clamp(h.age / 0.17));
    if (h.mode === "free" || p) k *= mix(0.06, 1, begin);
    const steps = Math.ceil(dt * 240);
    const s = dt / steps;
    for (let q = 0; q < steps; q++) {
      h.vx += ((gx - h.x) * k - h.vx * damp) * s;
      h.vy += ((gy - h.y) * k - h.vy * damp) * s;
      h.x += h.vx * s;
      h.y += h.vy * s;
    }
    if (calm) Object.assign(h, { x: gx, y: gy, vx: 0, vy: 0 });
    h.r += (gr - h.r) * soft(h.mode === "free" ? 12 * begin : 15);
    h.w += (gw - h.w) * soft(h.mode === "free" ? 8 * begin : 13);
    const off = Math.hypot(gx - h.x, gy - h.y);
    const fast = Math.hypot(h.vx, h.vy);
    if (h.mode === "hook") {
      if (calm || (off < 0.9 && fast < 40 && Math.abs(gr - h.r) < 0.5)) take();
    } else if (h.mode === "free") {
      if (!calm && (off >= 0.35 || fast >= 9 || h.w >= 0.012)) return;
      hand = null;
      swing.delete(HAND);
      side.delete(HAND);
    } else if (spare < -75) {
      down = null;
      snap(h.peg);
    }
  };
  /** Each part of the band pulls at its neighbours, so a shake runs all the way around. Says if it still swings. */
  const sway = (ring: Pin[], stress: number, dt: number, calm: boolean) => {
    const parts = ring.map((p) => {
      if (!swing.has(p.id)) swing.set(p.id, { x: 0, v: 0 });
      return swing.get(p.id)!;
    });
    if (calm) {
      for (const p of parts) p.x = p.v = 0;
      return false;
    }
    // it feels how the hand moves
    if (hand) {
      const { x, y, vx, vy, at: i, w } = hand;
      for (const [q, o, way] of [
        [i, ring[i], -1],
        [i + 1, ring[(i + 2) % ring.length], 1],
      ] as const) {
        const d = Math.hypot(o.x - x, o.y - y) || 1;
        const across = (vx * -(o.y - y) + vy * (o.x - x)) / d;
        parts[q].v += across * way * dt * 2.6 * w;
      }
    }
    const steps = Math.ceil(dt * 240);
    const s = dt / steps;
    const spring = 30 ** 2 * mix(0.7, 1.9, stress);
    for (let q = 0; q < steps; q++) {
      const xs = parts.map((p) => p.x);
      parts.forEach((p, i) => {
        const near = xs[(i + 1) % xs.length] + xs[(i + xs.length - 1) % xs.length] - 2 * xs[i];
        p.v += (-p.x * spring - near * 170 - p.v * 6.4) * s;
      });
      for (const p of parts) p.x += p.v * s;
    }
    return parts.some((p) => Math.abs(p.x) > 0.04 || Math.abs(p.v) > 1.5);
  };
  /** Draws the places of the pegs. The pegs themselves come after the band, with the functions it returns. */
  const drawPegs = (held: boolean, dt: number, calm: boolean) => {
    const { home, stops } = options;
    const used = new Set(route);
    if (hand?.peg) used.add(hand.peg);
    const steps = Math.ceil(dt * 240);
    let busy = false;
    const tops = [{ ...home, stay: 0 }, ...stops].map((stop) => {
      const isHome = stop.id === home.id;
      // pegs that wait lie flat, the others stand up
      const stands = isHome || (used.has(stop.id) && !(thrown === stop.id && held));
      const goal = stands ? 1 : 0;
      const l = rise.get(stop.id) ?? { x: goal, v: 0 };
      rise.set(stop.id, l);
      for (let q = 0; q < steps; q++) {
        l.v += ((goal - l.x) * 330 - l.v * 25) * (dt / steps);
        l.x += l.v * (dt / steps);
      }
      if (calm || (Math.abs(goal - l.x) < 0.002 && Math.abs(l.v) < 0.02)) [l.x, l.v] = [goal, 0];
      else busy = true;
      const r = isHome ? HOME_R : size(stop.stay);
      // the one that was too much jumps off its place and lands again
      const f = thrown === stop.id && !calm ? clamp(snapped / 0.95) : 1;
      const hop = 4 * f * (1 - f) * 48;
      const [x, y] = [stop.x + hop * 0.22, stop.y - hop];
      if (l.x < 0.99 || hop) {
        disc(stop.x, stop.y, r, "#E9809F");
        disc(stop.x + 1.4, stop.y + 2, r - 2.2, "#F4A6BD");
      }
      const up = f < 1 ? Math.max(l.x, clamp((1 - f) * 5)) : l.x;
      if (up > 0.01) {
        const shadow = `rgb(150 24 70 / ${0.24 * clamp(up)})`;
        disc(x + 5 * up + hop * 0.2, stop.y + 8 * up + hop * 0.3, r, shadow);
      }
      return () => {
        const wide = r * (0.9 + 0.1 * up + hop * 0.005);
        if (up > 0.01) {
          pen.globalAlpha = clamp(up * 1.5);
          disc(x, y + 2.4 * up, wide, isHome ? "#0F0409" : "#D9B7A8");
          disc(x, y - 0.6 * up, wide, isHome ? INK : PAPER);
          pen.globalAlpha = 1;
        }
        if (isHome) {
          const house = [-10.5, 0, 0, -10.5, 10.5, 0, 7, 0, 7, 8.5, -7, 8.5, -7, 0];
          pen.fillStyle = PAPER;
          pen.beginPath();
          for (let i = 0; i < house.length; i += 2) pen.lineTo(x + house[i], y + house[i + 1]);
          pen.fill();
          return;
        }
        pen.fillStyle = INK;
        pen.globalAlpha = clamp(mix(0.86, 1, up));
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        // on a small board the numbers stay readable
        const tall = Math.max(12 + r * 0.24, Math.min(10 / at.k, r * 1.1));
        pen.font = `700 ${tall.toFixed(1)}px ${face}`;
        pen.fillText(String(stop.stay), x, y + 0.6);
        pen.globalAlpha = 1;
      };
    });
    return { tops, busy };
  };
  /** The moment it snaps, it is a loose piece of rubber, and both ends whip away from the tear. */
  const loosen = () => {
    const p = line;
    const far = (q: Dot) => Math.hypot(q[0] - spark.x, q[1] - spark.y);
    const cut = p.reduce((best, q, i) => (far(q) < far(p[best]) ? i : best), 0);
    const loop = [...p.slice(cut), ...p.slice(1, cut)];
    const step = (i: number) =>
      Math.hypot(loop[i][0] - loop[i - 1][0], loop[i][1] - loop[i - 1][1]) || 1e-6;
    const all = loop.reduce((sum, _, i) => (i ? sum + step(i) : 0), 0);
    link = all / (BEADS - 1);
    const beads: Bead[] = [];
    let [sum, next] = [0, 0];
    for (let i = 1; i < loop.length; i++) {
      const d = step(i);
      for (; next <= sum + d && beads.length < BEADS; next += link) {
        const t = (next - sum) / d;
        const [x, y] = [mix(loop[i - 1][0], loop[i][0], t), mix(loop[i - 1][1], loop[i][1], t)];
        beads.push({ x, y, px: x, py: y });
      }
      sum += d;
    }
    const end = beads.length - 1;
    beads.forEach((b, i) => {
      const force = Math.exp(-Math.min(i, end - i) / 12) * 4.6;
      const o = beads[i < beads.length / 2 ? Math.min(i + 10, end) : Math.max(i - 10, 0)];
      const d = Math.hypot(o.x - b.x, o.y - b.y) || 1;
      b.px = b.x - ((o.x - b.x) / d) * force;
      b.py = b.y - ((o.y - b.y) / d) * force + 0.9;
    });
    return beads;
  };
  /** The torn band shrinks, curls and falls. */
  const fall = (p: Bead[], dt: number) => {
    const draw = (a: Bead, b: Bead, rest: number, tight: (d: number) => number) => {
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const by = ((d - rest) / d) * tight(d);
      const [mx, my] = [(b.x - a.x) * by, (b.y - a.y) * by];
      [a.x, a.y, b.x, b.y] = [a.x + mx, a.y + my, b.x - mx, b.y - my];
    };
    // slow for a blink, so that one sees it go
    owed += dt * mix(0.28, 1, ease(clamp(snapped / 0.3)));
    for (; owed > 1 / 120; owed -= 1 / 120) {
      fallen += 1 / 120;
      const want = link * mix(1, 0.46, ease(clamp(fallen / 0.42)));
      for (const b of p) {
        const [vx, vy] = [(b.x - b.px) * 0.975, (b.y - b.py) * 0.982];
        [b.px, b.py] = [b.x, b.y];
        b.x += vx;
        b.y += vy + 1450 / 120 ** 2;
      }
      for (let q = 0; q < 10; q++) {
        for (let i = 1; i < p.length; i++)
          draw(p[i - 1], p[i], want, (d) => (d > want ? 0.45 : 0.12));
        // rubber does not fold, it bends
        for (let i = 4; i < p.length; i++)
          draw(p[i - 4], p[i], want * 3.5, (d) => (d > want * 3.5 ? 0 : 0.12));
      }
    }
    const t = ease(clamp(snapped / 0.45));
    const dots = p.map((b): Dot => [b.x, b.y]);
    rubber(dots, mix(5, 13, t), 1 - t, false);
    const o = clamp(snapped / 0.36);
    if (o === 1) return;
    const far = 1 - (1 - o) ** 3;
    pen.strokeStyle = INK;
    pen.lineWidth = 5 * (1 - o);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.3;
      const [from, to] = [mix(16, 52, far), mix(22, 62, far)];
      pen.beginPath();
      pen.moveTo(spark.x + Math.cos(a) * from, spark.y + Math.sin(a) * from);
      pen.lineTo(spark.x + Math.cos(a) * to, spark.y + Math.sin(a) * to);
      pen.stroke();
    }
  };

  function tick(time: number) {
    frame = 0;
    const dt = last ? clamp((time - last) / 1000, 0.001, 0.05) : 1 / 60;
    last = time;
    const { end, home } = options;
    const calm = still();
    if (options.paused) {
      if (hand?.before && hand.mode === "hand") route = hand.before;
      [hand, down, rope, thrown, tear, snapped] = [null, null, null, null, false, 9];
    }
    if (calm) open = 1;
    beat += dt;
    snapped += dt;
    shake = calm ? 0 : shake * Math.exp(-dt * 8);
    let busy = snapped < 1.9 || shake > 0.01;

    // the plan, and the band that follows it without a jump
    const next = now();
    const held = snapped < 0.95;
    const spare = end - (held ? back(route) : next.home);
    if (shown === null || calm) [shown, drift] = [spare, 0];
    for (let q = 0; q < 8; q++) {
      // starts softly and arrives softly
      const [k, damp] = held ? [900, 60] : [230, 30];
      drift += ((spare - shown) * k - drift * damp) * (dt / 8);
      shown += drift * (dt / 8);
    }
    if (Math.abs(spare - shown) > 0.05 || Math.abs(drift) > 0.5) busy = true;
    else [shown, drift] = [spare, 0];
    const stress = clamp(1 - shown / 210);
    const slack = clamp(shown / 240) * 30;
    const width = mix(17, 6.5, stress ** 1.3) - clamp(-shown / 60) * 3;

    if (hand && snapped > 1) {
      busy = true;
      pull(hand, spare, dt, calm);
    }
    const ring = pins();
    if (hand) ring.splice(hand.at + 1, 0, { x: hand.x, y: hand.y, r: hand.r, id: HAND });
    if (sway(ring, stress, dt, calm)) busy = true;
    if ([...side.values()].some((one) => Math.abs(one) !== 1)) busy = true;

    const dense = sheet.width / root.clientWidth;
    const k = at.k * dense;
    const jolt = shake * 4.5 * k;
    const [jx, jy] = [Math.sin(beat * 52) * jolt, Math.cos(beat * 61) * jolt];
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, sheet.width, sheet.height);
    pen.drawImage(holes, jx, jy);
    pen.setTransform(k, 0, 0, k, at.x * dense + jx, at.y * dense + jy);

    const pegs = drawPegs(held, dt, calm);
    if (pegs.busy) busy = true;
    if (tear) {
      rope = calm || !line.length ? null : loosen();
      [tear, owed, fallen, hand, down, open] = [false, 0, 0, null, null, calm ? 1 : 0];
      swing.clear();
      side.clear();
      busy = true;
    } else if (!held || calm) {
      if (open < 1) {
        open = Math.min(1, open + dt / 0.95);
        if (open === 1) ring.forEach(({ id }, i) => (swing.get(id)!.v += i % 2 ? 60 : -60));
        busy = true;
      }
      const t = open - 1;
      const e = 1 + 1.9 * t ** 3 + 0.9 * t ** 2; // over its goal by a little, and back
      const spread = (p: Pin): Pin => ({
        id: p.id,
        x: mix(home.x, p.x, e),
        y: mix(home.y, p.y, e),
        r: mix(HOME_R + 4, p.r, clamp(e)),
      });
      // a full day hums
      const hum =
        Math.sin(beat * 58) * 0.75 * clamp((16 - shown) / 16) +
        Math.sin(beat * 71) * 0.9 * clamp(-shown / 50);
      if (shown < 16 && !calm) busy = true;
      const loose = slack * clamp(open * 1.4 - 0.4);
      line = band(open === 1 ? ring : ring.map(spread), loose, calm ? 0 : hum, dt);
      rubber(line, width, stress, true);
    }
    for (const top of pegs.tops) top();
    if (rope) {
      fall(rope, dt);
      if (snapped > 1.8) rope = null;
    }

    // the words count along with the band
    tell(big, clock(end - shown));
    const late = shown < -0.5;
    tell(left, `${span(shown)} ${late ? "too late" : "free"}`);
    left.toggleAttribute("data-late", late);
    const { times } = held ? plan(pins()) : next;
    for (const [id, { time: node }] of tags) {
      const goal = times.get(id);
      node.toggleAttribute("data-on", goal !== undefined);
      if (goal === undefined) {
        when.delete(id);
        if (thrown === id) tell(node, "");
        continue;
      }
      const was = when.get(id) ?? goal;
      const is = calm || Math.abs(goal - was) < 0.05 ? goal : mix(goal, was, Math.exp(-dt * 9));
      if (is !== goal) busy = true;
      when.set(id, is);
      tell(node, clock(is));
    }
    if (busy && seen && !options.paused) frame = requestAnimationFrame(tick);
    else last = 0;
  }

  /* the pointer */

  const where = (e: MouseEvent) => {
    const o = root.getBoundingClientRect();
    const zoom = o.width / root.offsetWidth || 1;
    return {
      x: ((e.clientX - o.left) / zoom - root.clientLeft - at.x) / at.k,
      y: ((e.clientY - o.top) / zoom - root.clientTop - at.y) / at.k,
    };
  };
  /** The peg under a point. On a small board there is more room around it. */
  const under = (x: number, y: number, room: number) =>
    options.stops
      .map((stop) => ({ id: stop.id, off: Math.hypot(stop.x - x, stop.y - y) - size(stop.stay) }))
      .filter(({ off }) => off < room)
      .sort((a, b) => a.off - b.off)[0]?.id;
  /** Between which two pegs the band is near this point, or -1. */
  const near = (x: number, y: number) => {
    const list = [...pins(), pin(options.home.id)];
    let [best, least] = [-1, 30];
    for (let i = 0; i < list.length - 1; i++) {
      const [a, b] = [list[i], list[i + 1]];
      const d2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
      const t = clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / d2);
      const d = Math.hypot(x - mix(a.x, b.x, t), y - mix(a.y, b.y, t));
      if (d < least) [best, least] = [i, d];
    }
    return best;
  };
  const room = () => Math.max(8, 20 / at.k - 20);
  const point = (e: PointerEvent) => {
    const { x, y } = where(e);
    const over = under(x, y, room()) ? "pointer" : near(x, y) < 0 ? "" : "grab";
    board.style.cursor = down ? "grabbing" : over;
  };
  root.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button || down || options.paused || snapped < 1.2 || open < 1) return;
      if (e.isTrusted && !board.contains(e.target as Node)) return;
      const { x, y } = where(e);
      const peg = under(x, y, room());
      settle();
      if (snapped < 1) return;
      if (!peg) {
        const i = near(x, y);
        if (i < 0) return;
        grab(i, x, y, {});
      }
      if (e.isTrusted) board.setPointerCapture(e.pointerId);
      down = { id: e.pointerId, x, y, peg, moved: false };
      point(e);
      wake();
    },
    listen,
  );
  root.addEventListener(
    "pointermove",
    (e) => {
      if (!down) return point(e);
      if (e.pointerId !== down.id) return;
      const { x, y } = where(e);
      if (!down.moved) {
        if (Math.hypot(x - down.x, y - down.y) < 6) return;
        if (down.peg) {
          if (!route.includes(down.peg)) return void (down = null);
          lift(down.peg, {}); // pulled off its peg
        }
        down.moved = true;
      }
      if (!hand) return;
      const over = under(x, y, hand.peg ? 24 : 10);
      const peg = over && !route.includes(over) ? over : undefined;
      if (peg !== hand.peg) hand.age = 0;
      Object.assign(hand, { tx: x, ty: y, peg });
      wake();
    },
    listen,
  );
  root.addEventListener(
    "pointerup",
    (e) => {
      if (!down || e.pointerId !== down.id) return;
      const { peg, moved } = down;
      down = null;
      point(e);
      if (peg && !moved) return tap(peg);
      if (!hand || hand.mode !== "hand") return;
      if (hand.peg) Object.assign(hand, { mode: "hook", quiet: hand.peg === peg });
      else {
        const f = share(hand.at, hand.x, hand.y);
        Object.assign(hand, { f, mode: "free", age: 0 });
        if (peg) out(peg);
      }
      wake();
    },
    listen,
  );
  root.addEventListener(
    "pointercancel",
    (e) => {
      if (!down || e.pointerId !== down.id) return;
      const { peg, moved } = down;
      down = null;
      if (hand?.mode === "hand") {
        Object.assign(hand, { mode: "free", peg: undefined, age: 0 });
        if (peg && moved) out(peg);
      }
      wake();
    },
    listen,
  );
  // a finger on the band pulls it, and everywhere else it scrolls the page
  board.addEventListener(
    "touchmove",
    (e) => {
      if (down && e.cancelable && (!down.peg || down.moved || route.includes(down.peg)))
        e.preventDefault();
    },
    { ...listen, passive: false },
  );
  reduced.addEventListener("change", wake, listen);
  root.addEventListener(
    "refresh",
    () => {
      const next = options.route ?? [];
      const changed = !same(next, given) && !same(known(next), route);
      given = next;
      if (changed || !same(known(route), route) || (hand?.peg && !nameOf(hand.peg))) {
        [hand, down] = [null, null];
        route = known(changed ? next : route);
        excess();
      }
      build();
      press();
      measure();
      wake();
    },
    listen,
  );

  build();
  let alive = true;
  const sizes = new ResizeObserver(() => {
    measure();
    // no empty picture until the next frame
    if (ready && seen) {
      cancelAnimationFrame(frame);
      tick(performance.now());
    }
  });
  const eyes = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    wake();
  });
  eyes.observe(root);
  // one font of the list can be missing, and the others still have to load
  face = getComputedStyle(root).fontFamily;
  const fonts = face.split(",").map((one) => document.fonts.load(`700 16px ${one}`));
  Promise.allSettled(fonts).then(() => {
    if (!alive) return;
    ready = true;
    measure();
    sizes.observe(root);
    sizes.observe(board);
    wake();
  });

  return () => {
    alive = false;
    signal.abort();
    cancelAnimationFrame(frame);
    sizes.disconnect();
    eyes.disconnect();
    for (const node of [style, sheet, head, board, status]) node.remove();
    for (const name of ["--u", "--k"]) root.style.removeProperty(name);
    delete root.dataset.tight;
    delete root.dataset.wide;
  };
}

/* React */

export interface TightScheduleProps extends TightScheduleOptions {
  className?: string;
  style?: CSSProperties;
}

export function TightSchedule({ className, style, ...options }: TightScheduleProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<TightScheduleOptions>(options);
  const { start, end, home, stops, route, pace, label, onChange, paused } = options;

  useEffect(() => mountTightSchedule(root.current!, live.current), []);
  useEffect(() => {
    Object.assign(live.current, { onChange });
  }, [onChange]);
  useEffect(() => {
    Object.assign(live.current, { start, end, home, stops, route, pace, label, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  }, [start, end, home, stops, route, pace, label, paused]);

  return (
    <div
      ref={root}
      data-slot="tight-schedule"
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: "100%",
        overflow: "hidden",
        background: BOARD,
        color: INK,
        ...style,
      }}
    />
  );
}
