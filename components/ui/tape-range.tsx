"use client";

// Tape range from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

export type Range = [from: number, to: number];

interface TapeRangeOptions {
  /** Called on every move. */
  onValueChange?: (range: Range) => void;
  /** Called once the hand lets go: the moment to ask your server. */
  onValueCommit?: (range: Range) => void;
  /** The price or size of every product. They become the buttons and the count. */
  items?: number[];
  /** The words of the count. */
  summary?: (count: number) => string;
  /** How a number is written on the tags. */
  format?: (value: number) => string;
  cloth?: string;
  tape?: string;
  /** The back of the tape, seen where it rolls up. */
  back?: string;
  buttons?: string[];
}

const TAU = Math.PI * 2;
const HEIGHT = 420;
const TAPE_Y = 262;
const TAPE = 58;
/** The top of the tape. */
const TOP = TAPE_Y - TAPE / 2;
/** How much tape always stays rolled up. */
const LEAD = 52;
/** Room for a roll at each end. */
const SIDE = 58;
const TAG_Y = 322;

const CREAM = "#FFF3DC";
const INK = "#2B1A12";
const RED = "#C9281F";
const GOLD = "#FFC93C";
const BUTTONS = [CREAM, "#FF8A73", GOLD, "#8FD3FF", "#F7A8CF"];

type Pen = CanvasRenderingContext2D;

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);

/** Always the same number between 0 and 1 for the same seed. */
const random = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 11.3) * 43758.5453;
  return x - Math.floor(x);
};

/** Round steps for the printed numbers: 1, 2 or 5 times a power of ten. */
const nice = (rough: number) => {
  const base = 10 ** Math.floor(Math.log10(rough));
  return base * ([1, 2, 5].find((n) => n * base >= rough) ?? 10);
};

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
    if (still) this.set(goal);
    for (let left = still ? 0 : dt; left > 0; left -= 0.008) {
      const h = Math.min(left, 0.008);
      this.v += ((goal - this.p) * this.pull - this.v * this.drag) * h;
      this.p += this.v * h;
    }
    return this.p;
  }
  set(p: number) {
    this.p = p;
    this.v = 0;
  }
  rests(goal: number, near = 0.02) {
    return Math.abs(goal - this.p) < near && Math.abs(this.v) < near * 2.5;
  }
}

/** An empty page to draw on. */
function sheet(w: number, h: number, scale: number) {
  const page = document.createElement("canvas");
  page.width = Math.ceil(w * scale);
  page.height = Math.ceil(h * scale);
  const c = page.getContext("2d")!;
  c.scale(scale, scale);
  return [page, c] as const;
}

/** Herringbone wool, thread by thread. */
function weave() {
  const side = 240;
  const [page, c] = sheet(side, side, 1);
  const image = c.createImageData(side, side);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const along = (Math.floor(x / 20) % 2 ? x + y : y - x + side) % 8;
      const fuzz = random(x * 3.1 + y * 517.7) - 0.5;
      const n = (along < 4 ? 13 : -13) + fuzz * 26 - (x % 20 === 0 ? 14 : 0);
      const at = (y * side + x) * 4;
      image.data.fill(n > 0 ? 255 : 0, at, at + 3);
      image.data[at + 3] = Math.abs(n) * 1.25;
    }
  }
  c.putImageData(image, 0, 0);
  return page;
}

/** The piece of cloth, cut out with pinking shears. */
function cutCloth(width: number, scale: number, color: string, wool: HTMLCanvasElement) {
  const [page, c] = sheet(width, HEIGHT, scale);
  const edge = new Path2D();
  const corners = [
    [9, 9],
    [width - 9, 9],
    [width - 9, HEIGHT - 15],
    [9, HEIGHT - 15],
  ];
  corners.forEach(([x0, y0], i) => {
    const [x1, y1] = corners[(i + 1) % 4];
    const long = Math.hypot(x1 - x0, y1 - y0);
    const teeth = Math.round(long / 10) * 2;
    for (let j = 0; j < teeth; j++) {
      const out = (j % 2) * 5;
      edge.lineTo(
        x0 + ((x1 - x0) * j) / teeth + ((y1 - y0) / long) * out,
        y0 + ((y1 - y0) * j) / teeth - ((x1 - x0) / long) * out,
      );
    }
  });
  edge.closePath();
  c.save();
  c.shadowColor = "rgba(20,10,20,0.34)";
  c.shadowBlur = 12 * scale;
  c.shadowOffsetY = 5 * scale;
  c.fillStyle = color;
  c.fill(edge);
  c.restore();
  c.clip(edge);
  const pattern = c.createPattern(wool, "repeat")!;
  pattern.setTransform(new DOMMatrix().scale(0.62));
  c.fillStyle = pattern;
  c.fillRect(0, 0, width, HEIGHT);
  const light = c.createRadialGradient(width * 0.3, 0, 20, width * 0.4, 90, Math.max(width, 460));
  light.addColorStop(0, "rgba(255,255,255,0.15)");
  light.addColorStop(0.5, "rgba(255,255,255,0)");
  light.addColorStop(1, "rgba(0,0,0,0.26)");
  c.fillStyle = light;
  c.fillRect(0, 0, width, HEIGHT);
  return page;
}

/** One button, sewn on with a cross. */
function makeButton(size: number, color: string, scale: number) {
  const [page, c] = sheet(size + 8, size + 8, scale);
  c.translate(size / 2 + 4, size / 2 + 4);
  const disc = (r: number, fill: string | CanvasGradient, y = 0) => {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(0, y, r, 0, TAU);
    c.fill();
  };
  const rim = c.createLinearGradient(0, -size / 2, 0, size / 2);
  rim.addColorStop(0, "rgba(255,255,255,0.75)");
  rim.addColorStop(0.5, "rgba(255,255,255,0)");
  rim.addColorStop(1, "rgba(50,10,30,0.34)");
  disc(size / 2, color);
  disc(size / 2, rim);
  disc(size * 0.355, "rgba(60,15,30,0.2)");
  disc(size * 0.34, color, 0.8);
  const h = size * 0.115;
  c.fillStyle = "rgba(40,14,24,0.85)";
  for (const [x, y] of [
    [-h, -h],
    [h, -h],
    [-h, h],
    [h, h],
  ]) {
    c.beginPath();
    c.arc(x, y, size * 0.062, 0, TAU);
    c.fill();
  }
  c.strokeStyle = "#143F39";
  c.lineCap = "round";
  c.lineWidth = size * 0.066;
  c.beginPath();
  c.moveTo(-h, -h);
  c.lineTo(h, h);
  c.moveTo(h, -h);
  c.lineTo(-h, h);
  c.stroke();
  return page;
}

/** A button on the cloth, standing for one or more products. */
interface Spot {
  x: number;
  y: number;
  row: number;
  size: Spring;
  kind: number;
  turn: number;
}

/**
 * Turns `box` into a tailor's tape for picking a range. The limits and the range come from its two
 * range inputs. Returns a function that removes it.
 */
export function mountTapeRange(box: HTMLElement, options: TapeRangeOptions = {}): () => void {
  const canvas = box.querySelector("canvas")!;
  const c = canvas.getContext("2d")!;
  const sliders = [...box.querySelectorAll<HTMLInputElement>('input[type="range"]')];
  const tags = [...box.querySelectorAll<HTMLElement>("[data-tag]")];
  const fields = tags.map((tag) => tag.querySelector("input")!);
  const count = box.querySelector<HTMLElement>("[data-count]")!;
  const reset = box.querySelector<HTMLButtonElement>("[data-reset]")!;
  const grip = box.querySelector<HTMLElement>("[data-grip]")!;
  const [min, max, step] = [sliders[0].min, sliders[0].max, sliders[0].step || 1].map(Number);
  const items = options.items ?? [];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const wool = weave();
  const stop = new AbortController();
  const { signal } = stop;

  let range = sliders.map((slider) => slider.valueAsNumber) as Range;
  let width = 0;
  let scale = 1;
  let font = "";
  let hold: "low" | "high" | "both" | null = null;
  /** Where the hand has the two ends, and where it took hold of them. */
  let hand: Range = [0, 0];
  let from = { x: 0, hand };
  /** Which end the keyboard moves: it gets a frame. */
  let ring = -1;
  /** The tag someone is typing in. */
  let typing = -1;
  let wave = 0;
  let flying = 0;
  let time = 0;
  let last = 0;
  let frame = 0;

  const pair = (pull: number, drag: number) => [
    new Spring(0, pull, drag),
    new Spring(0, pull, drag),
  ];
  const ends = pair(520, 38);
  const pins = pair(420, 24);
  const tagX = pair(170, 13);
  const tilt = pair(90, 7);
  let spots: Spot[] = [];
  let size = 25;
  let ground: HTMLCanvasElement;
  let front: HTMLCanvasElement;
  let back: HTMLCanvasElement;
  let buttons: HTMLCanvasElement[] = [];

  const right = () => width - SIDE;
  const track = () => right() - SIDE;
  const toX = (value: number) => SIDE + ((value - min) / (max - min || 1)) * track();
  const toValue = (x: number) => min + ((x - SIDE) / track()) * (max - min);
  const fit = (n: number) =>
    clamp(Number((Math.round((n - min) / step) * step + min).toFixed(6)), min, max);

  // ---- The range, in numbers and words.
  function tell() {
    const [low, high] = range;
    const format = options.format ?? ((n: number) => n.toLocaleString());
    range.forEach((value, i) => {
      sliders[i].valueAsNumber = value;
      sliders[i].setAttribute("aria-valuetext", format(value));
      if (typing !== i) fields[i].value = format(value);
    });
    if (options.items) {
      const found = items.filter((n) => n >= low && n <= high).length;
      const words = options.summary?.(found) ?? `${found} ${found === 1 ? "item" : "items"}`;
      if (count.textContent !== words) count.textContent = words;
    }
    reset.disabled = low === min && high === max;
    reset.style.opacity = reset.disabled ? "0" : "1";
  }
  function change(next: Range, done = false) {
    const moved = next[0] !== range[0] || next[1] !== range[1];
    range = next;
    tell();
    wake();
    if (moved) options.onValueChange?.(next);
    if (done) options.onValueCommit?.(next);
  }
  /** Moves one end. It can't go past the other. */
  function moveEnd(i: number, value: number, done?: boolean) {
    const [low, high] = range;
    change(i ? [low, Math.max(fit(value), low)] : [Math.min(fit(value), high), high], done);
  }

  // ---- Things that are drawn once.
  function printTape(paper: string, ink: string, accent: string, behind: boolean) {
    const long = track() + LEAD * 2;
    const [page, c] = sheet(long, TAPE, scale);
    c.fillStyle = paper;
    c.fillRect(0, 0, long, TAPE);
    for (let x = 0; x < long; x += 1.5) {
      const thread = random(x) > 0.5 ? "255,255,255" : "90,40,0";
      c.fillStyle = `rgba(${thread},${0.05 + random(x + 9) * 0.05})`;
      c.fillRect(x, 0, 0.75, TAPE);
    }
    c.strokeStyle = ink;
    c.globalAlpha = 0.28;
    c.lineWidth = 0.8;
    c.setLineDash([3, 2.5]);
    c.strokeRect(-5, 3.2, long + 10, TAPE - 6.4);
    c.setLineDash([]);
    c.globalAlpha = 1;
    c.textBaseline = "middle";
    c.font = `700 ${behind ? 15 : 17}px ${font}`;
    /** How much a pixel is worth. */
    const unit = (max - min || 1) / track();
    const major = nice(unit * (behind ? 40 : 58));
    const minor = major / (major / unit > 74 ? 10 : 5);
    for (let i = Math.ceil((min - LEAD * unit) / minor); i * minor <= max + LEAD * unit; i++) {
      const value = i * minor;
      const x = toX(value) - SIDE + LEAD;
      const big = Math.abs(value / major - Math.round(value / major)) < 0.001;
      const reach = big ? 13 : i % 5 ? 7 : 10;
      c.strokeStyle = big ? accent : ink;
      c.lineWidth = big ? 2 : 1.2;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, reach);
      c.moveTo(x, TAPE);
      c.lineTo(x, TAPE - reach);
      c.stroke();
      // The tag shows the last number.
      if (!big || value < min || value >= max) continue;
      // The first one stands clear of the pin.
      const aside = value === min && !behind;
      c.fillStyle = Math.round(value / major) % 2 ? ink : accent;
      c.textAlign = value === min ? "left" : "center";
      c.save();
      c.translate(x + (aside ? 7 : 0), TAPE / 2 + 1);
      // The back is seen from behind, so its print is mirrored to read the right way round.
      if (behind) c.scale(-1, 1);
      const short = value >= 10000 ? `${Number((value / 1000).toFixed(1))}k` : "";
      c.fillText(short || String(Number(value.toFixed(2))), 0, 0);
      c.restore();
    }
    const brass = c.createLinearGradient(0, 0, 0, TAPE);
    brass.addColorStop(0, "#FFE7A3");
    brass.addColorStop(0.4, "#D79A2B");
    brass.addColorStop(1, "#8D5A12");
    c.fillStyle = brass;
    c.fillRect(0, 0, 11, TAPE);
    c.fillRect(long - 11, 0, 11, TAPE);
    return page;
  }

  /** Stacks the buttons above their price. With many products, a button stands for a few. */
  function sew() {
    spots = [];
    const columns = Math.max(Math.round(track() / 26), 6);
    const wide = track() / columns;
    const counts = Array<number>(columns).fill(0);
    size = clamp(wide - 2, 4, 25);
    for (const item of items) {
      if (item < min || item > max) continue;
      const column = Math.floor(((item - min) / (max - min || 1)) * columns);
      counts[Math.min(column, columns - 1)]++;
    }
    // Five in a stack at most, to stay clear of the words.
    const each = Math.max(Math.max(...counts) / 5, 1);
    const colors = options.buttons?.length ? options.buttons : BUTTONS;
    buttons = colors.map((color) => makeButton(size, color, scale));
    counts.forEach((amount, i) => {
      for (let row = 0; row < Math.ceil(amount / each - 0.35); row++) {
        const seed = i * 13 + row * 7;
        spots.push({
          x: SIDE + (i + 0.5) * wide + (random(seed) - 0.5) * 2,
          y: TOP - 12 - size / 2 - row * (size + 1.5),
          row,
          size: new Spring(0, 260 + random(seed + 3) * 160, 15),
          kind: Math.floor(random(seed + 5) * colors.length),
          turn: random(seed + 1) * 3,
        });
      }
    });
  }

  /** Makes everything again for this width. */
  function setUp() {
    if (!width) return;
    scale = Math.min(devicePixelRatio || 1, 2.5);
    font = getComputedStyle(box).fontFamily;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(HEIGHT * scale);
    ground = cutCloth(width, scale, options.cloth ?? "#0E5A4E", wool);
    front = printTape(options.tape ?? GOLD, INK, RED, false);
    back = printTape(options.back ?? "#F2543D", CREAM, CREAM, true);
    sew();
    ends.forEach((end, i) => end.set(toX(range[i])));
    tagGoals().forEach((x, i) => tagX[i].set(x));
    spots.forEach((spot) => spot.size.set(Number(covers(spot))));
    draw();
    wake();
  }

  // ---- Movement.
  /** Whether a button is over the tape. The higher ones come a little later. */
  const covers = ({ x, row }: Spot) => x > ends[0].p + row * 1.5 && x < ends[1].p - row * 1.5;

  const tagWidth = () => (width < 440 ? 104 : 124);

  /** The tags hang under the ends, but never over each other or off the cloth. */
  function tagGoals(): Range {
    const wide = tagWidth();
    const apart = wide + 10;
    const edge = 20 + wide / 2;
    const push = Math.max(apart - (ends[1].p - ends[0].p), 0) / 2;
    const low = clamp(ends[0].p - push, edge, width - edge - apart);
    return [low, clamp(ends[1].p + push, low + apart, width - edge)];
  }

  function tick(now: number) {
    const dt = clamp((now - last) / 1000, 0, 0.034);
    const still = calm.matches;
    last = now;
    time += dt;
    flying = Math.max(flying - dt, 0);
    wave *= Math.exp(-dt * 4.2);
    if (wave < 0.004) wave = 0;
    let busy = wave > 0 || flying > 0;

    ends.forEach((end, i) => {
      const held = hold === "both" || hold === (i ? "high" : "low");
      const goal = held ? hand[i] : toX(range[i]);
      const up = Number(held || flying > 0);
      end.to(goal, dt, still);
      // The end of the tape is a hard stop, so it knocks and comes back a little.
      if (i ? end.p > right() : end.p < SIDE) {
        end.p = i ? right() : SIDE;
        end.v *= -0.32;
      }
      pins[i].to(up, dt, still);
      busy ||= !end.rests(goal) || !pins[i].rests(up);
    });
    const speed = Math.abs(ends[0].v) + Math.abs(ends[1].v);
    wave = Math.max(wave, Math.min(speed / 5200, 0.3));
    tagGoals().forEach((goal, i) => {
      const before = tagX[i].v;
      tagX[i].to(goal, dt, still);
      const swing = (goal - tagX[i].p) * 0.016 - (tagX[i].v - before) * 0.0012;
      const lean = still ? 0 : clamp(swing, -0.5, 0.5);
      tilt[i].to(lean, dt, still);
      busy ||= !tagX[i].rests(goal) || !tilt[i].rests(0, 0.002);
    });
    for (const spot of spots) {
      const goal = Number(covers(spot));
      spot.size.to(goal, dt, still);
      busy ||= !spot.size.rests(goal);
    }
    draw();
    frame = busy ? requestAnimationFrame(tick) : 0;
  }
  function wake() {
    if (frame || !width) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  // ---- The picture.
  function draw() {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.drawImage(ground, 0, 0);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    drawButtons();

    const [a, b] = ends.map((end) => end.p);
    // A roll gets thicker the more tape is on it.
    const thick = (rolled: number) => Math.sqrt(46 + (Math.max(rolled, 0) + LEAD) * 1.35);
    const [ra, rb] = [thick(a - SIDE), thick(right() - b)];
    const [xa, xb] = [a - 8 - ra, b + 8 + rb];
    drawTape(xa, xb);
    drawRoll(xa, ra, 1);
    drawRoll(xb, rb, -1);
    drawPin(0, a);
    drawPin(1, b);

    if (ring >= 0) {
      const [x, r] = ring ? [xb, rb] : [xa, ra];
      c.strokeStyle = "#FFFFFF";
      c.lineWidth = 2.5;
      c.beginPath();
      c.roundRect(x - r - 5, TOP - 9, r * 2 + 10, TAPE + 18, 9);
      c.stroke();
    }
  }

  function drawButtons() {
    // Chalk marks where a button is missing.
    c.strokeStyle = "rgba(255,255,255,0.42)";
    c.lineWidth = 1.2;
    c.setLineDash([2.6, 2.2]);
    for (const spot of spots) {
      if (spot.size.p > 0.9) continue;
      c.beginPath();
      c.arc(spot.x, spot.y, Math.max(size / 2 - 2.5, 1), 0, TAU);
      c.stroke();
    }
    c.setLineDash([]);
    for (const { x, y, size: grow, kind, turn } of spots) {
      if (grow.p < 0.03) continue;
      const lift = Math.max(1 - grow.p, 0);
      const full = size + 8;
      c.fillStyle = `rgba(0,16,14,${0.4 * Math.min(grow.p, 1)})`;
      c.beginPath();
      c.arc(x + 1.5, y + 3 + lift * 8, (size / 2) * grow.p, 0, TAU);
      c.fill();
      c.save();
      c.translate(x, y - lift * 7);
      c.scale(grow.p, grow.p);
      c.rotate((grow.p - 1) * 2.4 + (turn - 1.5) * 0.12);
      c.drawImage(buttons[kind], -full / 2, -full / 2, full, full);
      c.restore();
    }
  }

  /** The flat part of the tape, in thin slices so that it can ripple. */
  function drawTape(xa: number, xb: number) {
    const long = xb - xa;
    c.fillStyle = "rgba(0,18,16,0.36)";
    c.beginPath();
    c.roundRect(xa, TOP + 5, long, TAPE + 1, 4);
    c.fill();
    c.fillStyle = "rgba(0,18,16,0.2)";
    c.beginPath();
    c.roundRect(xa, TOP + 8, long, TAPE + 3, 6);
    c.fill();
    const slice = wave > 0 ? 3 : long;
    for (let x = xa; x < xb; x += slice) {
      const w = Math.min(slice, xb - x);
      const strong = wave * Math.sin(((x - xa) / long) * Math.PI);
      const angle = x * 0.045 - time * 34;
      const y = TOP - Math.sin(angle) * strong * 13;
      const slope = Math.cos(angle) * strong;
      const sx = clamp((x - SIDE + LEAD) * scale, 0, front.width - 1);
      const sw = Math.min(w * scale + 1, front.width - sx);
      c.drawImage(front, sx, 0, sw, front.height, x, y, w + 0.6, TAPE);
      if (Math.abs(slope) > 0.01) {
        c.fillStyle =
          slope > 0 ? `rgba(255,255,255,${slope * 0.7})` : `rgba(90,30,0,${-slope * 0.6})`;
        c.fillRect(x, y, w + 0.3, TAPE);
      }
    }
  }

  /** A rolled up end, from above. Its print goes round as it rolls. `way` is 1 for the left one. */
  function drawRoll(x: number, r: number, way: 1 | -1) {
    const top = TOP - 3;
    const tall = TAPE + 6;
    const shade = c.createLinearGradient(x - r - 8, 0, x + r + 16, 0);
    shade.addColorStop(0, "rgba(0,14,12,0)");
    shade.addColorStop(0.2, "rgba(0,14,12,0.5)");
    shade.addColorStop(0.72, "rgba(0,14,12,0.5)");
    shade.addColorStop(1, "rgba(0,14,12,0)");
    c.fillStyle = shade;
    c.fillRect(x - r - 8, top + 4, r * 2 + 24, tall + 6);
    c.save();
    c.beginPath();
    c.roundRect(x - r, top, r * 2, tall, 3);
    c.clip();
    for (let dx = -r; dx < r; dx++) {
      const angle = Math.asin(clamp((dx + 0.5) / r, -1, 1));
      const next = Math.asin(clamp((dx + 1.5) / r, -1, 1));
      const at = way === 1 ? x - r * (Math.PI + angle) : x + r * (Math.PI - angle);
      const sx = clamp((at - SIDE + LEAD) * scale, 0, back.width - 2);
      const sw = clamp((next - angle) * r * scale, 1, back.width - sx);
      c.drawImage(back, sx, 0, sw, back.height, x + dx, top, 1.6, tall);
    }
    const round = c.createLinearGradient(x - r, 0, x + r, 0);
    round.addColorStop(0, "rgba(60,0,10,0.62)");
    round.addColorStop(0.2, "rgba(60,0,10,0.16)");
    round.addColorStop(0.36, "rgba(255,255,255,0.4)");
    round.addColorStop(0.5, "rgba(255,255,255,0.06)");
    round.addColorStop(0.8, "rgba(60,0,10,0.3)");
    round.addColorStop(1, "rgba(60,0,10,0.72)");
    c.fillStyle = round;
    c.fillRect(x - r, top, r * 2, tall);
    c.restore();
  }

  /** A pin through the tape, with a tag on a thread. */
  function drawPin(i: number, x: number) {
    const up = clamp(pins[i].p, -0.2, 1.3);
    const side = i ? 1 : -1;
    const head = { x: x + side * up * 5, y: TOP + TAPE + 9 + up * 9 };
    const tip = { x: x - side * up * 3, y: TOP + 9 + up * 14 };
    const line = (pen: Pen, a: number, b: number) => {
      pen.moveTo(tip.x + (head.x - tip.x) * a, tip.y + (head.y - tip.y) * a);
      pen.lineTo(tip.x + (head.x - tip.x) * b, tip.y + (head.y - tip.y) * b);
    };
    c.lineCap = "round";
    c.lineWidth = 2;
    c.strokeStyle = "rgba(20,8,0,0.35)";
    c.beginPath();
    c.moveTo(tip.x + 2 + up * 3, tip.y + 3 + up * 5);
    c.lineTo(head.x + 2 + up * 4, head.y + 3 + up * 6);
    c.stroke();
    // It dives under the cloth and comes up again.
    const gap = clamp(1 - up * 2);
    const steel = c.createLinearGradient(x - 1.5, 0, x + 1.5, 0);
    steel.addColorStop(0, "#FFFFFF");
    steel.addColorStop(1, "#7C8A96");
    c.strokeStyle = steel;
    c.beginPath();
    line(c, 0, 0.4 - gap * 0.18);
    line(c, 0.4 + gap * 0.22, 1);
    c.stroke();

    const lean = tilt[i].p;
    const hole = { x: tagX[i].p, y: TAG_Y + 11 };
    const thread = (dx: number, dy: number, color: string, wide: number) => {
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.beginPath();
      c.moveTo(head.x + dx, head.y + dy);
      const middle = (head.x + hole.x) / 2 + lean * 20;
      c.quadraticCurveTo(middle + dx, hole.y - 4 + dy, hole.x + dx, hole.y + dy);
      c.stroke();
    };
    thread(2, 4, "rgba(0,16,14,0.35)", 2);
    thread(0, 0, CREAM, 1.6);
    const wide = tagWidth();
    tags[i].style.width = `${wide}px`;
    tags[i].style.transform = `translate(${hole.x - wide / 2}px, ${TAG_Y}px) rotate(${lean}rad)`;

    const glass = c.createRadialGradient(head.x - 2.5, head.y - 3, 0.5, head.x, head.y, 8);
    glass.addColorStop(0, "#FFFFFF");
    glass.addColorStop(0.28, i ? "#58B8FF" : "#FF5E8A");
    glass.addColorStop(1, i ? "#1261A8" : "#A81648");
    c.fillStyle = "rgba(0,16,14,0.35)";
    c.beginPath();
    c.arc(head.x + 2 + up * 3, head.y + 4 + up * 5, 7, 0, TAU);
    c.fill();
    c.fillStyle = glass;
    c.beginPath();
    c.arc(head.x, head.y, 7.5, 0, TAU);
    c.fill();
  }

  // ---- The hand.
  function place(e: PointerEvent) {
    const { left, width: shown } = box.getBoundingClientRect();
    // The box can be shown smaller or larger than it is.
    return ((e.clientX - left) * width) / shown;
  }
  function take(e: PointerEvent) {
    if (hold || e.button || !width || (e.isTrusted && e.target !== grip)) return;
    const x = place(e);
    const [a, b] = range.map(toX);
    // Near an end takes that end. The middle moves both, unless the tape is at its full length.
    const reach = Math.min(28, (b - a) / 3);
    if (a === b) hold = x < a || (x === a && a > SIDE) ? "low" : "high";
    else if (x < a + reach) hold = "low";
    else if (x > b - reach) hold = "high";
    else if (reset.disabled) hold = x - a < b - x ? "low" : "high";
    else hold = "both";
    hand = [a, b];
    from = { x, hand };
    ring = -1;
    grip.style.cursor = "grabbing";
    if (e.isTrusted) {
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      sliders[Number(hold === "high")].focus({ preventScroll: true });
    }
    wake();
  }
  function carry(e: PointerEvent) {
    if (!hold) return;
    const by = place(e) - from.x;
    const [a, b] = from.hand;
    if (hold === "both") {
      const go = clamp(by, SIDE - a, right() - b);
      const long = range[1] - range[0];
      const low = Math.min(fit(toValue(a + go)), max - long);
      hand = [a + go, b + go];
      change([low, Number((low + long).toFixed(6))]);
    } else if (hold === "low") {
      hand = [clamp(a + by, SIDE, b), b];
      moveEnd(0, toValue(hand[0]));
    } else {
      hand = [a, clamp(b + by, a, right())];
      moveEnd(1, toValue(hand[1]));
    }
  }
  function letGo() {
    if (!hold) return;
    hold = null;
    grip.style.cursor = "grab";
    wake();
    options.onValueCommit?.(range);
  }
  box.addEventListener("pointerdown", take, { signal });
  box.addEventListener("pointermove", carry, { signal });
  box.addEventListener("pointerup", letGo, { signal });
  box.addEventListener("pointercancel", letGo, { signal });

  /** Lets go of everything: the pins jump out and the tape shoots back to its full length. */
  function letAllGo(e: Event) {
    if (!calm.matches) {
      flying = 0.42;
      wave = 1;
    }
    if (e.isTrusted) sliders[0].focus({ preventScroll: true });
    change([min, max], true);
  }
  reset.addEventListener("click", letAllGo, { signal });

  // ---- The keyboard, on two real sliders that can't be seen.
  sliders.forEach((slider, i) => {
    const mark = (on: boolean) => {
      ring = on ? i : -1;
      wake();
    };
    slider.addEventListener("input", () => moveEnd(i, slider.valueAsNumber, true), { signal });
    slider.addEventListener("focus", () => mark(!hold && slider.matches(":focus-visible")), {
      signal,
    });
    slider.addEventListener("keydown", () => mark(true), { signal });
    slider.addEventListener("blur", () => mark(false), { signal });
  });

  // ---- Typing a number on a tag.
  fields.forEach((field, i) => {
    const start = () => {
      typing = i;
      field.value = String(range[i]);
      field.select();
      tags[i].style.outline = `3px solid ${GOLD}`;
    };
    // The first press selects the number, so typing replaces it.
    const press = (e: Event) => {
      if (document.activeElement === field) return;
      e.preventDefault();
      field.focus({ preventScroll: true });
    };
    const finish = () => {
      const typed = typing === i ? parseFloat(field.value.replace(/[^\d.-]/g, "")) : NaN;
      typing = -1;
      tags[i].style.outline = "none";
      if (Number.isNaN(typed)) tell();
      else moveEnd(i, typed, true);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== "Escape") return;
      e.preventDefault();
      if (e.key === "Escape") field.value = "";
      field.blur();
    };
    field.addEventListener("focus", start, { signal });
    field.addEventListener("mousedown", press, { signal });
    field.addEventListener("blur", finish, { signal });
    field.addEventListener("keydown", key, { signal });
  });

  // ---- The page around it.
  const sizes = new ResizeObserver(() => {
    if (box.clientWidth === width) return;
    width = box.clientWidth;
    setUp();
  });
  sizes.observe(box);
  // Changing data-value to two new numbers moves the tape there.
  const values = new MutationObserver(() => {
    const [low, high] = (box.dataset.value ?? "").split(" ").map(Number);
    if (!(low <= high)) return;
    range = [clamp(low, min, max), clamp(high, min, max)];
    tell();
    wake();
  });
  values.observe(box, { attributeFilter: ["data-value"] });
  // Web fonts can arrive late: print the numbers again once they are here.
  document.fonts?.load(`700 17px ${getComputedStyle(box).fontFamily}`, "0123456789").then(
    () => !signal.aborted && setUp(),
    () => {},
  );
  tell();

  return () => {
    stop.abort();
    sizes.disconnect();
    values.disconnect();
    cancelAnimationFrame(frame);
  };
}

/* React */

const TAG: CSSProperties = {
  position: "absolute",
  left: 0,
  top: 0,
  boxSizing: "border-box",
  width: 124,
  height: 68,
  paddingTop: 17,
  borderRadius: "16px 16px 5px 5px",
  background: CREAM,
  boxShadow: "0 5px 8px -2px rgba(0,20,18,0.6)",
  color: "#3A1420",
  textAlign: "center",
  transformOrigin: "50% 11px",
  cursor: "text",
};

export function TapeRange({
  label,
  min = 0,
  max,
  step = 1,
  value,
  defaultValue = [min, max],
  onValueChange,
  onValueCommit,
  items,
  summary,
  format,
  name,
  cloth,
  tape,
  back,
  buttons,
  className,
  style,
}: TapeRangeOptions & {
  /** What the range is about. Shown on the cloth and read by screen readers. */
  label: string;
  min?: number;
  max: number;
  step?: number;
  /** Moves the tape from outside. */
  value?: Range;
  /** Where it starts. */
  defaultValue?: Range;
  /** Sends name-min and name-max with a form. */
  name?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLDivElement>(null);
  // The tape reads this as it goes, so new functions don't interrupt a hand.
  const live = useRef<TapeRangeOptions>({});
  useEffect(() => {
    const words = { summary, format, cloth, tape, back, buttons };
    Object.assign(live.current, { onValueChange, onValueCommit, items, ...words });
  });
  // These are printed or sewn on, so a new one makes the tape again. The range stays.
  const made = [min, max, step, items, cloth, tape, back, buttons].join(" ");
  useEffect(() => mountTapeRange(box.current!, live.current), [made]);
  const start = value ?? defaultValue;
  return (
    <div
      ref={box}
      role="group"
      aria-label={label}
      data-slot="tape-range"
      data-value={value?.join(" ")}
      className={className}
      style={{
        position: "relative",
        width: 720,
        maxWidth: "100%",
        height: HEIGHT,
        color: CREAM,
        fontSize: 17,
        fontWeight: 500,
        lineHeight: 1.4,
        letterSpacing: "-0.01em",
        textAlign: "left",
        userSelect: "none",
        WebkitUserSelect: "none",
        ...style,
      }}
    >
      <canvas
        aria-hidden="true"
        style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%" }}
      />
      <div style={{ position: "absolute", left: 28, top: 24, right: 124 }}>
        <div
          style={{ fontSize: 30, fontWeight: 700, lineHeight: "36px", letterSpacing: "-0.03em" }}
        >
          {label}
        </div>
        <div data-count="" role="status" style={{ fontVariantNumeric: "tabular-nums" }} />
      </div>
      <button
        type="button"
        data-reset=""
        disabled
        style={{
          position: "absolute",
          right: 20,
          top: 20,
          minHeight: 44,
          padding: "0 12px",
          border: 0,
          borderRadius: 8,
          background: "none",
          color: "inherit",
          font: "inherit",
          fontWeight: 700,
          letterSpacing: "inherit",
          textDecoration: "underline 2px",
          textUnderlineOffset: 4,
          opacity: 0,
          transition: "opacity 0.15s",
          cursor: "pointer",
        }}
      >
        Reset
      </button>
      {(["from", "to"] as const).map((end, i) => (
        <input
          key={end}
          type="range"
          name={name && `${name}-${i ? "max" : "min"}`}
          min={min}
          max={max}
          step={step}
          defaultValue={start[i]}
          aria-label={`${label}, ${end}`}
          style={{
            position: "absolute",
            left: 48,
            right: 48,
            top: TAPE_Y - 8,
            margin: 0,
            opacity: 0,
            pointerEvents: "none",
          }}
        />
      ))}
      <div
        data-grip=""
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: TAPE_Y - 38,
          height: 90,
          cursor: "grab",
          touchAction: "pan-y",
        }}
      />
      {(["From", "To"] as const).map((end) => (
        <label key={end} data-tag="" style={TAG}>
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "50%",
              top: 6,
              boxSizing: "border-box",
              width: 10,
              height: 10,
              marginLeft: -5,
              border: "2px solid #C88A2A",
              borderRadius: "50%",
              background: "#0B463D",
            }}
          />
          <span style={{ display: "block", fontSize: 14, lineHeight: "16px" }}>{end}</span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            aria-label={`${label}, ${end.toLowerCase()}, type a number`}
            style={{
              boxSizing: "border-box",
              width: "100%",
              margin: 0,
              padding: "0 4px",
              border: 0,
              outline: "none",
              background: "none",
              color: "inherit",
              fontFamily: "inherit",
              fontSize: 23,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
              lineHeight: "28px",
              letterSpacing: "-0.03em",
              textAlign: "center",
            }}
          />
        </label>
      ))}
    </div>
  );
}
