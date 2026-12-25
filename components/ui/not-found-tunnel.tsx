"use client";

// Not found tunnel from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";

interface NotFoundTunnelOptions {
  /** How long the walk home takes, in milliseconds. */
  duration?: number;
  /** You have arrived. Without this, the browser goes where the link goes. */
  onHome?: () => void;
  /** Holds everything still. */
  paused?: boolean;
}

type Point = [x: number, y: number];
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const both = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const back = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
/** How much of the width the 0 takes: shut, and wide open. */
const [SHUT, OPEN] = [0.3, 0.77];
/** One colour for each 0 on the way, from the first to the last. Behind them is home. */
const RINGS = ["#2417B8", "#6A1FE0", "#D0248F", "#F2384F", "#FF7A2B"];
const PAPER = "#FFF7EA";
const DEEP = 0.46;
/** How far you walk on after the last one, so that the one before it is really behind you. */
const PAST = 0.62;
/** A colour, darker below 1 and lighter above it. */
const shade = (hex: string, by: number) =>
  `rgb(${[1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16))
    .map((n) => Math.round(by < 1 ? n * by : mix(n, 255, by - 1)))
    .join()})`;

type Cut = "peaks" | "hills" | "pines" | "puffs";
/** The papers that stand on the ground of every hour: what it is, how far behind the 0, how low, and how dark. */
const GROUND: [cut: Cut, far: number, low: number, tone: number][][] = [
  [
    ["hills", 0.3, 0.8, 0.5],
    ["pines", 0.16, 0.98, 0.26],
  ],
  [
    ["peaks", 0.34, 0.84, 0.66],
    ["peaks", 0.22, 1.0, 0.42],
    ["hills", 0.1, 1.06, 0.24],
  ],
  [
    ["puffs", 0.34, 0.76, 1.2],
    ["puffs", 0.23, 0.9, 0.78],
    ["puffs", 0.11, 1.06, 0.5],
  ],
  [
    ["hills", 0.34, 0.78, 0.78],
    ["pines", 0.23, 0.94, 0.5],
    ["pines", 0.1, 1.12, 0.28],
  ],
  [
    ["hills", 0.34, 0.78, 1.25],
    ["hills", 0.22, 0.9, 0.82],
    ["hills", 0.1, 1.04, 0.6],
  ],
];
/** Clouds: the hour, where it is, how far behind, how big, and how light. */
const CLOUDS = [
  [1, -1.7, -0.62, 0.2, 0.34, 1.12],
  [1, 1.5, -0.86, 0.3, 0.26, 1.2],
  [2, 1.75, -0.5, 0.18, 0.42, 1.25],
  [2, -1.35, -0.84, 0.3, 0.34, 1.4],
  [3, -1.8, -0.56, 0.2, 0.4, 1.3],
  [3, 1.3, -0.88, 0.32, 0.3, 1.45],
  [4, 1.8, -0.6, 0.2, 0.42, 1.55],
  [4, -1.4, -0.86, 0.3, 0.32, 1.7],
];
const wave = (n: number) => Math.abs((((n % 2) + 2) % 2) - 1);
/** How high the paper is at u. Every edge has its own steps, so its corners stay where they are. */
const EDGE: Record<Cut, [step: number, high: (u: number) => number]> = {
  peaks: [0.05, (u) => wave(u * 1.25) * 0.42 + wave(u * 5 + 0.5) * 0.07],
  hills: [0.08, (u) => Math.sin(u * 1.9) * 0.09 + Math.sin(u * 3.7 + 1) * 0.04],
  pines: [
    0.05,
    (u) =>
      wave(u * 10) * (0.13 + 0.09 * Math.sin(Math.floor(u * 5 + 0.5) * 2.4)) +
      Math.sin(u * 1.6) * 0.07,
  ],
  puffs: [0.025, (u) => Math.sqrt(Math.abs(Math.sin(u * 4))) * 0.13 + Math.sin(u * 1.4) * 0.09],
};

/**
 * One movement without a stop: it gets faster until `turn`, and then slower until it stands still. Both halves meet
 * with the same speed, so you never feel where one ends. It gives the way at the time t.
 */
const glide = (t: number, turn: number, start: number, end: number) => {
  // The two halves have to meet in the same place, too.
  const share = (end * turn) / (end * turn + start * (1 - turn));
  if (t < turn) return share * (t / turn) ** start;
  return 1 - (1 - share) * ((1 - t) / (1 - turn)) ** end;
};

/** A 4 from the top left. Heavy stems, light bars, and its strokes stay as they are when it is pushed. */
const four = (c: CanvasRenderingContext2D, wide: number, high: number) => {
  const stem = Math.min(high * 0.25, wide * 0.36);
  const bar = Math.min(high * 0.18, stem * 0.95);
  const [w, h, o, p, pen] = [wide - stem, high - bar, bar / 2, stem / 2, stem / bar];
  const [q, s] = [h * 0.73, w * 0.78];
  const points: Point[] = [
    [w + p, q],
    [0, q],
    [0, q - h * 0.09],
    [s - Math.min(w * 0.2, h * 0.16), 0],
    [s, 0],
    [s, h + o],
  ];
  c.save();
  c.translate(p, o);
  c.scale(pen, 1);
  c.lineWidth = bar;
  c.lineJoin = "miter";
  c.miterLimit = 3;
  c.beginPath();
  points.forEach(([x, y]) => c.lineTo(x / pen, y));
  c.stroke();
  c.restore();
};

/** The shape of a 0 around x, y with the half sizes a and b. */
const oval = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  a: number,
  b: number,
  pen = 1,
  soft = 1,
) => {
  const [rx, ry] = [Math.min(a, b) * soft, Math.min(b, a * 1.7) * soft];
  const [kx, ky] = [rx * 0.36, ry * 0.36];
  const X = (n: number) => (x + n) / pen;
  c.beginPath();
  c.moveTo(X(-a + rx), y - b);
  c.lineTo(X(a - rx), y - b);
  c.bezierCurveTo(X(a - kx), y - b, X(a), y - b + ky, X(a), y - b + ry);
  c.lineTo(X(a), y + b - ry);
  c.bezierCurveTo(X(a), y + b - ky, X(a - kx), y + b, X(a - rx), y + b);
  c.lineTo(X(-a + rx), y + b);
  c.bezierCurveTo(X(-a + kx), y + b, X(-a), y + b - ky, X(-a), y + b - ry);
  c.lineTo(X(-a), y - b + ry);
  c.bezierCurveTo(X(-a), y - b + ky, X(-a + kx), y - b, X(-a + rx), y - b);
  c.closePath();
};

/**
 * Runs the page in `root`, which holds a [data-home] with a picture of home in it, a link [data-zero] that lies on the
 * 0, and a paragraph with a link. Returns a function that cleans it up. A "restart" event starts it again.
 */
export function mountNotFoundTunnel(root: HTMLElement, options: NotFoundTunnelOptions = {}) {
  const scene = root.querySelector<HTMLElement>("[data-home]")!;
  const zero = root.querySelector<HTMLAnchorElement>("[data-zero]")!;
  const note = root.querySelector<HTMLElement>("p")!;
  const link = note.querySelector("a")!;
  const node = document.createElement("canvas");
  node.ariaHidden = "true";
  node.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  zero.before(node);
  const c = node.getContext("2d")!;
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;

  let [W, H, wide, high, top, frame, last, at] = [0, 0, 0, 0, 0, 0, 0, 0];
  // How far the 0 is open, how much the 4s lean, and how fast that changes.
  let [open, vOpen, lean, vLean] = [0, 0, 0, 0];
  const ends = [0, 0];
  let [own, walking, first, since] = [false, false, true, 0];
  // Where the mouse is from -1 to 1, and where the eyes are on their way there.
  let [mouse, eye] = [0, 0];
  let [over, focus, visible, skip] = [false, false, true, false];
  /** The hand that pulls, and the side it took. */
  let hand: null | { x: number; from: number; side: number; moved: boolean } = null;
  /** How far it is pulled. 1 is all the way. */
  let far = 0;
  // Each 0 hears from the one in front of it.
  const chain = [...RINGS, ""].map(() => ({ n: 0, v: 0 }));

  const go = () => {
    if (own) return;
    own = true;
    root.dataset.state = "leaving";
    zero.style.pointerEvents = "none";
    wake();
  };
  const restart = () => {
    [open, vOpen, lean, vLean, since, far, last] = [0, 0, 0, 0, 0, 0, 0];
    // Held still, it shows the page as it is after everything has stood up.
    at = options.paused ? 2 : 0;
    [own, walking, first, hand] = [false, false, true, null];
    chain.forEach((one) => (one.n = one.v = 0));
    root.dataset.state = "waiting";
    zero.style.pointerEvents = "auto";
    note.style.visibility = "";
    move(0.0001);
    if (W) paint();
    wake();
  };

  const measure = () => {
    [W, H] = [root.clientWidth, root.clientHeight];
    wide = Math.min(W - 40, 1180, H * 1.75);
    high = Math.min(Math.max(wide * 0.36, Math.min(wide * 0.68, 270)), H * 0.5);
    top = (H - high) / 2 - H * 0.055;
    // A very big screen gets a few pixels less, so that no picture comes late.
    const density = Math.min(devicePixelRatio || 1, 2, Math.max(Math.sqrt(4.2e6 / (W * H)), 1));
    [node.width, node.height] = [W * density, H * density];
    c.setTransform(density, 0, 0, density, 0, 0);
    first = true;
    // At home there is nothing left to paint.
    if (W && root.dataset.state !== "home") {
      move(0.0001);
      paint();
    }
  };

  const move = (dt: number) => {
    const calm = less.matches;
    let [to, k, d] = [over || focus ? 0.1 : 0, 190, 16];
    if (own) [to, k, d] = [1, 95, 17];
    else if (hand?.moved) {
      // Pulled wider than it can, or pushed together, it gives way less and less.
      far = ((hand.x - hand.from) * hand.side * 2) / (wide * (OPEN - SHUT));
      to = far;
      if (far > 1) to = 1 + 0.06 * (1 - Math.exp(-(far - 1) * 3));
      if (far < 0) to = -0.2 * (1 - Math.exp(far * 2.5));
      [k, d] = [420, 38];
      if (far > 0.93) go();
    }
    const old = vOpen;
    vOpen += ((to - open) * k - vOpen * d) * dt;
    open = calm ? (own ? 1 : 0) : open + vOpen * dt;
    const jolt = clamp((vOpen - old) / dt / 160, -0.4, 0.4);
    vLean += ((clamp(vOpen * 0.035, -0.13, 0.13) + jolt * 0.06 - lean) * 260 - vLean * 15) * dt;
    lean = calm ? 0 : lean + vLean * dt;
    chain.forEach((one, i) => {
      const ahead = i ? chain[i - 1].n : open;
      one.v += ((ahead - one.n) * 420 - one.v * 36) * dt;
      one.n = first || calm ? ahead : one.n + one.v * dt;
    });
    const zeroWide = wide * mix(SHUT, OPEN, open);
    ends[0] = (wide - zeroWide) / 2;
    ends[1] = (wide + zeroWide) / 2;
    eye += ((own ? 0 : mouse) - eye) * (1 - Math.exp(-dt * 5));
    first = false;
    // You start to walk while it is still opening.
    if (own && !walking && open > (calm ? 0.95 : 0.5)) [walking, since] = [true, 0];
    if (walking) since += dt;
  };

  /** Draws everything. It answers true when you are home. */
  const paint = () => {
    const calm = less.matches;
    const stand = (i: number) =>
      calm ? 1 : Math.max(back(clamp((at - 0.05 - i * 0.09) / 0.6)), 0);
    const t = clamp(since / (calm ? 0.4 : (options.duration ?? 3000) / 1000));
    const count = RINGS.length;
    // You walk: one step for each 0, and your head goes up and down.
    const steps = count + 1;
    // A step is only a little push in the glide. You never stand still in between.
    const push = (Math.sin(t * steps * Math.PI * 2) / (steps * Math.PI * 2)) * 0.2;
    const middle = Math.sin(t * Math.PI) ** 2;
    const near = clamp(glide(t, 0.42, 1.9, 2.5) - push * middle);
    const bob = calm ? 0 : (Math.cos(t * steps * Math.PI * 2) - 1) * H * 0.0045 * middle;
    const sway = calm ? 0 : Math.sin(t * steps * Math.PI) * 0.4 * middle;
    const [left, right] = [(W - wide) / 2 + ends[0], (W - wide) / 2 + ends[1]];
    const gap = Math.max(high * 0.03, 4);
    const full = right - left - gap * 2;
    const [cx, cy, ground] = [(left + right) / 2, top + high / 2, top + high];
    const stem = Math.min(high * 0.25, full * 0.3);
    const bar = Math.min(high * 0.18, stem * 0.95);
    const melt = near ** 8;
    // You go on until the one before the last is behind you.
    const close = 1 - PAST * DEEP;
    /** Half the opening of a 0, before it gets smaller with the distance. It breathes, and that runs through all of them. */
    const hole = (i: number) => {
      const breath = calm || own ? 0 : Math.sin(at * 1.7 - i * 0.75) * 0.045;
      const w = wide * mix(SHUT, OPEN, chain[i].n + breath) - gap * 2;
      const [a, b] = [Math.max(w / 2 - Math.min(high * 0.25, w * 0.3), 2), high / 2 - bar];
      if (i < count - 1) return [a, b];
      // The last two slowly turn into the page itself, so there is no stop when you get there.
      return [mix(a, (W / 2 + 3) * close, melt), mix(b, (H / 2 + 3) * close, melt)];
    };
    const [ha, hb] = hole(count);
    const way = near * (count + PAST);
    const seen = (i: number) => 1 / (1 + (i - way) * DEEP);
    const arrive = near * near * (3 - 2 * near);
    const [mx, my] = [mix(cx, W / 2, arrive), mix(cy, H / 2, arrive) + bob];
    // The far ones move with your eyes, so the tunnel bends.
    const spot = (i: number) => [mx + eye * wide * 0.045 * (1 - clamp(seen(i))), my];

    c.globalCompositeOperation = "source-over";
    c.fillStyle = "#0B0920";
    c.fillRect(0, 0, W, H);
    // The wall around the 0 gets some of its light.
    const halo = c.createRadialGradient(cx, my, 0, cx, my, wide * 0.62);
    halo.addColorStop(0, `rgba(92,52,255,${0.42 + 0.3 * clamp(open)})`);
    halo.addColorStop(1, "rgba(92,52,255,0)");
    c.fillStyle = halo;
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, H / 2);
    c.rotate((sway * Math.PI) / 180);
    c.translate(-W / 2, -H / 2);
    const up = clamp((at - 0.35) / 0.5);
    // What is behind the last full 0 cannot be seen, so it is not drawn.
    let begin = 0;
    for (let i = 0; i < count; i++) {
      const s = seen(i);
      const [a, b] = hole(i);
      if (s < 0 || (a * s > W * 0.95 && b * s > H * 0.95)) begin = i;
    }

    /** One hour of the night: its sky, and then its papers from the far ones to the near ones. */
    const hour = (i: number, deep: number, half: number) => {
      const unit = high / 2 - bar;
      const [x, y] = spot(i);
      const [nx, ny] = spot(i + 1);
      const next = hole(i + 1);
      const [ga, gb] = [next[0] * seen(i + 1), next[1] * seen(i + 1)];
      // The light of the next hour comes through its 0.
      c.save();
      c.translate(nx, ny);
      c.scale(ga, gb);
      const sky = c.createRadialGradient(0, 0, 0.8, 0, 0, 3.4);
      sky.addColorStop(0, shade(RINGS[i + 1] ?? "#FFC36B", 1.12));
      sky.addColorStop(0.2, RINGS[i]);
      sky.addColorStop(1, shade(RINGS[i], 0.42));
      c.fillStyle = sky;
      c.fillRect((-W * 2) / ga, (-H * 2) / gb, (W * 4) / ga, (H * 4) / gb);
      if (i === count - 1) {
        // The last one before home is full of sun.
        c.fillStyle = "rgba(255,226,150,0.2)";
        const away = (W + H) / gb;
        c.scale(gb / ga, 1);
        c.beginPath();
        for (let r = 0; r < 18; r++) {
          const [from, to] = [(r / 9) * Math.PI, ((r + 0.5) / 9) * Math.PI];
          c.moveTo(0, 0);
          c.lineTo(Math.cos(from) * away, Math.sin(from) * away);
          c.lineTo(Math.cos(to) * away, Math.sin(to) * away);
        }
        c.fill();
      }
      c.restore();
      /** From a place in this hour to the screen. */
      const size = (behind: number) => unit / Math.max(deep + behind * DEEP, 0.004);
      if (i < 2) {
        c.fillStyle = "#FFF3D6";
        c.beginPath();
        for (let n = 0; n < (i ? 34 : 80); n++) {
          const r = (k: number) => (n * k + i * 0.37 + 0.13) % 1;
          const z = size(0.05 + r(0.529) * 0.4);
          const [sx, sy] = [x + (r(0.618) - 0.5) * 6.4 * z, y + (r(0.755) * 1.75 - 1.3) * z];
          const dot = Math.min((0.007 + 0.013 * r(0.31) ** 3) * z, 5);
          if (sx < -9 || sx > W + 9 || sy < -9 || sy > H + 9) continue;
          c.moveTo(sx + dot, sy);
          c.arc(sx, sy, dot, 0, 7);
        }
        c.fill();
      }
      if (!i) {
        // The moon.
        const z = size(0.3);
        const [sx, sy, r] = [x + Math.min(1.75, (W / unit) * 0.21) * z, y - 0.74 * z, 0.19 * z];
        c.fillStyle = "rgba(255,243,214,0.1)";
        for (const n of [1.45, 2]) {
          c.beginPath();
          c.arc(sx, sy, r * n, 0, 7);
          c.fill();
        }
        c.fillStyle = "#FFF3D6";
        c.beginPath();
        c.arc(sx, sy, r, -1.414, 2.717);
        c.arc(sx - r * 0.38, sy - r * 0.29, r * 0.88, 2.219, -0.915, true);
        c.fill();
      }
      for (const [when, u, v, behind, big, tone] of CLOUDS) {
        if (when !== i) continue;
        const z = size(behind);
        const [sx, sy, r] = [x + u * z, y + v * z, big * z];
        if (sx + r * 2 < 0 || sx - r * 2 > W || sy + r < 0) continue;
        c.fillStyle = shade(RINGS[i], tone);
        c.beginPath();
        c.roundRect(sx - r * 1.5, sy, r * 3, r * 0.42, r * 0.21);
        c.roundRect(sx - r * 0.8, sy - r * 0.34, r * 1.7, r * 0.5, r * 0.25);
        c.roundRect(sx - r * 0.2, sy - r * 0.62, r * 0.8, r * 0.6, r * 0.3);
        c.fill();
      }
      GROUND[i].forEach(([cut, behind, low, tone], n) => {
        const z = size(behind);
        const [step, tall] = EDGE[cut];
        const [from, to] = [Math.max(x - half, -20), Math.min(x + half, W + 20)];
        if (y + (low - 0.55) * z > H + 40) return;
        c.fillStyle = shade(RINGS[i], tone);
        c.beginPath();
        c.moveTo(from - step * z, H * 2);
        const end = Math.ceil((to - x) / z / step) + 1;
        for (let k = Math.floor((from - x) / z / step) - 1; k <= end; k++) {
          const u = k * step;
          c.lineTo(x + u * z, y + (low - tall(u + i * 7 + n * 3)) * z);
        }
        c.lineTo(to + step * z, H * 2);
        c.fill();
      });
    };

    // Each one is only seen through the one in front of it.
    c.save();
    for (let i = begin; i <= count; i++) {
      const deep = 1 + (i - way) * DEEP;
      const [a, b] = hole(i);
      // This one is already behind you.
      const passed =
        i < count && i === begin && (deep < 0.03 || (a / deep > W * 0.95 && b / deep > H * 0.95));
      const s = 1 / Math.max(deep, 0.002);
      const [x, y] = spot(i);
      // The first one ends under the white 0, so there is never a gap.
      const extra = i ? 0 : Math.min(stem, bar) * 0.4 * s;
      const tall = b * s * (calm ? 1 : both(up));
      if (tall <= 1 && !passed) continue;
      const round = i < count - 1 ? 1 : 1 - melt;
      c.beginPath();
      if (passed) c.rect(-W, -H, W * 3, H * 3);
      else oval(c, x, y, a * s + extra, tall + extra, 1, round);
      c.clip();
      if (i === count) {
        c.globalCompositeOperation = "destination-out";
        c.fillRect(-W, -H, W * 3, H * 3);
        c.globalCompositeOperation = "source-over";
      } else hour(i, Math.max(deep, 0), passed ? 1e5 : a * s + extra);
      if (passed) continue;
      // The paper in front has a shadow, and a thin bright edge.
      oval(c, x, y, a * s + extra, tall + extra, 1, round);
      const soft = i === count ? (1 - near) ** 2 : 1;
      c.strokeStyle = `rgba(10,4,40,${0.045 * soft})`;
      for (let n = 1; n <= 11; n++) {
        c.lineWidth = n * 0.029 * b * s;
        c.save();
        c.translate(0, b * s * 0.05);
        c.stroke();
        c.restore();
      }
      c.strokeStyle = `rgba(255,240,220,${0.5 * soft})`;
      c.lineWidth = Math.max(b * s * 0.022, 1);
      c.stroke();
    }
    c.restore();
    c.globalCompositeOperation = "source-over";

    if (1 - way * DEEP > 0.03) {
      const s = 1 / (1 - way * DEEP);
      c.translate(mx, my);
      c.scale(s, s);
      c.translate(-cx, -cy);
      const digit = (i: number, x: number, w: number, by: number) => {
        const tall = high * stand(i);
        if (w < 2 || tall < 2) return;
        c.save();
        c.translate(x, ground);
        c.transform(1, 0, by, 1, 0, 0);
        c.translate(0, -tall);
        // The light comes out of the 0, so the side next to it is the bright one.
        const lit = c.createLinearGradient(i ? w * 0.7 : 0, 0, i ? 0 : w * 0.7, 0);
        lit.addColorStop(0, "#A9A0F5");
        lit.addColorStop(1, PAPER);
        c.strokeStyle = lit;
        four(c, w, tall);
        c.restore();
      };
      const edge = (W - wide) / 2;
      digit(0, edge, left - edge - gap, lean);
      digit(2, right + gap, edge + wide - right - gap, -lean);
      c.strokeStyle = PAPER;
      c.translate(cx, ground);
      c.scale(1, Math.max(stand(1), 0.01));
      c.translate(0, -high / 2);
      c.scale(stem / bar, 1);
      c.lineWidth = bar;
      oval(c, 0, 0, (full - stem) / 2, (high - bar) / 2, stem / bar);
      c.stroke();
    }
    c.restore();

    // Home always fills the last 0, so you never see where the page ends.
    const [hx, hy] = spot(count);
    const reach = Math.max(
      (Math.min(ha * seen(count), Math.max(hx, W - hx)) * 2) / W,
      (Math.min(hb * seen(count), Math.max(hy, H - hy)) * 2) / H,
    );
    const scale = Math.max(reach * (1 + 0.03 * middle), 0.12);
    scene.style.transform =
      t >= 1 ? "" : `translate(${hx - W / 2}px, ${hy - H / 2}px) scale(${scale})`;
    const shown = clamp((at - 0.7) / 0.5) * (own ? clamp(1 - open * 1.6) : 1);
    note.style.opacity = `${shown}`;
    if (own && !shown) note.style.visibility = "hidden";
    Object.assign(zero.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${right - left}px`,
      height: `${high}px`,
    });
    return t >= 1;
  };

  const tick = (time: number) => {
    frame = 0;
    const dt = Math.min(last ? (time - last) / 1000 : 0.016, 0.1);
    last = time;
    at += dt;
    const parts = Math.max(Math.ceil(dt / 0.0057), 1);
    for (let i = 0; i < parts; i++) move(dt / parts);
    if (!W || !paint()) return wake();
    root.dataset.state = "home";
    if (options.onHome) options.onHome();
    else location.assign(zero.href);
  };
  const wake = () => {
    if (options.paused || !visible || root.dataset.state === "home") last = 0;
    else if (!frame && !signal.aborted) frame = requestAnimationFrame(tick);
  };

  /** If this happened on the 0. The place counts when it did not come from a person. */
  const hit = (event: MouseEvent) => {
    if (event.isTrusted || event.target === zero) return event.target === zero;
    const r = zero.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    return x > r.left && x < r.right && y > r.top && y < r.bottom;
  };
  const on = <K extends keyof HTMLElementEventMap>(
    type: K,
    run: (event: HTMLElementEventMap[K]) => void,
  ) => root.addEventListener(type, run, { signal });
  on("pointermove", (event) => {
    const touch = event.pointerType === "touch";
    const r = root.getBoundingClientRect();
    mouse = touch ? 0 : clamp(((event.clientX - r.left) / r.width) * 2 - 1, -1);
    over = !touch && hit(event);
    if (!hand) return;
    hand.x = event.clientX;
    if (Math.abs(hand.x - hand.from) > 5) hand.moved = true;
  });
  on("pointerleave", () => (over = false));
  on("pointerdown", (event) => {
    if (event.button || own || !hit(event)) return;
    if (event.isTrusted) zero.setPointerCapture(event.pointerId);
    const r = zero.getBoundingClientRect();
    // The side that you take is the side that you pull.
    const side = event.clientX < r.left + r.width / 2 ? -1 : 1;
    hand = { x: event.clientX, from: event.clientX, side, moved: false };
  });
  on("pointerup", () => {
    const pulled = hand?.moved;
    hand = null;
    if (!pulled) return;
    // After a pull, the click that follows is not a click.
    skip = true;
    setTimeout(() => (skip = false));
    if (far > 0.6) go();
  });
  on("pointercancel", () => (hand = null));
  on("click", (event) => {
    if (!hit(event) && !link.contains(event.target as Node)) return;
    // A new tab stays a new tab.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
    event.preventDefault();
    if (!skip) go();
  });
  const dress = () => {
    focus = zero.matches(":focus-visible");
    zero.style.outline = focus ? "3px solid #FFB45E" : "none";
    link.style.outline = link.matches(":focus-visible") ? "2px solid #FFB45E" : "none";
    const strong = link.matches(":hover");
    link.style.textDecorationColor = strong ? "currentColor" : "rgba(255,255,255,0.35)";
  };
  (["focusin", "focusout", "pointerover", "pointerout"] as const).forEach((type) =>
    on(type, dress),
  );

  root.addEventListener("restart", restart, { signal });
  root.addEventListener("refresh", wake, { signal });
  // Somebody who comes back with the back button finds the page as it was at first.
  addEventListener("pageshow", (event) => event.persisted && restart(), { signal });
  const eyes = new IntersectionObserver(([{ isIntersecting }]) => {
    visible = isIntersecting;
    wake();
  });
  eyes.observe(root);
  const size = new ResizeObserver(() => {
    if (root.clientWidth !== W || root.clientHeight !== H) measure();
  });
  size.observe(root);
  dress();
  restart();
  measure();
  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    eyes.disconnect();
    size.disconnect();
    node.remove();
  };
}

/* React */

export function NotFoundTunnel({
  href = "/",
  home,
  message = "This page doesn’t exist.",
  linkLabel = "Pull the zero open and walk home",
  duration,
  onHome,
  paused,
  className,
  style,
}: NotFoundTunnelOptions & {
  /** Where home is. */
  href?: string;
  /** What you see through the 0. Give it your home page, and the walk ends in it without a cut. */
  home?: ReactNode;
  message?: string;
  linkLabel?: string;
  className?: string;
  /** It fills the window unless you set another `height`. */
  style?: CSSProperties;
}) {
  const root = useRef<HTMLElement>(null);
  // The page reads this as it goes, so new settings don't start it again.
  const live = useRef<NotFoundTunnelOptions>({});
  useEffect(() => {
    Object.assign(live.current, { duration, onHome, paused });
  });
  useEffect(() => mountNotFoundTunnel(root.current!, live.current), []);
  useEffect(() => {
    root.current!.dispatchEvent(new Event("refresh"));
  }, [paused]);
  return (
    <section
      ref={root}
      data-slot="not-found-tunnel"
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: "100%",
        height: "100dvh",
        overflow: "hidden",
        containerType: "size",
        background: "#0B0920",
        color: "#EDEBE8",
        ...style,
      }}
    >
      <h1
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          margin: 0,
          overflow: "hidden",
          clipPath: "inset(50%)",
          whiteSpace: "nowrap",
        }}
      >
        404. {message}
      </h1>
      <div
        aria-hidden="true"
        inert
        style={{
          position: "absolute",
          inset: 0,
          overflow: "hidden",
          background: "linear-gradient(180deg, #FFE9C2, #FFC36B 45%, #FF9A3D)",
        }}
      >
        <div data-home="" style={{ position: "absolute", inset: 0, willChange: "transform" }}>
          {home ?? (
            <div
              style={{
                display: "grid",
                placeItems: "center",
                height: "100%",
                color: "#FFFFFF",
                fontSize: "min(24cqw, 44cqh)",
                fontWeight: 900,
                lineHeight: 1,
                letterSpacing: "-0.05em",
              }}
            >
              Home
            </div>
          )}
        </div>
      </div>
      <a
        data-zero=""
        href={href}
        draggable={false}
        aria-label="Go back home"
        style={{
          position: "absolute",
          borderRadius: 40,
          outline: "none",
          outlineOffset: 6,
          cursor: "ew-resize",
          touchAction: "pan-y",
          userSelect: "none",
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
          WebkitTapHighlightColor: "transparent",
        }}
      />
      <p
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: "max(6cqh, 16px)",
          margin: 0,
          padding: "0 24px",
          color: "#C9C6C1",
          fontSize: "clamp(16px, 13px + 1cqw, 20px)",
          fontWeight: 500,
          lineHeight: 1.5,
          letterSpacing: 0,
          textAlign: "center",
          opacity: 0,
        }}
      >
        {message}{" "}
        <a
          href={href}
          style={{
            color: "#FFFFFF",
            display: "inline-block",
            fontWeight: 600,
            textDecoration: "underline 2px rgba(255,255,255,0.35)",
            textUnderlineOffset: 5,
            outline: "none",
            outlineOffset: 4,
          }}
        >
          {linkLabel}
        </a>
      </p>
    </section>
  );
}
