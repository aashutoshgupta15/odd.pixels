"use client";

// Ticket punch code from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useId, useRef } from "react";

interface TicketPunchCodeOptions {
  /** Checks the code. Return true to let them in. */
  onVerify?: (code: string) => boolean | Promise<boolean>;
  onSuccess?: (code: string) => void;
  /** How many digits the code has. */
  length?: number;
  /** Printed on the ticket. */
  title?: string;
  /** The line under the ticket before anything has happened. */
  hint?: string;
  wrongMessage?: string;
  successMessage?: string;
  /** Puts in a new ticket this many milliseconds after success. Leave it out to stay open. */
  resetAfter?: number;
  /** Holds everything still. */
  paused?: boolean;
}

const TAU = Math.PI * 2;
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => n * n * n * (n * (n * 6 - 15) + 10);
const part = (n: number, from: number, to: number) => clamp((n - from) / (to - from));
const between = (a: number, b: number) => mix(a, b, Math.random());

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
  to(goal: number, dt: number) {
    for (let i = 0; i < 3; i++) {
      this.v += ((goal - this.p) * this.pull - this.v * this.drag) * (dt / 3);
      this.p += this.v * (dt / 3);
    }
    return this.p;
  }
}

// It is drawn 600 wide and scaled to fit.
const VIEW = { w: 600, h: 292 };
const BED = { x: 10, y: 98, w: 580, h: 146, r: 26 };
const TICKET = { x: 24, y: 112, w: 552, h: 118 };
const STUB = 104;
const MAIN = TICKET.w - STUB;
/** Where the stub comes off. */
const TEAR = TICKET.x + MAIN;
/** The middle of the digits. */
const ROW = TICKET.y + 68;
const RAIL = 22;
/** The press waits here. */
const REST = 66;
const FLOOR = 279;
/** Seconds until the press lands. */
const HIT = 0.13;
/** Seconds for a new ticket to slide in. */
const FEED = 1.05;

const PAPER = "#FFC94D";
const EDGE = "#D99A1F";
const PRINT = "#9A3412";
const RED = "#F04438";
const GREEN = "#12B76A";

type Pen = CanvasRenderingContext2D;

/** A digit as a stencil: thin bridges hold the middles of 0, 4, 6, 8 and 9 in place. */
function stencil(c: Pen, digit: string, x: number, y: number, size: number, font: string) {
  const bridge = "04689".includes(digit) ? size * 0.034 : 0;
  const lean = digit === "4" ? -size * 0.05 : 0;
  c.save();
  c.font = `900 ${size}px ${font}`;
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  const box = c.measureText(digit);
  c.beginPath();
  c.rect(x - size, y - size, size + lean - bridge, size * 2);
  c.rect(x + lean + bridge, y - size, size, size * 2);
  c.clip();
  c.fillText(digit, x, y + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
  c.restore();
}

function star(c: Pen, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2;
    const reach = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
  }
  c.closePath();
  c.fill();
}

/** Paper with bitten corners, and half holes along the side that tears. */
function cut(c: Pen, w: number, h: number, tear: "left" | "right") {
  c.fillStyle = PAPER;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "destination-out";
  const bite = (x: number, y: number, r: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  };
  const near = tear === "right" ? w : 0;
  for (const y of [0, h]) {
    bite(w - near, y, 11);
    bite(near, y, 7);
  }
  for (let i = 1; i < 11; i++) bite(near, (i / 11) * h, 2.8);
  c.globalCompositeOperation = "source-over";
  c.strokeStyle = c.fillStyle = PRINT;
  c.lineWidth = 1.5;
  c.beginPath();
  c.roundRect(tear === "left" ? 10 : 8, 8, w - 18, h - 16, 6);
  c.stroke();
  c.textAlign = "center";
  c.textBaseline = "middle";
}

/** Whether a CSS colour is light, whatever way it's written. */
function isLight(color: string) {
  const c = document.createElement("canvas").getContext("2d")!;
  c.fillStyle = color;
  c.fillRect(0, 0, 1, 1);
  const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
  return r * 0.3 + g * 0.6 + b * 0.1 > 128;
}

/** The piece of paper that comes out of a hole. */
interface Chip {
  digit: string;
  state: "in" | "loose" | "back" | "gone";
  since: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vr: number;
  /** How it lies once it has landed. */
  lean: number;
  /** Where it set off from on its way back. */
  from: { x: number; y: number; r: number };
}
type Phase = "typing" | "checking" | "jammed" | "open";

/**
 * Puts the ticket and the press on an element that holds an <input> over an empty <canvas>, and
 * an element with role="status" for the line under them. Options are read as it goes, except for
 * `length`. Returns a function that removes the behaviour.
 */
function mountTicketPunchCode(box: HTMLElement, options: TicketPunchCodeOptions = {}): () => void {
  const el = box.querySelector("canvas")!;
  const c = el.getContext("2d")!;
  const field = box.querySelector("input")!;
  const status = box.querySelector<HTMLElement>("[role=status]")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const length = options.length ?? 6;
  const pitch = Math.min(70, (MAIN - 34) / length);
  const size = Math.min(66, pitch * 1.02);
  const slot = (i: number) => TICKET.x + MAIN / 2 + (i - (length - 1) / 2) * pitch;

  let phase: Phase = "typing";
  // Seconds of moving, so holding still doesn't skip anything.
  let time = 0;
  let since = 0; // when this phase started
  let wanted = ""; // what has been typed
  let punched = ""; // what has been punched so far
  let holes: (string | null)[] = Array(length).fill(null);
  let strike: { at: number; x: number; hit: boolean; digit?: string } | null = null;
  let quietUntil = 0;
  let answer: boolean | null = null;
  let asked = 0;
  let problem = "";
  let focused = document.activeElement === field;
  let freshAt = options.paused || calm.matches ? -9 : -0.4; // when a new ticket set off
  let swapped = true;
  let torn = -1;
  let flood = { at: -9, color: GREEN }; // colour that spreads behind the ticket
  let ripple = { at: -9, x: 0, size: 0 };
  let smokeAt = -9;
  let ratio = 0;
  let font = "";
  let title = "";
  let tone = { color: "", light: false };
  let frame = 0;
  let last = 0;
  let awake = 3; // keep drawing until then
  let seen = false;
  let drawn = false;
  let removed = false;
  const slide = new Spring(slot(0), 420, 34);
  const drop = new Spring(0, 260, 17); // 0 is up, 1 touches the paper
  const squash = new Spring(0, 320, 14);
  const thud = new Spring(0, 260, 13);
  const mark = new Spring(slot(0), 260, 26);
  const markSize = new Spring(0, 200, 18);
  const chips = Array.from({ length }, (): Chip => ({
    digit: "0",
    state: "in",
    since: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    r: 0,
    vr: 0,
    lean: 0,
    from: { x: 0, y: 0, r: 0 },
  }));

  // ---- The parts of the ticket are printed once, and again when a hole is made.
  const sheet = () => {
    const page = document.createElement("canvas");
    return { page, c: page.getContext("2d")! };
  };
  const paper = { main: sheet(), stub: sheet(), back: sheet() };

  function print() {
    const start = (part: ReturnType<typeof sheet>, w: number) => {
      part.page.width = Math.ceil(w * ratio);
      part.page.height = Math.ceil(TICKET.h * ratio);
      part.c.setTransform(ratio, 0, 0, ratio, 0, 0);
      return part.c;
    };
    const p = start(paper.main, MAIN);
    cut(p, MAIN, TICKET.h, "right");
    p.letterSpacing = "2.2px";
    let small = 11.5;
    let half = 0;
    do {
      p.font = `800 ${small}px ${font}`;
      half = p.measureText(title).width / 2;
      small -= 0.5;
    } while (half > MAIN / 2 - 50 && small > 6);
    p.fillText(title, MAIN / 2 + 1, 23);
    p.letterSpacing = "0px";
    for (const side of [-1, 1]) {
      star(p, MAIN / 2 + side * (half + 11), 22, 4);
      p.fillRect(side < 0 ? 20 : MAIN / 2 + half + 21, 21.4, MAIN / 2 - half - 41, 1.2);
    }
    const y = ROW - TICKET.y;
    holes.forEach((digit, i) => {
      const x = slot(i) - TICKET.x;
      if (digit !== null) {
        p.globalCompositeOperation = "destination-out";
        stencil(p, digit, x, y, size, font);
        p.globalCompositeOperation = "source-over";
        return;
      }
      p.strokeStyle = "rgba(154,52,18,0.45)";
      p.lineWidth = 1.6;
      p.lineCap = "round";
      p.setLineDash([0.5, 4.5]);
      p.beginPath();
      p.roundRect(x - pitch * 0.4, y - 29, pitch * 0.8, 58, 9);
      p.stroke();
      p.setLineDash([]);
    });

    const s = start(paper.stub, STUB);
    cut(s, STUB, TICKET.h, "left");
    s.font = `900 22px ${font}`;
    s.fillText("ADMIT", STUB / 2 + 1, 48);
    s.font = `900 31px ${font}`;
    s.fillText("ONE", STUB / 2 + 1, 74);
    for (const o of [-13, 0, 13]) {
      star(s, STUB / 2 + 1 + o, 25, 4);
      star(s, STUB / 2 + 1 + o, 96, 4);
    }

    const b = start(paper.back, STUB);
    cut(b, STUB, TICKET.h, "right");
    b.fillStyle = "#0E8F55";
    b.beginPath();
    b.arc(STUB / 2 - 1, TICKET.h / 2, 29, 0, TAU);
    b.fill();
    b.strokeStyle = "#FFFFFF";
    b.lineWidth = 7.5;
    b.lineCap = b.lineJoin = "round";
    b.beginPath();
    b.moveTo(STUB / 2 - 14, TICKET.h / 2 + 1);
    b.lineTo(STUB / 2 - 4.5, TICKET.h / 2 + 11);
    b.lineTo(STUB / 2 + 13, TICKET.h / 2 - 10);
    b.stroke();
  }

  // ---- What happens to a code.
  function tell() {
    const message =
      phase === "open"
        ? (options.successMessage ?? "You’re in.")
        : phase === "checking"
          ? "Checking your code"
          : problem || (options.hint ?? "Enter the code we sent you.");
    if (status.textContent !== message) status.textContent = message;
    const good = tone.light ? "#4BE39A" : "#0E8A50";
    const bad = tone.light ? "#FF8A84" : "#C4262E";
    status.style.color = phase === "open" ? good : problem ? bad : "";
    field.readOnly = phase !== "typing";
    if (problem) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
    box.dataset.phase = phase;
  }
  function enter(next: Phase) {
    phase = next;
    since = time;
    tell();
  }
  async function check() {
    const mine = ++asked;
    answer = null;
    problem = "";
    enter("checking");
    let ok = false;
    let failed = false;
    try {
      ok = (await options.onVerify?.(wanted)) === true;
    } catch {
      failed = true;
    }
    if (removed || mine !== asked) return;
    answer = ok;
    if (failed) problem = "The code could not be checked. Try again.";
    else if (!ok) problem = options.wrongMessage ?? "That code didn’t work. Try again.";
    wake();
  }
  /** Pushes the old ticket out with a new one. */
  function restart() {
    asked++;
    field.value = wanted = punched = "";
    freshAt = time;
    swapped = false;
    for (const chip of chips) {
      if (chip.state === "in") continue;
      chip.state = "gone";
      chip.since = time;
    }
    enter("typing");
  }
  function sendBack(i: number, at: number) {
    const chip = chips[i];
    chip.state = "back";
    chip.since = at;
    chip.from = { x: chip.x, y: chip.y, r: Math.atan2(Math.sin(chip.r), Math.cos(chip.r)) };
  }

  /** Works through what was typed, one hole at a time. */
  function punch() {
    if (phase !== "typing" || strike || time < quietUntil || time < freshAt + FEED) return;
    if (punched === wanted) {
      if (punched.length === length) check();
    } else if (!wanted.startsWith(punched)) {
      // A digit was deleted: its piece flies back into the hole.
      punched = punched.slice(0, -1);
      sendBack(punched.length, time);
      quietUntil = time + 0.09;
    } else {
      const x = slot(punched.length);
      if (Math.abs(slide.p - x) < 4)
        strike = { at: time, x, hit: false, digit: wanted[punched.length] };
    }
  }
  function land(s: NonNullable<typeof strike>) {
    s.hit = true;
    squash.v += 9;
    ripple = { at: time, x: s.x, size: 1 };
    if (s.digit !== undefined) {
      // Straight through the paper
      const i = punched.length;
      punched += s.digit;
      holes[i] = s.digit;
      print();
      thud.v += 42;
      Object.assign(chips[i], {
        digit: s.digit,
        state: "loose",
        since: time,
        x: s.x,
        y: ROW,
        vx: between(-55, 55),
        vy: between(-190, -130),
        r: 0,
        vr: between(2, 5) * (i % 2 ? 1 : -1),
        lean: between(-0.45, 0.45),
      });
    } else if (answer) {
      torn = time;
      thud.v += 70;
      flood = { at: time, color: GREEN };
      chips.forEach((chip, i) => {
        // The punched pieces jump for joy.
        chip.vy = -330 - (i % 3) * 60;
        chip.vx = between(-40, 40);
        chip.vr = between(6, 12) * (i % 2 ? 1 : -1);
      });
      enter("open");
      options.onSuccess?.(wanted);
    } else {
      thud.v += 95;
      smokeAt = time;
      ripple.size = 2.4;
      flood = { at: time, color: RED };
      enter("jammed");
    }
  }

  function paint(now: number) {
    frame = 0;
    if (options.paused && drawn) {
      last = 0;
      if (seen) wake();
      return;
    }
    drawn = true;
    const dt = Math.min(now / 1000 - last, 0.04);
    last = now / 1000;
    time += dt;
    const css = getComputedStyle(box);
    if (tone.color !== css.color) {
      tone = { color: css.color, light: isLight(css.color) };
      tell();
    }
    // Light words mean a dark page.
    const dark = tone.light;
    const quiet = calm.matches;
    const k = (el.offsetWidth / VIEW.w) * Math.min(devicePixelRatio || 1, 3);
    if (!k) return;
    const name = options.title ?? "YOUR CODE";
    if (Math.abs(k - ratio) > 0.001 || font !== css.fontFamily || title !== name) {
      ratio = k;
      font = css.fontFamily;
      title = name;
      el.width = Math.round(VIEW.w * k);
      el.height = Math.round(VIEW.h * k);
      print();
    }

    // ---- What the press does.
    punch();
    if (phase === "checking" && answer !== null && time - since > 0.75 && !strike)
      if (Math.abs(slide.p - TEAR) < 4) strike = { at: time, x: TEAR, hit: false };
    const away = phase === "checking" || phase === "jammed";
    const goal = strike?.x ?? (away ? TEAR : slot(Math.min(punched.length, length - 1)));
    if (quiet) {
      slide.p = goal;
      slide.v = 0;
    }
    const x = slide.to(goal, dt);
    if (strike) {
      const u = time - strike.at;
      const stuck = strike.digit === undefined && answer === false;
      const reach = stuck ? 0.8 : 1;
      const hold = HIT + (stuck ? 0.62 : 0.05);
      if (u < HIT) {
        drop.p = Math.max(drop.p, mix(-0.12 * Math.sin(u * 40), reach, (u / HIT) ** 3));
      } else {
        if (!strike.hit) land(strike);
        if (u < hold) {
          drop.p = reach;
          drop.v = 0;
        } else {
          drop.to(0, dt);
          if (u > hold + 0.13) {
            strike = null;
            quietUntil = time + 0.015;
          }
        }
      }
    } else drop.to(0, dt);
    // A jam lets go: every piece hops back into its hole.
    if (phase === "jammed" && time - since > 0.72 && punched) {
      for (let i = 0; i < punched.length; i++) sendBack(i, time + (punched.length - 1 - i) * 0.055);
      field.value = wanted = punched = "";
    }
    if (phase === "jammed" && time - since > 1.4) enter("typing");
    if (phase === "open" && options.resetAfter && time - since > options.resetAfter / 1000)
      restart();
    const s = time - since;
    const jam = phase === "jammed";
    const caught = jam && strike ? 1 : 0;
    const shiver = caught && !quiet ? Math.sin(time * 90) * (1 - part(s, 0, 0.65)) : 0;

    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, VIEW.w, VIEW.h);
    c.save();
    c.translate(shiver * 2.2, quiet ? 0 : thud.to(0, dt));

    // ---- The bed, and the colour that spreads through it.
    c.save();
    c.shadowColor = dark ? "rgba(0,0,0,0.5)" : "rgba(34,38,74,0.28)";
    c.shadowBlur = 24 * k;
    c.shadowOffsetY = 10 * k;
    c.fillStyle = dark ? "#262626" : "#22264A";
    c.beginPath();
    c.roundRect(BED.x, BED.y, BED.w, BED.h, BED.r);
    c.fill();
    c.restore();
    c.save();
    c.beginPath();
    c.roundRect(BED.x, BED.y, BED.w, BED.h, BED.r);
    c.clip();
    const shown =
      phase === "open"
        ? 1
        : jam
          ? 1 - part(s, 0.75, 1.35)
          : phase === "typing" && flood.color === GREEN
            ? 1 - part(s, 0, 0.45)
            : 0;
    if (shown > 0 && flood.at > 0) {
      c.globalAlpha = shown;
      c.fillStyle = flood.color;
      c.beginPath();
      const reach = quiet ? 700 : ease(part(time - flood.at, 0, 0.6)) * 600;
      c.arc(TEAR, BED.y + BED.h / 2, reach, 0, TAU);
      c.fill();
      c.globalAlpha = 1;
    }
    if (phase === "checking") {
      // A light runs along behind the ticket and shines through the holes.
      const beam = mix(-120, 720, quiet ? 0.5 : 0.5 - Math.cos(s * 5.2) * 0.5);
      const glow = c.createLinearGradient(beam - 130, 0, beam + 130, 0);
      glow.addColorStop(0, "rgba(120,220,255,0)");
      glow.addColorStop(0.5, "rgba(160,235,255,1)");
      glow.addColorStop(1, "rgba(120,220,255,0)");
      c.fillStyle = glow;
      c.fillRect(0, BED.y, VIEW.w, BED.h);
    }

    // ---- The ticket. A new one pushes the old one out.
    const fed = time - freshAt;
    const change = fed < FEED;
    if (!swapped && fed > 0.42) {
      swapped = true;
      torn = -1;
      flood.at = -9;
      holes = Array(length).fill(null);
      print();
    }
    const shift = quiet
      ? 0
      : swapped
        ? (1 - part(fed, 0.42, FEED)) ** 3 * -620
        : part(fed, 0, 0.42) ** 3 * 620;
    // Once it is in place, it may stick out over the bed.
    if (!change) c.restore();
    const waveAt = time - ripple.at;
    const strong = quiet ? 0 : 8.5 * ripple.size * Math.exp(-waveAt * 6.5);
    /** Lays the paper down in thin strips, so a wave can run through it. */
    const lay = (page: HTMLCanvasElement, left: number, w: number) => {
      if (strong < 0.15) {
        c.save();
        c.shadowColor = "rgba(10,12,34,0.5)";
        c.shadowBlur = 7 * k;
        c.shadowOffsetY = 4 * k;
        c.drawImage(page, left, TICKET.y, w, TICKET.h);
        c.restore();
        return;
      }
      const step = 2;
      for (let i = 0; i < w; i += step) {
        const d = Math.abs(left + i - ripple.x);
        const lift = Math.sin(clamp(waveAt * 26 - d / 34, 0, 14)) * strong * Math.exp(-d / 210);
        const from = Math.round(i * k);
        const wide = Math.min(Math.ceil(step * k) + 1, page.width - from);
        if (wide <= 0) break;
        const at = left + from / k;
        c.drawImage(page, from, 0, wide, page.height, at, TICKET.y + lift, wide / k, TICKET.h);
      }
    };
    c.save();
    c.translate(shift, 0);
    lay(paper.main.page, TICKET.x, MAIN);
    if (torn < 0) lay(paper.stub.page, TEAR, STUB);
    else {
      // The stub tears from the top, tips over, and turns round in the air.
      const t = time - torn;
      const rip = quiet ? 1 : part(t, 0, 0.3) ** 1.5;
      const fly = quiet ? 1 : ease(part(t, 0.24, 1));
      const over = quiet ? 1 : 1 + 0.09 * Math.sin(part(t, 0.95, 1.5) * Math.PI);
      const bob = quiet ? 0 : Math.sin((t - 1) * 2) * part(t, 1, 1.7);
      const high = Math.sin(fly * Math.PI);
      const a = 0.34 * rip;
      const [hw, hh] = [STUB / 2, TICKET.h / 2];
      const tx = TEAR + Math.cos(a) * hw + Math.sin(a) * hh;
      const ty = TICKET.y + TICKET.h + Math.sin(a) * hw - Math.cos(a) * hh;
      const turn = Math.cos(fly * Math.PI);
      c.save();
      c.translate(
        mix(tx, TEAR + hw + 5, fly),
        mix(ty, TICKET.y + hh - 4 + bob * 2, fly) - high * 58,
      );
      c.rotate(mix(a, 0.07 + bob * 0.02, fly) + high * 0.25);
      const grow = (1 + high * 0.16) * over * mix(1, 1.05, fly);
      c.scale(Math.max(Math.abs(turn), 0.03) * grow, grow);
      c.shadowColor = "rgba(10,12,34,0.45)";
      c.shadowBlur = (7 + high * 14) * k;
      c.shadowOffsetY = (4 + high * 20) * k;
      c.drawImage(turn > 0 ? paper.stub.page : paper.back.page, -hw, -hh, STUB, TICKET.h);
      c.restore();
    }
    c.restore();
    if (change) c.restore();

    // ---- The frame round the next digit shows where you are typing.
    const wantMark = phase === "typing" && focused && punched.length < length && !change;
    const next = slot(Math.min(punched.length, length - 1));
    if (quiet) {
      mark.p = next;
      markSize.p = Number(wantMark);
    }
    const mx = mark.to(next, dt);
    const pop = markSize.to(wantMark ? 1 : 0, dt);
    if (pop > 0.04) {
      const grow = pop * (quiet ? 1 : 1 + Math.sin(time * 4.4) * 0.018);
      c.save();
      c.translate(mx, ROW);
      c.scale(grow, grow);
      c.globalAlpha = clamp(pop);
      c.strokeStyle = RED;
      c.lineWidth = 3.4;
      c.beginPath();
      c.roundRect(-pitch * 0.4 - 1.5, -31, pitch * 0.8 + 3, 62, 11);
      c.stroke();
      c.restore();
    }

    // ---- The press: a red block on a scissor arm.
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = dark ? "#3A3A3A" : "#C9CEDF";
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(BED.x + 16, RAIL);
    c.lineTo(BED.x + BED.w - 16, RAIL);
    c.stroke();
    const sq = quiet ? 0 : squash.to(0, dt);
    const y = mix(REST, ROW - 3, drop.p);
    const tip = caught * 0.16 + shiver * 0.05 - clamp(slide.v / 2600, -0.2, 0.2);
    c.save();
    c.translate(x + shiver * 1.5, 0);
    const top = RAIL + 6;
    const cells = 3;
    const tall = (y - 24 - top) / cells;
    // The arm keeps its length, so it gets thinner as it reaches down.
    const half = Math.sqrt(Math.max(44 ** 2 - tall ** 2, 60)) / 2;
    c.save();
    c.transform(1, 0, Math.tan(-tip) * 0.5, 1, 0, 0);
    for (const [color, wide] of [
      [dark ? "#101010" : "#3B4166", 6.4],
      [dark ? "#A2A2A2" : "#5B6286", 3.6],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.beginPath();
      for (let i = 0; i < cells; i++) {
        c.moveTo(-half, top + i * tall);
        c.lineTo(half, top + (i + 1) * tall);
        c.moveTo(half, top + i * tall);
        c.lineTo(-half, top + (i + 1) * tall);
      }
      c.stroke();
    }
    c.fillStyle = "#FFFFFF";
    for (let i = 0; i < cells; i++) {
      c.beginPath();
      c.arc(0, top + (i + 0.5) * tall, 1.9, 0, TAU);
      c.fill();
    }
    c.restore();
    c.fillStyle = dark ? "#6B6B6B" : "#3B4166";
    c.beginPath();
    c.roundRect(-29, RAIL - 9, 58, 18, 9);
    c.fill();
    c.fillStyle = dark ? "#C8C8C8" : "#8E95B8";
    for (const o of [-16, 16]) {
      c.beginPath();
      c.arc(o, RAIL, 3.4, 0, TAU);
      c.fill();
    }
    c.translate(0, y + 24);
    c.rotate(tip);
    c.scale(1 + sq * 0.42, 1 - sq * 0.42);
    c.save();
    c.shadowColor = "rgba(20,10,30,0.4)";
    c.shadowBlur = mix(6, 12, 1 - drop.p) * k;
    c.shadowOffsetY = mix(3, 9, 1 - drop.p) * k;
    c.fillStyle = "#B9261C";
    c.beginPath();
    c.roundRect(-30, -48, 60, 48, 11);
    c.fill();
    c.restore();
    c.fillStyle = jam && !quiet && Math.sin(s * 16) > 0 ? "#FF7A6E" : RED;
    c.beginPath();
    c.roundRect(-30, -48, 60, 43, 11);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.3)";
    c.beginPath();
    c.roundRect(-22, -43, 44, 4, 2);
    c.fill();
    // Its face shows the digit it is about to punch.
    c.fillStyle = c.strokeStyle = "#FFFFFF";
    if (strike?.digit) {
      c.font = `900 29px ${font}`;
      c.textAlign = "center";
      c.textBaseline = "alphabetic";
      c.fillText(strike.digit, 0, -11.5);
    } else if (jam) {
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(-7, -31);
      c.lineTo(7, -17);
      c.moveTo(7, -31);
      c.lineTo(-7, -17);
      c.stroke();
    } else {
      for (const o of [-10, 0, 10]) {
        const beat = phase === "checking" && !quiet ? Math.max(0, Math.sin(s * 9 - o * 0.09)) : 0;
        c.beginPath();
        c.arc(o, -23 - beat * 4, 2.8, 0, TAU);
        c.fill();
      }
    }
    c.restore();
    c.restore();

    // ---- The pieces that were punched out.
    const ground = FLOOR - size * 0.26;
    chips.forEach((chip, i) => {
      if (chip.state === "in") return;
      let grow = 0.72;
      if (chip.state === "back") {
        const e = ease(part(time - chip.since, 0, quiet ? 0.01 : 0.42));
        chip.x = mix(chip.from.x, slot(i), e);
        chip.y = mix(chip.from.y, ROW, e) - Math.sin(e * Math.PI) * 26;
        chip.r = chip.from.r * (1 - e);
        grow = mix(0.72, 1, e);
        if (e >= 1) {
          chip.state = "in";
          holes[i] = null;
          print();
          thud.v += 10;
          return;
        }
      } else {
        const age = time - chip.since;
        if (chip.state === "loose") grow = quiet ? 0.72 : mix(1, 0.72, ease(part(age, 0, 0.35)));
        else grow = 0.72 * (1 - ease(part(age, i * 0.03, 0.3 + i * 0.03)));
        if (grow <= 0) {
          chip.state = "in";
          return;
        }
        chip.vy += 1500 * dt;
        chip.x = clamp(chip.x + chip.vx * dt, 34, VIEW.w - 34);
        chip.y += chip.vy * dt;
        chip.r += chip.vr * dt;
        if (chip.y > ground) {
          chip.y = ground;
          chip.vy = chip.vy > 170 ? -chip.vy * 0.32 : 0;
          chip.vx *= 0.5;
          chip.vr *= 0.35;
        }
        if (chip.y > ground - 6 && Math.abs(chip.vy) < 130) {
          const near = Math.round((chip.r - chip.lean) / TAU) * TAU + chip.lean;
          chip.r = mix(chip.r, near, 1 - Math.exp(-dt * 13));
          chip.vr *= Math.exp(-dt * 13);
        }
        if (quiet) {
          chip.x = slot(i);
          chip.y = ground;
          chip.r = chip.lean;
          chip.vx = chip.vy = chip.vr = 0;
        }
      }
      c.save();
      c.translate(chip.x, chip.y);
      c.rotate(chip.r);
      c.scale(grow, grow);
      // The thickness of the paper always shows underneath, however the piece has turned.
      c.fillStyle = EDGE;
      stencil(c, chip.digit, Math.sin(chip.r) * 2.6, Math.cos(chip.r) * 2.6, size, font);
      c.fillStyle = PAPER;
      stencil(c, chip.digit, 0, 0, size, font);
      c.restore();
    });

    // ---- A puff of smoke when it jams.
    if (!quiet && time - smokeAt < 1.3) {
      for (let i = 0; i < 8; i++) {
        const u = part(time - smokeAt, i * 0.03, 1 + i * 0.03);
        if (u <= 0 || u >= 1) continue;
        const out = 1 - (1 - u) ** 3;
        const a = -Math.PI * (0.08 + (i / 7) * 0.84);
        const [px, py] = [TEAR + Math.cos(a) * out * 62, ROW - 26 + Math.sin(a) * out * 40];
        c.globalAlpha = (1 - u) ** 1.3 * 0.85;
        c.fillStyle = i % 2 ? "#D9DCE8" : "#F3F4F8";
        c.beginPath();
        c.arc(px, py, 7 + out * 11, 0, TAU);
        c.fill();
      }
      c.globalAlpha = 1;
    }

    if (away || strike || punched !== wanted || change) awake = Math.max(awake, time + 2.5);
    if (phase === "open") awake = options.resetAfter ? time + 1 : Math.max(awake, since + 8);
    if (time < awake || (focused && phase === "typing" && !quiet)) wake();
    else last = 0;
  }
  function wake() {
    if (seen && !removed) frame ||= requestAnimationFrame(paint);
  }
  function nudge() {
    awake = Math.max(awake, time + 1);
    wake();
  }

  // ---- Typing. The real input lies on top, and can't be seen.
  function type() {
    if (phase === "typing") {
      wanted = field.value.replace(/\D/g, "").slice(0, length);
      if (wanted) problem = "";
      tell();
      nudge();
    }
    if (field.value !== wanted) field.value = wanted;
  }
  function focus(e: FocusEvent) {
    focused = e.type === "focus";
    nudge();
  }
  /** Digits are only added or taken away at the end. */
  function select() {
    const end = field.value.length;
    if (document.activeElement === field && field.selectionStart !== end)
      field.setSelectionRange(end, end);
  }

  const sizes = new ResizeObserver(nudge);
  const sight = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (!seen) last = 0;
    wake();
  });
  const looks = new MutationObserver(nudge);
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  sizes.observe(box);
  sight.observe(box);
  looks.observe(document.documentElement, { attributes: true });
  looks.observe(box, { attributeFilter: ["data-ticket", "class", "style"] });
  scheme.addEventListener("change", nudge);
  field.addEventListener("input", type);
  field.addEventListener("focus", focus);
  field.addEventListener("blur", focus);
  document.addEventListener("selectionchange", select);
  // Web fonts can arrive late: print the ticket again once they are here.
  document.fonts?.load(`900 40px ${getComputedStyle(box).fontFamily}`, "0123456789").then(
    () => {
      font = "";
      nudge();
    },
    () => {},
  );
  field.value = "";
  tell();

  return () => {
    removed = true;
    cancelAnimationFrame(frame);
    sizes.disconnect();
    sight.disconnect();
    looks.disconnect();
    scheme.removeEventListener("change", nudge);
    field.removeEventListener("input", type);
    field.removeEventListener("focus", focus);
    field.removeEventListener("blur", focus);
    document.removeEventListener("selectionchange", select);
  };
}
/* React */

export function TicketPunchCode({
  onVerify,
  onSuccess,
  length = 6,
  title = "YOUR CODE",
  label = "One-time code",
  hint = "Enter the code we sent you.",
  wrongMessage,
  successMessage,
  autoFocus,
  resetAfter,
  paused,
  className,
  style,
}: TicketPunchCodeOptions & {
  onVerify: NonNullable<TicketPunchCodeOptions["onVerify"]>;
  /** What screen readers call the input. */
  label?: string;
  autoFocus?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  // The press reads this as it goes, so new settings don't interrupt a code.
  const live = useRef<TicketPunchCodeOptions>({});
  useEffect(() => {
    const words = { title, hint, wrongMessage, successMessage };
    Object.assign(live.current, { onVerify, onSuccess, length, resetAfter, paused, ...words });
  });
  useEffect(() => mountTicketPunchCode(box.current!, live.current), [length]);
  return (
    <div
      ref={box}
      data-slot="ticket-punch-code"
      // A change here prints the ticket again.
      data-ticket={title}
      className={className}
      style={{
        width: 600,
        maxWidth: "100%",
        fontSize: 17,
        fontWeight: 600,
        lineHeight: 1.6,
        letterSpacing: 0,
        textAlign: "center",
        ...style,
      }}
    >
      <div data-scene="" style={{ position: "relative", aspectRatio: "600 / 292" }}>
        <canvas
          aria-hidden="true"
          style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%" }}
        />
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus={autoFocus}
          aria-label={label}
          aria-describedby={id}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            margin: 0,
            padding: 0,
            border: 0,
            // Smaller text makes phones zoom in.
            fontSize: 16,
            opacity: 0,
            cursor: "text",
          }}
        />
      </div>
      <p id={id} role="status" style={{ minHeight: "1.6em", margin: "8px 0 0" }}>
        {hint}
      </p>
    </div>
  );
}
