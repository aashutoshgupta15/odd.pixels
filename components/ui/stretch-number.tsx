"use client";

// Stretch number from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useId, useRef } from "react";

interface StretchNumberOptions {
  /** The lowest and the highest number, and the size of a step. Whole numbers from 0 on. */
  min?: number;
  max?: number;
  step?: number;
  /** Sets the number from outside. Without it, the slider keeps its own. */
  value?: number;
  /** The number it starts with. */
  defaultValue?: number;
  /** Runs with the new number each time it changes. */
  onValueChange?: (value: number) => void;
  /** The colour it glows in when it's pulled past the end. */
  glow?: string;
  /** Holds everything still. */
  paused?: boolean;
}

/** The number: its height, the weight of a bar and of a stem, and the gap between two digits. */
const [TALL, BAR, STEM, GAP] = [168, 30, 45, 10];
/** The room above and below it, and how many points there are on the line of a digit. */
const [ROOM, POINTS] = [40, 220];
const HIGH = TALL + 42;
const GLOW = "#FF4A1C";
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
type Point = [x: number, y: number, rx?: number, ry?: number];

/**
 * The digits are drawn like a wide grotesk: heavy stems, lighter bars, full curves and flat ends.
 * Each is still one line, and only its straight parts get longer when it is stretched.
 * `o` and `p` are half a bar and half a stem: a flat end has to reach as far as a curve does.
 */
const digit = (n: number, w: number, h: number, o: number, p: number): Point[] => {
  const m = h * 0.47;
  const r = Math.min(w / 2, h * 0.46);
  // A narrow digit gets straight sides, a wide one gets round ones.
  const side = Math.min(h / 2, w * 0.85);
  const [up, down] = [m / 2, (h - m) / 2];
  // The upper half is a little narrower, otherwise the digit looks as if it falls over.
  const e = Math.min(w * 0.03, 6);
  switch (n) {
    case 0:
      return [
        [w / 2, 0],
        [w, 0, r, side],
        [w, h, r, side],
        [0, h, r, side],
        [0, 0, r, side],
        [w / 2, 0],
      ];
    case 1:
      return [
        [-p, h * 0.23],
        [w, h * 0.23, Math.min(w * 0.7, h * 0.3), h * 0.2],
        [w, -o],
        [w, h + o],
      ];
    case 2:
      return [
        [0, h * 0.29],
        [0, 0, r, h * 0.25],
        [w, 0, r, up],
        [w, m, r, up],
        [0, m, r, down * 1.1],
        [0, h],
        [w + p, h],
      ];
    case 3:
      return [
        [e, h * 0.27],
        [e, 0, r, h * 0.23],
        [w - e, 0, r, up],
        [w - e, m, r, up],
        [w * 0.34, m],
        [w, m, r, down],
        [w, h, r, down],
        [0, h, r, h * 0.24],
        [0, h * 0.72],
      ];
    case 4: {
      const [q, s] = [h * 0.73, w * 0.76];
      return [
        [w + p, q],
        [0, q],
        [0, q - h * 0.1],
        [s - Math.min(w * 0.2, h * 0.16), 0],
        [s, 0],
        [s, h + o],
      ];
    }
    case 5:
      return [
        [w + p - e, 0],
        [e, 0],
        [e, h * 0.43],
        [w, h * 0.43, r, h * 0.285],
        [w, h, r, h * 0.285],
        [0, h, r, h * 0.23],
        [0, h * 0.73],
      ];
    case 6:
      return [
        [w - e, h * 0.27],
        [w - e, 0, r, h * 0.23],
        [0, 0, r, side],
        [0, h, r, side],
        [w, h, r, h * 0.29],
        [w, h * 0.42, r, h * 0.29],
        [p * 0.08, h * 0.42, r, h * 0.17],
        [p * 0.08, h * 0.62],
      ];
    case 7:
      return [
        [-p, 0],
        [w, 0],
        [w, h * 0.13],
        [w * 0.36, h * 0.66, h * 0.3, h * 0.26],
        [w * 0.36, h + o],
      ];
    case 8:
      return [
        [w / 2, m],
        [e, m, r, up],
        [e, 0, r, up],
        [w - e, 0, r, up],
        [w - e, m, r, up],
        [w / 2, m],
        [0, m, r, down],
        [0, h, r, down],
        [w, h, r, down],
        [w, m, r, down],
        [w / 2, m],
      ];
    default:
      return digit(6, w, h, o, p).map(([x, y, a, b]): Point => [w - x, h - y, a, b]);
  }
};

/** Which point sits on which corner, for each digit. */
const corners: Record<number, number[]> = {};
/** Rounds the corners, and puts the same number of points on every digit. So each can turn into each. */
const line = (n: number, w: number, h: number, o: number, p: number) => {
  const raw = digit(n, w, h, o, p);
  const path: [number, number][] = [];
  const sharp: number[] = [];
  raw.forEach(([x, y, rx, ry], i) => {
    const [a, b] = [raw[i - 1], raw[i + 1]];
    if (!rx || !ry || !a || !b) {
      if (a && b) sharp.push(path.length);
      path.push([x, y]);
      return;
    }
    /** Where the curve begins, on the way to the point `to`. */
    const cut = (to: Point) => {
      const [dx, dy] = [to[0] - x, to[1] - y];
      const long = Math.hypot(dx, dy) || 1;
      const r = Math.min((Math.abs(dx) * rx + Math.abs(dy) * ry) / long, long * (to[2] ? 0.5 : 1));
      return [x + (dx / long) * r, y + (dy / long) * r];
    };
    const [[ax, ay], [bx, by]] = [cut(a), cut(b)];
    // A little fuller than an ellipse.
    const k = 0.62;
    const [c1x, c1y, c2x, c2y] = [mix(ax, x, k), mix(ay, y, k), mix(bx, x, k), mix(by, y, k)];
    for (let j = 0; j <= 20; j++) {
      const [t, u] = [j / 20, 1 - j / 20];
      path.push([
        u ** 3 * ax + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t ** 3 * bx,
        u ** 3 * ay + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t ** 3 * by,
      ]);
    }
  });
  const far = [0];
  for (let i = 1; i < path.length; i++) {
    far.push(far[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  }
  // Every corner always has the same point on it. So it stays sharp while the digit gets wider.
  const marks = [0, ...sharp, path.length - 1];
  const all = far[path.length - 1];
  const fixed = (corners[n] ??= marks.map((k) => Math.round((far[k] / all) * (POINTS - 1))));
  const out = new Float32Array(POINTS * 2);
  for (let i = 0, k = 0, j = 0; i < POINTS; i++) {
    while (j < fixed.length - 2 && i >= fixed[j + 1]) j++;
    const part = (i - fixed[j]) / (fixed[j + 1] - fixed[j] || 1);
    const want = mix(far[marks[j]], far[marks[j + 1]], part);
    while (k < far.length - 2 && far[k + 1] < want) k++;
    const t = clamp((want - far[k]) / (far[k + 1] - far[k] || 1));
    out[i * 2] = mix(path[k][0], path[k + 1][0], t) / w;
    out[i * 2 + 1] = mix(path[k][1], path[k + 1][1], t) / h;
  }
  return out;
};

/**
 * A line can be drawn from either end, and 0 and 8 can start anywhere. This finds the way that is nearest to
 * the shape on the screen. So a digit bends into the next one and never turns inside out.
 */
type Way = { back: boolean; from: number };
const isLoop = (n: number) => n === 0 || n === 8;
const pointAt = (k: number, n: number, { back, from }: Way) => {
  if (isLoop(n)) return (from + (back ? -k : k) + (POINTS - 1) * 2) % (POINTS - 1);
  return back ? POINTS - 1 - k : k;
};
const nearest = (shape: Float32Array, goal: Float32Array, n: number): Way => {
  let [best, least]: [Way, number] = [{ back: false, from: 0 }, Infinity];
  for (const back of [false, true]) {
    for (let from = 0; from < (isLoop(n) ? POINTS - 1 : 1); from += 6) {
      let sum = 0;
      for (let k = 0; k < POINTS; k += 6) {
        const g = pointAt(k, n, { back, from });
        sum += (shape[k * 2] - goal[g * 2]) ** 2 + (shape[k * 2 + 1] - goal[g * 2 + 1]) ** 2;
      }
      if (sum < least) [best, least] = [{ back, from }, sum];
    }
  }
  return best;
};
const reach = (list: Float32Array, axis: 0 | 1) => {
  let [low, high] = [Infinity, -Infinity];
  for (let i = axis; i < list.length; i += 2) {
    [low, high] = [Math.min(low, list[i]), Math.max(high, list[i])];
  }
  return [low, high - low || 1];
};
/** `share` is how much of the width it takes, `x` is its right side. */
interface Slot {
  digit: number;
  drawn: number;
  way: Way;
  shape: Float32Array;
  share: number;
  x: number;
  v: number;
  leaving: boolean;
}

/** Any CSS colour as red, green and blue. */
const rgb = (color: string) => {
  const dot = document.createElement("canvas").getContext("2d")!;
  dot.fillStyle = color;
  dot.fillRect(0, 0, 1, 1);
  return [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3);
};

/** Turns the [role=slider] inside `root` into the number, and returns a function that cleans it up. */
export function mountStretchNumber(root: HTMLElement, options: StretchNumberOptions = {}) {
  const field = root.querySelector<HTMLElement>("[role=slider]")!;
  const node = document.createElement("canvas");
  node.ariaHidden = "true";
  node.style.cssText = `position:absolute;top:${-ROOM}px;max-width:none;pointer-events:none`;
  field.append(node);
  const c = node.getContext("2d")!;
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  /** From the right: ones, tens, hundreds. */
  let slots: Slot[] = [];
  let [W, side, small, frame, last, still] = [0, 0, 60, 0, 0, 0];
  let [seen, first, opened, over] = [true, true, false, false];
  let [edge, v, lean, vLean, body, vBody, hot, kick] = [0, 0, 0, 0, 1, 0, 0, 0];
  let [wave, vWave] = [0, 0];
  /** The hand that pulls, and a finger that hasn't moved yet and may only want to scroll. */
  let hand: { x: number; dx: number } | null = null;
  let finger: number | null = null;
  let [base, fire] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  let now = options.value ?? options.defaultValue ?? options.min ?? 0;

  const range = () => {
    const { min = 0, max = 100, step = 1 } = options;
    return { min, max: Math.max(max, min), step };
  };
  const weight = (n: number) =>
    n === 1 ? mix(0.62, 0.37, clamp(((edge - small) / (W - small || 1)) * 1.2)) : 1;

  const read = () => {
    const { min, max } = range();
    now = clamp(Math.round(options.value ?? now), min, max);
    for (const [name, n] of Object.entries({ min, max, now })) {
      field.setAttribute(`aria-value${name}`, String(n));
    }
    base = rgb(getComputedStyle(field).color);
    fire = rgb(options.glow ?? GLOW);
  };
  const set = (next: number) => {
    const { min, max, step } = range();
    const clean = clamp(Math.round((next - min) / step) * step + min, min, max);
    if (clean === now) return;
    if (options.value === undefined) now = clean;
    field.setAttribute("aria-valuenow", String(now));
    options.onValueChange?.(clean);
  };
  const slide = (x: number) => {
    const { min, max } = range();
    set(min + clamp((x - small) / (W - small || 1)) * (max - min));
  };

  const move = (dt: number) => {
    const calm = less.matches || first;
    const { min, max } = range();
    let to = mix(small, W, (now - min) / (max - min || 1));
    if (hand) {
      const want = hand.x - hand.dx;
      // Past the end it still gives way, but less and less.
      const give = (n: number, room: number) => room * (1 - Math.exp(-n / 210));
      if (want > W) to = W + give(want - W, side);
      else if (want < small) to = small - give(small - want, 16);
      else to = want;
    } else if (over && !less.matches) to += 6; // It comes a little towards you.
    const old = v;
    const [k, d] = hand ? [1100, 56] : [230, 14.5];
    v += ((to - edge) * k - v * d) * dt + kick;
    kick = 0;
    edge += v * dt;
    if (calm) [edge, v] = [less.matches ? clamp(to, small, W) : to, 0];
    // It leans back when you pull, and forward when you stop.
    const push = clamp((v - old) / dt / 26000, -0.5, 0.5);
    vLean += ((clamp(-v / 10000, -0.17, 0.17) - push * 0.2 - lean) * 260 - vLean * 21) * dt;
    lean = calm ? 0 : lean + vLean * dt;
    // Long is thin, short is fat.
    const long = edge > W ? edge / W : edge < small ? edge / small : 1;
    vBody += ((long > 1 ? 1 / long ** 1.8 : 1 / long ** 0.5) - body) * 420 * dt - vBody * 22 * dt;
    body = calm ? 1 : body + vBody * dt;
    const strain = clamp((edge - W - 12) / Math.max(side * 0.75, 36));
    hot += (strain - hot) * (1 - Math.exp(-dt * (strain > hot ? 16 : 9)));
    vWave += ((edge - wave) * 420 - vWave * 24) * dt;
    wave = calm ? edge : wave + vWave * dt;
    if (calm) [vLean, vBody, vWave] = [0, 0, 0];

    const text = [...String(now)].reverse().map(Number);
    text.forEach((n, i) => {
      // A new digit grows out of the left side.
      slots[i] ??= {
        digit: n,
        drawn: n,
        way: { back: false, from: 0 },
        shape: line(n, 60, TALL, 14, 18),
        share: 0,
        x: 0,
        v: 0,
        leaving: false,
      };
      slots[i].digit = n;
      slots[i].leaving = false;
    });
    slots.forEach((one, i) => {
      if (i >= text.length) one.leaving = true;
      const goal = one.leaving ? 0 : weight(one.digit);
      one.share = calm ? goal : one.share + (goal - one.share) * (1 - Math.exp(-dt * 13));
    });
    slots = slots.filter((one) => !one.leaving || one.share > 0.02);
    // Each digit pulls the next one, so a tug runs through the whole number.
    const all = slots.reduce((sum, one) => sum + one.share, 0) || 1;
    let left = 0;
    for (let i = slots.length - 1; i >= 0; i--) {
      const one = slots[i];
      left += one.share / all;
      const want = i ? left * edge : edge;
      if (calm || !i) [one.x, one.v] = [want, 0];
      else {
        one.v += ((want - one.x) * 300 - one.v * 19) * dt;
        // But never so much that a digit is crushed.
        const loose = (Math.min(one.share, slots[i - 1].share) / all) * edge * 0.34;
        one.x = clamp(one.x + one.v * dt, want - loose, want + loose);
      }
    }
    if (first && !opened && !less.matches && !options.paused) {
      // The first time, it opens like a yawn.
      for (const one of slots) one.x *= small / edge;
      [edge, wave] = [small, small];
    }
    [first, opened] = [false, true];
  };

  const paint = (dt: number) => {
    const tint = (t: number) =>
      `rgb(${base.map((n, i) => Math.round(mix(n, fire[i], clamp(t)))).join()})`;
    c.clearRect(-side, -ROOM, W + side * 2, TALL + ROOM * 2);
    // The glow comes in from the side that you pull.
    const glow = (from: number, to: number) => {
      if (hot < 0.004) return tint(0);
      const ink = c.createLinearGradient(from, 0, to, 0);
      for (let i = 0; i <= 4; i++) ink.addColorStop(i / 4, tint(hot * 2.6 - (1 - i / 4) * 1.5));
      return ink;
    };
    const high = TALL * mix(1, body, 0.3);
    const heavy = clamp(body, 0.45, 1.2);
    c.save();
    // It stands on the ground, whatever happens.
    c.translate(0, TALL);
    c.transform(1, 0, -lean, 1, 0, 0);
    c.translate(0, -high);
    c.lineJoin = "miter";
    c.miterLimit = 1.7;
    for (let i = slots.length - 1; i >= 0; i--) {
      const one = slots[i];
      const before = slots[i + 1];
      const start = before ? Math.max(before.x, 0) + GAP * clamp(before.share * 2) : 0;
      const wide = one.x - start;
      if (wide < 2) continue;
      const stem = Math.min(STEM * heavy, wide * (one.digit === 1 ? 0.5 : 0.37));
      const bar = Math.min(BAR * heavy, stem * 0.92);
      const [w, h] = [Math.max(wide - stem, 1), high - bar];
      const goal = line(one.digit, w, h, bar / 2, stem / 2);
      const { shape } = one;
      if (one.drawn !== one.digit) {
        [one.way, one.drawn] = [nearest(shape, goal, one.digit), one.digit];
      }
      const q = less.matches ? 1 : 1 - Math.exp(-dt * 25);
      for (let k = 0; k < POINTS; k++) {
        const g = pointAt(k, one.digit, one.way) * 2;
        shape[k * 2] += (goal[g] - shape[k * 2]) * q;
        shape[k * 2 + 1] += (goal[g + 1] - shape[k * 2 + 1]) * q;
      }
      // Halfway between two digits it would get smaller, so it always fills its place.
      const [[x0, xs], [y0, ys]] = [reach(shape, 0), reach(shape, 1)];
      const [[gx, gxs], [gy, gys]] = [reach(goal, 0), reach(goal, 1)];
      // The pen is wider than high. So stems get heavy and bars stay light.
      const pen = stem / bar;
      const from = start + stem / 2;
      c.save();
      c.translate(from, bar / 2);
      c.scale(pen, 1);
      c.lineWidth = bar;
      c.strokeStyle = glow(-from / pen, (Math.max(edge, 1) - from) / pen);
      c.beginPath();
      // 0 and 8 have no ends, so the last point goes over the first one.
      for (let k = 0; k < POINTS + (isLoop(one.digit) ? 1 : 0); k++) {
        const j = (k < POINTS ? k : 1) * 2;
        c.lineTo(
          ((gx + ((shape[j] - x0) / xs) * gxs) * w) / pen,
          (gy + ((shape[j + 1] - y0) / ys) * gys) * h,
        );
      }
      c.stroke();
      c.restore();
    }
    c.restore();
    // A small scale. It stands up where the number ends, and that runs along like a wave.
    const many = Math.max(1, Math.round(W / 16));
    for (let i = 0; i <= many; i++) {
      const x = (i / many) * (W - 2);
      const near = Math.exp(-(((x - Math.min(wave, W)) / 30) ** 2));
      const on = clamp((edge - x) / 10);
      c.globalAlpha = mix(0.16, 1, Math.max(on * 0.55, near * on, near * 0.4));
      c.fillStyle = tint(hot * 2.6 - (1 - i / many) * 1.5);
      c.beginPath();
      c.roundRect(x, TALL + 20, 2, 7 + 13 * near, 1);
      c.fill();
    }
    c.globalAlpha = 1;
  };

  const tick = (time: number) => {
    frame = 0;
    if (!seen || !W) return;
    const dt = Math.min(last ? (time - last) / 1000 : 0.016, 0.05) || 0.001;
    last = time;
    const parts = Math.ceil(dt / 0.003);
    for (let i = 0; i < parts; i++) move(dt / parts);
    paint(dt);
    const slot = slots.reduce(
      (sum, one) =>
        sum + Math.abs(one.v) + Math.abs(one.share - (one.leaving ? 0 : weight(one.digit))) * 90,
      0,
    );
    const speed = Math.abs(v) + Math.abs(vWave) + slot;
    const moving = hand || speed + (Math.abs(vLean) + Math.abs(vBody) + hot) * 60 > 0.5;
    still = moving ? 0 : still + dt;
    if (still > 0.5 || options.paused) last = 0;
    else frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    still = 0;
    if (!frame && !options.paused) frame = requestAnimationFrame(tick);
  };

  const measure = () => {
    W = field.clientWidth;
    if (!W) return;
    small = Math.min(Math.max(76, W * 0.16), W * 0.6);
    // It never makes the page wider.
    const spot = field.getBoundingClientRect();
    const beside = Math.min(spot.left, document.documentElement.clientWidth - spot.right);
    side = Math.floor(clamp(beside, 4, 190));
    const dpr = Math.min(devicePixelRatio || 1, 3);
    const [w, h] = [W + side * 2, TALL + ROOM * 2];
    [node.width, node.height] = [w * dpr, h * dpr];
    Object.assign(node.style, { width: `${w}px`, height: `${h}px`, left: `${-side}px` });
    c.setTransform(dpr, 0, 0, dpr, side * dpr, ROOM * dpr);
    [first, v] = [true, 0];
    move(0.016);
    paint(9);
    wake();
  };

  /** Where the pointer is on the slider, even when it's shown smaller. */
  const spot = (event: PointerEvent) => {
    const r = field.getBoundingClientRect();
    const x = ((event.clientX - r.left) * W) / (r.width || 1);
    const inside = x >= -8 && x <= W + 8 && event.clientY >= r.top && event.clientY <= r.bottom;
    return { x, inside };
  };
  const take = (x: number) => {
    // Wherever you take the number, it is its right side that you pull.
    const on = x < edge + 24;
    hand = { x, dx: on ? x - edge : 0 };
    if (!on) slide(x);
    wake();
  };
  const release = () => {
    hand = finger = null;
    wake();
  };
  const on = <K extends keyof HTMLElementEventMap>(
    type: K,
    run: (event: HTMLElementEventMap[K]) => void,
  ) => root.addEventListener(type, run, { signal: stop.signal });

  on("pointerdown", (event) => {
    const { x, inside } = spot(event);
    if (event.button || !inside) return;
    if (event.isTrusted) field.setPointerCapture(event.pointerId);
    if (event.pointerType === "touch") finger = x;
    else take(x);
  });
  on("pointermove", (event) => {
    const { x, inside } = spot(event);
    const near = inside && event.pointerType !== "touch";
    if (near !== over) {
      over = near;
      wake();
    }
    if (finger !== null && Math.abs(x - finger) > 3) {
      take(finger);
      finger = null;
    }
    if (!hand) return;
    hand.x = x;
    slide(x - hand.dx);
    wake();
  });
  on("pointerup", () => {
    // Only a tap: next to the number, it goes there.
    if (finger !== null && finger >= edge + 24) slide(finger);
    release();
  });
  on("pointercancel", release);
  on("lostpointercapture", release);
  on("pointerleave", () => {
    over = false;
    wake();
  });
  on("keydown", (event) => {
    if (event.target !== field || event.altKey || event.ctrlKey || event.metaKey) return;
    const { min, max, step } = range();
    const big = Math.max(step, Math.round((max - min) / 10));
    const goals: Record<string, number> = {
      ArrowRight: now + step,
      ArrowUp: now + step,
      ArrowLeft: now - step,
      ArrowDown: now - step,
      PageUp: now + big,
      PageDown: now - big,
      Home: min,
      End: max,
    };
    const to = goals[event.key];
    if (to === undefined) return;
    event.preventDefault();
    // At the end it gives way a little, and comes back.
    if (to > max && now === max) kick = 900;
    if (to < min && now === min) kick = -270;
    set(to);
    wake();
  });
  const ring = () => {
    const shown = field.matches(":focus-visible");
    field.style.outline = shown ? "2px solid currentColor" : "none";
  };
  on("focusin", ring);
  on("focusout", ring);
  root.addEventListener(
    "refresh",
    () => {
      read();
      if (options.paused) paint(0);
      wake();
    },
    { signal: stop.signal },
  );

  read();
  const size = new ResizeObserver(() => field.clientWidth !== W && measure());
  size.observe(field);
  measure();
  const eye = new IntersectionObserver(([entry]) => {
    [seen, last] = [entry.isIntersecting, 0];
    if (seen) wake();
  });
  eye.observe(node);
  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    size.disconnect();
    eye.disconnect();
    node.remove();
  };
}

/* React */

export function StretchNumber({
  label,
  min = 0,
  max = 100,
  step = 1,
  value,
  defaultValue,
  onValueChange,
  glow,
  paused,
  className,
  style,
}: StretchNumberOptions & {
  /** What the number is for. Shown above it and read by screen readers. */
  label: string;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  // The slider reads this as it goes, so new settings don't start it again.
  const live = useRef<StretchNumberOptions>({});
  useEffect(() => {
    Object.assign(live.current, {
      min,
      max,
      step,
      value,
      defaultValue,
      onValueChange,
      glow,
      paused,
    });
  });
  useEffect(() => mountStretchNumber(root.current!, live.current), []);
  useEffect(() => {
    root.current!.dispatchEvent(new Event("refresh"));
  }, [min, max, step, value, glow, paused]);
  return (
    <div
      ref={root}
      data-slot="stretch-number"
      className={className}
      style={{ width: "100%", maxWidth: 640, textAlign: "left", ...style }}
    >
      <div
        id={id}
        style={{
          marginBottom: 28,
          fontSize: 17,
          fontWeight: 500,
          lineHeight: 1.5,
          letterSpacing: "-0.01em",
        }}
      >
        {label}
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-labelledby={id}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value ?? defaultValue ?? min}
        style={{
          position: "relative",
          height: HIGH,
          borderRadius: 8,
          outline: "none",
          outlineOffset: 10,
          cursor: "ew-resize",
          touchAction: "pan-y",
          userSelect: "none",
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
          WebkitTapHighlightColor: "transparent",
        }}
      />
    </div>
  );
}
