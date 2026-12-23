"use client";

// Copycat button from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

interface CopycatButtonOptions {
  /** What lands on the clipboard. Without it, that's the text on the button. */
  value?: string;
  /** Runs after each copy, and gives you the value. */
  onCopied?: (value: string) => void;
  /** How long the cat shows off the copy, in milliseconds. */
  resetAfter?: number;
  /** What the cat says, one line for each copy. After the last one it starts again. */
  lines?: string[];
  /** What the cat says when copying didn't work. */
  sorry?: string;
  /** Does the copying instead of the clipboard. Return false if it didn't work. */
  copy?: (value: string) => boolean | void | Promise<boolean | void>;
  /** Holds the cat still. */
  paused?: boolean;
}

const TAU = Math.PI * 2;
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (n: number) => n * n * (3 - 2 * n);
const part = (n: number, from: number, to: number) => clamp((n - from) / (to - from));
/** Goes a little too far, then comes back. */
const over = (n: number) => 1 + 2.3 * (n - 1) ** 3 + 1.3 * (n - 1) ** 2;
const noise = (i: number) => {
  const n = Math.sin(i * 127.1 + 3.7) * 43758.5453;
  return n - Math.floor(n);
};

type Spot = { x: number; y: number };
const between = (a: Spot, b: Spot, t: number): Spot => ({
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t),
});

// Everything is drawn for text of 18px, and grows and shrinks with it.
const TEXT = 18;
// The row is 84 tall, and the cat needs 82 above it.
const ROW = 84;
const ABOVE = 82;
/** Room for the cat at the right end. */
const SEAT = 186;
/** How far the drawing reaches past the button. */
const AROUND = { side: 64, top: 16, bottom: 96 };
const DOC_H = 42;
const DOC_PAD = 13;

const FUR = "#F7A044";
const FUR_DARK = "#DD7A22";
const FUR_LIGHT = "#FFBE73";
const CREAM = "#FFF1DD";
const PINK = "#F58E8E";
const LINE = "#4A2A18";

// The steps of one copy, in seconds.
const READY = 0.13;
const TAP = 0.36;
const GRAB = 0.44;
const HOLD = 0.9;

const LINES = ["Copied!", "Copied again!", "Copied. Again.", "Still copied.", "Yes, copied!"];
const SORRY = "Oops, couldn’t copy";

/** The words on the button, measured at the size everything is drawn for. */
interface Label {
  words: string;
  font: string;
  /** Its middle. */
  x: number;
  width: number;
}

/** Prints the text on a sheet of paper. */
function printPage(label: Label, ratio: number) {
  const width = label.width + DOC_PAD * 2;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(DOC_H * ratio);
  const c = canvas.getContext("2d")!;
  c.scale(ratio, ratio);
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.roundRect(0, 0, width, DOC_H, 4);
  c.fill();
  c.fillStyle = "#1B1B1F";
  writeText(c, label, DOC_PAD, DOC_H / 2);
  return { canvas, width };
}

/** Writes the label exactly as the page would, starting at x and centred on y. */
function writeText(c: CanvasRenderingContext2D, { words, font }: Label, x: number, y: number) {
  c.font = font;
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  const m = c.measureText(words);
  const line = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
  c.fillText(words, x, y - line / 2 + m.fontBoundingBoxAscent);
}

/** The sheet, drawn in thin slices so it can bow like paper. */
function drawPage(
  c: CanvasRenderingContext2D,
  page: ReturnType<typeof printPage>,
  at: Spot,
  scale: number,
  turn: number,
  bow: number,
  lift: number,
  alpha = 1,
) {
  const { canvas, width } = page;
  const slices = 48;
  const step = width / slices;
  c.save();
  c.globalAlpha = alpha;
  c.translate(at.x, at.y);
  c.rotate(turn);
  c.scale(scale, scale);
  c.save();
  c.shadowColor = "rgba(40,20,50,0.24)";
  c.shadowBlur = (5 + lift * 16) * 2;
  c.shadowOffsetY = (2 + lift * 12) * 2;
  c.fillStyle = "#fff";
  c.fillRect(-width / 2 + 2, -DOC_H / 2 + 2, width - 4, DOC_H - 4);
  c.restore();
  for (let i = 0; i < slices; i++) {
    const s = (i + 0.5) / slices;
    const y = Math.sin(s * Math.PI) * bow;
    c.drawImage(
      canvas,
      (i / slices) * canvas.width,
      0,
      canvas.width / slices,
      canvas.height,
      -width / 2 + i * step - 0.2,
      -DOC_H / 2 + y,
      step + 0.4,
      DOC_H,
    );
  }
  c.restore();
}

interface Mood {
  /** Where it looks, from -1 to 1. */
  gaze: Spot;
  /** 1 is wide open, 0 is shut. */
  open: number;
  /** 0 is a slit, 1 is a big round pupil. */
  wide: number;
  happy: number;
  /** How far the ears turn out. */
  ears: number;
  tilt: number;
  mouth: number;
}

function drawHead(c: CanvasRenderingContext2D, at: Spot, mood: Mood, squash: number) {
  c.save();
  c.translate(at.x, at.y);
  c.rotate(mood.tilt);
  c.scale(1 + squash, 1 - squash);
  c.lineCap = c.lineJoin = "round";

  // Ears.
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * 27, -21);
    c.rotate(side * (0.2 + mood.ears * 0.42));
    c.fillStyle = FUR_DARK;
    c.beginPath();
    c.moveTo(-15, 9);
    c.quadraticCurveTo(-11, -17, side * 3 - 2, -26);
    c.quadraticCurveTo(side * 3, -28.5, side * 3 + 2, -26);
    c.quadraticCurveTo(13, -15, 15, 9);
    c.closePath();
    c.fill();
    c.fillStyle = PINK;
    c.beginPath();
    c.moveTo(-8.5, 7);
    c.quadraticCurveTo(-6, -9, side * 2.4, -17);
    c.quadraticCurveTo(7, -8, 8.5, 7);
    c.closePath();
    c.fill();
    c.restore();
  }

  // Head.
  const fur = c.createRadialGradient(-10, -16, 6, 0, 2, 54);
  fur.addColorStop(0, FUR_LIGHT);
  fur.addColorStop(0.55, FUR);
  fur.addColorStop(1, "#EE8E33");
  c.fillStyle = fur;
  c.beginPath();
  c.moveTo(0, -33);
  c.bezierCurveTo(27, -33, 46, -17, 47, 4);
  c.bezierCurveTo(48, 25, 26, 34, 0, 34);
  c.bezierCurveTo(-26, 34, -48, 25, -47, 4);
  c.bezierCurveTo(-46, -17, -27, -33, 0, -33);
  c.fill();

  // Tabby stripes.
  c.strokeStyle = FUR_DARK;
  c.lineWidth = 4.6;
  c.beginPath();
  c.moveTo(0, -30);
  c.lineTo(0, -18);
  c.moveTo(-11, -28.5);
  c.quadraticCurveTo(-10, -23, -8.5, -19.5);
  c.moveTo(11, -28.5);
  c.quadraticCurveTo(10, -23, 8.5, -19.5);
  for (const side of [-1, 1]) {
    c.moveTo(side * 44.5, 1);
    c.quadraticCurveTo(side * 39, 2, side * 35, 1);
    c.moveTo(side * 43, 12.5);
    c.quadraticCurveTo(side * 38, 12, side * 34.5, 9.5);
  }
  c.stroke();

  // The face slides a little with the gaze, so the head feels round.
  const fx = mood.gaze.x * 3.2;
  const fy = mood.gaze.y * 2.2;
  c.translate(fx, fy);
  c.fillStyle = CREAM;
  c.beginPath();
  c.ellipse(-8.5, 16.5, 12, 9.6, 0.12, 0, TAU);
  c.ellipse(8.5, 16.5, 12, 9.6, -0.12, 0, TAU);
  c.ellipse(0, 22, 9, 7, 0, 0, TAU);
  c.fill();
  c.fillStyle = "rgba(245,120,110,0.28)";
  c.beginPath();
  c.ellipse(-28, 12, 7, 4.4, 0, 0, TAU);
  c.ellipse(28, 12, 7, 4.4, 0, 0, TAU);
  c.fill();

  // Eyes.
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * 18.5, -1.5);
    if (mood.happy > 0.5) {
      c.strokeStyle = LINE;
      c.lineWidth = 3.4;
      c.beginPath();
      c.arc(0, 3.6, 8.2, Math.PI * 1.13, Math.PI * 1.87);
      c.stroke();
    } else {
      const tall = 10.8 * Math.max(mood.open * (1 - mood.happy), 0.06);
      c.fillStyle = "#FFFDF2";
      c.beginPath();
      c.ellipse(0, 0, 10.4, tall, 0, 0, TAU);
      c.fill();
      c.save();
      c.clip();
      const iris = c.createRadialGradient(
        mood.gaze.x * 3.4,
        mood.gaze.y * 2.8,
        1,
        mood.gaze.x * 3.4,
        mood.gaze.y * 2.8,
        10,
      );
      iris.addColorStop(0, "#B8E05A");
      iris.addColorStop(1, "#6FAF3A");
      c.fillStyle = iris;
      c.beginPath();
      c.arc(mood.gaze.x * 3.4, mood.gaze.y * 2.8, 9.2, 0, TAU);
      c.fill();
      c.fillStyle = "#1E130D";
      c.beginPath();
      c.ellipse(
        mood.gaze.x * 4.4,
        mood.gaze.y * 3.4,
        mix(2.5, 6.8, mood.wide),
        mix(7.2, 7.4, mood.wide),
        0,
        0,
        TAU,
      );
      c.fill();
      c.fillStyle = "#fff";
      c.beginPath();
      c.arc(mood.gaze.x * 4.4 - 2.6, mood.gaze.y * 3.4 - 3.2, 2.3, 0, TAU);
      c.arc(mood.gaze.x * 4.4 + 2.4, mood.gaze.y * 3.4 + 2.8, 1.1, 0, TAU);
      c.fill();
      c.restore();
      c.strokeStyle = LINE;
      c.lineWidth = 2.1;
      c.beginPath();
      c.ellipse(0, 0, 10.4, tall, 0, Math.PI, TAU);
      c.stroke();
    }
    c.restore();
  }

  // Nose, mouth and whiskers.
  c.fillStyle = PINK;
  c.beginPath();
  c.moveTo(-4.4, 9.4);
  c.quadraticCurveTo(0, 8, 4.4, 9.4);
  c.quadraticCurveTo(3.6, 13, 0, 14.2);
  c.quadraticCurveTo(-3.6, 13, -4.4, 9.4);
  c.fill();
  if (mood.mouth > 0.05) {
    c.fillStyle = "#9C3B3B";
    c.beginPath();
    c.ellipse(0, 19.4, 4.6, 4.8 * mood.mouth, 0, 0, TAU);
    c.fill();
  }
  c.strokeStyle = LINE;
  c.lineWidth = 1.9;
  c.beginPath();
  c.moveTo(0, 14.4);
  c.lineTo(0, 16.4);
  c.moveTo(-7.4, 16.8);
  c.quadraticCurveTo(-3.6, 21, 0, 16.4);
  c.quadraticCurveTo(3.6, 21, 7.4, 16.8);
  c.stroke();
  c.strokeStyle = "rgba(255,255,255,0.85)";
  c.lineWidth = 1.3;
  c.beginPath();
  for (const side of [-1, 1]) {
    for (const [y0, y1] of [
      [13.5, 9],
      [17, 17.5],
    ]) {
      c.moveTo(side * 19, y0);
      c.quadraticCurveTo(side * 32, y0 - 1.5, side * 45, y1 + mood.ears * 2);
    }
  }
  c.stroke();
  c.restore();
}

/** An arm that stretches like a cartoon, with a paw on the end. */
function drawArm(c: CanvasRenderingContext2D, from: Spot, to: Spot, bend: number, curl: number) {
  const long = Math.hypot(to.x - from.x, to.y - from.y);
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - bend };
  c.save();
  c.lineCap = "round";
  // Stretched arms get thinner.
  const thick = mix(19, 13.5, clamp(long / 230));
  if (long > 6) {
    c.strokeStyle = FUR;
    c.lineWidth = thick;
    c.beginPath();
    c.moveTo(from.x, from.y);
    c.quadraticCurveTo(mid.x, mid.y, to.x, to.y);
    c.stroke();
    c.strokeStyle = FUR_DARK;
    c.lineWidth = 3.8;
    const at = (t: number): Spot => ({
      x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * mid.x + t * t * to.x,
      y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * mid.y + t * t * to.y,
    });
    for (let d = 26; d < long - 22; d += 20) {
      const p = at(d / long);
      const q = at(d / long + 0.02);
      const a = Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2;
      const r = thick * 0.3;
      c.beginPath();
      c.moveTo(p.x - Math.cos(a) * thick * 0.42, p.y - Math.sin(a) * thick * 0.42);
      c.lineTo(p.x + Math.cos(a) * r * 0.4, p.y + Math.sin(a) * r * 0.4);
      c.stroke();
    }
  }
  c.translate(to.x, to.y);
  c.rotate(curl);
  c.fillStyle = CREAM;
  c.beginPath();
  c.ellipse(0, 1, 14, 12.4, 0, 0, TAU);
  c.fill();
  c.strokeStyle = "rgba(120,70,40,0.42)";
  c.lineWidth = 1.9;
  c.beginPath();
  c.moveTo(-4.6, 6.2);
  c.lineTo(-4.6, 11.4);
  c.moveTo(4.6, 6.2);
  c.lineTo(4.6, 11.4);
  c.stroke();
  c.restore();
}

function drawTail(c: CanvasRenderingContext2D, root: Spot, time: number, joy: number) {
  c.save();
  c.lineCap = "round";
  const points: Spot[] = [];
  let a = Math.PI / 2 - 0.15;
  let { x, y } = root;
  for (let i = 0; i <= 26; i++) {
    points.push({ x, y });
    const t = i / 26;
    a += Math.sin(time * mix(1.5, 5, joy) - t * 2.6) * 0.06 * t - (t > 0.45 ? 0.115 : -0.012);
    x += Math.cos(a) * 3.2;
    y += Math.sin(a) * 3.2;
  }
  const line = (from: number, to: number, color: string, size: number) => {
    c.strokeStyle = color;
    c.lineWidth = size;
    c.beginPath();
    for (let i = from; i <= to; i++) c.lineTo(points[i].x, points[i].y);
    c.stroke();
  };
  line(0, 26, FUR, 14);
  c.lineCap = "butt";
  for (const i of [7, 12, 17]) line(i, i + 2, FUR_DARK, 14);
  c.lineCap = "round";
  line(23, 26, CREAM, 14);
  c.restore();
}

function drawBubble(
  c: CanvasRenderingContext2D,
  at: Spot,
  words: string,
  grow: number,
  family: string,
  paint: string,
  ink: string,
) {
  if (grow <= 0.01) return;
  c.save();
  c.translate(at.x, at.y);
  c.scale(grow, grow);
  c.font = `600 15px ${family}`;
  const wide = c.measureText(words).width + 28;
  c.fillStyle = paint;
  c.beginPath();
  c.roundRect(-wide - 8, -19, wide, 34, 17);
  c.fill();
  c.beginPath();
  c.moveTo(-20, -4);
  c.quadraticCurveTo(-6, -2, 0, 5);
  c.quadraticCurveTo(-12, 8, -26, 9);
  c.closePath();
  c.fill();
  c.fillStyle = ink;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(words, -wide / 2 - 8, -1.4);
  c.restore();
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, and pages without clipboard permission.
    const focused = document.activeElement as HTMLElement | null;
    const box = document.createElement("textarea");
    box.value = text;
    box.style.cssText = "position:fixed;opacity:0";
    document.body.append(box);
    box.select();
    const done = document.execCommand("copy");
    box.remove();
    focused?.focus({ preventScroll: true });
    return done;
  }
}

/** Whether a CSS colour is light, whatever way it's written. */
function isLight(color: string) {
  const c = document.createElement("canvas").getContext("2d")!;
  c.fillStyle = color;
  c.fillRect(0, 0, 1, 1);
  const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
  return r * 0.3 + g * 0.6 + b * 0.1 > 128;
}

/**
 * Puts the cat on a <button> that holds the text and an empty <canvas>. An element with
 * role="status" right after the button tells screen readers what happened. Options are read as it
 * goes. Returns a function that removes the behaviour.
 */
function mountCopycatButton(
  button: HTMLButtonElement,
  options: CopycatButtonOptions = {},
): () => void {
  const text = button.firstElementChild as HTMLElement;
  const el = button.querySelector("canvas")!;
  const c = el.getContext("2d")!;
  const next = button.nextElementSibling;
  const status = next?.getAttribute("role") === "status" ? next : null;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let page: { key: string; label: Label; sheet: ReturnType<typeof printPage> } | null = null;
  let tone = { color: "", light: false };
  let gone = false;
  let frame = 0;
  let last = 0;
  let seen = false;
  let drawn = false;
  let busy = false;
  let began = -1;
  let failed = false;
  let copies = 0;
  /** Still showing off the copy before this one. */
  let holding = false;
  let near = 0;
  let nearTo = 0;
  const gaze = { x: -0.5, y: 0.5 };
  const aim = { x: -0.5, y: 0.5 };

  const showFor = () => (options.resetAfter ?? 1900) / 1000;
  const said = () => {
    if (failed) return options.sorry ?? SORRY;
    const lines = options.lines?.length ? options.lines : LINES;
    return lines[Math.max(copies - 1, 0) % lines.length];
  };

  function paint(now: number) {
    frame = 0;
    if (options.paused && drawn) {
      last = 0;
      if (seen) wake();
      return;
    }
    drawn = true;
    const time = now / 1000;
    const dt = Math.min(time - last, 0.05);
    last = time;
    const css = getComputedStyle(button);
    const { color } = css;
    if (tone.color !== color) tone = { color, light: isLight(color) };
    // Light words mean a dark page.
    const dark = tone.light;
    const type = getComputedStyle(text);
    const k = parseFloat(type.fontSize) / TEXT || 1;
    const ratio = Math.min(devicePixelRatio || 1, 3);
    const words = text.textContent ?? "";
    const font = `${type.fontWeight} ${TEXT}px ${type.fontFamily}`;
    const key = [words, font, text.offsetWidth, text.offsetLeft, k, ratio].join();
    if (page?.key !== key) {
      const width = text.offsetWidth / k;
      const label = { words, font, width, x: text.offsetLeft / k + width / 2 };
      page = { key, label, sheet: printPage(label, ratio * k) };
    }
    const { label, sheet } = page;
    const wide = button.offsetWidth + AROUND.side * 2 * k;
    const high = button.offsetHeight + (AROUND.top + AROUND.bottom) * k;
    if (el.width !== Math.round(wide * ratio) || el.height !== Math.round(high * ratio)) {
      el.width = Math.round(wide * ratio);
      el.height = Math.round(high * ratio);
      el.style.width = `${wide}px`;
      el.style.height = `${high}px`;
      el.style.left = `${-AROUND.side * k}px`;
      el.style.top = `${-AROUND.top * k}px`;
    }
    const s = began >= 0 ? time - began : -1;
    const ease = 1 - Math.exp(-dt * 9);
    near += ((s >= 0 || calm.matches ? 0 : nearTo) - near) * ease;

    c.setTransform(ratio * k, 0, 0, ratio * k, 0, 0);
    c.clearRect(0, 0, wide / k, high / k);
    // From here on, y = 0 is the top edge of the row.
    c.translate(AROUND.side, AROUND.top + button.offsetHeight / k - ROW);

    const w = button.offsetWidth / k;
    const cat: Spot = { x: w - SEAT / 2 - 2, y: 0 };
    const doc: Spot = { x: label.x, y: ROW / 2 };
    const end = HOLD + showFor();

    // Where everything is right now.
    const restL: Spot = { x: cat.x - 33, y: 5 };
    const restR: Spot = { x: cat.x + 33, y: 5 };
    const fit = Math.min(118 / sheet.width, 0.82);
    const held: Spot = { x: cat.x, y: 47 };
    const gripL: Spot = { x: held.x - (sheet.width * fit) / 2 - 7, y: held.y + 5 };
    const gripR: Spot = { x: held.x + (sheet.width * fit) / 2 + 7, y: held.y + 5 };
    const tap: Spot = { x: doc.x + sheet.width * 0.2, y: doc.y + 6 };

    const ready = s >= 0 ? smooth(part(s, 0, READY)) * (1 - smooth(part(s, READY, TAP))) : 0;
    const reach = s >= 0 ? over(part(s, READY, TAP)) * (s > READY ? 1 : 0) : 0;
    const pull = s >= 0 && !failed ? smooth(part(s, GRAB, HOLD)) : 0;
    const give = s >= 0 ? smooth(part(s, end, end + (calm.matches ? 0.001 : 0.4))) : 0; // tucking it away
    let left = between(between(restL, { x: restL.x - 19, y: -9 }, ready), tap, reach);
    let right = restR;
    let bendL = Math.sin(clamp(reach) * Math.PI * 0.5) * 34;
    let curlL = -0.35 * clamp(reach);
    if (s >= GRAB && !failed) {
      left = between(tap, gripL, pull);
      left.y -= Math.sin(pull * Math.PI) * 16;
      bendL = mix(34, -4, pull);
      curlL = mix(-0.35, 0.25, pull);
      right = between(restR, gripR, over(part(s, GRAB + 0.14, HOLD)));
    }
    if (give > 0) {
      left = between(gripL, restL, give);
      right = between(gripR, restR, give);
      bendL = 0;
      curlL = mix(0.25, 0, give);
    }
    if (failed && s >= GRAB) {
      // A quick flick, and it is off the table.
      const flick = smooth(part(s, GRAB, GRAB + 0.14));
      const home = smooth(part(s, GRAB + 0.2, GRAB + 0.6));
      left = between(between(tap, { x: tap.x - 46, y: tap.y + 16 }, flick), restL, home);
      bendL = mix(34, 0, home);
      curlL = mix(mix(-0.35, 0.5, flick), 0, home);
    }
    if (near > 0.01 && s < 0) {
      // An itchy paw.
      left = { x: left.x - near * 7, y: left.y - near * (7 + Math.sin(time * 9) * 3) };
      curlL = -near * 0.3;
    }

    // How it feels.
    const joy =
      s >= 0 && !failed
        ? smooth(part(s, HOLD - 0.06, HOLD + 0.06)) * (1 - smooth(part(s, end - 0.1, end)))
        : 0;
    const guilty =
      failed && s > GRAB ? smooth(part(s, GRAB, GRAB + 0.2)) * (1 - smooth(part(s, 2.6, 3))) : 0;
    let want: Spot = aim;
    if (s >= 0 && s < HOLD) {
      const focus = between(doc, left, smooth(part(s, GRAB, HOLD)));
      want = { x: clamp((focus.x - cat.x) / 120, -1, 1), y: clamp((focus.y + 34) / 90, -1, 1) };
    }
    if (guilty > 0.3) want = { x: 0.9, y: -0.85 };
    const follow = calm.matches ? 1 : 1 - Math.exp(-dt * 13);
    gaze.x += (want.x - gaze.x) * follow;
    gaze.y += (want.y - gaze.y) * follow;

    const beat = time / 3.7;
    const blink = calm.matches
      ? 0
      : Math.max(
          0,
          1 -
            Math.abs((beat - Math.floor(beat) - noise(Math.floor(beat)) * 0.7 - 0.1) * 3.7) / 0.085,
        );
    const flickEar = calm.matches
      ? 0
      : Math.max(0, Math.sin(time * 0.9 + 2) - 0.985) * 40 * Math.sin(time * 38);
    const breath = calm.matches ? 0 : Math.sin(time * 1.9) * 0.9;
    const landed =
      s >= HOLD && !failed && !calm.matches
        ? Math.sin((s - HOLD) * 24) * Math.exp(-(s - HOLD) * 6)
        : 0;
    const head: Spot = {
      x: cat.x + gaze.x * 3 - clamp(reach) * (1 - pull) * 13 - near * 5,
      y: -29 + breath + near * 4 + ready * 6 - clamp(reach) * (1 - pull) * 3 + landed * 4 - joy * 2,
    };

    // Behind the row.
    drawTail(c, { x: cat.x + 38, y: ROW - 10 }, calm.matches ? 0 : time, Math.max(joy, near * 0.5));
    c.fillStyle = FUR;
    c.beginPath();
    c.ellipse(cat.x, 12 + breath * 0.5, 47, 34, 0, 0, TAU);
    c.fill();

    // The row and its text.
    c.save();
    c.shadowColor = dark ? "rgba(0,0,0,0.4)" : "rgba(40,34,70,0.12)";
    c.shadowBlur = 14 * ratio;
    c.shadowOffsetY = 5 * ratio;
    c.fillStyle = dark ? "#212121" : "#F1F1F6";
    c.beginPath();
    c.roundRect(0, 0, w, ROW, 24);
    c.fill();
    c.restore();
    if (button.matches(":focus-visible")) {
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(-6, -6, w + 12, ROW + 12, 30);
      c.stroke();
    }
    // The text gives a little when the paw lands on it.
    const press =
      s >= 0 ? smooth(part(s, TAP - 0.05, TAP)) * (1 - over(part(s, GRAB, GRAB + 0.25))) : 0;
    c.save();
    c.translate(doc.x, doc.y + press * 2.5);
    c.scale(1 - press * 0.025, 1 - press * 0.07);
    c.fillStyle = color;
    writeText(c, label, -label.width / 2, 0);
    c.restore();

    // The copy.
    const showOld = holding && s >= 0 && s < HOLD - 0.05;
    if (showOld) drawPage(c, sheet, held, fit, 0, 0, 0.1);
    const drag = Math.sin(pull * Math.PI);
    const copyAt = () => {
      if (give > 0) {
        // Tucked safely behind its back.
        const spot = between(held, { x: cat.x + 6, y: -22 }, give);
        drawPage(
          c,
          sheet,
          spot,
          fit * (1 - give * 0.72),
          give * 0.5,
          0,
          0.1,
          1 - part(give, 0.75, 1),
        );
        return;
      }
      const spot = between(doc, held, pull);
      spot.y -= drag * 20;
      const swing = landed * 0.06;
      drawPage(
        c,
        sheet,
        { x: spot.x, y: spot.y + landed * 3 },
        mix(1 + (1 - part(s, TAP, GRAB)) * 0.05, fit, pull),
        -drag * 0.15 + swing,
        drag * 9,
        drag * 0.8 + (1 - pull) * 0.15,
        1,
      );
    };
    const tucked = give > 0;
    if (s > TAP && !failed && tucked && give < 1) copyAt();
    drawHead(
      c,
      head,
      {
        gaze,
        open: (1 - blink) * (1 - ready * 0.25),
        wide: calm.matches
          ? 0.5
          : clamp(0.22 + near * 0.55 + (s >= 0 && s < HOLD ? 0.75 : 0) + guilty * 0.4),
        happy: joy,
        ears: clamp(guilty * 1.1 + ready * 0.5 - near * 0.25 + flickEar * 0.2, -0.4, 1.2),
        tilt:
          gaze.x * 0.05 -
          clamp(reach) * (1 - pull) * 0.09 +
          (calm.matches ? 0 : joy * Math.sin(time * 5) * 0.045) +
          guilty * 0.09,
        mouth: joy * 0.9,
      },
      ready * 0.05 - joy * 0.015 + landed * 0.03,
    );
    if (s > TAP && !failed && !tucked) copyAt();
    if (failed && s > TAP && s < 1.9 && !calm.matches) {
      const f = Math.max(s - GRAB - 0.04, 0);
      drawPage(
        c,
        sheet,
        { x: doc.x - f * 150, y: doc.y + 250 * f * f - f * 40 },
        1 - f * 0.16,
        -f * 0.9,
        6 * Math.sin(f * 7),
        0.3,
        1 * (1 - part(f, 0.5, 0.8)),
      );
    }

    // The paws, in front of everything they hold.
    if (showOld) {
      // One paw keeps the old copy while the other gets the new one.
      right = gripR;
    }
    drawArm(c, { x: cat.x + 30, y: 1 }, right, 0, 0);
    drawArm(c, { x: cat.x - 30, y: 1 }, left, bendL, curlL);

    const talk =
      s >= 0
        ? failed
          ? part(s, GRAB + 0.3, GRAB + 0.52) * (1 - smooth(part(s, 2.8, 3)))
          : part(s, HOLD + 0.02, HOLD + 0.24) * (1 - smooth(part(s, end - 0.15, end)))
        : 0;
    drawBubble(
      c,
      { x: cat.x - 50, y: -44 + breath },
      said(),
      talk > 0 ? (talk < 1 ? over(talk) : 1) : 0,
      css.fontFamily,
      failed ? "#E0383E" : color,
      failed ? "#FFFFFF" : dark ? "#101010" : "#FFFFFF",
    );
    if (s >= HOLD && busy && !failed) {
      busy = false;
      holding = true;
    }
    if (s > (failed ? 3 : end + 0.42)) {
      began = -1;
      holding = false;
      busy = false;
    }
    // It breathes, blinks and watches, but only while somebody can see it.
    if (began >= 0 || (seen && !calm.matches)) wake();
  }
  function wake() {
    if (!gone) frame ||= requestAnimationFrame(paint);
  }

  async function run() {
    if (busy) return;
    busy = true;
    if (status) status.textContent = "";
    const value = options.value ?? text.textContent ?? "";
    let ok = false;
    try {
      ok = (await (options.copy ?? copyText)(value)) !== false;
    } catch {
      // The cat says sorry.
    }
    if (gone) return;
    const now = performance.now() / 1000;
    holding = holding && began >= 0 && now - began < HOLD + showFor();
    failed = !ok;
    if (ok) copies++;
    began = now - (calm.matches ? HOLD : 0);
    last = now;
    if (status) status.textContent = said();
    wake();
    if (ok) options.onCopied?.(value);
  }
  function watch(e: PointerEvent) {
    const area = button.getBoundingClientRect();
    const k = area.height / (ROW + ABOVE);
    const x = e.clientX - (area.right - (SEAT / 2) * k);
    const y = e.clientY - (area.bottom - (ROW + 30) * k);
    const far = Math.hypot(x, y) || 1;
    const pull = Math.min(far / (110 * k), 1);
    aim.x = (x / far) * pull;
    aim.y = (y / far) * pull;
    const inside =
      e.clientX > area.left &&
      e.clientX < area.right &&
      e.clientY > area.top &&
      e.clientY < area.bottom;
    nearTo = inside && e.pointerType !== "touch" && !button.disabled ? 1 : 0;
  }

  const eyes = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) wake();
  });
  const sizes = new ResizeObserver(redraw);
  /** Anything that changes how it looks, even when it's holding still. */
  function redraw() {
    drawn = false;
    wake();
  }
  const looks = new MutationObserver(redraw);
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  eyes.observe(button);
  sizes.observe(button);
  looks.observe(document.documentElement, { attributes: true });
  looks.observe(text, { characterData: true, childList: true, subtree: true });
  scheme.addEventListener("change", redraw);
  document.fonts.addEventListener("loadingdone", redraw);
  addEventListener("pointermove", watch, true);
  button.addEventListener("click", run);
  button.addEventListener("focus", redraw);
  button.addEventListener("blur", redraw);

  return () => {
    gone = true;
    cancelAnimationFrame(frame);
    eyes.disconnect();
    sizes.disconnect();
    looks.disconnect();
    scheme.removeEventListener("change", redraw);
    document.fonts.removeEventListener("loadingdone", redraw);
    removeEventListener("pointermove", watch, true);
    button.removeEventListener("click", run);
    button.removeEventListener("focus", redraw);
    button.removeEventListener("blur", redraw);
  };
}

/* React */

export function CopycatButton({
  value,
  label = value,
  disabled,
  className,
  style,
  onCopied,
  resetAfter,
  lines,
  sorry,
  copy,
  paused,
}: CopycatButtonOptions & {
  value: string;
  /** What the button shows, if that's different from the value. */
  label?: string;
  disabled?: boolean;
  className?: string;
  /** `fontSize` makes all of it bigger or smaller, cat included. */
  style?: CSSProperties;
}) {
  const button = useRef<HTMLButtonElement>(null);
  // The cat reads this as it goes, so new settings don't start it again.
  const live = useRef<CopycatButtonOptions>({});
  useEffect(() => {
    Object.assign(live.current, { value, onCopied, resetAfter, lines, sorry, copy, paused });
  });
  useEffect(() => mountCopycatButton(button.current!, live.current), []);
  return (
    <>
      <button
        ref={button}
        data-slot="copycat-button"
        type="button"
        disabled={disabled}
        aria-label={`Copy ${label}`}
        className={className}
        style={{
          position: "relative",
          display: "inline-flex",
          alignItems: "center",
          boxSizing: "border-box",
          height: "9.2222em",
          padding: "4.5556em 10.3333em 0 1.7778em",
          border: 0,
          background: "none",
          color: "inherit",
          font: "inherit",
          fontSize: 18,
          lineHeight: 1,
          letterSpacing: 0,
          whiteSpace: "nowrap",
          outline: "none",
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.5 : 1,
          touchAction: "manipulation",
          userSelect: "none",
          WebkitUserSelect: "none",
          ...style,
        }}
      >
        {/* Only here for its size: what you see is on the canvas. */}
        <code style={{ fontSize: "inherit", fontWeight: 500, opacity: 0 }}>{label}</code>
        <canvas
          aria-hidden="true"
          style={{ position: "absolute", maxWidth: "none", pointerEvents: "none" }}
        />
      </button>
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
    </>
  );
}
