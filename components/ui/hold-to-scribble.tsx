"use client";

// Hold to scribble from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

interface HoldToScribbleOptions {
  /** Runs once, when the button has been held long enough. */
  onDelete?: () => void;
  /** How long to hold, in seconds. */
  duration?: number;
  /** What the button is called once it is gone. */
  doneLabel?: string;
  /** Draws a fresh button after this many milliseconds. Leave out to stay deleted. */
  resetAfter?: number;
  /** Lets the pencil draw the button when it first comes into view. */
  drawIn?: boolean;
  /** Colour of the button, the ring and the tick. */
  color?: string;
  /** Colour of the icon, the words and the scribble. */
  ink?: string;
}

const TAU = Math.PI * 2;
const clamp = (n: number) => Math.min(Math.max(n, 0), 1);
const smooth = (n: number) => n * n * (3 - 2 * n);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Progress of `n` between `from` and `to`, from 0 to 1. */
const part = (n: number, from: number, to: number) => clamp((n - from) / (to - from));
/** A steady "random" number from 0 to 1, so the drawing is the same every time. */
const noise = (i: number) => {
  const n = Math.sin(i * 127.1 + 3.7) * 43758.5453;
  return n - Math.floor(n);
};
/** The same, but gliding between whole numbers: a hand wobbles, it does not jump. */
const wobble = (n: number, seed: number) => {
  const i = Math.floor(n);
  return mix(noise(i + seed), noise(i + 1 + seed), smooth(n - i)) - 0.5;
};

type Point = { x: number; y: number };
type Path = Point[];
type Colors = { color: string; ink: string };

/** Turns a drawing function into evenly spaced points, so the pencil moves at a steady speed. */
function trace(draw: (t: number) => Point, count: number): Path {
  const raw = Array.from({ length: count * 4 + 1 }, (_, i) => draw(i / (count * 4)));
  const at = [0];
  for (let i = 1; i < raw.length; i++) {
    at.push(at[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y));
  }
  const total = at[at.length - 1];
  let k = 0;
  return Array.from({ length: count + 1 }, (_, i) => {
    const want = (i / count) * total;
    while (k < at.length - 2 && at[k + 1] < want) k++;
    const t = clamp((want - at[k]) / (at[k + 1] - at[k] || 1));
    return { x: mix(raw[k].x, raw[k + 1].x, t), y: mix(raw[k].y, raw[k + 1].y, t) };
  });
}

const pointAt = (path: Path, t: number): Point => {
  const n = clamp(t) * (path.length - 1);
  const i = Math.min(Math.floor(n), path.length - 2);
  return { x: mix(path[i].x, path[i + 1].x, n - i), y: mix(path[i].y, path[i + 1].y, n - i) };
};

/** Every line of the drawing, measured from the button's centre. */
type Sheet = {
  /** The finished button, ready to stamp. */
  face: HTMLCanvasElement;
  layer: HTMLCanvasElement;
  grain: CanvasPattern;
  tooth: CanvasPattern;
  outline: Path;
  hatch: Path;
  shade: Path;
  bin: Path[];
  writing: Path;
  letters: { char: string; x: number; y: number; tilt: number }[];
  font: string;
  scribble: Path;
  rub: Path;
  ring: Path;
  tick: Path;
  width: number;
  height: number;
  radius: number;
  ratio: number;
};

// The canvas is bigger than the button, so the pencil has room to move.
// All of these are in button heights.
const SPACE = { above: 2.4, beside: 2, tall: 5 };
const ORIGIN = SPACE.above + 0.5;
const LENGTH = 2.05;
const THICK = 0.21;

/** The bin, one pencil stroke at a time, on a 24 by 24 grid. */
const BIN = [
  [
    [2.6, 6.8],
    [12, 6],
    [21.6, 6.4],
  ],
  [
    [8.6, 6],
    [9.2, 3],
    [12, 2.5],
    [15, 3],
    [15.4, 6],
  ],
  [
    [5, 7],
    [5.8, 14],
    [6.6, 21],
    [12, 21.8],
    [17.6, 21],
    [18.4, 14],
    [19.2, 6.8],
  ],
  [
    [9.6, 10.6],
    [10, 17.6],
  ],
  [
    [14.4, 10.4],
    [14, 17.8],
  ],
];

/** Little holes that make a stroke look waxy, like pencil catching on rough paper. */
function speckle(c: CanvasRenderingContext2D, count: number, big: number, seed: number) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 160;
  const g = tile.getContext("2d")!;
  for (let i = 0; i < count; i++) {
    g.fillStyle = `rgba(0,0,0,${0.2 + noise(i + seed) * 0.65})`;
    const size = 0.7 + noise(i + seed + 0.31) * big;
    g.fillRect(noise(i + seed + 0.57) * 160, noise(i + seed + 0.83) * 160, size, size);
  }
  return c.createPattern(tile, "repeat")!;
}

/** Plans the whole drawing for a button of this size, with these words. */
function prepare(
  target: HTMLCanvasElement,
  button: HTMLElement,
  text: HTMLElement,
  ratio: number,
  colors: Colors,
): Sheet {
  const width = button.offsetWidth;
  const height = button.offsetHeight;
  const radius = height * 0.3;
  const blank = () => {
    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;
    return canvas;
  };
  const face = blank();
  const c = face.getContext("2d")!;

  // The outline goes round twice, never quite in the same place.
  const w = width / 2 - 1;
  const h = height / 2 - 1;
  const straightX = 2 * (w - radius);
  const straightY = 2 * (h - radius);
  const arc = (Math.PI / 2) * radius;
  const edge = (d: number): Point => {
    const sides = [straightX, arc, straightY, arc, straightX, arc, straightY, arc];
    let k = 0;
    while (d > sides[k] && k < 7) d -= sides[k++];
    const a = d / radius;
    const x = w - radius;
    const y = h - radius;
    const corner = (cx: number, cy: number, from: number) => ({
      x: cx + Math.cos(from + a) * radius,
      y: cy + Math.sin(from + a) * radius,
    });
    return [
      () => ({ x: -x + d, y: -h }),
      () => corner(x, -y, -Math.PI / 2),
      () => ({ x: w, y: -y + d }),
      () => corner(x, y, 0),
      () => ({ x: x - d, y: h }),
      () => corner(-x, y, Math.PI / 2),
      () => ({ x: -w, y: y - d }),
      () => corner(-x, -y, Math.PI),
    ][k]();
  };
  const around = 2 * (straightX + straightY) + 4 * arc;
  const outline = trace((t) => {
    const lap = t * 2.06;
    const at = edge(((lap % 1) * around + around * 0.03) % around);
    const second = lap > 1 ? 1 : 0;
    return {
      x: at.x * (1 + second * 0.008) + wobble(lap * 9, 700 + second * 31) * height * 0.07,
      y: at.y * (1 + second * 0.03) + wobble(lap * 9, 800 + second * 31) * height * 0.075,
    };
  }, 520);

  // Colouring in: one long zigzag, then a second one that deepens the lower edge.
  const strokes = Math.round(width / (height * 0.054));
  const hatch = trace((t) => {
    const beat = t * strokes;
    const row = Math.floor(beat);
    const swing = 1 - Math.abs((beat % 2) - 1) * 2;
    const y = swing * height * (0.47 + (noise(row + 900) - 0.5) * 0.09);
    return { x: mix(-w - height * 0.2, w + height * 0.2, t) - y * 0.55, y };
  }, 760);
  const shade = trace((t) => {
    const beat = t * strokes * 0.8;
    const swing = 1 - Math.abs((beat % 2) - 1) * 2;
    const y = height * (0.33 + swing * (0.13 + noise(Math.floor(beat) + 950) * 0.06));
    return { x: mix(w + height * 0.1, -w - height * 0.1, t) - y * 0.55, y };
  }, 420);

  // The icon sits in the button's left padding.
  const size = (height * 0.44) / 24;
  const ix = height * 0.38 - width / 2;
  const iy = height * -0.22;
  const bin = BIN.map((points, k) => {
    const seed = 1000 + k * 20;
    return trace((t) => {
      const n = t * (points.length - 1);
      const i = Math.min(Math.floor(n), points.length - 2);
      return {
        x: ix + size * (mix(points[i][0], points[i + 1][0], n - i) + wobble(t * 4, seed) * 1.1),
        y: iy + size * (mix(points[i][1], points[i + 1][1], n - i) + wobble(t * 4, seed + 9) * 1.1),
      };
    }, 22);
  });

  // Each letter sits a little crooked, the way handwriting does.
  const css = getComputedStyle(text);
  const font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  c.font = font;
  const words = text.textContent ?? "";
  const m = c.measureText(words);
  const line = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
  const left = text.offsetLeft - width / 2;
  const baseline =
    text.offsetTop + (text.offsetHeight - line) / 2 + m.fontBoundingBoxAscent - height / 2;
  const chars = [...words];
  const letters = chars.map((char, i) => ({
    char,
    x: left + c.measureText(chars.slice(0, i).join("")).width,
    y: baseline + (noise(i + 1400) - 0.5) * height * 0.055,
    tilt: (noise(i + 1500) - 0.5) * 0.12,
  }));
  const writing = trace(
    (t) => ({
      x: left + t * m.width,
      y: baseline - height * (0.14 + Math.sin(t * chars.length * 1.5 * TAU) * 0.13),
    }),
    160,
  );

  // Across and back again, in slanted zigzags that get tighter on the way back.
  const swings = Math.max(5, Math.round(width / height / 0.36));
  const reach = width / 2 - height * 0.12;
  const scribble = trace((t) => {
    const back = t > 0.46;
    const u = back ? (t - 0.46) / 0.54 : t / 0.46;
    const beat = u * (back ? swings * 1.35 : swings);
    const swing = Math.sin(beat * TAU + (back ? 0.6 : 0));
    const y = swing * height * (0.41 + wobble(beat * 2, back ? 40 : 10) * 0.26);
    const x =
      mix(-reach, reach, back ? 1 - u : u) + wobble(beat * 1.5, back ? 90 : 70) * height * 0.3;
    return { x: x - y * 0.42, y: y + wobble(beat, 120) * height * 0.1 };
  }, 420);

  const passes = Math.ceil((width + height * 0.9) / (height * 0.5));
  const rub = trace((t) => {
    const y = -Math.cos(t * passes * Math.PI) * height * 0.44;
    return { x: mix(-width / 2 - height * 0.16, width / 2 + height * 0.16, t) - y * 0.3, y };
  }, 160);

  const ring = trace((t) => {
    const a = -1.9 + t * TAU * 1.07;
    const r = height * (0.41 + wobble(t * 5, 200) * 0.035 - t * 0.02);
    return { x: Math.cos(a) * r * 1.03, y: Math.sin(a) * r };
  }, 90);
  const tick = trace((t) => {
    const down = clamp(t / 0.34);
    const up = clamp((t - 0.34) / 0.66);
    return {
      x: height * (-0.19 + 0.13 * down + 0.31 * up),
      y: height * (0.16 * down - 0.4 * up - Math.sin(up * Math.PI) * 0.025),
    };
  }, 40);

  const sheet: Sheet = {
    face,
    layer: blank(),
    grain: speckle(c, 1300, 1.5, 5000),
    tooth: speckle(c, 4600, 0.9, 9000),
    outline,
    hatch,
    shade,
    bin,
    writing,
    letters,
    font,
    scribble,
    rub,
    ring,
    tick,
    width,
    height,
    radius,
    ratio,
  };
  c.setTransform(ratio, 0, 0, ratio, target.width / 2, height * ORIGIN * ratio);
  drawButton(c, sheet, 1, colors);
  return sheet;
}

/** A line that swells and thins like a real one. Draws the first `t` of the path. */
function drawLine(
  c: CanvasRenderingContext2D,
  path: Path,
  t: number,
  weight: number,
  seed: number,
) {
  if (t <= 0) return;
  const last = clamp(t) * (path.length - 1);
  c.lineCap = c.lineJoin = "round";
  for (let i = 0; i < last; i++) {
    const end = i + 1 > last ? pointAt(path, t) : path[i + 1];
    c.lineWidth = weight * (1 + wobble(i / 7, seed) * 0.55);
    c.beginPath();
    c.moveTo(path[i].x, path[i].y);
    c.lineTo(end.x, end.y);
    c.stroke();
  }
}

/** Clears the spare layer and lines it up with the main canvas. */
function freshLayer(sheet: Sheet, base: DOMMatrix) {
  const l = sheet.layer.getContext("2d")!;
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalCompositeOperation = "source-over";
  l.globalAlpha = 1;
  l.clearRect(0, 0, sheet.layer.width, sheet.layer.height);
  l.setTransform(base);
  return l;
}

function roughen(l: CanvasRenderingContext2D, sheet: Sheet, pattern: CanvasPattern) {
  l.globalCompositeOperation = "destination-out";
  l.globalAlpha = 1;
  l.fillStyle = pattern;
  // At real pixel size, so the grain stays fine and crisp on sharp screens.
  l.save();
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.fillRect(0, 0, sheet.layer.width, sheet.layer.height);
  l.restore();
  l.globalCompositeOperation = "source-over";
}

/** Copies a whole layer across, pixel for pixel. */
function stamp(c: CanvasRenderingContext2D, layer: HTMLCanvasElement, alpha = 1) {
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = alpha;
  c.drawImage(layer, 0, 0);
  c.restore();
}

// Drawing the button, in order: outline, colouring in, deeper edge, bin, words.
const OUTLINE = [0.05, 0.29] as const;
const HATCH = [0.34, 0.6] as const;
const SHADE = [0.62, 0.71] as const;
const ICON = [0.75, 0.83] as const;
const WRITE = [0.85, 0.96] as const;

/** Draws the button by hand, up to `k` (0 is blank paper, 1 is finished). */
function drawButton(c: CanvasRenderingContext2D, sheet: Sheet, k: number, colors: Colors) {
  const { width, height, radius } = sheet;
  let l = freshLayer(sheet, c.getTransform());
  l.save();
  l.beginPath();
  l.roundRect(-width / 2 + 1, -height / 2 + 1, width - 2, height - 2, radius);
  l.clip();
  l.strokeStyle = colors.color;
  drawLine(l, sheet.hatch, part(k, ...HATCH), height * 0.036, 1600);
  drawLine(l, sheet.shade, part(k, ...SHADE), height * 0.034, 1700);
  l.restore();
  l.strokeStyle = colors.color;
  drawLine(l, sheet.outline, smooth(part(k, ...OUTLINE)), height * 0.042, 1800);
  roughen(l, sheet, sheet.tooth);
  stamp(c, sheet.layer);

  if (k <= ICON[0]) return;
  l = freshLayer(sheet, c.getTransform());
  l.strokeStyle = l.fillStyle = colors.ink;
  const strokes = part(k, ...ICON) * sheet.bin.length;
  sheet.bin.forEach((path, i) =>
    drawLine(l, path, clamp(strokes - i), height * 0.047, 1900 + i * 40),
  );

  const written = part(k, ...WRITE);
  if (written > 0) {
    const end = pointAt(sheet.writing, written).x + width + (written === 1 ? width : 2);
    l.save();
    l.beginPath();
    l.rect(-width, -height, end, height * 2);
    l.clip();
    l.font = sheet.font;
    l.lineJoin = "round";
    l.lineWidth = height * 0.013;
    for (const letter of sheet.letters) {
      l.save();
      l.translate(letter.x, letter.y);
      l.rotate(letter.tilt);
      l.fillText(letter.char, 0, 0);
      l.strokeText(letter.char, 0, 0);
      l.restore();
    }
    l.restore();
  }
  // The tooth is finer than the grain, so the words stay easy to read.
  roughen(l, sheet, sheet.tooth);
  stamp(c, sheet.layer);
}

/** Where the pencil is: its middle, and the direction its lead points in. */
type Pose = { x: number; y: number; turn: number };
type Held = Pose & { alpha: number };

/** Holds the pencil with its lead (or its eraser) on `spot`, top end trailing behind `drag`. */
function hold(spot: Point, drag: Point, height: number, eraser = false): Pose {
  const long = height * LENGTH;
  const upX = drag.x + long * 0.6 - spot.x;
  const upY = drag.y - long * 0.8 - spot.y;
  const size = Math.hypot(upX, upY);
  return {
    x: spot.x + (upX / size) * (long / 2),
    y: spot.y + (upY / size) * (long / 2),
    turn: Math.atan2(upY, upX) + (eraser ? TAU : Math.PI),
  };
}

/** Carries the pencil through the air from one pose to the next. */
function carry(a: Pose, b: Pose, t: number, hop: number): Pose {
  const e = smooth(t);
  return {
    x: mix(a.x, b.x, e),
    y: mix(a.y, b.y, e) - Math.sin(e * Math.PI) * hop,
    turn: mix(a.turn, b.turn, e),
  };
}

/** Lifts the pencil off the page, up and to the right. */
const lift = (pose: Pose, t: number, height: number): Pose => ({
  x: pose.x + t * height * 0.7,
  y: pose.y - t * height * 0.9,
  turn: pose.turn - t * 0.35,
});

const middle = (path: Path, t: number, spread: number): Point => {
  const sum = { x: 0, y: 0 };
  for (let i = -4; i <= 4; i++) {
    const p = pointAt(path, t + (i / 4) * spread);
    sum.x += p.x / 9;
    sum.y += p.y / 9;
  }
  return sum;
};

/** Follows a path with the lead, or with the eraser. */
const follow = (path: Path, t: number, spread: number, height: number, eraser = false) =>
  hold(pointAt(path, t), middle(path, t, spread), height, eraser);

// The finish, in order: flip, rub out, flip back, draw the ring, draw the tick, leave.
const RUB = [0.13, 0.52] as const;
const RING = [0.65, 0.82] as const;
const TICK = [0.86, 0.93] as const;

/** The pencil while it scribbles (`p`) and finishes (`m`). */
function pencilAt(sheet: Sheet, p: number, m: number): Held {
  const { scribble, rub, ring, tick, height } = sheet;
  if (m <= 0) {
    const enter = smooth(part(p, 0, 0.06));
    return { ...lift(follow(scribble, p, 0.05, height), 1 - enter, height), alpha: enter };
  }
  const erase = (t: number) => follow(rub, t, 0.09, height, true);
  const circle = (t: number) => follow(ring, t, 0.12, height);
  const check = (t: number) => follow(tick, t, 0.2, height);
  const leave = smooth(part(m, TICK[1] + 0.005, 1));
  let pose: Pose;
  if (m < RUB[0]) {
    pose = carry(follow(scribble, 1, 0.05, height), erase(0), part(m, 0, RUB[0]), height * 0.7);
  } else if (m < RUB[1]) {
    pose = erase(part(m, ...RUB));
  } else if (m < RING[0]) {
    const to = circle(0);
    const flipped = { ...to, turn: to.turn + TAU };
    pose = carry(erase(1), flipped, part(m, RUB[1], RING[0]), height * 0.7);
  } else if (m < RING[1]) {
    pose = circle(smooth(part(m, ...RING)));
  } else if (m < TICK[0]) {
    pose = carry(circle(1), check(0), part(m, RING[1], TICK[0]), height * 0.12);
  } else {
    pose = lift(check(smooth(part(m, ...TICK))), leave, height);
  }
  return { ...pose, alpha: 1 - leave };
}

/** The pencil while it draws the button itself. */
function sketchingAt(sheet: Sheet, k: number): Held {
  const { height, bin } = sheet;
  const icon = (t: number) => {
    const n = clamp(t) * bin.length;
    const i = Math.min(Math.floor(n), bin.length - 1);
    return hold(pointAt(bin[i], n - i), pointAt(bin[2], 0.5), height);
  };
  const steps = [
    { time: OUTLINE, pose: (t: number) => follow(sheet.outline, smooth(t), 0.05, height) },
    { time: HATCH, pose: (t: number) => follow(sheet.hatch, t, 0.03, height) },
    { time: SHADE, pose: (t: number) => follow(sheet.shade, t, 0.05, height) },
    { time: ICON, pose: icon },
    { time: WRITE, pose: (t: number) => follow(sheet.writing, t, 0.14, height) },
  ];
  const off = 1 - smooth(part(k, 0, OUTLINE[0])) + smooth(part(k, WRITE[1], 1));
  let pose = steps[0].pose(0);
  steps.forEach(({ time, pose: at }, i) => {
    if (k < time[0]) return;
    pose = at(part(k, time[0], time[1]));
    const next = steps[i + 1];
    if (k > time[1] && next) {
      pose = carry(at(1), next.pose(0), part(k, time[1], next.time[0]), height * 0.22);
    }
  });
  return { ...lift(pose, off, height), alpha: 1 - off };
}

function drawPencil(c: CanvasRenderingContext2D, pose: Held, height: number, lead: string) {
  if (pose.alpha <= 0.01) return;
  const half = LENGTH / 2;
  const t = THICK / 2;
  const neck = half - 0.36;
  const metal = -half + 0.3;
  c.save();
  c.globalAlpha = pose.alpha;
  c.translate(pose.x, pose.y);
  c.rotate(pose.turn);
  c.scale(height, height);
  // The light always comes from above, whichever way up the pencil is.
  if (Math.cos(pose.turn) < 0) c.scale(1, -1);

  const shape = (color: string, points: number[][]) => {
    c.fillStyle = color;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.fill();
  };

  // Wood and lead.
  shape("#ffc2ad", [
    [neck - 0.02, -t],
    [neck, -t],
    [half, 0],
    [neck, t],
    [neck - 0.02, t],
  ]);
  shape("#e08a6c", [
    [neck, t],
    [half, 0],
    [neck, t * 0.3],
  ]);
  c.fillStyle = lead;
  c.beginPath();
  c.moveTo(half - 0.13, -t * 0.37);
  c.quadraticCurveTo(half + 0.02, 0, half - 0.13, t * 0.37);
  c.quadraticCurveTo(half - 0.1, 0, half - 0.13, -t * 0.37);
  c.fill();

  // Three painted sides, with the scalloped edge a sharpener leaves.
  const sides: [number, number, string][] = [
    [-1, -0.42, "#ffffff"],
    [-0.42, 0.36, "#dcdcdc"],
    [0.36, 1, "#a2a2a2"],
  ];
  for (const [a, b, paint] of sides) {
    c.fillStyle = paint;
    c.fillRect(metal, a * t, neck - 0.01 - metal, (b - a) * t);
    c.beginPath();
    c.ellipse(neck - 0.012, ((a + b) / 2) * t, 0.045, ((b - a) / 2) * t, 0, 0, TAU);
    c.fill();
  }

  // Metal band.
  const shine = c.createLinearGradient(0, -t, 0, t);
  shine.addColorStop(0, "#6b6b6b");
  shine.addColorStop(0.28, "#a2a2a2");
  shine.addColorStop(1, "#212121");
  c.fillStyle = shine;
  c.beginPath();
  c.roundRect(metal - 0.16, -t * 1.06, 0.18, t * 2.12, 0.015);
  c.fill();
  c.fillStyle = "rgba(0,0,0,0.35)";
  for (const x of [0.115, 0.075, 0.02]) c.fillRect(metal - x - 0.012, -t * 1.06, 0.016, t * 2.12);

  // Eraser.
  const rubber = c.createLinearGradient(0, -t, 0, t);
  rubber.addColorStop(0, "#ff9a7a");
  rubber.addColorStop(0.55, "#ff7c55");
  rubber.addColorStop(1, "#c93d01");
  c.fillStyle = rubber;
  c.beginPath();
  c.roundRect(-half, -t * 0.96, 0.15, t * 1.92, [0.07, 0.01, 0.01, 0.07]);
  c.fill();
  c.restore();
}

/** How far each act has come, from 0 to 1. */
type State = {
  /** The scribble. */
  p: number;
  /** The finish: rubbing out, then the ring and the tick. */
  m: number;
  /** The drawing of the button itself. */
  k: number;
};

function drawScene(
  c: CanvasRenderingContext2D,
  sheet: Sheet,
  { p, m, k }: State,
  colors: Colors,
  pencil: boolean,
) {
  const { height } = sheet;
  const base = c.getTransform();
  // While a new button is being drawn, the old tick fades from the page.
  const redrawing = k < 1;
  const old = 1 - part(k, 0, OUTLINE[0] + 0.03);

  const rubbed = part(m, ...RUB);
  if (redrawing) {
    drawButton(c, sheet, k, colors);
  } else if (rubbed < 1) {
    const l = freshLayer(sheet, base);
    if (pencil) {
      l.strokeStyle = colors.ink;
      drawLine(l, sheet.scribble, p, height * 0.088, 300);
      roughen(l, sheet, sheet.grain);
    }
    // Slide the button in under the scribble, then rub both out together.
    l.globalCompositeOperation = "destination-over";
    stamp(l, sheet.face, pencil ? 1 : 1 - p);
    if (rubbed > 0) {
      l.globalCompositeOperation = "destination-out";
      l.strokeStyle = "#000";
      drawLine(l, sheet.rub, rubbed, height * 0.68, 400);
    }
    stamp(c, sheet.layer);
  }

  // Eraser crumbs, each one born where the rubber passes.
  if (pencil && m > RUB[0] && m < RUB[1] + 0.2) {
    for (let i = 0; i < 54; i++) {
      const born = noise(i + 1000);
      const age = (m - mix(RUB[0], RUB[1], born)) / 0.19;
      if (age <= 0 || age >= 1) continue;
      const from = pointAt(sheet.rub, born);
      const side = noise(i + 1100) - 0.5;
      c.save();
      c.globalAlpha = 1 - age ** 3;
      c.translate(
        from.x + side * height * (0.5 + age * 1.1),
        from.y + (noise(i + 1200) - 0.3) * height * 0.4 + (age * age * 1.5 - age * 0.35) * height,
      );
      c.rotate(side * 9 * age + i);
      c.fillStyle = i % 4 === 0 ? colors.ink : i % 4 === 1 ? "#ff7c55" : colors.color;
      c.beginPath();
      const long = height * (0.04 + noise(i + 1300) * 0.05);
      c.roundRect(-height * 0.035, -height * 0.013, long, height * 0.028, height * 0.014);
      c.fill();
      c.restore();
    }
  }

  if (m >= RING[0] && (!redrawing || old > 0)) {
    const l = freshLayer(sheet, base);
    l.strokeStyle = colors.color;
    drawLine(l, sheet.ring, smooth(part(m, ...RING)), height * 0.075, 500);
    drawLine(l, sheet.tick, smooth(part(m, ...TICK)), height * 0.09, 600);
    roughen(l, sheet, sheet.grain);
    stamp(c, sheet.layer, redrawing ? old : 1);
  }

  if (!pencil) return;
  if (redrawing) {
    const lead = k < ICON[0] - 0.02 ? colors.color : colors.ink;
    drawPencil(c, sketchingAt(sheet, k), height, lead);
  } else {
    drawPencil(c, pencilAt(sheet, p, m), height, m > RUB[1] ? colors.color : colors.ink);
  }
}

/**
 * Draws a button that has to be held to delete something. `button` holds the words in a <span>,
 * then an empty <canvas>. `options` is read as it goes, so it can change later.
 * Returns a function that removes the behaviour.
 */
function mountHoldToScribble(
  button: HTMLButtonElement,
  options: HoldToScribbleOptions = {},
): () => void {
  const [text, canvas] = Array.from(button.children) as [HTMLElement, HTMLCanvasElement];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const listeners = new AbortController();
  const { signal } = listeners;
  const state: State = { p: 0, m: 0, k: 0 };
  // "waiting" and "drawing" come before the button is ready, "armed" waits for a second click.
  let phase: "waiting" | "drawing" | "idle" | "armed" | "holding" | "done" = "waiting";
  let sheet: Sheet | null = null;
  let speed = 0;
  let frame = 0;
  let last = 0;
  let again: ReturnType<typeof setTimeout> | undefined;

  function become(next: typeof phase) {
    phase = next;
    button.dataset.phase = next;
    button.style.outline = next === "armed" ? "2px dashed currentColor" : "";
    button.style.outlineOffset = next === "armed" ? "6px" : "";
    if (next === "done") button.setAttribute("aria-label", options.doneLabel ?? "Deleted");
    else if (next === "armed") button.setAttribute("aria-label", "Press again to delete");
    else button.removeAttribute("aria-label");
  }

  function paint() {
    const c = canvas.getContext("2d");
    const height = button.offsetHeight;
    if (!c || !height) return;
    const { color = "#fc4c01", ink = "#eeeeee" } = options;
    const colors = { color, ink };
    if (!sheet) {
      const ratio = Math.min(devicePixelRatio || 1, 2.5);
      const width = button.offsetWidth + height * SPACE.beside * 2;
      canvas.style.left = `${-height * SPACE.beside}px`;
      canvas.style.top = `${-height * SPACE.above}px`;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height * SPACE.tall}px`;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * SPACE.tall * ratio);
      sheet = prepare(canvas, button, text, ratio, colors);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (state.k <= 0 && state.m <= 0) return;
    const { ratio } = sheet;
    c.setTransform(ratio, 0, 0, ratio, canvas.width / 2, height * ORIGIN * ratio);
    drawScene(c, sheet, state, colors, !calm.matches);
  }

  /** Moves everything on by `dt` seconds. Returns false once nothing is moving. */
  function advance(dt: number): boolean {
    if (phase === "drawing") {
      state.k = calm.matches ? 1 : clamp(state.k + dt / 3);
      if (state.k < 1) return true;
      state.p = state.m = 0;
      become("idle");
    } else if (phase === "holding") {
      if (button.disabled) release();
      state.p = clamp(state.p + dt / Math.max(options.duration ?? 1.8, 0.1));
      if (state.p === 1) finish();
      return true;
    } else if (phase === "done") {
      state.m = calm.matches ? 1 : clamp(state.m + dt / 2.5);
      return state.m < 1;
    } else if (state.p > 0) {
      // Let go early, and the scribble springs back.
      speed += (-80 * state.p - 19 * speed) * dt;
      state.p = calm.matches ? 0 : Math.max(state.p + speed * dt, 0);
      if (state.p < 0.002) state.p = 0;
      return state.p > 0;
    }
    return false;
  }

  function step(now: number) {
    frame = 0;
    const dt = Math.min((now - last) / 1000, 0.04);
    last = now;
    const moving = advance(dt);
    paint();
    if (moving) run();
  }
  function run() {
    if (frame) return;
    if (now() - last > 100) last = now();
    frame = requestAnimationFrame(step);
  }
  const now = () => performance.now();

  function sketch() {
    state.k = 0.0001;
    become("drawing");
    run();
  }
  function press() {
    if (button.disabled || (phase !== "idle" && phase !== "armed")) return;
    speed = 0;
    become("holding");
    run();
  }
  function release() {
    if (phase !== "holding" && phase !== "armed") return;
    become("idle");
    run();
  }
  function finish() {
    state.p = 1;
    become("done");
    run();
    if (options.resetAfter !== undefined) again = setTimeout(sketch, options.resetAfter);
    options.onDelete?.();
  }

  // Plan the lines again when the size, the words, the font or the zoom changes.
  function replan() {
    sheet = null;
    run();
  }
  const size = new ResizeObserver(replan);
  size.observe(button);
  const words = new MutationObserver(replan);
  words.observe(text, { characterData: true, childList: true, subtree: true });
  document.fonts.addEventListener("loadingdone", replan, { signal });
  addEventListener("resize", replan, { signal });

  button.addEventListener("pointerdown", (e) => e.button === 0 && press(), { signal });
  for (const type of ["pointerup", "pointerleave", "pointercancel", "blur"] as const) {
    button.addEventListener(type, release, { signal });
  }
  // A long press on a phone would open a menu.
  button.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
  const isKey = (e: KeyboardEvent) => e.key === " " || e.key === "Enter";
  button.addEventListener(
    "keydown",
    (e) => {
      if (!isKey(e)) return;
      e.preventDefault();
      if (!e.repeat) press();
    },
    { signal },
  );
  button.addEventListener(
    "keyup",
    (e) => {
      if (!isKey(e)) return;
      // Some browsers click on the way up, which would count as a tap.
      e.preventDefault();
      release();
    },
    { signal },
  );
  // Screen readers and voice control click without a press, so they confirm with a second one.
  button.addEventListener(
    "click",
    (e) => {
      if (e.detail !== 0 || button.disabled) return;
      if (phase === "armed") finish();
      else if (phase === "idle") become("armed");
    },
    { signal },
  );

  const seen = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      // Wait for the font, but never for long.
      const { font } = getComputedStyle(text);
      Promise.race([
        document.fonts.load(font).catch(() => null),
        new Promise((done) => setTimeout(done, 1200)),
      ]).then(() => !signal.aborted && sketch());
    },
    { threshold: 1 },
  );
  if (options.drawIn === false || calm.matches) {
    state.k = 1;
    become("idle");
    run();
  } else {
    become("waiting");
    seen.observe(button);
  }

  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(again);
    seen.disconnect();
    size.disconnect();
    words.disconnect();
    listeners.abort();
  };
}

/* React */

export function HoldToScribble({
  label = "Hold to delete",
  disabled,
  className,
  style,
  ...options
}: HoldToScribbleOptions & {
  label?: string;
  disabled?: boolean;
  className?: string;
  /** The button is sized in ems, so `fontSize` makes all of it bigger or smaller. */
  style?: CSSProperties;
}) {
  const button = useRef<HTMLButtonElement>(null);
  // The drawing reads this as it goes, so new settings don't start it again.
  const live = useRef<HoldToScribbleOptions>({});
  useEffect(() => {
    live.current = Object.assign(live.current, blank, options);
  });
  const { color, ink } = options;
  useEffect(() => mountHoldToScribble(button.current!, live.current), [color, ink]);
  return (
    <button
      ref={button}
      data-slot="hold-to-scribble"
      type="button"
      disabled={disabled}
      className={className}
      style={{
        position: "relative",
        height: "2.2em",
        padding: "0 0.95em 0 2.25em",
        border: 0,
        borderRadius: "0.66em",
        background: "none",
        font: "inherit",
        fontSize: 24,
        lineHeight: 1,
        whiteSpace: "nowrap",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        touchAction: "manipulation",
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
        ...style,
      }}
    >
      {/* Only here for its size and for screen readers: what you see is on the canvas. */}
      <span style={{ opacity: 0 }}>{label}</span>
      <canvas
        aria-hidden="true"
        style={{
          position: "absolute",
          width: 0,
          height: 0,
          maxWidth: "none",
          pointerEvents: "none",
        }}
      />
    </button>
  );
}

/** Clears settings that were taken away since the last render. */
const blank: HoldToScribbleOptions = {
  onDelete: undefined,
  duration: undefined,
  doneLabel: undefined,
  resetAfter: undefined,
  drawIn: undefined,
  color: undefined,
  ink: undefined,
};
