"use client";

// Kettle loader from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useId, useRef } from "react";

interface KettleLoaderOptions {
  /** The words under the kettle while it heats up. */
  label?: string;
  doneLabel?: string;
  errorLabel?: string;
  /** Pours a glass of chai at the end. Without it, the whistle is the end. */
  pour?: boolean;
  /** Boiling, a whistle and pouring. Browsers only allow it after a click on the page. */
  sound?: boolean;
  /** Called after the last bit of animation. */
  onFinish?: () => void;
  /** Holds everything still. */
  paused?: boolean;
}

const TAU = Math.PI * 2;
const W = 440;
const H = 470;
/** The middle of the kettle on the stove, the end of its spout from there, and the glass. */
const HOME = { x: 188, y: 330 };
const TIP = { x: 143, y: -56 };
const GLASS = { x: 378, y: 446 };
/** Seconds after it boils. */
const WHISTLE = 1.7;
const LIFT = 1.7;
const POUR = 2.45;
const STOP = 3.75;
const BACK = 4;
const END = 5.4;

type Pen = CanvasRenderingContext2D;
type Point = [x: number, y: number];

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};

/** An empty page to draw on. */
function sheet(w: number, h: number) {
  const page = document.createElement("canvas");
  page.width = Math.ceil(w);
  page.height = Math.ceil(h);
  return [page, page.getContext("2d", { willReadFrequently: true })!] as const;
}

/** A CSS colour as red, green and blue, whatever way it's written. */
function toRGB(color: string) {
  const [, c] = sheet(1, 1);
  c.fillStyle = color;
  c.fillRect(0, 0, 1, 1);
  return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
}

// ---- The kettle. It is painted once.

/** Pixels in the painting for each one in the picture. */
const FINE = 2.5;
/** How wide the kettle and its lid are, from top to bottom. */
const BODY: Point[] = [
  [0, 50],
  [6, 58],
  [24, 78],
  [52, 94],
  [84, 99],
  [116, 95],
  [138, 87],
  [148, 82],
  [152, 77],
];
const LID: Point[] = [
  [0, 9],
  [4, 20],
  [11, 34],
  [19, 45],
  [25, 51],
  [29, 52],
  [32, 50],
];

/** The width at height `y`, on a smooth line through the points. */
function along(points: Point[], y: number) {
  let i = 0;
  while (i < points.length - 2 && points[i + 1][0] < y) i++;
  const p0 = points[Math.max(i - 1, 0)];
  const p1 = points[i];
  const p2 = points[i + 1];
  const p3 = points[Math.min(i + 2, points.length - 1)];
  const t = clamp((y - p1[0]) / (p2[0] - p1[0]));
  const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0])) * (p2[0] - p1[0]);
  const m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0])) * (p2[0] - p1[0]);
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * p1[1] +
    (t3 - 2 * t2 + t) * m1 +
    (3 * t2 - 2 * t3) * p2[1] +
    (t3 - t2) * m2
  );
}

/** Wraps flat artwork round a turned shape, and lights it like glossy enamel. */
function turn(points: Point[], tall: number, wide: number, art: HTMLCanvasElement) {
  const [page, c] = sheet(wide * 2 * FINE, tall * FINE);
  const image = c.createImageData(page.width, page.height);
  const paint = art.getContext("2d")!.getImageData(0, 0, art.width, art.height).data;
  const room = [70, 190, 200];
  for (let py = 0; py < page.height; py++) {
    const y = py / FINE;
    const r = along(points, y);
    const slope = along(points, y + 0.5) - along(points, y - 0.5);
    const row = clamp(Math.floor((y / tall) * art.height), 0, art.height - 1);
    for (let px = 0; px < page.width; px++) {
      const x = px / FINE - wide;
      const edge = clamp((r - Math.abs(x)) * FINE);
      if (!edge) continue;
      const around = clamp(x / r, -0.999, 0.999);
      const length = Math.hypot(1, slope);
      const nx = around / length;
      const ny = -slope / length;
      const nz = Math.sqrt(1 - around * around) / length;
      const column = Math.floor((Math.asin(around) / Math.PI + 0.5) * art.width);
      const from = (row * art.width + clamp(column, 0, art.width - 1)) * 4;
      const shade = 0.36 + clamp(nx * -0.5 + ny * -0.62 + nz * 0.6) * 0.78;
      // A window to the left, a softer one to the right, and the edge catching the room.
      const rx = 2 * nz * nx;
      const ry = 2 * nz * ny;
      const bar = Math.abs(rx + 0.72) < 0.018 ? 0.35 : 1;
      const pane =
        clamp((0.2 - Math.abs(rx + 0.72)) * 14) * clamp((0.3 - Math.abs(ry + 0.36)) * 12) * bar;
      const soft = clamp(1 - Math.hypot(rx - 0.86, ry + 0.1) * 2.6) * 0.3;
      const rim = (1 - nz) ** 3 * 0.42;
      const at = (py * page.width + px) * 4;
      for (let k = 0; k < 3; k++) {
        image.data[at + k] = paint[from + k] * shade + 255 * (pane * 0.82 + soft) + room[k] * rim;
      }
      image.data[at + 3] = edge * 255;
    }
  }
  c.putImageData(image, 0, 0);
  return page;
}

function disc(c: Pen, x: number, y: number, r: number, color: string | CanvasGradient) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}

/** Rings of petals, from the outside in. The last colour is the middle. */
function flower(c: Pen, x: number, y: number, r: number, colors: string[]) {
  colors.slice(0, -1).forEach((color, ring) => {
    const petals = 10 - ring * 2;
    const long = r * (1 - ring * 0.29);
    for (let i = 0; i < petals; i++) {
      c.save();
      c.translate(x, y);
      c.rotate((i / petals) * TAU + ring * 0.3);
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(long * 0.42, -long * 0.35, long * 0.3, -long * 0.95, 0, -long);
      c.bezierCurveTo(-long * 0.3, -long * 0.95, -long * 0.42, -long * 0.35, 0, 0);
      c.fill();
      // The painter's dark stroke down the middle.
      c.strokeStyle = "rgba(74,6,48,0.5)";
      c.lineWidth = r * 0.035;
      c.beginPath();
      c.moveTo(0, -long * 0.3);
      c.lineTo(0, -long * 0.72);
      c.stroke();
      c.restore();
    }
  });
  disc(c, x, y, r * 0.17, colors[colors.length - 1]);
}

function leaf(c: Pen, x: number, y: number, long: number, angle: number, color: string) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(long * 0.5, -long * 0.42, long, 0);
  c.quadraticCurveTo(long * 0.5, long * 0.42, 0, 0);
  c.fill();
  c.strokeStyle = "rgba(255,255,255,0.75)";
  c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(long * 0.12, 0);
  c.lineTo(long * 0.8, 0);
  c.stroke();
  c.restore();
}

/** Truck art: a big flower, leaves and bands of dots, on pink enamel. */
function paintBody() {
  const [w, h] = [310, 152];
  const [art, c] = sheet(w * FINE, h * FINE);
  c.scale(FINE, FINE);
  c.fillStyle = "#E3186B";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#FFC21F";
  c.fillRect(0, 0, w, 13);
  c.fillRect(0, 128, w, 24);
  for (let x = 0; x < w; x += 15.5) {
    c.fillStyle = "#12867C";
    c.beginPath();
    c.arc(x + 7.75, 13, 7.75, 0, Math.PI);
    c.fill();
    disc(c, x + 7.75, 15.5, 2.2, "#FFF1D6");
    disc(c, x, 27, 1.7, "#FFF1D6");
    c.fillStyle = "#1B3FA0";
    c.beginPath();
    c.moveTo(x, 138);
    c.lineTo(x + 7.75, 131);
    c.lineTo(x + 15.5, 138);
    c.lineTo(x + 7.75, 145);
    c.fill();
    c.fillStyle = "#FFF1D6";
    c.fillRect(x + 6.3, 136.6, 2.9, 2.9);
  }
  c.fillRect(0, 125, w, 3);
  for (const x of [155, 32, 278]) {
    for (const side of [1, -1]) {
      for (const [dx, dy, angle] of [
        [24, -10, -0.5],
        [27, 7, 0.25],
        [18, 23, 0.9],
      ]) {
        const color = Math.abs(dy) > 9 ? "#12867C" : "#7CC242";
        leaf(c, x + dx * side, 77 + dy, 31, side > 0 ? angle : Math.PI - angle, color);
      }
    }
    flower(c, x, 77, 38, ["#FFF1D6", "#FF8A1F", "#FFC21F", "#1B3FA0"]);
  }
  for (const x of [94, 216]) {
    flower(c, x, 92, 14, ["#6FD0F2", "#FFF1D6", "#E3186B"]);
    flower(c, x, 52, 10, ["#FFC21F", "#FFF1D6", "#E3186B"]);
  }
  return art;
}

function paintLid() {
  const [art, c] = sheet(320, 64);
  c.fillStyle = "#1F9E92";
  c.fillRect(0, 0, 320, 64);
  c.fillStyle = "#FFC21F";
  c.fillRect(0, 48, 320, 16);
  for (let x = 0; x < 320; x += 32) {
    disc(c, x + 16, 36, 7, "#FFF1D6");
    disc(c, x + 16, 36, 3.4, "#E3186B");
    disc(c, x, 56, 4, "#E3186B");
  }
  return art;
}

/** A curve from `a` to `d`, pulled towards `b` and `c`. */
const bend =
  (a: Point, b: Point, c: Point, d: Point) =>
  (t: number): Point => {
    const s = 1 - t;
    const at = (k: 0 | 1) =>
      s ** 3 * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t ** 3 * d[k];
    return [at(0), at(1)];
  };

/** A bent tube, in thin slices with light across each. The colours are shine, middle and shadow. */
function tube(
  c: Pen,
  path: (t: number) => Point,
  wide: (t: number) => number,
  [shine, middle, shadow]: string[],
) {
  const slices = 130;
  for (let i = 0; i < slices; i++) {
    const t = i / slices;
    const [x, y] = path(t);
    const [x2, y2] = path(t + 1.6 / slices);
    const long = Math.hypot(x2 - x, y2 - y) || 1;
    const nx = (-(y2 - y) / long) * wide(t);
    const ny = ((x2 - x) / long) * wide(t);
    // The bright side faces the window.
    const flip = nx * -0.5 + ny * -0.8 > 0 ? 1 : -1;
    const g = c.createLinearGradient(x + nx * flip, y + ny * flip, x - nx * flip, y - ny * flip);
    g.addColorStop(0, middle);
    g.addColorStop(0.2, middle);
    g.addColorStop(0.3, shine);
    g.addColorStop(0.4, middle);
    g.addColorStop(1, shadow);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x + nx, y + ny);
    c.lineTo(x2 + nx, y2 + ny);
    c.lineTo(x2 - nx, y2 - ny);
    c.lineTo(x - nx, y - ny);
    c.fill();
  }
}

const BRASS = ["#FFF6CF", "#F0B32E", "#8A5410"];

function paintKettle() {
  const [body, c] = sheet(360 * FINE, 260 * FINE);
  c.scale(FINE, FINE);
  c.translate(180, 165);
  const spout = bend([74, 40], [122, 34], [104, -30], [137, -49]);
  const mouth = bend([131, -45], [135, -48], [139, -52], [143, -56]);
  const handle = bend([-66, -52], [-78, -164], [78, -164], [66, -52]);
  tube(c, spout, (t) => mix(21, 8.5, Math.sqrt(t)), ["#FF9CC4", "#E3186B", "#7A0A3C"]);
  tube(c, mouth, () => 10.5, BRASS);
  const grip = ["#A8F0E0", "#12867C", "#06433E"];
  tube(c, handle, (t) => (t > 0.24 && t < 0.76 ? 9.5 : 5), grip);
  for (const t of [0.24, 0.76]) {
    tube(
      c,
      (s) => handle(t - 0.018 + s * 0.036),
      () => 10.5,
      BRASS,
    );
  }
  c.drawImage(turn(BODY, 152, 101, paintBody()), -101, -74, 202, 152);
  // Where the spout meets the body.
  c.fillStyle = "rgba(70,0,34,0.2)";
  c.beginPath();
  c.ellipse(83, 30, 7, 25, 0.12, 0, TAU);
  c.fill();
  for (const x of [-66, 66]) {
    const stud = c.createRadialGradient(x - 2, -54, 1, x, -52, 9);
    stud.addColorStop(0, BRASS[0]);
    stud.addColorStop(0.4, BRASS[1]);
    stud.addColorStop(1, BRASS[2]);
    disc(c, x, -52, 8, stud);
  }

  const [lid, l] = sheet(120 * FINE, 60 * FINE);
  l.scale(FINE, FINE);
  l.drawImage(turn(LID, 32, 54, paintLid()), 6, 24, 108, 32);
  const knob = l.createRadialGradient(56, 11, 1, 60, 15, 12);
  knob.addColorStop(0, "#FFFFFF");
  knob.addColorStop(0.3, "#FFC21F");
  knob.addColorStop(1, "#A85B0A");
  disc(l, 60, 15, 10, knob);
  return { body, lid };
}

let painted: ReturnType<typeof paintKettle> | undefined;

// ---- The steam. It is a grid of small cells that air carries along.

const CELL = 2.4;
const COLS = Math.ceil(W / CELL);
const ROWS = Math.ceil(420 / CELL);

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  strong: number;
  life: number;
}

/** Swirls that rise with the air: how close together across and down, how strong, how fast. */
const SWIRLS = [
  { across: 0.021, down: 0.03, strong: 520, rise: 26, seed: 0 },
  { across: 0.052, down: 0.046, strong: 170, rise: 34, seed: 2.1 },
  { across: 0.094, down: 0.083, strong: 58, rise: 42, seed: 4.4 },
];

class Steam {
  private now = new Float32Array(COLS * ROWS);
  private old = new Float32Array(COLS * ROWS);
  private mask = new Float32Array(COLS * ROWS);
  private puffs: Puff[] = [];
  private pad = sheet(COLS, ROWS);
  private stencil = sheet(COLS, ROWS);
  private image = this.pad[1].createImageData(COLS, ROWS);
  private written = "";
  /** Seconds left in which the last number clears away. */
  private clearing = 0;

  /** What the steam should write: a number, "tick", or nothing. */
  write(text: string, font: string) {
    if (text + font === this.written) return;
    this.written = text + font;
    this.clearing = 0.32;
    const c = this.stencil[1];
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, COLS, ROWS);
    c.scale(1 / CELL, 1 / CELL);
    if (text === "tick") {
      c.lineWidth = 22;
      c.lineCap = c.lineJoin = "round";
      c.beginPath();
      c.moveTo(168, 92);
      c.lineTo(204, 126);
      c.lineTo(272, 48);
      c.stroke();
    } else if (text) {
      c.textAlign = "center";
      c.font = `800 134px ${font}`;
      c.fillText(text, W / 2, 136);
    }
    const pixels = c.getImageData(0, 0, COLS, ROWS).data;
    for (let i = 0; i < this.mask.length; i++) this.mask[i] = pixels[i * 4 + 3] / 255;
  }

  puff(puff: Puff) {
    if (this.puffs.length < 160) this.puffs.push(puff);
  }

  step(dt: number, time: number, wild: number, gather: number) {
    [this.now, this.old] = [this.old, this.now];
    const { now, old, mask } = this;
    // The swirls come from one smooth field, so the steam never piles up.
    const tables = SWIRLS.map(({ across, down, strong, rise, seed }) => {
      const table = {
        sinX: new Float32Array(COLS),
        cosX: new Float32Array(COLS),
        sinY: new Float32Array(ROWS),
        cosY: new Float32Array(ROWS),
      };
      for (let x = 0; x < COLS; x++) {
        const f = x * CELL * across + seed + Math.sin(time * 0.31 + seed) * 1.4;
        table.sinX[x] = Math.sin(f) * strong * down;
        table.cosX[x] = Math.cos(f) * strong * across;
      }
      for (let y = 0; y < ROWS; y++) {
        const f = (y * CELL + time * rise) * down + seed * 2;
        table.sinY[y] = Math.sin(f);
        table.cosY[y] = Math.cos(f);
      }
      return table;
    });
    const [a, b, c] = tables;
    const scale = dt / CELL;
    const fade = Math.exp(-dt * (0.85 + wild * 0.5));
    const swirl = 0.62 + wild * 0.6;
    this.clearing = Math.max(this.clearing - dt, 0);
    const clear = this.clearing > 0 ? Math.exp(-dt * 6.5) : 1;
    for (let y = 0; y < ROWS; y++) {
      const py = y * CELL;
      const up = 20 + clamp((py - 120) / 160) * 46;
      const pull = clamp((py - 110) / 60) * clamp((300 - py) / 60) * gather;
      for (let x = 0; x < COLS; x++) {
        const i = y * COLS + x;
        const u =
          (a.sinX[x] * a.cosY[y] + b.sinX[x] * b.cosY[y] + c.sinX[x] * c.cosY[y]) * swirl +
          (W / 2 - x * CELL) * 0.55 * pull;
        const v =
          -(a.cosX[x] * a.sinY[y] + b.cosX[x] * b.sinY[y] + c.cosX[x] * c.sinY[y]) * swirl - up;
        // Looks back to where this bit of air came from.
        const fromX = clamp(x - u * scale, 0, COLS - 1.001);
        const fromY = clamp(y - v * scale, 0, ROWS - 1.001);
        const ix = fromX | 0;
        const iy = fromY | 0;
        const tx = fromX - ix;
        const j = iy * COLS + ix;
        const above = old[j] + (old[j + 1] - old[j]) * tx;
        const below = old[j + COLS] + (old[j + COLS + 1] - old[j + COLS]) * tx;
        let n = (above + (below - above) * (fromY - iy)) * fade;
        const want = mask[i];
        if (py < 142 && py > 34) n *= clear + (1 - clear) * want;
        if (want > 0.02 && n < want) n += (want * 1.12 - n) * Math.min(want * dt * 15, 1);
        // It thins out before the edge of the picture, so it is never cut off.
        const near = Math.min(y - 1, x - 1, COLS - 2 - x);
        if (near < 14) n *= near < 1 ? 0 : Math.exp(-dt * (14 - near) * 1.1);
        now[i] = n;
      }
    }
    const slow = Math.exp(-dt * 2.6);
    for (const p of this.puffs) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= slow;
      p.vy *= slow;
      p.r += dt * 26;
      const r = p.r / CELL;
      const [px, py] = [p.x / CELL, p.y / CELL];
      const add = p.strong * clamp(p.life * 4) * dt * 60;
      for (let y = Math.max(Math.floor(py - r), 0); y <= Math.min(py + r, ROWS - 1); y++) {
        for (let x = Math.max(Math.floor(px - r), 0); x <= Math.min(px + r, COLS - 1); x++) {
          const q = 1 - ((x - px) ** 2 + (y - py) ** 2) / (r * r);
          const i = y * COLS + x;
          if (q > 0) now[i] = Math.min(now[i] + q * q * add, 1.5);
        }
      }
    }
    this.puffs = this.puffs.filter((p) => p.life > 0);
  }

  /** For people who asked for less motion: only the writing. */
  still() {
    this.puffs = [];
    this.now.set(this.mask);
  }
  clean() {
    return !this.now.some((n) => n > 0.02);
  }

  draw(c: Pen, [r, g, b]: number[]) {
    const { data } = this.image;
    for (let i = 0; i < this.now.length; i++) {
      const n = clamp(this.now[i]);
      data[i * 4] = r;
      data[i * 4 + 1] = g;
      data[i * 4 + 2] = b;
      data[i * 4 + 3] = n * (0.35 + 0.65 * n) * 246;
    }
    this.pad[1].putImageData(this.image, 0, 0);
    c.imageSmoothingQuality = "high";
    c.drawImage(this.pad[0], 0, 0, COLS * CELL, ROWS * CELL);
  }
}

// ---- The sound. It is made here, so there is no file to load.

class Sound {
  private audio?: AudioContext;
  private boil?: GainNode;
  private whistle?: GainNode;
  private pour?: GainNode;
  private tones: AudioParam[] = [];

  /** Browsers only allow sound after a click, a tap or a key. */
  start() {
    if (this.audio) {
      if (this.audio.state === "suspended") this.audio.resume().catch(() => {});
      return;
    }
    if (!navigator.userActivation?.hasBeenActive) return;
    const a = (this.audio = new AudioContext());
    const hiss = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const silent = () => {
      const gain = a.createGain();
      gain.gain.value = 0;
      gain.connect(a.destination);
      return gain;
    };
    const through = (type: BiquadFilterType, frequency: number, Q: number) => {
      const source = new AudioBufferSourceNode(a, { buffer: hiss, loop: true });
      const gain = silent();
      source.connect(new BiquadFilterNode(a, { type, frequency, Q })).connect(gain);
      source.start();
      return gain;
    };
    this.boil = through("lowpass", 420, 1);
    this.pour = through("bandpass", 1300, 1.4);
    this.whistle = silent();
    // Two notes a third apart, like a whistle with two holes.
    for (const [ratio, level] of [
      [1, 0.6],
      [1.26, 0.35],
    ]) {
      const tone = new OscillatorNode(a, { frequency: 1250 * ratio });
      tone.connect(new GainNode(a, { gain: level })).connect(this.whistle);
      tone.start();
      this.tones.push(tone.frequency);
    }
  }
  set(boil: number, whistle: number, pour: number) {
    if (!this.audio) return;
    const now = this.audio.currentTime;
    this.boil!.gain.setTargetAtTime(boil * 0.1, now, 0.1);
    this.whistle!.gain.setTargetAtTime(whistle * 0.045, now, 0.07);
    this.pour!.gain.setTargetAtTime(pour * 0.05, now, 0.05);
    this.tones.forEach((tone, i) => {
      tone.setTargetAtTime((1250 + whistle * 1000) * (i ? 1.26 : 1), now, 0.16);
    });
  }
  close() {
    this.audio?.close().catch(() => {});
    this.audio = undefined;
  }
}

/**
 * Puts a kettle on in `box`. Set data-progress on `box` from 0 to 1 as you go, or leave it out if
 * you don't know, and data-error if it went wrong. Returns a function that removes the kettle.
 */
export function mountKettleLoader(box: HTMLElement, options: KettleLoaderOptions = {}): () => void {
  const canvas = box.querySelector("canvas")!;
  const c = canvas.getContext("2d")!;
  const bar = box.querySelector<HTMLElement>('[role="progressbar"]')!;
  const words = box.querySelector<HTMLElement>('[role="status"]')!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const kettle = (painted ??= paintKettle());
  const steam = new Steam();
  const sound = new Sound();
  const lid = { y: 0, v: 0, turn: 0 };

  let width = 0;
  let color = [255, 255, 255];
  let dark = true;
  let font = "";
  /** The progress on show, which glides to the real one. */
  let shown = 0;
  let fire = 0;
  /** Seconds since it boiled, or -1. */
  let after = -1;
  let told = false;
  /** Puffs of steam that are still to come. */
  let owed = 0;
  let time = 0;
  let last = 0;
  let frame = 0;
  let seen = false;
  let removed = false;

  const failed = () => box.dataset.error !== undefined && box.dataset.error !== "false";
  /** From 0 to 1, or nothing if it isn't known. */
  function progress() {
    const value = parseFloat(box.dataset.progress ?? "");
    return Number.isNaN(value) ? undefined : clamp(value);
  }

  // ---- The words, for everyone.
  function tell() {
    const now = progress();
    const { label = "Loading", doneLabel = "Ready", errorLabel = "It didn’t work" } = options;
    const text = failed() ? errorLabel : now === 1 ? doneLabel : label;
    if (words.textContent !== text) words.textContent = text;
    if (now === undefined) bar.removeAttribute("aria-valuenow");
    else bar.setAttribute("aria-valuenow", String(Math.floor(now * 100 + 0.001)));
  }

  /** Where the kettle is, and how far it leans. */
  function pose() {
    if (after < 0 || options.pour === false) return { ...HOME, turn: 0 };
    const up = ease((after - LIFT) / 0.6) * (1 - ease((after - BACK) / 0.8));
    const lean = ease((after - LIFT - 0.2) / 0.65) * (1 - ease((after - STOP) / 0.6));
    return {
      x: HOME.x + up * 24,
      y: HOME.y - Math.sin((up * Math.PI) / 2) * 34,
      turn: lean * 0.66,
    };
  }

  function writing(now: number | undefined, error: boolean, end: number) {
    if (error) return "";
    if (after < 0) return now === undefined ? "" : String(Math.floor(shown * 100 + 0.001));
    if (after < 0.8) return "100";
    return after > end - 0.5 ? "tick" : "";
  }

  function tick(at: number) {
    frame = 0;
    if (removed || !width) return;
    const still = calm.matches;
    const dt = options.paused || !last ? 0 : Math.min((at - last) / 1000, 0.034);
    last = at;
    time += dt;
    const now = progress();
    const want = now ?? 0;
    const error = failed();
    const pour = options.pour !== false;
    const end = pour ? END : WHISTLE;

    if (want < 1 && after >= 0) {
      // It starts again.
      after = -1;
      told = false;
      shown = 0;
    }
    if (want < shown - 0.02) shown = want;
    // The number glides, but is never far behind the real one.
    const speed = Math.max((want - shown) * 5, want === 1 ? 0.5 : 0.12);
    shown = still ? want : Math.min(shown + speed * dt, want);
    if (after < 0 && shown >= 1 && !error) after = still ? END + 1 : 0;
    if (after >= 0) after += dt;
    if (after > end && !told) {
      told = true;
      options.onFinish?.();
    }

    const heat = now === undefined ? 0.55 : shown;
    const boiled = after > WHISTLE - 0.2;
    const blow = after < 0 ? 0 : ease(after / 0.35) * (1 - ease((after - WHISTLE + 0.45) / 0.45));
    const flame = error || boiled ? 0 : 0.55 + heat * 0.45;
    fire += (flame - fire) * (still ? 1 : Math.min(dt * 5, 1));

    const place = pose();
    const [cos, sin] = [Math.cos(place.turn), Math.sin(place.turn)];
    const tip = {
      x: place.x + TIP.x * cos - TIP.y * sin,
      y: place.y + TIP.x * sin + TIP.y * cos,
    };
    steam.write(writing(now, error, end), font);
    if (still) steam.still();
    else if (dt) {
      const flow = after < 0 ? 5 + heat * 34 : blow * 90 + (boiled && after < LIFT + 0.3 ? 8 : 0);
      owed += error ? 0 : dt * flow;
      for (; owed > 1; owed--) {
        const spread = Math.random() - 0.5;
        const fast = blow > 0.05 ? 380 * blow : 40 + heat * 60;
        steam.puff({
          x: tip.x + 3,
          y: tip.y - 3,
          vx: fast * (0.6 + spread * 0.34),
          vy: -fast * (0.86 - spread * 0.3),
          r: 5 + blow * 3,
          strong: 0.05 + heat * 0.05 + blow * 0.015,
          life: 0.3 + blow * 0.35 + Math.random() * 0.2,
        });
      }
      // The glass steams too.
      if (pour && after > POUR + 0.5 && Math.random() < dt * 11) {
        const x = GLASS.x + (Math.random() - 0.5) * 22;
        steam.puff({ x, y: GLASS.y - 66, vx: 0, vy: -34, r: 5, strong: 0.05, life: 0.5 });
      }
      steam.step(dt, time, heat * 0.5 + blow, after < 0 ? 1 : 0);

      // The lid rattles once it gets hot, and jumps at the end.
      const push = error || boiled ? 0 : clamp((heat - 0.45) * 1.8) * 0.5 + blow;
      if (lid.y >= -0.01 && Math.random() < push * dt * 26) {
        lid.v = -(30 + push * 95 * Math.random());
        lid.turn = (Math.random() - 0.5) * 0.14 * push;
      }
      lid.v += 1100 * dt;
      lid.y = Math.min(lid.y + lid.v * dt, 0);
      if (lid.y === 0) {
        lid.v = lid.v > 60 ? -lid.v * 0.3 : 0;
        lid.turn *= 0.7;
      }
    }

    if (options.sound && dt && !still) {
      sound.start();
      const pouring = pour && after > POUR && after < STOP;
      sound.set(error || boiled ? 0 : heat * heat, blow, Number(pouring));
    } else sound.set(0, 0, 0);

    draw(place, tip, heat, blow, still);
    // Nothing moves any more once the fire is out and the steam is gone.
    const cold = error && fire < 0.01 && steam.clean();
    if (options.paused || still || cold) last = 0;
    else wake();
  }
  function wake() {
    if (seen && !removed) frame ||= requestAnimationFrame(tick);
  }
  function rest() {
    cancelAnimationFrame(frame);
    frame = last = 0;
    sound.set(0, 0, 0);
  }

  // ---- The picture.
  function draw(
    place: { x: number; y: number; turn: number },
    tip: { x: number; y: number },
    heat: number,
    blow: number,
    still: boolean,
  ) {
    const scale = Math.min(devicePixelRatio || 1, 2.5);
    const [w, h] = [Math.round(width * scale), Math.round(((width * H) / W) * scale)];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(w / W, 0, 0, w / W, 0, 0);
    drawStove();

    const shake = still || after > WHISTLE ? 0 : (heat ** 3 * 0.9 + blow * 2.2) * fire;
    c.save();
    c.translate(
      place.x + Math.sin(time * 71) * shake * 0.6,
      place.y - Math.abs(Math.sin(time * 37)) * shake,
    );
    c.rotate(place.turn + Math.sin(time * 53) * shake * 0.007);
    c.save();
    c.translate(0, lid.y - 73);
    c.rotate(lid.turn);
    c.drawImage(kettle.lid, -60, -52, 120, 60);
    c.restore();
    c.drawImage(kettle.body, -180, -165, 360, 260);
    c.restore();
    // The flame shines on the belly.
    if (fire > 0.02) {
      const glow = c.createRadialGradient(place.x, place.y + 84, 4, place.x, place.y + 84, 84);
      glow.addColorStop(0, `rgba(70,140,255,${fire * 0.42})`);
      glow.addColorStop(1, "rgba(70,140,255,0)");
      c.save();
      c.globalCompositeOperation = "lighter";
      c.fillStyle = glow;
      c.beginPath();
      c.ellipse(place.x, place.y + 58, 82, 19, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    if (options.pour !== false && after > LIFT - 0.7) drawChai(tip);
    steam.draw(c, color);
  }

  function drawStove() {
    const y = HOME.y + 78;
    c.fillStyle = "rgba(0,10,20,0.28)";
    c.beginPath();
    c.ellipse(HOME.x, 449, 118, 7, 0, 0, TAU);
    c.fill();
    if (fire > 0.01) {
      // A ring of gas flames.
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU + 0.1;
        const x = HOME.x + Math.cos(a) * 42;
        const base = 437 + Math.sin(a) * 3;
        const tall = (24 + Math.sin(time * 17 + i * 2.4) * 3 + Math.sin(time * 29 + i) * 2) * fire;
        const out = Math.cos(a) * 15 * fire;
        for (const [w, h, shade] of [
          [5.6, tall, "rgba(52,120,255,0.62)"],
          [3.4, tall * 0.66, "rgba(120,215,255,0.85)"],
          [1.6, tall * 0.34, "rgba(240,255,255,0.95)"],
        ] as const) {
          c.fillStyle = shade;
          c.beginPath();
          c.moveTo(x - w, base);
          c.quadraticCurveTo(x - w * 1.1 + out * 0.4, base - h * 0.55, x + out, base - h);
          c.quadraticCurveTo(x + w * 1.1 + out * 0.4, base - h * 0.55, x + w, base);
          c.fill();
        }
      }
    }
    const iron = c.createLinearGradient(0, y, 0, 450);
    iron.addColorStop(0, dark ? "#A2A2A2" : "#5C6270");
    iron.addColorStop(0.25, dark ? "#6B6B6B" : "#2B2F3A");
    iron.addColorStop(1, dark ? "#3A3A3A" : "#14161D");
    c.fillStyle = iron;
    c.beginPath();
    c.roundRect(HOME.x - 50, 437, 100, 12, 5);
    c.fill();
    c.fillRect(HOME.x - 104, y, 208, 5.5);
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(HOME.x + side * 92, y);
      c.lineTo(HOME.x + side * 103, y);
      c.lineTo(HOME.x + side * 110, 450);
      c.lineTo(HOME.x + side * 99, 450);
      c.fill();
    }
  }

  /** The stream, and a ribbed glass that slides in to catch it. */
  function drawChai(tip: { x: number; y: number }) {
    const come = ease((after - LIFT + 0.6) / 0.6);
    const x = GLASS.x + (1 - come) * 90;
    const base = GLASS.y;
    const tall = 66;
    const full = ease((after - POUR - 0.1) / (STOP - POUR)) * 0.8;
    const level = base - 6 - full * (tall - 8);
    const half = (y: number) => mix(17, 25, (base - y) / tall);
    const across = (reach: number, stops: [number, string][]) => {
      const g = c.createLinearGradient(x - reach, 0, x + reach, 0);
      for (const [at, shade] of stops) g.addColorStop(at, shade);
      return g;
    };
    c.save();
    c.globalAlpha = come;

    const start = clamp((after - POUR) / 0.22);
    const end = clamp((after - STOP) / 0.24);
    if (start > 0 && end < 1) {
      const from = { x: tip.x - 2, y: tip.y - 2 };
      const y0 = mix(from.y, level, end * end);
      const y1 = mix(from.y, level, start * start);
      const path = (y: number) =>
        from.x + (x - from.x) * Math.sqrt(clamp((y - from.y) / Math.max(level - from.y, 1)));
      const wide = (y: number) =>
        mix(5.2, 2.9, clamp((y - from.y) / 60)) + Math.sin(y * 0.16 - time * 38) * 0.45;
      c.fillStyle = across(5, [
        [0, "#8E4A1C"],
        [0.35, "#F0B070"],
        [1, "#A85C26"],
      ]);
      c.beginPath();
      for (let y = y0; y <= y1; y += 2) c.lineTo(path(y) - wide(y), y);
      for (let y = y1; y >= y0; y -= 2) c.lineTo(path(y) + wide(y), y);
      c.fill();
    }

    c.fillStyle = "rgba(0,10,20,0.28)";
    c.beginPath();
    c.ellipse(x, base + 1, 24, 4, 0, 0, TAU);
    c.fill();
    const shape = (from: number, to: number, inset: number) => {
      c.beginPath();
      c.moveTo(x - half(from) + inset, from);
      c.lineTo(x - half(to) + inset, to);
      c.quadraticCurveTo(x, to + 3, x + half(to) - inset, to);
      c.lineTo(x + half(from) - inset, from);
      c.closePath();
      c.fill();
    };
    c.fillStyle = across(25, [
      [0, "rgba(225,250,255,0.55)"],
      [0.2, "rgba(225,250,255,0.16)"],
      [0.8, "rgba(225,250,255,0.12)"],
      [1, "rgba(225,250,255,0.5)"],
    ]);
    shape(base - tall, base, 0);
    if (full > 0.01) {
      c.fillStyle = across(24, [
        [0, "#8A4517"],
        [0.3, "#D98B45"],
        [0.65, "#C2722F"],
        [1, "#7A3A12"],
      ]);
      shape(level, base - 5, 2.4);
      c.fillStyle = "#F2C48D";
      c.beginPath();
      c.ellipse(x, level, half(level) - 2.4, 3.6, 0, 0, TAU);
      c.fill();
    }
    c.lineWidth = 1.6;
    for (let i = -3; i <= 3; i++) {
      const k = Math.sin((i / 3.5) * (Math.PI / 2));
      const top = base - tall * 0.72;
      c.strokeStyle = i < 0 ? "rgba(255,255,255,0.42)" : "rgba(60,20,0,0.2)";
      c.beginPath();
      c.moveTo(x + k * half(top), top);
      c.lineTo(x + k * half(base - 5), base - 5);
      c.stroke();
    }
    c.strokeStyle = "rgba(240,253,255,0.85)";
    c.lineWidth = 1.8;
    c.beginPath();
    c.ellipse(x, base - tall, 25, 4.2, 0, 0, TAU);
    c.stroke();
    c.restore();
  }

  // ---- The page around it.
  /** The steam takes the colour of the text. The stove is grey if that is light. */
  function look() {
    const style = getComputedStyle(box);
    color = toRGB(style.color);
    dark = color[0] * 0.3 + color[1] * 0.6 + color[2] * 0.1 > 128;
    font = style.fontFamily;
    wake();
  }
  function news() {
    tell();
    // This runs within the click that turned the sound on, which some browsers insist on.
    if (options.sound) sound.start();
    look();
  }
  function allow() {
    if (options.sound) sound.start();
  }
  function hide() {
    if (document.hidden) rest();
    else wake();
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
  const theme = new MutationObserver(look);
  const changes = new MutationObserver(news);
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  sizes.observe(canvas);
  sight.observe(box);
  theme.observe(document.documentElement, { attributes: true });
  changes.observe(box, {
    attributeFilter: ["data-progress", "data-error", "data-kettle", "class", "style"],
  });
  scheme.addEventListener("change", look);
  calm.addEventListener("change", wake);
  document.addEventListener("visibilitychange", hide);
  document.addEventListener("click", allow);
  document.addEventListener("keyup", allow);
  look();
  tell();
  // Web fonts can arrive late: write the number again once they are here.
  document.fonts?.load(`800 134px ${font}`, "0123456789").then(
    () => {
      steam.write("", "");
      wake();
    },
    () => {},
  );

  return () => {
    removed = true;
    cancelAnimationFrame(frame);
    sound.close();
    sizes.disconnect();
    sight.disconnect();
    theme.disconnect();
    changes.disconnect();
    scheme.removeEventListener("change", look);
    calm.removeEventListener("change", wake);
    document.removeEventListener("visibilitychange", hide);
    document.removeEventListener("click", allow);
    document.removeEventListener("keyup", allow);
  };
}

/* React */

export function KettleLoader({
  progress,
  label = "Loading",
  doneLabel = "Ready",
  error = false,
  errorLabel = "It didn’t work",
  pour = true,
  sound = false,
  onFinish,
  paused = false,
  className,
  style,
}: KettleLoaderOptions & {
  /** From 0 to 1. Leave it out when you don't know. */
  progress?: number;
  /** Puts the flame out. */
  error?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  // The kettle reads this as it goes.
  const live = useRef<KettleLoaderOptions>({});
  useEffect(() => {
    const words = { label, doneLabel, errorLabel };
    Object.assign(live.current, { pour, sound, onFinish, paused, ...words });
  });
  useEffect(() => mountKettleLoader(box.current!, live.current), []);
  return (
    <div
      ref={box}
      data-slot="kettle-loader"
      data-progress={progress}
      data-error={error || undefined}
      // A change here wakes the kettle.
      data-kettle={[label, doneLabel, errorLabel, pour, sound, paused].join(" ")}
      className={className}
      style={{
        width: 360,
        maxWidth: "100%",
        fontSize: 22,
        fontWeight: 600,
        lineHeight: 1.3,
        letterSpacing: "-0.02em",
        textAlign: "center",
        ...style,
      }}
    >
      <div role="progressbar" aria-labelledby={id} aria-valuemin={0} aria-valuemax={100}>
        <canvas
          aria-hidden="true"
          style={{ display: "block", width: "100%", aspectRatio: `${W} / ${H}` }}
        />
      </div>
      <p id={id} role="status" style={{ minHeight: "1.3em", margin: "8px 0 0" }}>
        {label}
      </p>
    </div>
  );
}
