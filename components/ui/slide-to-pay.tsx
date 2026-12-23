"use client";

// Slide to pay from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

interface SlideToPayOptions {
  /** What is being paid, ready to read, such as "₹499". A new amount prints a new bill. */
  amount?: string;
  /** Takes the payment. Resolve when it's done. Return false or throw if it failed. */
  onPay?: () => boolean | void | Promise<boolean | void>;
  /** The words on the track, before the amount. */
  label?: string;
  /** The heading on the bill. */
  heading?: string;
  /** What is stamped on the coin. */
  symbol?: string;
  /** Prints a new bill this many milliseconds after paying. Leave it out to stay paid. */
  resetAfter?: number;
  disabled?: boolean;
  /** Holds everything still. */
  paused?: boolean;
}

const TAU = Math.PI * 2;
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (n: number) => n * n * (3 - 2 * n);
const part = (n: number, from: number, to: number) => clamp((n - from) / (to - from));
/** Goes a little too far, then comes back. */
const over = (n: number) => 1 + 2.3 * (n - 1) ** 3 + 1.3 * (n - 1) ** 2;
/** Paper comes out in short pulls, like it does from a real till. */
const inPulls = (n: number) => clamp(n - (Math.sin(n * TAU * 5) / (TAU * 5)) * 0.85);

type Spot = { x: number; y: number };

// Everything is drawn for text of 18px, and grows and shrinks with it.
const TEXT = 18;
// The height of the track, and the room above it for the bill, the hop and the receipt.
const ROW = 84;
const ABOVE = 74;
/** How far the drawing reaches past the element. */
const AROUND = { side: 20, top: 64, bottom: 48 };
const COIN = 29;
/** Middle of the coin at rest, on its bill. */
const START = 58;
/** Middle of the slot, from the right end. */
const SLOT = 60;
/** The line where things disappear into the slot. */
const MOUTH = ROW / 2 + 5;

const GOLD = ["#FFF0A8", "#FFD24A", "#F2A91E", "#C97A0C"] as const;
const GREEN = "#12A862";

// The coin going in, in seconds.
const HOP = 0.2;
const GONE = 0.44;

const HINT = "Hold Enter, or press the right arrow, to pay";

/** Canvas shadows ignore the scale of the drawing, so this one brings it along. */
function castShadow(c: CanvasRenderingContext2D, color: string, blur: number, y = 0) {
  const { a, b } = c.getTransform();
  const scale = Math.hypot(a, b) / 2;
  c.shadowColor = color;
  c.shadowBlur = blur * scale;
  c.shadowOffsetY = y * scale;
}

/** A gold coin. `roll` turns the symbol. The shine never turns. */
function drawCoin(
  c: CanvasRenderingContext2D,
  at: Spot,
  r: number,
  roll: number,
  symbol: string,
  shadow = 1,
) {
  c.save();
  c.translate(at.x, at.y);
  if (shadow > 0) {
    c.save();
    castShadow(c, `rgba(90,50,0,${0.34 * shadow})`, 16, 9);
    c.fillStyle = GOLD[3];
    c.beginPath();
    c.ellipse(0, 1, r, r, 0, 0, TAU);
    c.fill();
    c.restore();
  }
  // The edge, then the face
  c.fillStyle = GOLD[3];
  c.beginPath();
  c.ellipse(r * 0.05, r * 0.09, r, r, 0, 0, TAU);
  c.fill();
  const face = c.createLinearGradient(-r * 0.7, -r, r * 0.6, r);
  face.addColorStop(0, GOLD[0]);
  face.addColorStop(0.42, GOLD[1]);
  face.addColorStop(1, GOLD[2]);
  c.fillStyle = face;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();
  c.save();
  c.rotate(roll);
  // Milled ridges, so you can see it roll
  c.strokeStyle = "rgba(176,104,8,0.55)";
  c.lineWidth = r * 0.055;
  c.beginPath();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    c.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
    c.lineTo(Math.cos(a) * r * 0.985, Math.sin(a) * r * 0.985);
  }
  c.stroke();
  c.font = `800 ${r * 1.02}px ui-sans-serif, system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "rgba(255,250,214,0.9)";
  c.fillText(symbol, r * 0.03, r * 0.11);
  c.fillStyle = "#B4690B";
  c.fillText(symbol, 0, r * 0.06);
  c.restore();
  c.strokeStyle = "rgba(180,108,10,0.75)";
  c.lineWidth = r * 0.06;
  c.beginPath();
  c.arc(0, 0, r * 0.79, 0, TAU);
  c.stroke();
  c.strokeStyle = "rgba(255,255,255,0.8)";
  c.lineWidth = r * 0.075;
  c.lineCap = "round";
  c.beginPath();
  c.arc(0, 0, r * 0.9, Math.PI * 1.08, Math.PI * 1.42);
  c.stroke();
  c.restore();
}

function drawSparkle(c: CanvasRenderingContext2D, at: Spot, size: number, turn: number) {
  if (size <= 0.3) return;
  c.save();
  c.translate(at.x, at.y);
  c.rotate(turn);
  c.fillStyle = "#FFFFFF";
  castShadow(c, "rgba(255,190,40,0.95)", 12);
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    c.lineTo(Math.cos(a) * size, Math.sin(a) * size);
    c.quadraticCurveTo(0, 0, Math.cos(a + TAU / 4) * size, Math.sin(a + TAU / 4) * size);
  }
  c.fill();
  c.restore();
}

/** The receipt, standing in the slot. `out` is how much of it has been printed. */
function drawReceipt(
  c: CanvasRenderingContext2D,
  x: number,
  out: number,
  away: number,
  amount: string,
  font: string,
) {
  const w = 72;
  const h = 86;
  const top = MOUTH - h * out - away * 46;
  c.save();
  if (away <= 0) {
    c.beginPath();
    c.rect(x - 90, -200, 180, 200 + MOUTH);
    c.clip();
  }
  c.globalAlpha = 1 - smooth(part(away, 0.35, 1));
  c.translate(x, top);
  c.rotate(away * 0.22);
  // Torn along the top, and along the bottom once it is pulled out
  const teeth = 9;
  c.beginPath();
  for (let i = 0; i <= teeth * 2; i++) c.lineTo(-w / 2 + (i / (teeth * 2)) * w, i % 2 ? 0 : 3.6);
  c.lineTo(w / 2, h);
  for (let i = teeth * 2; i >= 0; i--)
    c.lineTo(-w / 2 + (i / (teeth * 2)) * w, h + (i % 2 ? 3.6 : 0));
  c.closePath();
  c.save();
  castShadow(c, "rgba(30,26,60,0.26)", 18, 6);
  c.fillStyle = "#FFFFFF";
  c.fill();
  c.restore();
  const sheen = c.createLinearGradient(-w / 2, 0, w / 2, 0);
  sheen.addColorStop(0, "rgba(40,36,80,0.10)");
  sheen.addColorStop(0.22, "rgba(40,36,80,0)");
  sheen.addColorStop(0.8, "rgba(40,36,80,0)");
  sheen.addColorStop(1, "rgba(40,36,80,0.08)");
  c.fillStyle = sheen;
  c.fill();
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#0C8A4E";
  c.font = `800 11px ${font}`;
  c.letterSpacing = "1.5px";
  c.fillText("PAID", 0.7, 16);
  c.letterSpacing = "0px";
  c.fillStyle = "#1B1B1F";
  let size = 19;
  do c.font = `800 ${size--}px ${font}`;
  while (c.measureText(amount).width > w - 12 && size > 8);
  c.fillText(amount, 0, 35);
  c.strokeStyle = "rgba(27,27,31,0.3)";
  c.lineWidth = 1.2;
  c.setLineDash([3, 3]);
  c.beginPath();
  c.moveTo(-w / 2 + 8, 49);
  c.lineTo(w / 2 - 8, 49);
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = "#1B1B1F";
  for (let i = 0, bx = -24; bx < 24; i++) {
    const thick = [1.2, 2.4, 1.2, 1.8, 3][(i * 7) % 5];
    c.fillRect(bx, 56, thick, 15);
    bx += thick + [1.4, 2, 1.2][i % 3];
  }
  c.restore();
}

// The bill waiting to be paid. The coin is part of the paper until you punch it out.
const BILL_W = 88;
const BILL_H = 132;
const BILL_TOP = ROW - 8 - BILL_H + 3;
const HOLE = COIN + 1.5;

/** Keeps the lower edge of the bill, and the coin in it, tucked behind the rim of the track. */
function clipToTrack(c: CanvasRenderingContext2D, width: number) {
  c.beginPath();
  c.rect(-40, -260, width + 80, 260 + ROW / 2);
  c.roundRect(8, 8, width - 16, ROW - 16, (ROW - 16) / 2);
  c.clip();
}

/** `down` is how far it has slid back into the bar, `open` whether the coin has been punched out. */
function drawBill(
  c: CanvasRenderingContext2D,
  width: number,
  down: number,
  open: boolean,
  tug: number,
  amount: string,
  heading: string,
  font: string,
) {
  if (down >= 1) return;
  c.save();
  clipToTrack(c, width);
  c.translate(START, BILL_TOP + down * (BILL_H + 6) - tug * 3);
  c.rotate(tug * 0.012);
  const w = BILL_W;
  const cy = ROW / 2 - BILL_TOP;
  const edge = () => {
    c.beginPath();
    const teeth = 11;
    for (let i = 0; i <= teeth * 2; i++) c.lineTo(-w / 2 + (i / (teeth * 2)) * w, i % 2 ? 0 : 3.8);
    c.lineTo(w / 2, BILL_H);
    c.lineTo(-w / 2, BILL_H);
    c.closePath();
    if (open) {
      // Little nibs are left where the perforation tore.
      const nibs = 26;
      for (let i = 0; i <= nibs * 2; i++) {
        const a = -(i / (nibs * 2)) * TAU;
        const r = HOLE + (i % 2 ? 0.9 : -0.9);
        if (i) c.lineTo(Math.cos(a) * r, cy + Math.sin(a) * r);
        else c.moveTo(Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      c.closePath();
    }
  };
  c.save();
  castShadow(c, "rgba(30,26,60,0.3)", 20, 6);
  c.fillStyle = "#FFFFFF";
  edge();
  c.fill("evenodd");
  c.restore();
  const sheen = c.createLinearGradient(-w / 2, 0, w / 2, 0);
  sheen.addColorStop(0, "rgba(40,36,80,0.1)");
  sheen.addColorStop(0.2, "rgba(40,36,80,0)");
  sheen.addColorStop(0.82, "rgba(40,36,80,0)");
  sheen.addColorStop(1, "rgba(40,36,80,0.08)");
  c.fillStyle = sheen;
  edge();
  c.fill("evenodd");
  // It curves away where it goes into the bar.
  const fold = c.createLinearGradient(0, BILL_H - 26, 0, BILL_H);
  fold.addColorStop(0, "rgba(40,36,80,0)");
  fold.addColorStop(1, "rgba(40,36,80,0.2)");
  c.fillStyle = fold;
  c.fill("evenodd");

  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#D2323A";
  let small = 11;
  c.letterSpacing = "1.5px";
  do c.font = `800 ${small--}px ${font}`;
  while (c.measureText(heading.toUpperCase()).width > w - 8 && small > 5);
  c.fillText(heading.toUpperCase(), 0.7, 16);
  c.letterSpacing = "0px";
  c.fillStyle = "#1B1B1F";
  let size = 21;
  do c.font = `800 ${size--}px ${font}`;
  while (c.measureText(amount).width > w - 14 && size > 8);
  c.fillText(amount, 0, 36);
  c.strokeStyle = "rgba(27,27,31,0.3)";
  c.lineWidth = 1.2;
  c.setLineDash([3, 3]);
  c.beginPath();
  c.moveTo(-w / 2 + 8, 51);
  c.lineTo(w / 2 - 8, 51);
  c.stroke();
  c.setLineDash([]);
  if (open) {
    // The paper has a little thickness around the hole.
    c.strokeStyle = "rgba(40,36,80,0.28)";
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(0, cy + 0.8, HOLE + 0.6, Math.PI * 1.05, Math.PI * 1.95);
    c.stroke();
  } else {
    c.strokeStyle = "rgba(27,27,31,0.5)";
    c.lineWidth = 1.5;
    c.setLineDash([3.2, 3.4]);
    c.beginPath();
    c.arc(0, cy, HOLE + 2.6, 0, TAU);
    c.stroke();
  }
  c.restore();
}

/** Whether a CSS colour is light, whatever way it's written. */
function isLight(color: string) {
  const c = document.createElement("canvas").getContext("2d")!;
  c.fillStyle = color;
  c.fillRect(0, 0, 1, 1);
  const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
  return r * 0.3 + g * 0.6 + b * 0.1 > 128;
}

type Phase = "free" | "held" | "stepped" | "checking" | "paid" | "failed";

/**
 * Puts the coin and its track on an element that holds an empty <canvas>, an element with
 * role="slider" where the coin is, and one with role="status" that tells screen readers what
 * happened. Options are read as it goes. Returns a function that removes the behaviour.
 */
function mountSlideToPay(box: HTMLElement, options: SlideToPayOptions = {}): () => void {
  const el = box.querySelector("canvas")!;
  const c = el.getContext("2d")!;
  const grip = box.querySelector<HTMLElement>("[role=slider]")!;
  const status = box.querySelector("[role=status]");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  let phase: Phase = "free";
  // Seconds of moving, so holding still doesn't skip anything.
  let time = 0;
  let since = 0; // when this phase started
  let x = 0; // the coin, from 0 to 1 along the track
  let v = 0;
  let goal = 0;
  let grab = 0;
  let moved = 0;
  let rolling = false; // Enter or Space is down
  let answer: boolean | null = null;
  let lump = 0; // where the coin is under the surface, from 0 to 1
  let sorry = -9; // when the last payment failed
  let arrive = options.paused || calm.matches ? -9 : 0; // when this bill started printing
  let printed = 0;
  let amount = options.amount ?? "";
  let punched = false; // the coin is out of the paper
  let pop = -9; // when it came out
  let tug = 0; // the bill bobbing, as a spring
  let tugV = 0;
  let near = 0; // the pointer is over the coin
  let nearTo = 0;
  let tone = { color: "", light: false };
  let frame = 0;
  let last = 0;
  let seen = false;
  let drawn = false;
  let gone = false;

  const onTrack = () => phase === "free" || phase === "held" || phase === "stepped";
  const enter = (next: Phase) => {
    phase = next;
    since = time;
  };
  const say = (message: string) => {
    if (status) status.textContent = message;
    grip.setAttribute("aria-valuetext", message || HINT);
  };
  const lock = (locked: boolean) => {
    grip.setAttribute("aria-disabled", String(locked || !!options.disabled));
    grip.style.cursor = locked || options.disabled ? "default" : "grab";
  };

  async function charge() {
    enter("checking");
    v = 0;
    answer = null;
    lock(true);
    say("Checking your payment");
    let ok = false;
    try {
      ok = (await options.onPay?.()) !== false;
    } catch {
      // The coin comes back.
    }
    answer = ok;
  }
  /** Prints a new bill, with a new coin. */
  function restart() {
    enter("free");
    x = v = goal = 0;
    arrive = calm.matches ? -9 : time;
    amount = options.amount ?? "";
    lock(false);
    say("");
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
    const { color, fontFamily: font } = css;
    if (tone.color !== color) tone = { color, light: isLight(color) };
    // Light words mean a dark page.
    const dark = tone.light;
    const quiet = calm.matches;
    const symbol = options.symbol ?? "₹";
    const k = parseFloat(css.fontSize) / TEXT || 1;
    const ratio = Math.min(devicePixelRatio || 1, 3);
    const wide = box.offsetWidth + AROUND.side * 2 * k;
    const high = box.offsetHeight + (AROUND.top + AROUND.bottom) * k;
    if (el.width !== Math.round(wide * ratio) || el.height !== Math.round(high * ratio)) {
      el.width = Math.round(wide * ratio);
      el.height = Math.round(high * ratio);
      el.style.width = `${wide}px`;
      el.style.height = `${high}px`;
      el.style.left = `${-AROUND.side * k}px`;
      el.style.top = `${-AROUND.top * k}px`;
    }
    const w = box.offsetWidth / k;
    const slotX = w - SLOT;
    const run = slotX - START;

    // ---- The coin's own weight.
    if (phase === "held" || phase === "stepped") {
      if (rolling) goal = Math.min(goal + dt * 0.85, 1);
      const before = x;
      x += (goal - x) * (1 - Math.exp(-dt * (rolling || phase === "stepped" ? 16 : 34)));
      v = dt > 0 ? (x - before) / dt : 0;
      if (x > 0.985) {
        x = 1;
        charge();
      }
    } else if (phase === "free" && (x > 0 || v !== 0)) {
      // Let go, and it rolls back as if the track were tilted, then clicks into its hole.
      v -= 3.1 * dt;
      x += v * dt;
      if (x <= 0) {
        tugV -= Math.min(Math.abs(v), 2) * 20;
        x = 0;
        v = 0;
      }
    }
    if (phase === "checking" && time - since > 0.6) {
      // Under the surface it rolls to the far end and back, for as long as the bank takes.
      lump = (1 + Math.cos((time - since - 0.6) * 2.7)) / 2;
      if (answer !== null && time - since > 1.75) {
        enter(answer ? "paid" : "failed");
        if (answer) say(`Paid ${amount}`);
        else {
          sorry = time;
          say("The payment did not go through. You can try again.");
        }
      }
    }
    if (phase === "failed" && time - since > 0.78) {
      enter("free");
      x = 1;
      v = -0.55;
      lock(false);
    }
    const reset = (options.resetAfter ?? 0) / 1000;
    let away = phase === "paid" && reset ? part(time - since, reset - 0.45, reset) : 0;
    const changed = amount !== (options.amount ?? "");
    if (away >= 1 || (changed && (phase === "paid" || (phase === "free" && x === 0)))) {
      restart();
      away = 0;
    }

    const s = time - since;
    printed = inPulls(part(time - arrive, 0.25, 1.15));
    const out = phase !== "free" || x > 0 || v !== 0;
    if (out !== punched) {
      punched = out;
      if (out) {
        pop = time;
        tugV += 34;
      }
    }
    tugV += (-tug * 380 - tugV * 15) * dt;
    tug = clamp(tug + tugV * dt, -3, 3);
    near += (nearTo - near) * (1 - Math.exp(-dt * 12));

    const paid = phase === "paid" ? s : -1;
    const falling = phase === "checking" ? s : -1;
    const clink = falling >= GONE - 0.06 ? falling - GONE + 0.06 : -1;
    const knock = clink >= 0 && !quiet ? Math.sin(clink * 52) * Math.exp(-clink * 13) * 2.6 : 0;
    const close = phase === "held" || phase === "stepped" ? smooth(part(x, 0.55, 1)) : 0;
    const coinX = START + x * run;
    // With its coin gone, the bill sinks back into the bar.
    const sunk = Math.max(1 - printed, onTrack() ? smooth(part(x, 0.2, 0.5)) : 1);
    const lumpX = START + lump * run;

    c.setTransform(ratio * k, 0, 0, ratio * k, 0, 0);
    c.clearRect(0, 0, wide / k, high / k);
    // From here on, y = 0 is the top edge of the track.
    c.translate(AROUND.side, AROUND.top + ABOVE + knock);

    // ---- The body: a solid bar with a channel pressed into it.
    const pill = (inset: number, down = 0) => {
      c.beginPath();
      c.roundRect(inset, inset + down, w - inset * 2, ROW - inset * 2, (ROW - inset * 2) / 2);
    };
    if (grip.matches(":focus-visible")) {
      c.strokeStyle = color;
      c.lineWidth = 2;
      pill(-5, 2);
      c.stroke();
    }
    c.save();
    castShadow(c, dark ? "rgba(0,0,0,0.5)" : "rgba(40,34,80,0.2)", 44, 20);
    c.fillStyle = dark ? "#0B0B0B" : "#C6C3D3";
    pill(0, 5);
    c.fill();
    c.restore();
    const body = c.createLinearGradient(0, 0, 0, ROW);
    body.addColorStop(0, dark ? "#383838" : "#FFFFFF");
    body.addColorStop(1, dark ? "#262626" : "#E9E7F0");
    c.fillStyle = body;
    pill(0);
    c.fill();
    c.strokeStyle = dark ? "rgba(255,255,255,0.1)" : "rgba(60,52,100,0.12)";
    c.lineWidth = 1;
    pill(0.5);
    c.stroke();

    const base = dark ? "#181818" : "#E4E2EC";
    c.save();
    pill(8);
    c.clip();
    c.fillStyle = base;
    c.fillRect(0, 0, w, ROW);
    // Green follows the coin. Once paid, it spreads from wherever the coin was.
    const trail = phase === "checking" ? 1 - smooth(part(s, 0.1, 0.5)) : clamp(x * 6);
    if (paid < 0 && trail > 0) {
      c.globalAlpha = trail * (dark ? 0.34 : 0.26);
      c.fillStyle = GREEN;
      c.beginPath();
      c.roundRect(0, 0, coinX + COIN + 4, ROW, ROW / 2);
      c.fill();
      c.globalAlpha = 1;
    }
    if (paid >= 0) {
      const wave = smooth(part(paid, 0, 0.55));
      const reach = Math.max(lumpX, w - lumpX) + 30;
      c.globalAlpha = 1 - smooth(away);
      c.fillStyle = GREEN;
      c.beginPath();
      c.arc(lumpX, ROW / 2, quiet ? reach : wave * reach, 0, TAU);
      c.fill();
      c.globalAlpha = 1;
      if (wave < 1 && !quiet) {
        c.strokeStyle = `rgba(255,255,255,${0.75 * (1 - wave)})`;
        c.lineWidth = 7 * (1 - wave) + 1;
        c.beginPath();
        c.arc(lumpX, ROW / 2, wave * reach, 0, TAU);
        c.stroke();
      }
    }

    // The coin rolling along underneath, pushing the surface up.
    let bump = 0;
    if (phase === "checking") bump = smooth(part(s, 0.52, 0.75));
    if (phase === "paid") bump = 1 - smooth(part(s, 0, 0.22));
    if (phase === "failed") bump = 1 - smooth(part(s, 0.22, 0.36));
    const bumpX = phase === "failed" ? mix(lumpX, slotX, smooth(part(s, 0, 0.32))) : lumpX;
    if (bump > 0.01) {
      const mid = ROW / 2;
      c.save();
      c.globalAlpha = bump;
      const shade = c.createRadialGradient(
        bumpX + 5,
        mid + 8,
        COIN * 0.55,
        bumpX + 5,
        mid + 8,
        COIN * 1.45,
      );
      shade.addColorStop(0, dark ? "rgba(0,0,0,0.6)" : "rgba(52,42,96,0.34)");
      shade.addColorStop(1, dark ? "rgba(0,0,0,0)" : "rgba(52,42,96,0)");
      c.fillStyle = shade;
      c.fillRect(bumpX - 60, 0, 120, ROW);
      const dome = c.createRadialGradient(bumpX - 9, mid - 12, 2, bumpX, mid, COIN * 1.02);
      dome.addColorStop(0, dark ? "#565656" : "#FFFFFF");
      dome.addColorStop(0.6, dark ? "#2E2E2E" : "#EFEDF5");
      dome.addColorStop(1, base);
      c.fillStyle = dome;
      c.beginPath();
      c.arc(bumpX, mid, COIN * 1.02, 0, TAU);
      c.fill();
      // The ridge of the coin shows through, so you can tell what it is.
      c.strokeStyle = dark ? "rgba(255,255,255,0.1)" : "rgba(80,68,130,0.13)";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(bumpX, mid, COIN * 0.74, 0, TAU);
      c.stroke();
      c.restore();
    }
    // The channel's inner shadow.
    const lip = c.createLinearGradient(0, 8, 0, 25);
    lip.addColorStop(0, dark ? "rgba(0,0,0,0.5)" : "rgba(50,42,96,0.24)");
    lip.addColorStop(1, dark ? "rgba(0,0,0,0)" : "rgba(50,42,96,0)");
    c.fillStyle = lip;
    c.fillRect(0, 0, w, 26);
    c.restore();

    // ---- The words.
    const from = START + BILL_W / 2;
    const to = slotX - 46;
    const write = (
      words: string,
      bold: string,
      ink: string,
      alpha: number,
      live = false,
      lifted = 0,
    ) => {
      if (alpha <= 0.01) return;
      const lead = words + (bold ? " " : "");
      // As large as the space between the bill and the slot allows.
      let size = 19;
      let light = "";
      let heavy = "";
      let width = 0;
      do {
        size -= 0.5;
        light = `600 ${size}px ${font}`;
        heavy = `800 ${size}px ${font}`;
        c.font = light;
        width = c.measureText(lead).width;
        c.font = heavy;
        width += c.measureText(bold).width;
      } while (width > to - from - 12 && size > 8);
      let left = (from + to - width) / 2;
      c.textAlign = "left";
      c.textBaseline = "middle";
      for (const [string, face] of [
        [lead, light],
        [bold, heavy],
      ]) {
        c.font = face;
        [...string].forEach((letter, i, all) => {
          const lx = left + c.measureText(all.slice(0, i).join("")).width;
          const lw = c.measureText(letter).width;
          const d = lx + lw / 2 - coinX;
          // A glint runs along the words, showing which way to slide.
          const sweep =
            quiet || !live ? 0 : Math.exp(-((((time * 210) % (w * 1.7)) - lx) ** 2) / 1500);
          const nudge = live ? Math.exp(-(((d - COIN) / 15) ** 2)) * clamp(x * 14) : 0;
          const passed = live && x > 0.004 ? smooth(part(d, COIN * 0.55, COIN + 5)) : 1;
          // And the letters ride over the bump.
          const ride =
            lifted * Math.sqrt(Math.max(1 - ((lx + lw / 2 - bumpX) / (COIN * 1.15)) ** 2, 0));
          if (passed <= 0.01) return;
          c.save();
          c.globalAlpha = alpha * passed * (live ? 0.62 + sweep * 0.38 : 1);
          c.fillStyle = ink;
          c.translate(lx + lw / 2 + nudge * 5, ROW / 2 + 1 - nudge * 9 - ride * 5);
          c.rotate(nudge * 0.35);
          c.scale(1 + ride * 0.17, 1 + ride * 0.17);
          c.fillText(letter, -lw / 2, 0);
          c.restore();
        });
        left += c.measureText(string).width;
      }
    };
    const ink = dark ? "#EEEEEE" : "#1B1B1F";
    const wrong = time - sorry;
    const oops = smooth(part(wrong, 1.25, 1.5)) * (1 - smooth(part(wrong, 3.4, 3.65)));
    if (phase === "checking")
      write("Paying", amount, ink, smooth(part(s, 0.4, 0.7)) * 0.75, false, bump);
    else if (phase === "paid") {
      const stay = 1 - smooth(away);
      write("Paid", amount, "#FFFFFF", smooth(part(paid, 0.22, 0.5)) * stay);
      if (paid > 0.24) {
        const grow = quiet ? 1 : over(part(paid, 0.24, 0.56));
        c.save();
        c.globalAlpha = stay;
        c.translate(START - 14, ROW / 2);
        c.scale(grow, grow);
        c.fillStyle = "#FFFFFF";
        c.beginPath();
        c.arc(0, 0, 19, 0, TAU);
        c.fill();
        if (paid > 0.4) {
          c.strokeStyle = GREEN;
          c.lineWidth = 4.8;
          c.lineCap = c.lineJoin = "round";
          c.setLineDash([30 * smooth(part(paid, 0.4, 0.66)), 60]);
          c.beginPath();
          c.moveTo(-7.8, 0.5);
          c.lineTo(-2.4, 5.9);
          c.lineTo(8.2, -5.4);
          c.stroke();
        }
        c.restore();
      }
    } else if (phase !== "failed") {
      write(options.label ?? "Slide to pay", amount, ink, 1 - oops, true);
      write("Didn’t go through", "", dark ? "#FF8A84" : "#C4262E", oops);
    }

    // ---- The slot: a steel plate with a dark mouth.
    const plate = { x: slotX - 45, y: MOUTH - 13, w: 90, h: 26 };
    const steel = c.createLinearGradient(0, plate.y, 0, plate.y + plate.h);
    steel.addColorStop(0, dark ? "#959595" : "#FFFFFF");
    steel.addColorStop(0.5, dark ? "#646464" : "#CFD2DC");
    steel.addColorStop(1, dark ? "#4A4A4A" : "#A9ADBA");
    c.save();
    castShadow(c, dark ? "rgba(0,0,0,0.5)" : "rgba(20,16,50,0.35)", 14, 6);
    c.fillStyle = steel;
    c.beginPath();
    c.roundRect(plate.x, plate.y, plate.w, plate.h, 13);
    c.fill();
    c.restore();
    const glow = Math.max(close, clink >= 0 ? Math.exp(-clink * 4) : 0);
    c.save();
    castShadow(c, `rgba(255,186,40,${glow})`, 36);
    c.fillStyle = "#121212";
    c.beginPath();
    c.roundRect(slotX - 36, MOUTH - 5, 72, 10, 5);
    c.fill();
    if (glow > 0.02) c.fill();
    c.restore();
    c.strokeStyle = `rgba(255,196,60,${glow * 0.9})`;
    c.lineWidth = 1.6;
    c.beginPath();
    c.roundRect(slotX - 36.6, MOUTH - 5.6, 73.2, 11.2, 5.6);
    c.stroke();

    // ---- Whatever is halfway in or out of the slot goes behind its front lip.
    const spin = (x * run) / COIN;
    const upright = Math.round(spin / TAU) * TAU;
    const inSlot = (draw: () => void) => {
      c.save();
      c.beginPath();
      c.rect(slotX - 120, -220, 240, 220 + MOUTH + 1);
      c.clip();
      draw();
      c.restore();
    };
    const top = MOUTH - COIN - 9;
    const below = MOUTH + COIN + 4;
    let front: null | (() => void) = null;
    if (falling >= 0 && falling < GONE) {
      // A small hop, and straight down.
      const t = part(falling, 0, HOP);
      const y =
        falling < HOP
          ? mix(ROW / 2, top, 1 - (1 - t) ** 2)
          : mix(top, below, part(falling, HOP, GONE) ** 2);
      const roll = mix(spin, upright, smooth(t));
      const draw = () => drawCoin(c, { x: slotX, y }, COIN, roll, symbol, falling < HOP ? 1 : 0);
      if (falling < HOP * 0.8) front = draw;
      else inSlot(draw);
    } else if (phase === "failed" && s > 0.3) {
      // Coin return: up it comes, and back onto the track.
      const y =
        s < 0.54
          ? mix(below, top, 1 - (1 - part(s, 0.3, 0.54)) ** 2)
          : mix(top, ROW / 2, part(s, 0.54, 0.78) ** 2);
      const draw = () => drawCoin(c, { x: slotX, y }, COIN, spin, symbol, s > 0.56 ? 1 : 0);
      if (s > 0.56) front = draw;
      else inSlot(draw);
    }
    if (paid > 0.42)
      drawReceipt(c, slotX, quiet ? 1 : inPulls(part(paid, 0.42, 1.25)), away, amount, font);
    // The near edge of the mouth covers whatever has sunk below it.
    if ((falling >= HOP * 0.8 && falling < GONE + 0.02) || phase === "failed") {
      c.fillStyle = "#121212";
      c.fillRect(slotX - 31, MOUTH + 1, 62, 4);
    }

    // ---- The bill, and the coin that belongs to it.
    const lift = tug + near * (punched ? 0 : 0.5);
    drawBill(c, w, sunk, punched, lift, amount, options.heading ?? "To pay", font);
    if (onTrack()) {
      // Still in the paper, it wriggles now and then, trying to get out.
      const go = part((time % 3.2) / 3.2, 0, 0.24);
      const wriggle =
        !punched && !quiet && printed === 1 ? Math.sin(go * TAU * 2.5) * Math.sin(go * Math.PI) : 0;
      const burst = punched && !quiet ? Math.sin(part(time - pop, 0, 0.3) * Math.PI) * 0.13 : 0;
      const y = ROW / 2 + (punched ? 0 : -1.3 + sunk * (BILL_H + 6) - lift * 3);
      const size = 1 + burst + (punched ? 0 : near * 0.035);
      const raised = punched ? 1 : near * 0.55 + Math.abs(wriggle) * 0.3;
      front = () => {
        c.save();
        if (!punched) clipToTrack(c, w);
        if (punched || sunk < 1)
          drawCoin(c, { x: coinX, y }, COIN * size, spin + wriggle * 0.13, symbol, raised);
        c.restore();
      };
    }
    front?.();
    // Crumbs of paper from the perforation.
    if (time - pop < 0.75 && !quiet) {
      const t = time - pop;
      c.fillStyle = "#FFFFFF";
      c.strokeStyle = "rgba(40,36,80,0.3)";
      c.lineWidth = 0.7;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + 0.3;
        const far = HOLE + t * (70 + ((i * 37) % 50)) * (1 - t * 0.45);
        c.save();
        c.globalAlpha = 1 - smooth(part(t, 0.4, 0.75));
        c.translate(START + Math.cos(a) * far, ROW / 2 + Math.sin(a) * far + t * t * 120);
        c.rotate(a + t * 9);
        c.beginPath();
        c.rect(-2, -1.4, 4, 2.8);
        c.fill();
        c.stroke();
        c.restore();
      }
    }
    if (clink >= 0 && clink < 0.5 && !quiet) {
      const size = Math.sin(part(clink, 0, 0.5) * Math.PI);
      drawSparkle(c, { x: slotX - 25, y: MOUTH - 15 }, size * 11, clink * 3);
      drawSparkle(c, { x: slotX + 27, y: MOUTH - 22 }, size * 15, -clink * 3);
      drawSparkle(c, { x: slotX + 6, y: MOUTH - 35 }, size * 8, clink * 2);
    }

    // The real control sits on top of the drawn coin.
    grip.style.transform = `translateX(${x * run * k}px)`;
    grip.setAttribute("aria-valuenow", String(Math.round(x * 100)));

    const busy =
      (phase !== "free" && !(phase === "paid" && s > 1.4 && !reset)) ||
      x > 0 ||
      v !== 0 ||
      wrong < 3.8 ||
      time - arrive < 1.4 ||
      Math.abs(near - nearTo) > 0.01 ||
      Math.abs(tugV) > 0.05;
    // At rest it glints and wriggles, but only while somebody can see it.
    if (busy || (seen && !quiet && phase === "free")) wake();
  }
  function wake() {
    if (!gone) frame ||= requestAnimationFrame(paint);
  }

  /** Where the pointer is, in the units of the drawing. */
  function locate(e: PointerEvent) {
    const { left, bottom, width } = box.getBoundingClientRect();
    const w = (box.offsetWidth / (parseFloat(getComputedStyle(box).fontSize) || TEXT)) * TEXT;
    const scale = width / w;
    const at = { x: (e.clientX - left) / scale, y: (e.clientY - bottom) / scale + ROW };
    const run = w - SLOT - START;
    return { at, run, onCoin: Math.hypot(at.x - START - x * run, at.y - ROW / 2) < COIN + 4 };
  }
  const open = () => !options.disabled && (phase === "free" || phase === "stepped");

  // ---- Hands.
  function down(e: PointerEvent) {
    const { at, run, onCoin } = locate(e);
    if (!open() || !onCoin || e.button !== 0 || printed < 1) return;
    if (e.isTrusted) grip.setPointerCapture(e.pointerId);
    grab = at.x - x * run;
    goal = x;
    moved = 0;
    enter("held");
    grip.style.cursor = "grabbing";
    wake();
  }
  function move(e: PointerEvent) {
    const { at, run, onCoin } = locate(e);
    nearTo = onCoin && e.pointerType !== "touch" && !options.disabled ? 1 : 0;
    if (phase === "held" && !rolling) {
      goal = clamp((at.x - grab) / run);
      moved = Math.max(moved, Math.abs(goal - x));
    }
    if (nearTo || near > 0.01) wake();
  }
  function up() {
    if (phase !== "held" || rolling) return;
    enter("free");
    // Only tapped: a little hop forward shows what to do.
    v = moved < 0.02 && x < 0.02 ? 1.15 : clamp(v, -2, 1.2);
    lock(false);
    wake();
  }
  function leave() {
    nearTo = 0;
    wake();
  }

  // ---- Keys: arrows nudge the coin, and holding Enter or Space rolls it.
  function press(e: KeyboardEvent) {
    if (!open() && phase !== "held") return;
    if (options.disabled || e.altKey || e.ctrlKey || e.metaKey) return;
    const steps: Record<string, number> = {
      ArrowRight: 0.1,
      ArrowUp: 0.1,
      ArrowLeft: -0.1,
      ArrowDown: -0.1,
    };
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (e.repeat || rolling) return;
      rolling = true;
      goal = x;
      enter("held");
    } else if (e.key in steps || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      if (e.key === "End") goal = 1;
      else if (e.key === "Home") goal = 0;
      else goal = clamp((phase === "stepped" ? goal : x) + steps[e.key]);
      enter("stepped");
    } else if (e.key === "Escape") stop();
    wake();
  }
  function release(e: KeyboardEvent) {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (rolling && phase === "held") enter("free");
    rolling = false;
    wake();
  }
  function stop() {
    rolling = false;
    if (phase === "held" || phase === "stepped") {
      enter("free");
      v = 0;
      lock(false);
    }
    redraw();
  }

  const eyes = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) wake();
  });
  /** Anything that changes how it looks, even when it's holding still. */
  function redraw() {
    drawn = false;
    wake();
  }
  const sizes = new ResizeObserver(redraw);
  const looks = new MutationObserver(redraw);
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  eyes.observe(box);
  sizes.observe(box);
  looks.observe(document.documentElement, { attributes: true });
  looks.observe(box, { attributes: true });
  scheme.addEventListener("change", redraw);
  document.fonts.addEventListener("loadingdone", redraw);
  box.addEventListener("pointerdown", down);
  box.addEventListener("pointermove", move);
  box.addEventListener("pointerup", up);
  box.addEventListener("pointercancel", up);
  box.addEventListener("pointerleave", leave);
  grip.addEventListener("keydown", press);
  grip.addEventListener("keyup", release);
  grip.addEventListener("focus", redraw);
  grip.addEventListener("blur", stop);
  lock(false);

  return () => {
    gone = true;
    cancelAnimationFrame(frame);
    eyes.disconnect();
    sizes.disconnect();
    looks.disconnect();
    scheme.removeEventListener("change", redraw);
    document.fonts.removeEventListener("loadingdone", redraw);
    box.removeEventListener("pointerdown", down);
    box.removeEventListener("pointermove", move);
    box.removeEventListener("pointerup", up);
    box.removeEventListener("pointercancel", up);
    box.removeEventListener("pointerleave", leave);
    grip.removeEventListener("keydown", press);
    grip.removeEventListener("keyup", release);
    grip.removeEventListener("focus", redraw);
    grip.removeEventListener("blur", stop);
  };
}

/* React */

export function SlideToPay({
  amount,
  onPay,
  label = "Slide to pay",
  heading = "To pay",
  symbol = "₹",
  resetAfter,
  disabled = false,
  paused,
  className,
  style,
}: SlideToPayOptions & {
  amount: string;
  className?: string;
  /** `fontSize` makes all of it bigger or smaller. */
  style?: CSSProperties;
}) {
  const box = useRef<HTMLDivElement>(null);
  // The track reads this as it goes, so new settings don't interrupt a payment.
  const live = useRef<SlideToPayOptions>({});
  useEffect(() => {
    const now = { amount, onPay, label, heading, symbol, resetAfter, disabled, paused };
    Object.assign(live.current, now);
  });
  useEffect(() => mountSlideToPay(box.current!, live.current), []);
  return (
    <div
      ref={box}
      data-slot="slide-to-pay"
      // A change here redraws the bill, even when it's holding still.
      data-bill={[label, heading, symbol, amount].join(" ")}
      className={className}
      style={{
        position: "relative",
        width: "24.4444em",
        maxWidth: "100%",
        height: "8.7778em",
        fontSize: 18,
        lineHeight: 1,
        letterSpacing: 0,
        opacity: disabled ? 0.5 : 1,
        userSelect: "none",
        WebkitUserSelect: "none",
        ...style,
      }}
    >
      <canvas
        aria-hidden="true"
        style={{ position: "absolute", maxWidth: "none", pointerEvents: "none" }}
      />
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={`${label} ${amount}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-valuetext={HINT}
        aria-disabled={disabled}
        style={{
          position: "absolute",
          left: "1.3889em",
          bottom: "0.5em",
          width: "3.6667em",
          height: "3.6667em",
          borderRadius: "50%",
          outline: "none",
          touchAction: "pan-y",
          WebkitTapHighlightColor: "transparent",
        }}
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
