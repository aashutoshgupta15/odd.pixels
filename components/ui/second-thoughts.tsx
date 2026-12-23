"use client";

// Second thoughts from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

interface SecondThoughtsOptions {
  /** Called with a note's id when its ball drops into the bin. Until then it can be undone. */
  onDelete?: (id: string) => void;
  onUndo?: (id: string) => void;
  /** How long a ball takes to reach the bin, in milliseconds. */
  duration?: number;
  /** The words on the bar when nothing is on its way to the bin. */
  hint?: string;
  /** The words on the bar when there are no notes. */
  emptyMessage?: string;
  /** Holds everything still. */
  paused?: boolean;
}

const TAU = Math.PI * 2;
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => n * n * n * (n * (n * 6 - 15) + 10);
const part = (n: number, from: number, to: number) => clamp((n - from) / (to - from));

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
      return goal;
    }
    for (let i = 0; i < 3; i++) {
      this.v += ((goal - this.p) * this.pull - this.v * this.drag) * (dt / 3);
      this.p += this.v * (dt / 3);
    }
    return this.p;
  }
}

/** Room at both sides, for the ball to fall past the notes. */
const PAD = 34;
/** One note. */
const HIGH = 64;
/** Between two notes. */
const CLOSE = 13;
/** Between two notes while a ball is on its way. */
const APART = 38;
const BALL = 17.5;
/** The drawing starts this far above the list. */
const SKY = 60;
/** How far the notes slide out to catch the ball. */
const SHIFT = 15;
const SLOPE = 0.052;
/** Seconds to fall from one note to the next. */
const DROP = 0.24;
const BIN = { w: 66, h: 74, gap: 34 };
const NIGHT = "#211737";
const heightOf = (notes: number) =>
  Math.max(notes, 1) * (HIGH + CLOSE) + HIGH + BIN.gap + BIN.h + 34;

/** The same "random" number for the same place, so a note always crumples its own way. */
const hash = (a: number, b: number, c = 0) => {
  const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

interface Art {
  page: HTMLCanvasElement;
  c: CanvasRenderingContext2D;
}
function blank(w: number, h: number, k: number): Art {
  const page = document.createElement("canvas");
  page.width = Math.max(Math.round(w * k), 1);
  page.height = Math.max(Math.round(h * k), 1);
  const c = page.getContext("2d")!;
  c.scale(k, k);
  return { page, c };
}

/**
 * Six papers from one set: equally bright, so no note shouts louder than the next.
 * Each has its own ink, a very dark version of its own colour.
 */
const STOCK = [
  { paper: "#FFD45C", ink: "#3D2A00" }, // butter
  { paper: "#C8B4FF", ink: "#28135C" }, // lilac
  { paper: "#FF9270", ink: "#4A1206" }, // coral
  { paper: "#93DDB6", ink: "#07382A" }, // mint
  { paper: "#93C6FF", ink: "#08284F" }, // sky
  { paper: "#FFABCB", ink: "#4F0D30" }, // rose
];

/** Draws one note: torn at both ends, with a quiet pattern in its own ink. */
function drawPaper(kind: number, w: number, k: number, seed: number): Art {
  const art = blank(w, HIGH, k);
  const { c } = art;
  const { paper, ink } = STOCK[kind];
  c.beginPath();
  for (let y = 0; y <= HIGH; y += 4) c.lineTo(1 + hash(y, seed) * 4.5, y);
  for (let y = HIGH; y >= 0; y -= 4) c.lineTo(w - 1 - hash(y, seed, 9) * 4.5, y);
  c.closePath();
  c.clip();
  c.fillStyle = paper;
  c.fillRect(0, 0, w, HIGH);
  c.fillStyle = c.strokeStyle = ink;
  c.lineWidth = 1;
  c.globalAlpha = 0.13;
  c.beginPath();
  const lines = (step: number, from: number, across: boolean) => {
    for (let at = from; at < (across ? HIGH : w); at += step) {
      c.moveTo(across ? 0 : at, across ? at : 0);
      c.lineTo(across ? w : at, across ? at : HIGH);
    }
  };
  if (kind === 0) {
    // Ruled, with a margin
    lines(16, 16.5, true);
    c.stroke();
    c.globalAlpha = 0.32;
    c.fillRect(19, 0, 1.3, HIGH);
  } else if (kind === 1) {
    lines(12, 8.5, true);
    lines(12, 8.5, false);
    c.stroke();
  } else if (kind === 2) {
    // The edge of an envelope
    c.globalAlpha = 0.6;
    for (let x = -8; x < w + 8; x += 18)
      for (const y of [0, HIGH - 5]) {
        c.moveTo(x + 4, y);
        c.lineTo(x + 13, y);
        c.lineTo(x + 9, y + 5);
        c.lineTo(x, y + 5);
        c.closePath();
      }
    c.fill();
  } else if (kind === 3) {
    c.globalAlpha = 0.24;
    for (let y = 6; y < HIGH; y += 10) for (let x = 8; x < w; x += 10) c.rect(x, y, 1.8, 1.8);
    c.fill();
  } else if (kind === 4) {
    c.globalAlpha = 0.07;
    for (let y = 0; y < HIGH; y += 21.4) c.rect(0, y, w, 10.7);
    c.fill();
  } else {
    for (let x = -HIGH; x < w; x += 13) {
      c.moveTo(x, HIGH);
      c.lineTo(x + HIGH, 0);
    }
    c.stroke();
  }
  // A hint of fibre, and light along the top edge
  c.globalAlpha = 0.07;
  for (let i = 0; i < w / 3; i++) {
    c.strokeStyle = hash(i, seed) > 0.5 ? ink : "#FFFFFF";
    const [x, y, a] = [hash(i, 1, seed) * w, hash(i, 2, seed) * HIGH, hash(i, 3) * TAU];
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7);
    c.stroke();
  }
  c.globalAlpha = 0.45;
  c.fillStyle = "#FFFFFF";
  c.fillRect(0, 0, w, 1.2);
  c.globalAlpha = 0.14;
  c.fillStyle = ink;
  c.fillRect(0, HIGH - 1.3, w, 1.3);
  c.globalAlpha = 1;
  return art;
}

/** A sheet cut into triangles. Each corner knows its place on the flat note, halfway, and on the ball. */
interface Mesh {
  flat: number[][];
  mid: number[][];
  ball: number[][];
  late: number[];
  tris: number[][];
}
function makeMesh(w: number, seed: number): Mesh {
  const cols = Math.max(Math.round(w / 34), 8);
  const rows = 4;
  const mesh: Mesh = { flat: [], mid: [], ball: [], late: [], tris: [] };
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const wob = (n: number) => (hash(i, j, seed + n) - 0.5) * 2;
      const x = (i / cols) * w + (i === 0 || i === cols ? 0 : wob(1) * 9);
      const y = (j / rows) * HIGH + (j === 0 || j === rows ? 0 : wob(2) * 4.5);
      mesh.flat.push([x - w / 2, y - HIGH / 2, 0]);
      const u = x / w;
      const v = y / HIGH;
      // Halfway it is a fan of folds, already much shorter.
      mesh.mid.push([
        (u - 0.5) * w * 0.34 + wob(3) * 8,
        (v - 0.5) * 60 + wob(4) * 12,
        (i % 2 ? 1 : -1) * 20 + wob(5) * 12,
      ]);
      const a = u * TAU * 1.55 + wob(6) * 0.34;
      const b = mix(0.06, 0.94, v) * Math.PI;
      const r = BALL * (0.86 + hash(i, j, seed + 7) * 0.3);
      mesh.ball.push([
        Math.cos(a) * Math.sin(b) * r,
        Math.cos(b) * r,
        Math.sin(a) * Math.sin(b) * r,
      ]);
      mesh.late.push((1 - Math.abs(u - 0.5) * 2) * 0.24 + hash(i, j, seed + 8) * 0.1);
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const [b, d, e] = [a + 1, a + cols + 1, a + cols + 2];
      if (hash(i, j, seed + 11) > 0.5) mesh.tris.push([a, b, d], [b, e, d]);
      else mesh.tris.push([a, b, e], [a, e, d]);
    }
  return mesh;
}

/**
 * Draws the sheet somewhere between flat (0) and a tight ball (1).
 * Every face catches the light its own way.
 */
function drawSheet(
  c: CanvasRenderingContext2D,
  mesh: Mesh,
  art: Art,
  w: number,
  x: number,
  y: number,
  crumple: number,
  spin: number,
  size = 1,
) {
  const [cos, sin] = [Math.cos(spin), Math.sin(spin)];
  const at = mesh.flat.map((flat, i) => {
    const t = ease(clamp(crumple * 1.34 - mesh.late[i]));
    const [a, b, d] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
    const p = [0, 1, 2].map((n) => flat[n] * a + mesh.mid[i][n] * b + mesh.ball[i][n] * d);
    return [(p[0] * cos - p[1] * sin) * size, (p[0] * sin + p[1] * cos) * size, p[2]];
  });
  const faces = mesh.tris
    .map((tri) => {
      const [p, q, r] = tri.map((i) => at[i]);
      const [ax, ay, az] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const [bx, by, bz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      let [nx, ny, nz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      const long = Math.hypot(nx, ny, nz) || 1;
      if (nz < 0) [nx, ny, nz] = [-nx, -ny, -nz];
      const light = (nx * -0.42 + ny * -0.62 + nz * 0.66) / long;
      return { tri, p, q, r, light, deep: p[2] + q[2] + r[2] };
    })
    .sort((a, b) => a.deep - b.deep);
  const k = art.page.width / w;
  for (const { tri, p, q, r, light } of faces) {
    const [s, t, u] = tri.map((i) => [
      (mesh.flat[i][0] + w / 2) * k,
      (mesh.flat[i][1] + HIGH / 2) * k,
    ]);
    const area = (t[0] - s[0]) * (u[1] - s[1]) - (u[0] - s[0]) * (t[1] - s[1]);
    if (Math.abs(area) < 0.01) continue;
    // Stretch the piece of paper, with its words, onto this face.
    const a = ((q[0] - p[0]) * (u[1] - s[1]) - (r[0] - p[0]) * (t[1] - s[1])) / area;
    const b = ((q[1] - p[1]) * (u[1] - s[1]) - (r[1] - p[1]) * (t[1] - s[1])) / area;
    const d = ((r[0] - p[0]) * (t[0] - s[0]) - (q[0] - p[0]) * (u[0] - s[0])) / area;
    const e = ((r[1] - p[1]) * (t[0] - s[0]) - (q[1] - p[1]) * (u[0] - s[0])) / area;
    const [mx, my] = [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3];
    c.save();
    c.translate(x, y);
    c.beginPath();
    // A hair bigger than it is, so no gaps show between the faces
    for (const [vx, vy] of [p, q, r]) {
      const far = Math.hypot(vx - mx, vy - my) || 1;
      c.lineTo(vx + ((vx - mx) / far) * 0.7, vy + ((vy - my) / far) * 0.7);
    }
    c.closePath();
    c.save();
    c.clip();
    c.transform(a, b, d, e, p[0] - a * s[0] - d * s[1], p[1] - b * s[0] - e * s[1]);
    c.drawImage(art.page, 0, 0);
    c.restore();
    const tone = (light - 0.66) * clamp(crumple * 5);
    if (Math.abs(tone) > 0.01) {
      c.fillStyle =
        tone > 0
          ? `rgba(255,255,255,${clamp(tone * 1.3, 0, 0.5)})`
          : `rgba(38,14,54,${clamp(-tone * 0.62, 0, 0.62)})`;
      c.fill();
    }
    c.restore();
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

interface Ball {
  id: string;
  title: string;
  /** A picture of the note, with its words. */
  art: Art;
  /** The button people can grab it by. */
  grip: HTMLButtonElement;
  order: number;
  state: "crumple" | "fall" | "roll" | "held" | "dunk" | "back";
  since: number;
  /** Seconds until it is gone. */
  left: number;
  /** The note it rolls on. Null is the bar at the bottom. */
  on: string | null;
  from: { x: number; y: number };
  x: number;
  y: number;
  way: number;
  take: number;
  spin: number;
  crumple: number;
  hand: { x: number; y: number };
}
interface Row {
  line: HTMLElement;
  order: number;
  x: Spring;
  y: Spring;
  tilt: Spring;
  push: Spring;
  art: Art;
  kind: number;
  seed: number;
  mesh: Mesh;
}

/**
 * Brings a list to life. The element holds a <ul> with a [data-note] item for each note, a
 * [data-bar] with a <p> and an [data-undo] button, an empty <canvas>, and an element with
 * role="status" for screen readers. Notes can be added to the list or taken out of it at any time.
 * Options are read as it goes. Returns a function that removes the behaviour.
 */
function mountSecondThoughts(box: HTMLElement, options: SecondThoughtsOptions = {}): () => void {
  const list = box.querySelector("ul")!;
  const bar = box.querySelector<HTMLElement>("[data-bar]")!;
  const words = bar.querySelector("p")!;
  const undo = bar.querySelector<HTMLButtonElement>("[data-undo]")!;
  const status = box.querySelector("[role=status]")!;
  const el = box.querySelector("canvas")!;
  const c = el.getContext("2d")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  const rows = new Map<string, Row>();
  /** Notes that are a ball now, or that are in the bin. */
  const gone = new Set<string>();
  let balls: Ball[] = [];
  let kept: { page: HTMLCanvasElement; x: number; y: number }[] = []; // balls that lie in the bin
  let held: Ball | null = null;
  let returning = ""; // the note that gets the keyboard back once it has landed
  let said = "";
  let width = 0;
  let ratio = 0;
  let count = 0;
  let first = true;
  let tone = { color: "", light: false };
  // Seconds of moving, so holding still doesn't skip anything.
  let time = 0;
  let awake = 2; // keep drawing until then
  let frame = 0;
  let last = 0;
  let seen = false;
  let drawn = false;
  let removed = false;
  const gap = new Spring(CLOSE, 150, 19);
  const slide = new Spring(0, 130, 17);
  const barY = new Spring(0, 190, 21);
  const barX = new Spring(0, 190, 20);
  const barTilt = new Spring(0, 130, 9);
  const barPush = new Spring(0, 260, 15);
  const tall = new Spring(0, 160, 24);
  const binX = new Spring(0, 90, 16);
  const thud = new Spring(0, 260, 11);

  // ---- The notes.
  /** The paper is the background of the real, readable list item. */
  function dress(row: Row) {
    row.line.style.backgroundImage = `url(${row.art.page.toDataURL()})`;
    row.line.style.backgroundSize = `${width}px ${HIGH}px`;
    row.line.style.color = STOCK[row.kind].ink;
  }
  function measure() {
    const w = box.clientWidth - PAD * 2;
    const k = Math.min(devicePixelRatio || 1, 2.5);
    if (w <= 0 || (w === width && k === ratio)) return;
    width = w;
    ratio = k;
    for (const row of rows.values()) {
      row.art = drawPaper(row.kind, width, ratio, row.seed);
      row.mesh = makeMesh(width, row.seed);
      dress(row);
    }
  }
  /** Paper that has been crumpled once keeps its creases. */
  function crease(row: Row) {
    const { c: p } = row.art;
    p.save();
    p.globalCompositeOperation = "source-atop";
    row.mesh.tris.forEach((tri, i) => {
      const at = tri.map((n) => [row.mesh.flat[n][0] + width / 2, row.mesh.flat[n][1] + HIGH / 2]);
      const shade = hash(i, row.seed, 21) - 0.5;
      p.fillStyle =
        shade > 0 ? `rgba(255,255,255,${shade * 0.4})` : `rgba(38,14,54,${-shade * 0.2})`;
      p.beginPath();
      for (const [x, y] of at) p.lineTo(x, y);
      p.fill();
      p.strokeStyle = "rgba(38,14,54,0.12)";
      p.lineWidth = 0.8;
      p.beginPath();
      p.moveTo(at[0][0], at[0][1]);
      p.lineTo(at[1][0], at[1][1]);
      p.stroke();
    });
    p.restore();
  }
  /** A picture of the note as it is now: paper, words and all. */
  function snap(row: Row): Art {
    const art = blank(width, HIGH, ratio);
    art.c.drawImage(row.art.page, 0, 0, width, HIGH);
    art.c.textBaseline = "middle";
    for (const word of row.line.querySelectorAll<HTMLElement>("[data-word]")) {
      const css = getComputedStyle(word);
      art.c.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      art.c.fillStyle = css.color;
      art.c.globalAlpha = Number(css.opacity);
      art.c.letterSpacing = css.letterSpacing === "normal" ? "0px" : css.letterSpacing;
      let text = word.textContent ?? "";
      const room = word.offsetWidth + 1;
      if (art.c.measureText(text).width > room) {
        while (text && art.c.measureText(`${text}…`).width > room) text = text.slice(0, -1);
        text += "…";
      }
      art.c.fillText(text, word.offsetLeft, word.offsetTop + word.offsetHeight / 2 + 1);
    }
    return art;
  }

  /** Catches up with the notes that are in the list now. */
  function sync() {
    measure();
    const lines = [...list.querySelectorAll<HTMLElement>("[data-note]")];
    const ids = new Set(lines.map((line) => line.dataset.note!));
    for (const id of rows.keys()) if (!ids.has(id)) rows.delete(id);
    for (const id of gone) if (!ids.has(id)) gone.delete(id);
    balls = balls.filter((ball) => {
      if (!ids.has(ball.id)) ball.grip.remove();
      return ids.has(ball.id);
    });
    lines.forEach((line, order) => {
      const id = line.dataset.note!;
      const known = rows.get(id);
      if (known) {
        known.order = order;
        if (known.line !== line) {
          known.line = line;
          dress(known);
        }
        return;
      }
      const seed = count * 13 + 5;
      const kind = count++ % STOCK.length;
      const row: Row = {
        line,
        order,
        kind,
        seed,
        x: new Spring(first ? 0 : (kind % 2 ? 1 : -1) * 700, 190, 20),
        y: new Spring(order * (HIGH + CLOSE), 190, 21),
        tilt: new Spring(0, 130, 9),
        push: new Spring(0, 260, 15),
        art: drawPaper(kind, width || 10, ratio || 1, seed),
        mesh: makeMesh(width || 10, seed),
      };
      rows.set(id, row);
      dress(row);
      line.style.opacity = "1";
      line.inert = false;
    });
    tell();
    nudge();
  }

  // ---- What the bar and the balls say.
  const isGoing = (ball: Ball) => ball.state !== "back" && ball.state !== "dunk";
  function tell() {
    const going = balls.filter(isGoing);
    for (const ball of balls) ball.grip.hidden = !isGoing(ball);
    const latest = going.at(-1);
    if (latest) {
      const title = document.createElement("b");
      title.textContent = latest.title;
      words.replaceChildren("Deleted ", title);
    } else {
      words.textContent = rows.size
        ? (options.hint ?? "Delete a note. You can still change your mind.")
        : (options.emptyMessage ?? "Nothing left.");
    }
    // The keyboard waits on the list when Undo goes away.
    if (!latest && document.activeElement === undo) box.focus({ preventScroll: true });
    undo.hidden = !latest;
    const message = latest ? `Deleted ${latest.title}. Undo is available.` : said;
    if (status.textContent !== message) status.textContent = message;

    const dark = tone.light;
    const faint = dark ? "rgba(255,255,255,0.08)" : "rgba(33,23,55,0.06)";
    bar.style.background = latest ? (dark ? "#EEEEEE" : NIGHT) : faint;
    bar.style.color = latest ? (dark ? "#101010" : "#FFFFFF") : "inherit";
    undo.style.background = dark ? "#101010" : "#FFD45C";
    undo.style.color = dark ? "#FFD45C" : NIGHT;
  }

  // ---- Where everything is.
  /** The notes that are lying there now, from top to bottom. */
  const standing = () =>
    [...rows.keys()]
      .filter((id) => !gone.has(id))
      .sort((a, b) => rows.get(a)!.order - rows.get(b)!.order);
  const middle = () => PAD + width / 2;
  function landOf(id: string | null) {
    const row = id === null ? undefined : rows.get(id);
    const { x, y, tilt, push } = row ?? { x: barX, y: barY, tilt: barTilt, push: barPush };
    return { x: middle() + x.p, y: y.p + HIGH / 2 + push.p, tilt, push };
  }
  /** Notes take turns: the first tips to the right, the next one to the left. */
  function wayOf(id: string | null) {
    const ids = standing();
    return (id === null ? ids.length : ids.indexOf(id)) % 2 ? -1 : 1;
  }
  const below = (ball: Ball) => standing().find((id) => rows.get(id)!.order > ball.order) ?? null;
  const mouth = () => ({ x: binX.p, y: tall.p - BIN.h - 6 });
  function flip(ball: Ball, state: Ball["state"]) {
    ball.state = state;
    ball.since = time;
    ball.from = { x: ball.x, y: ball.y };
  }

  // ---- The life of a ball.
  function toss(id: string) {
    const row = rows.get(id);
    if (!row || !width || gone.has(id) || row.line.inert) return;
    const title = row.line.querySelector("[data-word]")?.textContent ?? "";
    const grip = document.createElement("button");
    grip.type = "button";
    grip.tabIndex = -1;
    grip.setAttribute("aria-label", `Put ${title} back`);
    grip.style.cssText =
      "position:absolute;left:0;top:0;width:56px;height:56px;padding:0;border:0;border-radius:50%;background:none;cursor:grab;touch-action:none;-webkit-tap-highlight-color:transparent";
    // Screen readers click without a pointer.
    grip.onclick = (e) => e.detail === 0 && putBack(ball);
    const x = middle() + row.x.p;
    const y = row.y.p + HIGH / 2;
    const ball: Ball = {
      id,
      title,
      grip,
      art: snap(row),
      order: row.order,
      state: "crumple",
      since: time,
      left: (options.duration ?? 7000) / 1000,
      on: null,
      from: { x, y },
      x,
      y,
      way: 1,
      take: 1,
      spin: 0,
      crumple: 0,
      hand: { x, y },
    };
    const focused = row.line.contains(document.activeElement);
    row.line.style.opacity = "0";
    row.line.inert = true;
    gone.add(id);
    balls.push(ball);
    box.append(grip);
    said = "";
    tell();
    // The button is gone, so the keyboard moves on to Undo.
    if (focused) undo.focus({ preventScroll: true });
    nudge();
  }
  function putBack(ball: Ball) {
    const row = rows.get(ball.id);
    if (!row || !isGoing(ball)) return;
    if (document.activeElement === undo) returning = ball.id;
    gone.delete(ball.id);
    // Its place opens up between its old neighbours.
    row.y.p = standing().indexOf(ball.id) * (HIGH + gap.p) + slide.p * 30;
    row.y.v = row.tilt.p = row.tilt.v = 0;
    flip(ball, "back");
    said = `${ball.title} is back.`;
    tell();
    options.onUndo?.(ball.id);
    nudge();
  }
  function finish(ball: Ball) {
    const row = rows.get(ball.id);
    if (row) {
      // Keep a picture of the ball, so the bin fills up.
      const small = blank(52, 52, ratio);
      drawSheet(small.c, row.mesh, ball.art, width, 26, 26, 1, ball.spin);
      kept.push({ page: small.page, x: ((kept.length * 23) % 37) - 18, y: 0 });
      kept = kept.slice(-9).map((one, i) => ({ ...one, y: -Math.floor(i / 3) * 13 }));
    }
    balls = balls.filter((other) => other !== ball);
    ball.grip.remove();
    thud.v += 7;
    said = `${ball.title} was deleted.`;
    tell();
    options.onDelete?.(ball.id);
  }
  function step(ball: Ball, dt: number, quiet: boolean) {
    const s = time - ball.since;
    const before = ball.x;
    if (quiet && isGoing(ball) && ball.state !== "held") {
      // Without motion it waits over the bin until its time is up.
      const goal = mouth();
      const turn = balls.filter(isGoing).indexOf(ball);
      ball.crumple = 1;
      ball.left -= dt;
      ball.x = goal.x - Math.sign(goal.x - middle()) * turn * BALL * 2;
      ball.y = goal.y - 6;
      if (ball.left <= 0) finish(ball);
      return;
    }
    if (ball.state === "crumple") {
      ball.crumple = part(s, 0, 0.62);
      ball.y = ball.from.y - Math.sin(ball.crumple * Math.PI) * 13;
      ball.left -= dt;
      if (ball.crumple >= 1) {
        ball.on = below(ball);
        flip(ball, "fall");
      }
    } else if (ball.state === "fall") {
      ball.left -= dt;
      const land = landOf(ball.on);
      const lane = width / 2 - 8;
      // After the first time it always comes in from the high side.
      const x = clamp(ball.from.x, land.x - lane, land.x + lane);
      const y = land.y + Math.tan(land.tilt.p) * (x - land.x) - HIGH / 2 - BALL;
      const u = clamp(s / DROP);
      ball.x = mix(ball.from.x, x, u);
      ball.y = mix(ball.from.y, y, u * u);
      if (u >= 1) {
        ball.way = wayOf(ball.on);
        // The time that is left is shared by the notes that are left.
        const ids = standing();
        const at = ball.on === null ? ids.length : ids.indexOf(ball.on);
        ball.take = Math.max(ball.left / (ids.length - at + 1) - DROP, 0.35);
        flip(ball, "roll");
        land.push.v += 95;
        land.tilt.v += ball.way * 0.35;
      }
    } else if (ball.state === "roll") {
      ball.left -= dt;
      if (ball.on !== null && (gone.has(ball.on) || !rows.has(ball.on))) {
        // The note below it was deleted too.
        ball.on = below(ball);
        flip(ball, "fall");
        return;
      }
      const land = landOf(ball.on);
      const u = clamp(s / ball.take);
      const end = land.x + ball.way * (width / 2 + BALL * 0.7);
      ball.x = mix(ball.from.x, end, mix(u, u * u, 0.62));
      ball.y = land.y + Math.tan(land.tilt.p) * (ball.x - land.x) - HIGH / 2 - BALL;
      if (u >= 1) {
        if (ball.on === null) {
          flip(ball, "dunk");
          tell();
        } else {
          ball.order = rows.get(ball.on)!.order;
          ball.on = below(ball);
          flip(ball, "fall");
        }
      }
    } else if (ball.state === "held") {
      const follow = 1 - Math.exp(-dt * 26);
      ball.x += (ball.hand.x - ball.x) * follow;
      ball.y += (ball.hand.y - ball.y) * follow;
    } else if (ball.state === "dunk") {
      const u = quiet ? 1 : clamp(s / 0.42);
      const goal = mouth();
      ball.x = mix(ball.from.x, goal.x, u);
      ball.y = mix(ball.from.y, goal.y + BIN.h - 18, u * u) - Math.sin(u * Math.PI) * 24;
      if (u >= 1) finish(ball);
    } else {
      // Back to its place, opening up on the way.
      const row = rows.get(ball.id)!;
      const u = quiet ? 1 : clamp(s / 0.78);
      const home = landOf(ball.id);
      const e = ease(clamp(u * 1.5));
      ball.x = mix(ball.from.x, home.x, e);
      ball.y = mix(ball.from.y, home.y, e) - Math.sin(e * Math.PI) * 22;
      ball.crumple = 1 - part(u, 0.3, 1);
      ball.spin *= Math.exp(-dt * 9);
      if (u >= 1) {
        crease(row);
        dress(row);
        row.push.v += 60;
        balls = balls.filter((other) => other !== ball);
        ball.grip.remove();
        row.line.style.opacity = "1";
        row.line.inert = false;
        if (returning === ball.id && document.activeElement === box)
          row.line.querySelector("button")?.focus({ preventScroll: true });
      }
      return;
    }
    ball.spin += (ball.x - before) / BALL;
  }

  function paint(now: number) {
    frame = 0;
    if (options.paused && drawn) {
      last = 0;
      if (seen) wake();
      return;
    }
    measure();
    if (!width) return;
    drawn = true;
    const dt = Math.min(now / 1000 - last, 0.04);
    last = now / 1000;
    time += dt;
    const { color } = getComputedStyle(box);
    if (tone.color !== color) {
      tone = { color, light: isLight(color) };
      tell();
    }
    // Light words mean a dark page.
    const dark = tone.light;
    const quiet = calm.matches;
    const still = quiet || first;
    const ids = standing();
    const running = balls.some(isGoing);
    const space = gap.to(running && !quiet ? APART : CLOSE, dt, still);
    const out = slide.to(running && !quiet ? 1 : 0, dt, still);
    // The whole list moves down a little, so the ball fits above it.
    const lower = out * 30;

    // ---- Where every note wants to be.
    const tiltOf = (id: string | null) =>
      (balls.find((ball) => ball.state === "roll" && ball.on === id)?.way ?? 0) * SLOPE;
    ids.forEach((id, i) => {
      const row = rows.get(id)!;
      row.y.to(i * (HIGH + space) + lower, dt, still);
      row.x.to((i % 2 ? 1 : -1) * SHIFT * out, dt, still);
      row.tilt.to(tiltOf(id), dt, still);
      row.push.to(0, dt, still);
    });
    const end = ids.length * (HIGH + space) + lower;
    barY.to(end, dt, still);
    barX.to((ids.length % 2 ? 1 : -1) * SHIFT * out, dt, still);
    barTilt.to(tiltOf(null), dt, still);
    barPush.to(0, dt, still);
    tall.to(Math.max(heightOf(ids.length), end + HIGH + BIN.gap + BIN.h + 8), dt, still);
    // The bin stands where the last ball will come down.
    const was = binX.p;
    const spot = middle() + (ids.length % 2 ? -1 : 1) * (width / 2 - 13);
    const wall = clamp(binX.p, PAD + 13, PAD + width - 13);
    binX.to(running || first ? spot : wall, dt, still);
    const lean = first ? 0 : clamp((binX.p - was) * 0.03, -0.16, 0.16);
    const squash = thud.to(0, dt, still);
    first = false;

    for (const ball of [...balls]) step(ball, dt, quiet);

    // ---- The real list follows.
    box.style.height = `${tall.p}px`;
    const place = (line: HTMLElement, x: Spring, y: number, tilt: Spring) => {
      line.style.transform = `translate(${PAD + x.p}px, ${y}px) rotate(${tilt.p}rad)`;
    };
    for (const { line, x, y, push, tilt } of rows.values()) place(line, x, y.p + push.p, tilt);
    place(bar, barX, barY.p + barPush.p, barTilt);
    for (const { grip, x, y } of balls)
      grip.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;

    // ---- The bin, and everything made of crumpled paper.
    const [w, h] = [box.clientWidth, Math.ceil(tall.p) + SKY];
    if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
      el.width = Math.round(w * ratio);
      el.height = Math.round(h * ratio);
      el.style.height = `${h}px`;
    }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    c.translate(0, SKY);
    const wire = dark ? "#C8C8C8" : NIGHT;
    const atBin = (draw: () => void) => {
      c.save();
      c.translate(binX.p, tall.p - 6);
      c.rotate(quiet ? 0 : -lean);
      c.scale(1 + squash * 0.6, 1 - squash * 0.8);
      draw();
      c.restore();
    };
    const half = (y: number) => mix(BIN.w * 0.36, BIN.w / 2, -y / BIN.h);
    const top = half(-BIN.h);
    c.lineCap = c.lineJoin = "round";
    atBin(() => {
      c.fillStyle = dark ? "rgba(0,0,0,0.4)" : "rgba(33,23,55,0.14)";
      c.beginPath();
      c.ellipse(0, 1, BIN.w * 0.52, 6, 0, 0, TAU);
      c.fill();
      c.fillStyle = dark ? "rgba(255,255,255,0.05)" : "rgba(33,23,55,0.08)";
      c.beginPath();
      c.moveTo(-top, -BIN.h);
      c.lineTo(-half(0), 0);
      c.lineTo(half(0), 0);
      c.lineTo(top, -BIN.h);
      c.fill();
      c.strokeStyle = wire;
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(0, -BIN.h, BIN.w / 2, 7.5, 0, Math.PI, TAU);
      c.stroke();
      for (const { page, x, y } of kept) c.drawImage(page, x * 0.7 - 24, y - 41, 48, 48);
    });
    const drawBall = (ball: Ball) => {
      const row = rows.get(ball.id);
      if (!row) return;
      if (!quiet && (ball.state === "roll" || ball.state === "fall")) {
        const land = landOf(ball.on);
        const y = land.y + Math.tan(land.tilt.p) * (ball.x - land.x) - HIGH / 2;
        const near = clamp(1 - (y - ball.y - BALL) / 60);
        if (Math.abs(ball.x - land.x) < width / 2) {
          c.fillStyle = `rgba(33,16,50,${0.3 * near})`;
          c.beginPath();
          c.ellipse(ball.x + 2, y + 2, BALL * 0.95, 3.4, land.tilt.p, 0, TAU);
          c.fill();
        }
      } else if (ball.state !== "dunk") {
        c.fillStyle = `rgba(33,16,50,${0.16 * ball.crumple})`;
        c.beginPath();
        c.ellipse(ball.x + 5, ball.y + 20, BALL * 1.1, BALL * 0.7, 0, 0, TAU);
        c.fill();
      }
      const size = ball.state === "held" ? 1.18 : 1;
      drawSheet(c, row.mesh, ball.art, width, ball.x, ball.y, ball.crumple, ball.spin, size);
    };
    const inBin = (ball: Ball) => ball.state === "dunk" && time - ball.since > 0.2;
    balls.filter(inBin).forEach(drawBall);
    atBin(() => {
      // The wire in front
      c.strokeStyle = wire;
      c.lineWidth = 1.5;
      c.globalAlpha = 0.8;
      c.beginPath();
      for (let i = -4; i <= 4; i++) {
        c.moveTo((i / 5) * top, -BIN.h + 7 * Math.sqrt(1 - (i / 5) ** 2));
        c.lineTo((i / 5) * half(0), 0);
      }
      for (let i = 1; i < 6; i++) {
        const y = (-BIN.h * i) / 6;
        c.moveTo(-half(y), y);
        c.quadraticCurveTo(0, y + 9 * (i / 6), half(y), y);
      }
      c.stroke();
      c.globalAlpha = 1;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-top, -BIN.h);
      c.lineTo(-half(0), 0);
      c.quadraticCurveTo(0, 5, half(0), 0);
      c.lineTo(top, -BIN.h);
      c.stroke();
      c.beginPath();
      c.ellipse(0, -BIN.h, BIN.w / 2, 7.5, 0, 0, Math.PI);
      c.stroke();
    });
    balls.filter((ball) => !inBin(ball)).forEach(drawBall);

    if (balls.length) awake = time + 1.6;
    if (time < awake) wake();
    else last = 0;
  }
  function wake() {
    // A ball that is on its way gets there, even when nobody is looking.
    if (!removed && (seen || balls.length)) frame ||= requestAnimationFrame(paint);
  }
  function nudge() {
    awake = Math.max(awake, time + 1.6);
    wake();
  }

  // ---- Clicking, and grabbing a ball.
  function click(e: MouseEvent) {
    const button = (e.target as Element).closest("button");
    if (button === undo) {
      const latest = balls.filter(isGoing).at(-1);
      if (latest) putBack(latest);
    } else if (button?.matches("[data-delete]"))
      toss(button.closest<HTMLElement>("[data-note]")!.dataset.note!);
  }
  function locate(e: MouseEvent) {
    const { left, top, width: wide } = box.getBoundingClientRect();
    // The page may have scaled it.
    const scale = wide / box.offsetWidth || 1;
    return { x: (e.clientX - left) / scale, y: (e.clientY - top) / scale };
  }
  function grab(e: PointerEvent) {
    if (e.button !== 0 || held) return;
    const at = locate(e);
    const ball = balls.findLast(
      (one) => isGoing(one) && Math.hypot(one.x - at.x, one.y - at.y) < 28,
    );
    if (!ball) return;
    if (e.isTrusted) ball.grip.setPointerCapture(e.pointerId);
    ball.grip.style.cursor = "grabbing";
    held = ball;
    ball.crumple = 1;
    ball.hand = at;
    flip(ball, "held");
    nudge();
  }
  function carry(e: PointerEvent) {
    if (held) held.hand = locate(e);
  }
  function letGo() {
    const ball = held;
    held = null;
    if (ball?.state !== "held") return;
    ball.grip.style.cursor = "grab";
    const goal = mouth();
    // Dropped into the bin on purpose, or put back
    if (Math.abs(ball.hand.x - goal.x) < 44 && ball.hand.y > goal.y - 46) {
      flip(ball, "dunk");
      tell();
      nudge();
    } else putBack(ball);
  }

  const sizes = new ResizeObserver(nudge);
  const sight = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (!seen) last = 0;
    wake();
  });
  const notes = new MutationObserver(sync);
  const looks = new MutationObserver(() => {
    tell();
    nudge();
  });
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  sizes.observe(box);
  sight.observe(box);
  notes.observe(list, { childList: true });
  looks.observe(document.documentElement, { attributes: true });
  looks.observe(box, { attributeFilter: ["data-words", "class"] });
  scheme.addEventListener("change", nudge);
  box.addEventListener("click", click);
  box.addEventListener("pointerdown", grab);
  box.addEventListener("pointermove", carry);
  box.addEventListener("pointerup", letGo);
  box.addEventListener("pointercancel", letGo);
  sync();

  return () => {
    removed = true;
    cancelAnimationFrame(frame);
    sizes.disconnect();
    sight.disconnect();
    notes.disconnect();
    looks.disconnect();
    scheme.removeEventListener("change", nudge);
    box.removeEventListener("click", click);
    box.removeEventListener("pointerdown", grab);
    box.removeEventListener("pointermove", carry);
    box.removeEventListener("pointerup", letGo);
    box.removeEventListener("pointercancel", letGo);
    for (const ball of balls) ball.grip.remove();
    for (const { line } of rows.values()) {
      line.style.opacity = "1";
      line.inert = false;
    }
  };
}
/* React */

export interface Note {
  id: string;
  title: string;
  detail?: string;
}

const LINE: CSSProperties = {
  overflow: "hidden",
  margin: 0,
  color: "inherit",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

export function SecondThoughts({
  notes,
  onDelete,
  onUndo,
  duration = 7000,
  hint = "Delete a note. You can still change your mind.",
  emptyMessage = "Nothing left.",
  paused,
  className,
  style,
}: Omit<SecondThoughtsOptions, "onDelete" | "onUndo"> & {
  notes: Note[];
  /** Called when a ball drops into the bin. Take the note out of `notes` here. */
  onDelete: (note: Note) => void;
  onUndo?: (note: Note) => void;
  className?: string;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLDivElement>(null);
  // The list reads this as it goes, so new settings don't interrupt a ball.
  const live = useRef<SecondThoughtsOptions>({});
  useEffect(() => {
    const call = (id: string, what?: (note: Note) => void) => {
      const note = notes.find((one) => one.id === id);
      if (note) what?.(note);
    };
    Object.assign(live.current, {
      onDelete: (id: string) => call(id, onDelete),
      onUndo: (id: string) => call(id, onUndo),
      duration,
      hint,
      emptyMessage,
      paused,
    });
  });
  useEffect(() => mountSecondThoughts(box.current!, live.current), []);
  return (
    <div
      ref={box}
      data-slot="second-thoughts"
      // A change here writes the bar again.
      data-words={`${hint} ${emptyMessage}`}
      tabIndex={-1}
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: 600,
        maxWidth: "100%",
        height: heightOf(notes.length),
        containerType: "inline-size",
        overflowX: "clip",
        fontSize: 17,
        fontWeight: 500,
        lineHeight: 1.4,
        letterSpacing: "-0.01em",
        textAlign: "left",
        outline: "none",
        ...style,
      }}
    >
      <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {notes.map((note, i) => (
          <li
            key={note.id}
            data-note={note.id}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              display: "flex",
              alignItems: "center",
              gap: "min(12px, 2cqi)",
              boxSizing: "border-box",
              width: `calc(100% - ${PAD * 2}px)`,
              height: HIGH,
              padding: "0 6px 0 clamp(28px, 23px + 1.5cqi, 32px)",
              backgroundRepeat: "no-repeat",
              // Your words look hand-written where the font is there. The bar's words don't.
              fontFamily: '"Shantell Sans", ui-rounded, system-ui, sans-serif',
              filter: "drop-shadow(0 3px 4px rgba(33,16,50,0.2))",
              transform: `translate(${PAD}px, ${i * (HIGH + CLOSE)}px)`,
              willChange: "transform",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <p
                data-word=""
                style={{
                  ...LINE,
                  fontSize: "clamp(17px, 14px + 1cqi, 20px)",
                  fontWeight: 700,
                  lineHeight: "24px",
                  letterSpacing: "-0.03em",
                }}
              >
                {note.title}
              </p>
              {note.detail && (
                <p
                  data-word=""
                  style={{
                    ...LINE,
                    fontSize: "clamp(14px, 12.8px + 0.37cqi, 15px)",
                    lineHeight: "20px",
                    letterSpacing: "-0.02em",
                    opacity: 0.85,
                  }}
                >
                  {note.detail}
                </p>
              )}
            </div>
            <button
              type="button"
              data-delete=""
              aria-label={`Delete ${note.title}`}
              style={{
                display: "grid",
                placeItems: "center",
                flex: "none",
                width: 44,
                height: 44,
                padding: 0,
                border: 0,
                borderRadius: "50%",
                background: "none",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10.3 11v5M13.7 11v5" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      <div
        data-bar=""
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          display: "flex",
          alignItems: "center",
          gap: 12,
          boxSizing: "border-box",
          width: `calc(100% - ${PAD * 2}px)`,
          height: HIGH,
          padding: "0 10px 0 20px",
          borderRadius: 16,
          transition: "background-color 0.3s, color 0.3s",
          transform: `translate(${PAD}px, ${notes.length * (HIGH + CLOSE)}px)`,
          willChange: "transform",
        }}
      >
        <p style={{ ...LINE, flex: 1, minWidth: 0 }} />
        <button
          type="button"
          data-undo=""
          hidden
          style={{
            flex: "none",
            minHeight: 44,
            padding: "0 clamp(14px, 11px + 1.5cqi, 20px)",
            border: 0,
            borderRadius: 12,
            font: "inherit",
            fontWeight: 700,
            letterSpacing: "inherit",
            cursor: "pointer",
          }}
        >
          Undo
        </button>
      </div>
      <canvas
        aria-hidden="true"
        style={{ position: "absolute", left: 0, top: -SKY, width: "100%", pointerEvents: "none" }}
      />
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
