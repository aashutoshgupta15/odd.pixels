"use client";

// Tin can notice from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

interface TinCanNoticeOptions {
  /** Asks your own server. Return true if it answers. A Wi-Fi sign alone proves little. */
  check?: () => boolean | Promise<boolean>;
  /** Called when the connection comes or goes. */
  onChange?: (online: boolean) => void;
  /** What the button does. Without it, the button looks for the connection again. */
  onRetry?: () => unknown;
  offlineText?: (pending: number) => string;
  /** Also shown while the changes are still being sent. */
  onlineText?: (changes: number, sent: boolean) => string;
  retryLabel?: string;
  /** How long it stays once everything is sent, in milliseconds. Infinity keeps it. */
  stay?: number;
  /** Holds everything still. */
  paused?: boolean;
}

const TAU = Math.PI * 2;
const W = 640;
const H = 204;
/** Pieces of string. */
const COUNT = 300;
const CAN = { x: 70, y: 100, long: 84, r: 37, lip: 10 };
const SPRITE = { w: CAN.long + CAN.lip * 2 + 8, h: CAN.r * 2 + 8 };
/** Pixels in the painted cans for each one in the picture. */
const FINE = 2.5;
/** Seconds between two looks for the connection. */
const EVERY = 5;
/** When the first note sets off, how long until the next, and how long each takes, in seconds. */
const NOTE = { first: 0.75, next: 0.2, takes: 0.55 };
const NOTES = ["#FFF1D6", "#FFB3C7", "#9FE8C8", "#FFD75A", "#BFD4FF"];

type Pen = CanvasRenderingContext2D;
type Point = [x: number, y: number];

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const between = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// ---- "offline" in one line. Each letter starts where the last one ended, and up is negative.

const F: Point[] = [
  [13, -34],
  [24, -72],
  [20, -96],
  [9, -92],
  [4, -66],
  [3, -18],
  [3, 22],
  [9, 42],
  [19, 32],
  [17, 8],
  [9, -3],
  [30, -7],
];
const LETTERS: Point[][] = [
  [
    [16, -20],
    [34, -39],
    [19, -39],
    [7, -21],
    [13, -3],
    [29, -2],
    [40, -18],
    [35, -36],
    [36, -27],
    [52, -31],
  ],
  F,
  F.map(([x, y]) => [x + 3, y]),
  [
    [14, -34],
    [25, -74],
    [21, -96],
    [11, -92],
    [7, -62],
    [7, -20],
    [15, -2],
    [33, -8],
  ],
  [
    [9, -22],
    [15, -38],
    [14, -18],
    [19, -2],
    [32, -8],
  ],
  [
    [7, -26],
    [13, -38],
    [15, -18],
    [14, -1],
    [18, -22],
    [30, -39],
    [40, -33],
    [40, -12],
    [47, -1],
    [60, -9],
  ],
  [
    [14, -18],
    [26, -30],
    [21, -40],
    [8, -33],
    [5, -14],
    [16, -1],
    [34, -4],
    [52, -18],
  ],
];

/** The string as the word, from one can to the other, and where the dot of the i goes. */
function lettering(from: Point, to: Point) {
  const word: Point[] = [];
  let pen = 0;
  let dot = 0;
  LETTERS.forEach((letter, i) => {
    if (i === 4) dot = pen + 17;
    word.push(...letter.map(([x, y]): Point => [pen + x, y]));
    pen += letter[letter.length - 1][0];
  });
  const size = 1.1;
  const left = W / 2 - (pen * size) / 2 + 2;
  const place = ([x, y]: Point): Point => [left + (x + y * -0.1) * size, 132 + y * size];
  const knots: Point[] = [
    from,
    [from[0] + 14, from[1] + 22],
    ...word.map(place),
    [to[0] - 16, to[1] + 18],
    to,
  ];

  // A smooth line through all of them.
  const gap = (a: Point, b: Point) => Math.sqrt(between(a, b)) || 1e-3;
  const line: Point[] = [];
  for (let i = 0; i < knots.length - 1; i++) {
    const p0 = knots[Math.max(i - 1, 0)];
    const p1 = knots[i];
    const p2 = knots[i + 1];
    const p3 = knots[Math.min(i + 2, knots.length - 1)];
    const [d1, d2, d3] = [gap(p0, p1), gap(p1, p2), gap(p2, p3)];
    const curve = (k: 0 | 1) => {
      const m1 = p2[k] - p1[k] + d2 * ((p1[k] - p0[k]) / d1 - (p2[k] - p0[k]) / (d1 + d2));
      const m2 = p2[k] - p1[k] + d2 * ((p3[k] - p2[k]) / d3 - (p3[k] - p1[k]) / (d2 + d3));
      return (t: number) =>
        (2 * p1[k] - 2 * p2[k] + m1 + m2) * t ** 3 +
        (-3 * p1[k] + 3 * p2[k] - 2 * m1 - m2) * t * t +
        m1 * t +
        p1[k];
    };
    const [x, y] = [curve(0), curve(1)];
    for (let j = 0; j < 24; j++) line.push([x(j / 24), y(j / 24)]);
  }
  line.push(to);

  // The same distance between all pieces.
  const run = [0];
  for (let i = 1; i < line.length; i++) run.push(run[i - 1] + between(line[i - 1], line[i]));
  let j = 0;
  const points = Array.from({ length: COUNT }, (_, i): Point => {
    const want = (i / (COUNT - 1)) * run[run.length - 1];
    while (j < run.length - 2 && run[j + 1] < want) j++;
    const t = (want - run[j]) / (run[j + 1] - run[j] || 1);
    return [mix(line[j][0], line[j + 1][0], t), mix(line[j][1], line[j + 1][1], t)];
  });
  return { points, dot: place([dot, -58]) };
}

// ---- The cans. They are painted once.

function sheet(w: number, h: number) {
  const page = document.createElement("canvas");
  page.width = Math.ceil(w * FINE);
  page.height = Math.ceil(h * FINE);
  const c = page.getContext("2d", { willReadFrequently: true })!;
  c.scale(FINE, FINE);
  return [page, c] as const;
}

function oval(c: Pen, x: number, y: number, rx: number, ry: number, color: string, turn = 0) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, TAU);
  c.fill();
}

function mango(c: Pen) {
  c.fillStyle = "#FF8A1F";
  c.beginPath();
  c.moveTo(-9, 4);
  c.bezierCurveTo(-12, -9, 3, -14, 9, -6);
  c.bezierCurveTo(14, 3, 3, 11, -3, 10);
  c.bezierCurveTo(-7, 9.5, -9, 8, -9, 4);
  c.fill();
  oval(c, -2, -4, 4, 2, "#FFD98A", -0.6);
  c.fillStyle = "#2E8F4E";
  c.beginPath();
  c.moveTo(5, -9);
  c.quadraticCurveTo(10, -17, 16, -12);
  c.quadraticCurveTo(11, -7, 5, -9);
  c.fill();
}

function tomato(c: Pen) {
  oval(c, 0, 1, 11, 9.5, "#D7201F");
  oval(c, -4, -3, 3.4, 2, "#FF9C8F", -0.6);
  c.fillStyle = "#2E8F4E";
  for (let i = 0; i < 5; i++) {
    c.save();
    c.translate(0, -7);
    c.rotate((i / 5) * TAU);
    c.beginPath();
    c.moveTo(-1.6, 0);
    c.lineTo(0, -6.5);
    c.lineTo(1.6, 0);
    c.fill();
    c.restore();
  }
}

const TINS = [
  { name: "MANGO", paper: "#FFC629", band: "#E8432E", ink: "#7A1B0E", size: 13.5, fruit: mango },
  { name: "TOMATO", paper: "#FF6A5B", band: "#FFF1D6", ink: "#FFF1D6", size: 11.5, fruit: tomato },
];

/** Wraps a label round a can. `way` is 1 for the left one, whose bottom looks right. */
function paintTin(tin: (typeof TINS)[number], way: 1 | -1, font: string) {
  const { long, r, lip } = CAN;
  /** Half way round. */
  const tall = Math.PI * r;
  const [art, a] = sheet(long, tall);
  a.fillStyle = "#C9D3DE";
  a.fillRect(0, 0, long, tall);
  a.fillStyle = tin.paper;
  a.fillRect(11, 0, long - 22, tall);
  a.fillStyle = tin.band;
  a.fillRect(11, 0, 6, tall);
  a.fillRect(long - 17, 0, 6, tall);
  a.fillStyle = tin.ink;
  a.textAlign = "center";
  a.font = `800 ${tin.size}px ${font}`;
  a.fillText(tin.name, long / 2, tall / 2 + 23);
  oval(a, long / 2, tall / 2 - 8, 17, 18, "#FFF7E6");
  a.translate(long / 2, tall / 2 - 7);
  tin.fruit(a);
  const paint = a.getImageData(0, 0, art.width, art.height).data;

  const [page, c] = sheet(SPRITE.w, SPRITE.h);
  const image = c.createImageData(page.width, page.height);
  for (let py = 0; py < page.height; py++) {
    const y = (py / FINE - SPRITE.h / 2) / r;
    if (Math.abs(y) >= 1) continue;
    const deep = Math.sqrt(1 - y * y);
    for (let px = 0; px < page.width; px++) {
      const x = (px / FINE - SPRITE.w / 2) * way;
      /** How far from the open end. */
      const along = x + long / 2 + lip * deep;
      const left = long / 2 + lip * deep - x;
      if (along < 0 || left < 0) continue;
      let light: number;
      let color = [196, 208, 222];
      if (along > long) {
        // The bottom, with pressed rings.
        const ring = Math.hypot((x - long / 2) / lip, y);
        const wave = ring < 0.9 ? Math.sin(ring * 19) * (y < 0 ? 0.13 : -0.13) : 0;
        light = 0.72 - y * 0.2 + wave + (ring > 0.92 ? 0.25 : 0);
      } else {
        const u = clamp(way === 1 ? along : long - along, 0, long - 0.5);
        const row = Math.floor(((Math.asin(y) / Math.PI + 0.5) * tall - 0.01) * FINE);
        const from = (Math.max(row, 0) * art.width + Math.floor(u * FINE)) * 4;
        color = [paint[from], paint[from + 1], paint[from + 2]];
        const metal = color[2] > 200 && color[0] < 210;
        const rib = along > 12 && along < long - 12 ? 0 : Math.sin(along * 1.9);
        light = 0.4 + clamp(-y * 0.55 + deep * 0.62) * 0.78 + rib * 0.09;
        light += clamp(1 - Math.abs(y + 0.62) * 7) * (metal ? 0.7 : 0.38);
        light += clamp(1 - Math.abs(y - 0.8) * 7) * 0.2;
        if (along < 2.4 || along > long - 2) light += 0.22;
      }
      const at = (py * page.width + px) * 4;
      for (let k = 0; k < 3; k++) {
        image.data[at + k] = color[k] * Math.min(light, 1) + Math.max(light - 1, 0) * 300;
      }
      const edge = clamp((1 - Math.abs(y)) * r * FINE) * clamp(along * FINE) * clamp(left * FINE);
      image.data[at + 3] = edge * 255;
    }
  }
  c.putImageData(image, 0, 0);
  return page;
}

const changes = (n: number) => `${n} ${n === 1 ? "change" : "changes"}`;
const whenOffline = (n: number) =>
  n
    ? `Your work is safe. ${changes(n)} will send when you’re back.`
    : "Your work is safe. We’ll reconnect by ourselves.";
const whenOnline = (n: number, sent: boolean) => {
  if (!n) return "You’re back online.";
  return sent ? `You’re back. ${changes(n)} sent.` : `You’re back. Sending ${changes(n)}.`;
};

/**
 * Shows a notice in `box` while the connection is gone. Set data-pending on `box` to the number of
 * changes that wait, and data-online to true or false if you watch the connection yourself.
 * Returns a function that removes it.
 */
export function mountTinCanNotice(box: HTMLElement, options: TinCanNoticeOptions = {}): () => void {
  const card = box.querySelector<HTMLElement>("[data-card]")!;
  const canvas = box.querySelector("canvas")!;
  const c = canvas.getContext("2d")!;
  const words = box.querySelector<HTMLElement>("[data-words]")!;
  const status = box.querySelector<HTMLElement>('[role="status"]')!;
  const button = box.querySelector("button")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  // ---- What is known about the connection.
  /** What the browser and your server say. */
  let found = true;
  let online = true;
  let stage: "hidden" | "open" | "leaving" = "hidden";
  let pending = 0;
  /** How many changes waited when the connection came back. */
  let sending = 0;
  let arrived = false;
  let trying = false;
  let leave = 0;
  let removed = false;

  // ---- The string, as pieces that remember where they just were.
  const now = new Float32Array(COUNT * 2);
  const old = new Float32Array(COUNT * 2);
  const cans = [0, 1].map(() => ({ turn: 0, turnV: 0, x: 0, xV: 0, y: 0, yV: 0 }));
  const dot = { x: 0, y: 0, v: 0, size: 0 };
  let word: ReturnType<typeof lettering>;
  let art: HTMLCanvasElement[] = [];
  let notes: { landed: boolean }[] = [];
  let hover: Point | undefined;
  let pluck = 0;
  /** Seconds since the connection came or went. */
  let since = 0;
  let carry = 0;
  let time = 0;
  let last = 0;
  let frame = 0;
  let width = 0;
  let seen = false;

  // ---- The words.
  function tell() {
    const text = online
      ? (options.onlineText ?? whenOnline)(sending, arrived && !pending)
      : (options.offlineText ?? whenOffline)(pending);
    const shown = stage === "open";
    if (shown && words.textContent !== text) words.textContent = text;
    // Screen readers follow a line that is always there, because the card comes and goes.
    const said = shown ? `${online ? "" : "You are offline. "}${text}` : "";
    if (status.textContent !== said) status.textContent = said;
    const label = trying ? "Trying…" : (options.retryLabel ?? "Try now");
    if (button.textContent !== label) button.textContent = label;
    button.setAttribute("aria-disabled", String(trying));
    button.style.visibility = online ? "hidden" : "visible";
    const useful = options.onRetry || box.dataset.online === undefined;
    button.style.display = useful ? "block" : "none";
  }

  /** Looks at everything again: the connection, the changes that wait, and the words. */
  function update() {
    if (removed) return;
    const given = box.dataset.online;
    const there = given === undefined ? found : given !== "false";
    const waited = pending;
    pending = Math.max(Math.floor(Number(box.dataset.pending)) || 0, 0);
    if (there !== online) {
      online = there;
      since = 0;
      arrived = false;
      // Fewer words don't make the card jump.
      words.style.minHeight = online ? `${words.offsetHeight}px` : "";
      if (online) {
        sending = waited;
        notes = Array.from({ length: Math.min(waited, NOTES.length) }, () => ({ landed: false }));
        dot.v = 0;
      } else open();
      options.onChange?.(online);
    }
    clearTimeout(leave);
    const stay = options.stay ?? 3200;
    if (stage === "open" && online && arrived && !pending && Number.isFinite(stay)) {
      leave = window.setTimeout(close, stay);
    }
    tell();
    wake();
  }
  function open() {
    if (stage === "open") return;
    if (stage === "hidden") {
      for (const can of cans) Object.assign(can, { turn: 0, turnV: 0, x: 0, xV: 0, y: 0, yV: 0 });
      straight();
      dot.size = 0;
      card.style.display = "block";
      width = canvas.clientWidth;
      if (!art.length) paint();
    }
    stage = "open";
    for (const old of card.getAnimations()) old.cancel();
    if (calm.matches || options.paused) return;
    card.animate(
      { opacity: [0, 1], transform: ["translateY(40px)", "none"] },
      { duration: 500, easing: "cubic-bezier(0.2, 1.2, 0.4, 1)" },
    );
  }
  function close() {
    stage = "leaving";
    tell();
    const away = card.animate(
      { opacity: [1, 0], transform: ["none", "translateY(24px)"] },
      { duration: calm.matches ? 1 : 400, easing: "ease", fill: "forwards" },
    );
    away.onfinish = () => {
      stage = "hidden";
      card.style.display = "none";
      away.cancel();
    };
  }

  // ---- The connection.
  async function look() {
    let there = navigator.onLine;
    if (there && options.check) {
      try {
        there = await options.check();
      } catch {
        there = false;
      }
    }
    found = there;
    update();
  }
  const watch = setInterval(() => {
    if (!online && box.dataset.online === undefined && !options.paused) void look();
  }, EVERY * 1000);

  async function retry() {
    if (trying || online) return;
    trying = true;
    tell();
    // Never so quick that it looks as if nothing happened.
    const pause = new Promise((done) => setTimeout(done, 600));
    try {
      await (options.onRetry ? options.onRetry() : look());
    } catch {
      // It will be tried again.
    }
    await pause;
    trying = false;
    if (!removed) tell();
  }

  // ---- Movement.
  function paint() {
    const font = getComputedStyle(box).fontFamily;
    art = [paintTin(TINS[0], 1, font), paintTin(TINS[1], -1, font)];
  }
  function put(i: number, x: number, y: number) {
    now[i * 2] = old[i * 2] = x;
    now[i * 2 + 1] = old[i * 2 + 1] = y;
  }
  /** Where the string is knotted to a can. */
  function knot(i: number): Point {
    const can = cans[i];
    const reach = (CAN.long / 2 + 1) * (i ? -1 : 1);
    const x = (i ? W - CAN.x : CAN.x) + can.x;
    return [x + Math.cos(can.turn) * reach, CAN.y + can.y + Math.sin(can.turn) * reach];
  }
  function straight() {
    const [a, b] = [knot(0), knot(1)];
    for (let i = 0; i < COUNT; i++) {
      const s = i / (COUNT - 1);
      put(i, mix(a[0], b[0], s), mix(a[1], b[1], s));
    }
  }
  const sway = (x: number) => Math.sin(time * 1.5 + x * 0.018) * 1.6;

  /** Cans droop when nothing holds them up. The string pulls them straight. */
  function moveCans(dt: number, still: boolean) {
    const tight = online && (still || since > 0.34);
    cans.forEach((can, i) => {
      const way = i ? -1 : 1;
      const idle = online || still ? 0 : Math.sin(time * 1.3 + i * 2) * 0.012;
      const goal = tight ? { turn: 0, x: 5 * way, y: 0 } : { turn: 0.2 * way + idle, x: 0, y: 21 };
      if (still) {
        Object.assign(can, goal, { turnV: 0, xV: 0, yV: 0 });
        return;
      }
      const pull = (n: number, v: number, to: number) =>
        v + ((to - n) * (tight ? 340 : 95) - v * (tight ? 15 : 9)) * dt;
      can.turnV = pull(can.turn, can.turnV, goal.turn);
      can.xV = pull(can.x, can.xV, goal.x);
      can.yV = pull(can.y, can.yV, goal.y);
      can.turn += can.turnV * dt;
      can.x += can.xV * dt;
      can.y += can.yV * dt;
    });
  }

  /** How much a piece belongs to the word: it is written from left to right. */
  const wrote = (i: number) => ease((since - 0.15) * 1.15 - (i / COUNT) * 0.95 + 0.05);

  /** Moves the string on by a very short time. */
  function pullString(a: Point, b: Point) {
    /** The length of a piece in the word, and in a straight line. */
    const loose = between(word.points[0], word.points[1]);
    const tight = between(a, b) / (COUNT - 1);
    const gone = ease((since - 0.02) / 0.42);
    const drag = online ? 0.93 : 0.9;
    for (let i = 1; i < COUNT - 1; i++) {
      const [x, y] = [i * 2, i * 2 + 1];
      const vx = (now[x] - old[x]) * drag;
      const vy = (now[y] - old[y]) * drag;
      old[x] = now[x];
      old[y] = now[y];
      now[x] += vx;
      now[y] += vy + (online ? 0.012 * (1 - gone) : 0.03);
      if (!online) {
        const w = wrote(i) * 0.11;
        const [goalX, goalY] = word.points[i];
        now[x] += (goalX - now[x]) * w;
        now[y] += (goalY + sway(goalX) - now[y]) * w;
      } else if (gone > 0.6) {
        // The last of the slack is gone: a straight line.
        const w = (gone - 0.6) * 0.5;
        const s = i / (COUNT - 1);
        now[x] += (mix(a[0], b[0], s) - now[x]) * w * 0.5;
        now[y] += (mix(a[1], b[1], s) - now[y]) * w;
      }
      if (hover) {
        const [dx, dy] = [now[x] - hover[0], now[y] - hover[1]];
        const far = Math.hypot(dx, dy) || 1;
        const push = Math.max((34 - far) / far, 0) * 0.16;
        now[x] += dx * push;
        now[y] += dy * push;
      }
    }
    // Every piece keeps its length.
    for (let round = 0; round < (online ? 40 : 6); round++) {
      [now[0], now[1]] = a;
      [now[COUNT * 2 - 2], now[COUNT * 2 - 1]] = b;
      for (let k = 0; k < COUNT - 1; k++) {
        const i = round % 2 ? COUNT - 2 - k : k;
        const j = i * 2;
        const long = online ? mix(loose, tight, gone) : mix(tight, loose, wrote(i));
        const [dx, dy] = [now[j + 2] - now[j], now[j + 3] - now[j + 1]];
        const far = Math.hypot(dx, dy) || 1e-3;
        const fix = ((far - long) / far) * 0.5;
        now[j] += dx * fix;
        now[j + 1] += dy * fix;
        now[j + 2] -= dx * fix;
        now[j + 3] -= dy * fix;
      }
    }
  }

  /** The dot of the i is a bead. It falls when its letter goes. */
  function moveDot(dt: number) {
    if (online) {
      const floor = H - 12;
      dot.v += 900 * dt;
      dot.y += dot.v * dt;
      if (dot.y > floor && dot.v > 0) dot.v *= -0.45;
      dot.y = Math.min(dot.y, floor);
      dot.x += 34 * dt;
      dot.size = Math.min(dot.size, clamp(1 - (since - 0.7) * 3));
    } else {
      dot.size = ease((since - 0.95) * 3.4);
      dot.x = word.dot[0];
      dot.y = word.dot[1] - (1 - dot.size) * 26 + sway(dot.x);
    }
  }

  function tick(at: number) {
    frame = 0;
    if (removed || !width || stage === "hidden") return;
    const still = calm.matches;
    const dt = options.paused || !last ? 0 : Math.min((at - last) / 1000, 0.034);
    last = at;
    const before = since;
    since += dt;
    time += dt;
    moveCans(dt, still);
    const [a, b] = [knot(0), knot(1)];
    word = lettering(a, b);
    if (still) {
      if (online) straight();
      else word.points.forEach(([x, y], i) => put(i, x, y));
      Object.assign(dot, { x: word.dot[0], y: word.dot[1], size: online ? 0 : 1 });
    } else {
      const step = 1 / 120;
      for (carry += dt; carry >= step; carry -= step) pullString(a, b);
      if (online && since > 0.4 && before <= 0.4) pluck = 1;
      pluck *= Math.exp(-dt * 2.6);
      moveDot(dt);
    }
    draw(still);

    const total = NOTE.first + notes.length * NOTE.next + NOTE.takes;
    if (online && !arrived && (still || since > total)) {
      arrived = true;
      update();
    }
    const settled = online && arrived && since > total + 1.6;
    if (options.paused || still || settled) last = 0;
    else wake();
  }
  function wake() {
    if (seen && !removed && stage !== "hidden") frame ||= requestAnimationFrame(tick);
  }
  function rest() {
    cancelAnimationFrame(frame);
    frame = last = 0;
  }

  // ---- The picture.
  /** A piece of the string. It hums for a moment after it is pulled tight. */
  function piece(i: number): Point {
    const s = i / (COUNT - 1);
    const shape = Math.sin(s * Math.PI * 3) * 8 + Math.sin(s * Math.PI * 7) * 3;
    return [now[i * 2], now[i * 2 + 1] + pluck * shape * Math.sin(time * 74)];
  }

  function draw(still: boolean) {
    const scale = Math.min(devicePixelRatio || 1, 2.5);
    const [w, h] = [Math.round(width * scale), Math.round(((width * H) / W) * scale)];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(w / W, 0, 0, w / W, 0, 0);

    cans.forEach((can, i) => {
      const near = clamp(can.y / 21);
      const x = (i ? W - CAN.x : CAN.x) + can.x;
      const shade = `rgba(4,10,60,${0.16 + near * 0.24})`;
      oval(c, x, 168, 46 - near * 2, 8 - near * 2, shade);
    });
    // Changes that wait are tucked behind the first can.
    const way = (i: number) => (still ? 1 : (since - NOTE.first - i * NOTE.next) / NOTE.takes);
    const count = online ? notes.length : Math.min(pending, NOTES.length);
    for (let i = count - 1; i >= 0; i--) {
      if (online && way(i) > 0) continue;
      const lean = (i - (count - 1) / 2) * 0.2;
      const y = CAN.y + cans[0].y - 50 + Math.abs(lean) * 16;
      drawNote(CAN.x - 4 + lean * 92, y, lean, NOTES[i]);
    }
    drawString();
    if (dot.size > 0.01) {
      const { x, y, size } = dot;
      const bead = c.createRadialGradient(x - 2.4, y - 2.6, 0.5, x, y, 8);
      bead.addColorStop(0, "#FFFFFF");
      bead.addColorStop(0.35, "#FFD43B");
      bead.addColorStop(1, "#C27A06");
      oval(c, x + 2, y + 4, 7 * size, 7 * size, "rgba(4,10,60,0.4)");
      c.fillStyle = bead;
      c.beginPath();
      c.arc(x, y, 7.4 * size, 0, TAU);
      c.fill();
    }
    // The others are on their way along the string.
    if (online) {
      notes.forEach((note, i) => {
        const go = way(i);
        if (go >= 1 && !note.landed) {
          // It is felt at the other end.
          note.landed = true;
          if (!still) cans[1].xV += 60;
          pluck = still ? 0 : Math.max(pluck, 0.3);
        }
        if (go <= 0 || go >= 1) return;
        const [x, y] = piece(Math.round(ease(go * 0.92 + 0.04) * (COUNT - 1)));
        drawNote(x, y + 13, -0.5 * Math.sin(go * Math.PI), NOTES[i], true);
      });
    }
    cans.forEach((can, i) => {
      c.save();
      c.translate((i ? W - CAN.x : CAN.x) + can.x, CAN.y + can.y);
      c.rotate(can.turn);
      c.drawImage(art[i], -SPRITE.w / 2, -SPRITE.h / 2, SPRITE.w, SPRITE.h);
      c.restore();
      const [x, y] = knot(i);
      oval(c, x, y, 5, 5, "#FFF1D6");
      oval(c, x + 0.8, y + 0.8, 2.2, 2.2, "#E8432E");
    });
  }

  function drawNote(x: number, y: number, turn: number, color: string, peg = false) {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.fillStyle = "rgba(4,10,60,0.32)";
    c.fillRect(-13, -8, 30, 23);
    c.fillStyle = color;
    c.fillRect(-15, -11, 30, 23);
    c.fillStyle = "rgba(20,24,90,0.55)";
    c.fillRect(-10, -5, 20, 1.8);
    c.fillRect(-10, 0, 20, 1.8);
    c.fillRect(-10, 5, 12, 1.8);
    if (peg) {
      c.fillStyle = "#E3A24F";
      c.fillRect(-2.5, -19, 5, 14);
      c.fillStyle = "#9C6220";
      c.fillRect(-2.5, -14, 5, 1.8);
    }
    c.restore();
  }

  /** Two threads, red and cream, twisted. Later parts lie over earlier ones. */
  function drawString() {
    const points = Array.from({ length: COUNT }, (_, i) => piece(i));
    const PART = 5;
    c.lineJoin = c.lineCap = "round";
    const stroke = (from: number, to: number, color: string, wide: number, dx = 0, dy = 0) => {
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.beginPath();
      for (let i = from; i <= to; i++) c.lineTo(points[i][0] + dx, points[i][1] + dy);
      c.stroke();
    };
    stroke(0, COUNT - 1, "rgba(4,10,60,0.3)", 7, 2.5, 6);
    const every = Math.max(Math.round(9 / Math.max(between(points[0], points[1]), 0.6)), 1);
    const part = (from: number) => {
      const to = Math.min(from + PART, COUNT - 1);
      stroke(from, to, "#B9A583", 7.2);
      stroke(from, to, "#FFF1D6", 5.8, -0.4, -0.5);
      c.strokeStyle = "#E8432E";
      c.lineWidth = 3;
      c.beginPath();
      for (let i = from; i < to; i++) {
        if (i % every) continue;
        const [x, y] = points[i];
        const far = between(points[i], points[i + 1]) || 1;
        const tx = (points[i + 1][0] - x) / far;
        const ty = (points[i + 1][1] - y) / far;
        c.moveTo(x - tx * 1.9 - ty * 2, y - ty * 1.9 + tx * 2);
        c.lineTo(x + tx * 1.9 + ty * 2, y + ty * 1.9 - tx * 2);
      }
      c.stroke();
    };
    for (let from = 0; from < COUNT - 1; from += PART) {
      // A dark edge where the string crosses over itself.
      c.lineCap = "butt";
      stroke(from, Math.min(from + PART, COUNT - 1), "rgba(10,24,110,0.6)", 11);
      c.lineCap = "round";
      if (from) part(from - PART);
      part(from);
    }
  }

  // ---- The page around it.
  function point(e: PointerEvent) {
    const { left, top, width: shown } = canvas.getBoundingClientRect();
    if (shown) hover = [((e.clientX - left) * W) / shown, ((e.clientY - top) * W) / shown];
  }
  function away() {
    hover = undefined;
  }
  const sizes = new ResizeObserver(() => {
    width = canvas.clientWidth;
    wake();
  });
  const sight = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) wake();
    else rest();
  });
  const news = new MutationObserver(update);
  sizes.observe(canvas);
  sight.observe(card);
  news.observe(box, { attributeFilter: ["data-online", "data-pending", "data-tins"] });
  calm.addEventListener("change", wake);
  addEventListener("online", look);
  addEventListener("offline", look);
  box.addEventListener("pointermove", point);
  box.addEventListener("pointerleave", away);
  button.addEventListener("click", retry);
  // Web fonts can arrive late: paint the labels again once they are here.
  document.fonts?.load(`800 13px ${getComputedStyle(box).fontFamily}`, "MANGO").then(
    () => {
      if (removed || !art.length) return;
      paint();
      wake();
    },
    () => {},
  );
  void look();

  return () => {
    removed = true;
    rest();
    clearTimeout(leave);
    clearInterval(watch);
    sizes.disconnect();
    sight.disconnect();
    news.disconnect();
    calm.removeEventListener("change", wake);
    removeEventListener("online", look);
    removeEventListener("offline", look);
    box.removeEventListener("pointermove", point);
    box.removeEventListener("pointerleave", away);
    button.removeEventListener("click", retry);
  };
}

/* React */

export function TinCanNotice({
  online,
  pending = 0,
  check,
  onChange,
  onRetry,
  offlineText,
  onlineText,
  retryLabel = "Try now",
  stay,
  paused = false,
  className,
  style,
}: TinCanNoticeOptions & {
  /** Leave it out to follow the browser. */
  online?: boolean;
  /** Changes that wait to be sent. The notice stays until this is 0. */
  pending?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLElement>(null);
  // The notice reads this as it goes.
  const live = useRef<TinCanNoticeOptions>({});
  useEffect(() => {
    const words = { offlineText, onlineText, retryLabel };
    Object.assign(live.current, { check, onChange, onRetry, stay, paused, ...words });
  });
  useEffect(() => mountTinCanNotice(box.current!, live.current), []);
  return (
    <section
      ref={box}
      aria-label="Connection"
      data-slot="tin-can-notice"
      data-online={online}
      data-pending={pending}
      // A change here looks at everything again.
      data-tins={[retryLabel, stay, paused].join(" ")}
      className={className}
      style={{
        width: 600,
        maxWidth: "100%",
        fontSize: 17,
        fontWeight: 500,
        lineHeight: 1.4,
        letterSpacing: "-0.01em",
        textAlign: "center",
        ...style,
      }}
    >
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
      <div
        data-card=""
        style={{
          display: "none",
          boxSizing: "border-box",
          padding: "12px 12px 20px",
          borderRadius: 26,
          background: "#2447E0",
          boxShadow: "0 18px 40px -16px rgba(10,26,122,0.8)",
          color: "#FFFFFF",
        }}
      >
        <canvas
          aria-hidden="true"
          style={{ display: "block", width: "100%", aspectRatio: `${W} / ${H}` }}
        />
        <p
          data-words=""
          aria-hidden="true"
          style={{ margin: "4px 12px 0", color: "inherit", textWrap: "balance" }}
        />
        <button
          type="button"
          style={{
            minHeight: 44,
            margin: "12px auto 0",
            padding: "0 16px",
            border: 0,
            borderRadius: 12,
            background: "#FFD43B",
            color: "#131F6B",
            font: "inherit",
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: "inherit",
            cursor: "pointer",
          }}
        >
          {retryLabel}
        </button>
      </div>
    </section>
  );
}
