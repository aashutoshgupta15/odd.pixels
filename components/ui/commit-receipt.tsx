"use client";

// Commit receipt from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

export type Commit = {
  message: string;
  additions: number;
  deletions: number;
  sha?: string;
  /** ISO date with its own offset, such as 2026-12-22T23:40:00+05:30. Late ones are counted. */
  date?: string;
};

interface CommitReceiptOptions {
  /** They are printed in this order. */
  commits?: Commit[];
  /** The name at the top, for example the repository. */
  shop?: string;
  cashier?: string;
  /** The date on the receipt. */
  date?: Date;
  /** How many commits get a line of their own. */
  most?: number;
  /** The last lines of the receipt. */
  notes?: string[];
  /** The word of the stamp. Leave it empty for no stamp. */
  stamp?: string;
  onTear?: () => void;
  /** Takes the picture instead of the browser's own download, for example to share it. */
  onSave?: (picture: Blob, name: string) => void;
  /** The language of the dates and numbers. */
  locale?: string;
  paused?: boolean;
}

const FONT = "'Departure Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace";
const INK = "#2A2933";
const PAPER = "#FCFAF4";
const TAU = Math.PI * 2;
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return x - Math.floor(x);
};
type Pen = CanvasRenderingContext2D;
const sheet = (w: number, h: number) => {
  const node = document.createElement("canvas");
  node.width = Math.round(w);
  node.height = Math.round(h);
  return [node, node.getContext("2d")!] as const;
};
const ramp = (c: Pen, x0: number, y0: number, x1: number, y1: number, ...colors: string[]) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
};
const block = (
  c: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[],
  color: string | CanvasGradient,
) => {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};

// ---- the receipt
const WIDE = 280;
const EDGE = 22;
const TEETH = 9;
/** "feat(cart): add a gift note" is printed as "Add a gift note". */
const nameOf = (message: string) => {
  const plain = message
    .split("\n")[0]
    .trim()
    .replace(/^\w+(\([^)]*\))?!?:\s*/, "");
  return plain.charAt(0).toUpperCase() + plain.slice(1);
};
const isLate = (date: string) => {
  const hour = Number(date.slice(11, 13));
  return date.length > 12 && (hour >= 22 || hour < 5);
};
type Bill = {
  node: HTMLCanvasElement;
  long: number;
  rows: { to: number; slow: boolean }[];
  /** How many pixels of the canvas one unit takes. */
  k: number;
};
const typeset = (options: CommitReceiptOptions, now: Date, k: number): Bill => {
  const { commits = [], shop = "your/repo", cashier, most = 6, locale = "en" } = options;
  const { date = now, notes = ["No refunds. Only reverts."] } = options;
  const rows: Bill["rows"] = [];
  const count = (n: number) => n.toLocaleString(locale);
  const sum = (list: Commit[], what: "additions" | "deletions") =>
    list.reduce((n, commit) => n + commit[what], 0);
  const changes = (list: Commit[]) =>
    `+${count(sum(list, "additions"))} −${count(sum(list, "deletions"))}`;
  const late = new Set(
    commits.flatMap((commit) =>
      commit.date && isLate(commit.date) ? [commit.date.slice(0, 10)] : [],
    ),
  ).size;
  /** First it is measured, then it is drawn. */
  const write = (c: Pen, draw: boolean) => {
    let y = TEETH + 14;
    const measure = (text: string, size: number) => {
      c.font = `${size}px ${FONT}`;
      return c.measureText(text).width;
    };
    /** The largest size at which it fits. */
    const fit = (text: string, size: number, room: number, least: number) => {
      let now = size;
      while (now > least && measure(text, now) > room) now--;
      return now;
    };
    const step = (h: number, slow = false) => {
      y += h;
      if (!draw) rows.push({ to: y, slow });
    };
    const put = (text: string, x: number, size: number, align: CanvasTextAlign = "left") => {
      if (!draw) return;
      c.font = `${size}px ${FONT}`;
      c.textAlign = align;
      c.fillText(text, x, y);
    };
    const pair = (a: string, b: string, size = 14) => {
      step(21);
      const room = WIDE - EDGE * 2 - measure(b, size) - 12;
      let name = a;
      while (name.length > 2 && measure(name, size) > room)
        name = `${name.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
      put(name, EDGE, size);
      put(b, WIDE - EDGE, size, "right");
    };
    const rule = (double = false) => {
      step(16);
      if (!draw) return;
      const long = double ? 8 : 5;
      for (let x = EDGE; x < WIDE - EDGE - 2; x += long + 3)
        for (const dy of double ? [-2, 2] : [0]) c.fillRect(x, y - 5 + dy, long, 1.6);
    };
    // a small branch as the sign of the shop
    step(30);
    if (draw) {
      const [x, top] = [WIDE / 2, y - 27];
      c.strokeStyle = c.fillStyle = INK;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x - 8, top + 6);
      c.lineTo(x - 8, top + 26);
      c.moveTo(x + 9, top + 9);
      c.bezierCurveTo(x + 9, top + 18, x - 8, top + 13, x - 8, top + 22);
      c.stroke();
      for (const [dx, dy] of [
        [-8, 3],
        [9, 5],
        [-8, 28],
      ]) {
        c.beginPath();
        c.arc(x + dx, top + dy, 5.2, 0, TAU);
        c.fill();
      }
    }
    step(29);
    put(shop, WIDE / 2, fit(shop, 23, WIDE - EDGE * 2, 10), "center");
    step(20);
    put("Thank you for shipping", WIDE / 2, 14, "center");
    step(8);
    pair(
      date.toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" }),
      date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
    );
    if (cashier) pair("Served by", cashier);
    rule();
    const own = commits.slice(0, commits.length > most ? most - 1 : most);
    for (const commit of own) pair(nameOf(commit.message), changes([commit]), 13);
    const others = commits.slice(own.length);
    if (others.length) pair(`${count(others.length)} more`, changes(others), 13);
    rule();
    pair("Commits", count(commits.length));
    pair("Lines added", count(sum(commits, "additions")));
    pair("Lines deleted", count(sum(commits, "deletions")));
    pair("Coffee", "on the house");
    rule(true);
    step(19, true);
    put("Total damage", EDGE, 17);
    step(38, true);
    const total = count(sum(commits, "additions") + sum(commits, "deletions"));
    put(total, EDGE - 2, fit(total, 44, WIDE - EDGE * 2 - 58, 20));
    put("lines", WIDE - EDGE, 17, "right");
    rule(true);
    pair("Paid with", late ? `${count(late)} late night${late > 1 ? "s" : ""}` : "good sleep");
    step(48);
    if (draw) {
      // every commit is a few bars, wide where it was big
      let bars = commits.flatMap(({ additions, deletions }, i) => [
        1 + Math.log2(1 + additions) * 0.55,
        1.5 + rnd(i) * 2,
        1 + Math.log2(1 + deletions) * 0.4,
        1.4 + rnd(i * 3) * 2.4,
      ]);
      if (!bars.length) bars = [2, 1.5];
      while (bars.length < 64) bars.push(...bars.map((bar, i) => 1 + ((bar * 7 + i * 3) % 3.4)));
      const all = bars.reduce((a, b) => a + b, 0);
      let x = EDGE;
      bars.forEach((bar, i) => {
        const wide = (bar / all) * (WIDE - EDGE * 2);
        if (i % 2 === 0) c.fillRect(x, y - 38, wide, 40);
        x += wide;
      });
    }
    const sha = commits.find((commit) => commit.sha)?.sha;
    if (sha) {
      step(19);
      put(sha.slice(0, 7), WIDE / 2, 14, "center");
    }
    step(6);
    for (const note of notes) {
      step(20);
      put(note, WIDE / 2, fit(note, 14, WIDE - EDGE * 2, 9), "center");
    }
    step(24);
    return y + TEETH;
  };
  const long = write(sheet(8, 8)[1], false);
  const [ink, p] = sheet(WIDE * k, long * k);
  p.scale(k, k);
  p.fillStyle = INK;
  write(p, true);
  // the head of the printer has a few weak spots
  p.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 7; i++) {
    p.fillStyle = `rgba(0,0,0,${0.1 + rnd(i * 3) * 0.26})`;
    p.fillRect(rnd(i * 7) * WIDE, 0, 0.8 + rnd(i) * 1.8, long);
  }
  for (let y = 0; y < long; y += 2.6) {
    p.fillStyle = `rgba(0,0,0,${rnd(y) * 0.13})`;
    p.fillRect(0, y, WIDE, 1.1);
  }
  const [node, c] = sheet(WIDE * k, long * k);
  c.scale(k, k);
  c.beginPath();
  c.moveTo(0, TEETH);
  for (let i = 0; i <= 40; i++) c.lineTo((i / 40) * WIDE, i % 2 ? 1 : TEETH - rnd(i) * 1.6);
  for (let i = 40; i >= 0; i--)
    c.lineTo((i / 40) * WIDE, long - (i % 2 ? 1 : TEETH - rnd(i * 5) * 1.6));
  c.closePath();
  c.fillStyle = PAPER;
  c.fill();
  c.save();
  c.clip();
  for (let i = 0; i < 1500; i++) {
    c.fillStyle = `rgba(${rnd(i) > 0.5 ? "120,100,70" : "255,255,255"},${rnd(i * 5) * 0.07})`;
    c.fillRect(rnd(i * 3) * WIDE, rnd(i * 7) * long, 1 + rnd(i * 2) * 5, 0.8);
  }
  c.drawImage(ink, 0, 0, WIDE, long);
  c.restore();
  return { node, long, rows, k };
};

/** Red ink that did not reach every place. */
const inkStamp = (word: string, k: number) => {
  const [w, h] = [Math.max(150, word.length * 23 + 44), 62];
  const [node, c] = sheet(w * k, h * k);
  c.scale(k, k);
  c.strokeStyle = c.fillStyle = "#D3202F";
  c.lineWidth = 4;
  c.beginPath();
  c.roundRect(4, 4, w - 8, h - 8, 9);
  c.stroke();
  c.lineWidth = 1.6;
  c.beginPath();
  c.roundRect(10, 10, w - 20, h - 20, 5);
  c.stroke();
  c.font = `36px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(word, w / 2, h / 2 + 1);
  c.lineWidth = 1.2;
  c.strokeText(word, w / 2, h / 2 + 1);
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 420; i++) {
    c.fillStyle = `rgba(0,0,0,${0.25 + rnd(i) * 0.7})`;
    c.beginPath();
    c.arc(rnd(i * 3) * w, rnd(i * 7) * h, rnd(i * 5) ** 3 * 2.6 + 0.3, 0, TAU);
    c.fill();
  }
  return { node, w, h };
};

// ---- the sounds, off until someone wants them
const studio = () => {
  const ac = new AudioContext();
  const out = ac.createGain();
  out.gain.value = 0.8;
  out.connect(ac.createDynamicsCompressor()).connect(ac.destination);
  const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const fade = (loud: number, long: number) => {
    const g = ac.createGain();
    g.gain.setValueAtTime(loud, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0004, ac.currentTime + long);
    g.connect(out);
    return g;
  };
  const hiss = (type: BiquadFilterType, hz: number, long: number, loud: number) => {
    const src = ac.createBufferSource();
    src.buffer = noise;
    const filter = ac.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = 1.2;
    src.connect(filter).connect(fade(loud, long));
    src.start(ac.currentTime, Math.random() * 0.5);
    src.stop(ac.currentTime + long);
  };
  const hum = (type: OscillatorType, from: number, to: number, long: number, loud: number) => {
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(to, ac.currentTime + long);
    osc.connect(fade(loud, long));
    osc.start();
    osc.stop(ac.currentTime + long);
  };
  return {
    wake: () => void ac.resume().catch(() => {}),
    close: () => void ac.close().catch(() => {}),
    line: (i: number) => {
      hum("square", 780 + (i % 3) * 90, 640, 0.05, 0.035);
      hiss("bandpass", 3200, 0.05, 0.16);
    },
    rip: () => hiss("bandpass", 1500 + Math.random() * 2600, 0.05, 0.4),
    stamp: () => {
      hum("sine", 130, 42, 0.2, 0.8);
      hiss("lowpass", 900, 0.1, 0.5);
    },
  };
};

const ICONS = {
  loud: "M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.300a8 8 0 0 1 0 11.400",
  quiet: "m16 9.500 5 5M21 9.500l-5 5",
};

/** All that moves. Lengths on the paper are in units of the receipt, which is 280 wide. */
const start = () => ({
  /** How much paper is out, and which line is next. */
  out: 0,
  row: 0,
  wait: 0.45,
  angle: 0,
  spin: 0,
  bend: 0,
  bendV: 0,
  /** How far it is torn, from the left (1) or from the right (-1). */
  rip: 0,
  side: 1,
  free: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  /** The place on the paper that is held. */
  ax: 0,
  al: 0,
  wave: 0,
  time: 0,
  since: 0,
  stamp: -1,
  sealed: false,
  shake: 0,
  sink: 0,
  thud: 0,
  /** Seconds since the button tore it, or -1. */
  auto: -1,
  bits: [] as { x: number; y: number; vx: number; vy: number; a: number; age: number }[],
});
type Hand = { x: number; y: number; gx: number; gl: number; dist: number; angle: number };

/** Prints a receipt in `box`. Returns a function that removes everything again. */
export function mountCommitReceipt(box: HTMLElement, options: CommitReceiptOptions = {}) {
  const find = <T extends Element>(selector: string) => box.querySelector<T>(selector)!;
  const node = find<HTMLCanvasElement>("canvas");
  const heading = find<HTMLElement>("[data-heading]");
  const status = find<HTMLElement>("[data-status]");
  const loud = find<HTMLButtonElement>("[data-sound]");
  const tear = find<HTMLButtonElement>("[data-tear]");
  const again = find<HTMLButtonElement>("[data-again]");
  const save = find<HTMLButtonElement>("[data-save]");
  const c = node.getContext("2d")!;
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;

  let now = new Date();
  let [w, h, dpr, frame, last, z] = [0, 0, 1, 0, 0, 1];
  let bill: Bill | undefined;
  let seal: ReturnType<typeof inkStamp> | undefined;
  let deck: { back: HTMLCanvasElement; front: HTMLCanvasElement } | undefined;
  let sound: ReturnType<typeof studio> | undefined;
  let quiet = true;
  let [seen, met] = [false, false];
  /** It was paused before it began, so it shows the receipt until it may start. */
  let held = false;
  let hand: Hand | null = null;
  let s = start();
  let phase: "print" | "ready" | "torn" | "done" = "print";

  const heard = () => (quiet ? undefined : sound);
  const word = () => options.stamp ?? "SHIPPED";
  const tell = () => {
    const { commits = [], shop = "your/repo", locale = "en" } = options;
    const total = commits
      .reduce((n, { additions, deletions }) => n + additions + deletions, 0)
      .toLocaleString(locale);
    const words = `Receipt for ${shop}: ${commits.length.toLocaleString(locale)} commits, total damage ${total} lines`;
    if (heading.textContent !== words) heading.textContent = words;
    const say =
      phase === "print"
        ? "Adding it all up"
        : phase === "ready"
          ? "Pull the paper to tear it off"
          : `${total} lines, all yours`;
    if (status.textContent !== say) status.textContent = say;
    box.dataset.phase = phase;
    const torn = phase === "torn" || phase === "done";
    const focused = document.activeElement;
    const wasThere = torn ? focused === tear : focused === again;
    tear.hidden = torn;
    again.hidden = save.hidden = !torn;
    tear.disabled = phase === "print";
    tear.style.color = tear.disabled ? "#8B96A3" : "";
    tear.style.cursor = tear.disabled ? "default" : "pointer";
    // the button that had the focus is gone, so the next one gets it
    if (wasThere) (torn ? save : loud).focus({ preventScroll: true });
  };
  const enter = (next: typeof phase) => {
    phase = next;
    tell();
  };
  const mark = () => {
    loud.setAttribute("aria-pressed", String(!quiet));
    loud.querySelector("path:last-child")!.setAttribute("d", quiet ? ICONS.quiet : ICONS.loud);
  };

  // ---- places
  const mouth = () => ({ x: w / 2, y: h - 112 });
  const rest = () => ({ x: w / 2, y: Math.max(h / 2 - 4, 0) });
  const place = () => ({ x: WIDE * 0.57, y: bill!.long * 0.925 });
  /** The middle of the lower edge, worked out from the point that is held. */
  const foot = () => {
    const [cos, sin] = [Math.cos(s.angle), Math.sin(s.angle)];
    return { x: s.x - (cos * s.ax + sin * s.al) * z, y: s.y - (sin * s.ax - cos * s.al) * z };
  };
  const press = (on: Bill) => {
    if (!seal || !word()) return;
    const p = on.node.getContext("2d")!;
    const { x, y } = place();
    p.save();
    p.setTransform(on.k, 0, 0, on.k, 0, 0);
    p.translate(x, y);
    p.rotate(-0.2);
    p.globalAlpha = 0.86;
    p.globalCompositeOperation = "multiply";
    p.drawImage(seal.node, -seal.w / 2, -seal.h / 2, seal.w, seal.h);
    p.restore();
  };

  const reset = () => {
    s = start();
    hand = null;
    held = !!options.paused;
    // after a tear there is a stamp on it
    if (bill) bill = typeset(options, now, bill.k);
    if (bill && (held || less.matches)) {
      s.out = bill.long;
      s.row = bill.rows.length;
      enter("ready");
    } else enter("print");
  };

  // ---- what does not move: the wall, the shelf and the printer
  const build = () => {
    const [back, b] = sheet(w * dpr, h * dpr);
    b.scale(dpr, dpr);
    b.fillStyle = ramp(b, 0, 0, w * 0.4, h, "#2FA45C", "#1E8346", "#146034");
    b.fillRect(0, 0, w, h);
    const lamp = b.createRadialGradient(w * 0.34, h * 0.2, 0, w * 0.34, h * 0.2, h * 0.85);
    lamp.addColorStop(0, "rgba(200,255,190,.3)");
    lamp.addColorStop(1, "rgba(200,255,190,0)");
    b.fillStyle = lamp;
    b.fillRect(0, 0, w, h);
    // small squares on the wall, very soft
    for (let y = 0; y < h; y += 26)
      for (let x = (y / 26) % 2 ? 13 : 0; x < w; x += 26)
        block(b, x + 7, y + 7, 12, 12, 3, `rgba(255,255,255,${rnd(x * 3 + y) * 0.055})`);
    const top = h - 34;
    b.fillStyle = ramp(b, 0, top, 0, h, "#0E4425", "#082B17");
    b.fillRect(0, top, w, 40);
    b.fillStyle = "rgba(190,255,200,.35)";
    b.fillRect(0, top, w, 1.4);

    const [front, f] = sheet(w * dpr, h * dpr);
    f.scale(dpr, dpr);
    const { x, y } = mouth();
    const half = Math.min(w / 2 - 10, 190);
    for (let i = 9; i > 0; i--)
      block(
        f,
        x - half + 4 - i,
        h - 30 - i * 0.4,
        half * 2 - 8 + i * 2,
        13 + i * 0.6,
        9,
        "rgba(0,20,8,.075)",
      );
    const metal = ramp(f, 0, y, 0, y + 100, "#465160", "#262D37", "#12161C");
    block(f, x - half, y + 8, half * 2, 92, [12, 12, 20, 20], metal);
    block(f, x - half + 1.5, y + 9.5, half * 2 - 3, 3, 3, "rgba(255,255,255,.32)");
    const plate = ramp(f, 0, y + 34, 0, y + 86, "#161B22", "#1F2630");
    block(f, x - half + 14, y + 34, half * 2 - 28, 52, 10, plate);
    f.strokeStyle = "rgba(255,255,255,.09)";
    f.lineWidth = 1;
    f.beginPath();
    f.roundRect(x - half + 14.5, y + 34.5, half * 2 - 29, 51, 10);
    f.stroke();
    f.font = `16px ${FONT}`;
    f.fillStyle = "#DCE5EE";
    f.textBaseline = "middle";
    f.fillText("COMMIT TILL", x - half + 32, y + 61);
    for (let i = 0; i < 5; i++) block(f, x + half - 118 + i * 9, y + 50, 4, 21, 2, "#0A0D11");
    // the steel edge that cuts
    const steel = WIDE * z + 22;
    const shine = ramp(f, 0, y + 2, 0, y + 16, "#F6FAFD", "#A3AFBB", "#5E6975");
    block(f, x - steel / 2, y + 3, steel, 13, 3, shine);
    f.fillStyle = "#E4EBF1";
    f.beginPath();
    f.moveTo(x - steel / 2, y + 5);
    const teeth = Math.round(steel / 7);
    for (let i = 0; i <= teeth; i++)
      f.lineTo(x - steel / 2 + (i / teeth) * steel, y + (i % 2 ? -2 : 4.5));
    f.lineTo(x + steel / 2, y + 5);
    f.fill();
    deck = { back, front };
  };
  /** The lid behind the paper. The paper goes between it and the front. */
  const lid = () => {
    const { x, y } = mouth();
    const half = Math.min(w / 2 - 10, 190);
    const metal = ramp(c, 0, y - 11, 0, y + 20, "#5A6675", "#323B47");
    block(c, x - half + 10, y - 11, half * 2 - 20, 34, [15, 15, 4, 4], metal);
    block(c, x - half + 12, y - 9.5, half * 2 - 24, 2, 2, "rgba(255,255,255,.3)");
    block(c, x - (WIDE * z) / 2 - 9, y - 4, WIDE * z + 18, 14, 5, "#07090C");
  };

  // ---- the paper
  /** From the lower end upwards: a middle line that bends. */
  const spine = (x: number, y: number, long: number) => {
    const list: { x: number; y: number; a: number; lie: number; from: number; size: number }[] = [];
    let [px, py] = [x, y];
    for (let d = 0; d < long - 0.01; d += 5) {
      const size = Math.min(5, long - d);
      const u = d / Math.max(long, 1);
      const a = s.angle + s.bend * u + s.wave * Math.sin(u * 6.5 + s.time * 5.2) * 0.35;
      // the free end wants to roll up
      const curl = (s.free ? 0.34 : 0.82) * Math.exp((d - long) / (s.free ? 34 : 58));
      const lie =
        Math.min(1.12, curl * clamp(long / 90)) +
        (s.free ? 0.3 * Math.exp(-d / 26) : 0) +
        Math.abs(s.wave) * 0.5 * (0.5 + 0.5 * Math.sin(u * 9 + s.time * 6));
      list.push({ x: px, y: py, a, lie, from: d, size });
      const go = size * Math.cos(lie) * z;
      px += Math.sin(a) * go;
      py -= Math.cos(a) * go;
    }
    return list;
  };
  const paper = (x: number, y: number, long: number, zoom = 1) => {
    if (!bill || long < 1) return;
    const list = spine(x, y, long);
    const half = (WIDE * z) / 2;
    const { k } = bill;
    // its shadow on the wall, from a shape that is out of sight
    const far = s.free ? 14 : 9;
    c.save();
    c.shadowColor = "rgba(0,28,12,.5)";
    c.shadowBlur = (s.free ? 26 : 18) * dpr;
    c.shadowOffsetX = (4000 * zoom + far) * dpr;
    c.shadowOffsetY = far * 1.4 * dpr;
    c.beginPath();
    for (const p of list) c.lineTo(p.x - Math.cos(p.a) * half - 4000, p.y - Math.sin(p.a) * half);
    for (const p of [...list].reverse())
      c.lineTo(p.x + Math.cos(p.a) * half - 4000, p.y + Math.sin(p.a) * half);
    c.fill();
    c.restore();
    let was = list[0].lie;
    for (const p of list) {
      const go = p.size * Math.cos(p.lie) * z;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.a);
      c.drawImage(
        bill.node,
        0,
        (long - p.from - p.size) * k,
        WIDE * k,
        p.size * k,
        -half,
        -go - 0.7,
        half * 2,
        go + 0.9,
      );
      const tilt = p.lie * 0.34 + (p.lie - was) * 1.3;
      if (Math.abs(tilt) > 0.012 && p.from > TEETH && p.from < long - TEETH) {
        c.fillStyle =
          tilt > 0
            ? `rgba(66,56,84,${Math.min(tilt, 0.5)})`
            : `rgba(255,255,255,${Math.min(-tilt, 0.5)})`;
        c.fillRect(-half, -go - 0.7, half * 2, go + 0.9);
      }
      was = p.lie;
      c.restore();
    }
  };

  // ---- what happens
  const crumbs = (x: number, y: number) => {
    for (let i = 0; i < 2; i++)
      s.bits.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 170,
        vy: -60 - Math.random() * 150,
        a: Math.random() * 6,
        age: 0,
      });
  };
  const loosen = () => {
    if (!bill || s.free) return;
    const { x, y } = mouth();
    const half = (WIDE * z) / 2;
    const [cos, sin] = [Math.cos(s.angle), Math.sin(s.angle)];
    s.ax = hand ? hand.gx : 0;
    s.al = hand ? hand.gl : bill.long / 2;
    s.x = x + s.side * half * (1 - cos) + (cos * s.ax + sin * s.al) * z;
    s.y = y - sin * s.side * half + (sin * s.ax - cos * s.al) * z;
    s.free = true;
    s.vx = 0;
    s.vy = -60;
    s.wave = 0.3;
    s.since = 0;
    s.shake = 5;
    s.auto = -1;
    enter("torn");
    options.onTear?.();
  };
  const stampIt = () => {
    s.sealed = true;
    press(bill!);
    enter("done");
  };
  /** Torn, laid down and stamped at once. */
  const lieDown = () => {
    loosen();
    Object.assign(s, rest(), { angle: -0.032, wave: 0, shake: 0, vy: 0, sink: 1, stamp: 9 });
    stampIt();
  };
  const print = (dt: number) => {
    const { rows, long } = bill!;
    if (s.row < rows.length) {
      s.wait -= dt;
      if (s.wait > 0) return;
      const row = rows[s.row];
      s.out = Math.min(row.to, s.out + (row.slow ? 110 : 520) * dt);
      s.shake = Math.max(s.shake, 0.8);
      if (s.out < row.to) return;
      s.row++;
      const next = rows[s.row];
      // it stops to think before it says the sum
      s.wait = !next ? 0 : next.slow && !row.slow ? 0.85 : row.slow ? 0.3 : 0.028;
      s.bendV += (rnd(s.row * 3.1) - 0.5) * 0.9;
      heard()?.line(s.row);
    } else if (s.out < long) {
      s.out = Math.min(long, s.out + 260 * dt);
      if (s.out >= long) enter("ready");
    }
  };
  /** It still hangs in the printer. */
  const hang = (dt: number) => {
    const { x, y } = mouth();
    let want = 0;
    let lean = 0;
    if (s.auto >= 0) {
      s.auto += dt;
      s.side = 1;
      want = ease(s.auto / 0.75) * 0.95;
    } else if (hand) {
      const [dx, dy] = [hand.x - x, hand.y - y];
      want = Math.atan2(dx, -dy) - hand.angle;
      lean = clamp((Math.hypot(dx, dy) - hand.dist) / 90);
    }
    if (s.out >= bill!.long) {
      if (s.rip < 0.03 && Math.abs(want) > 0.02) s.side = want > 0 ? 1 : -1;
      const goal = clamp(Math.max((want * s.side - 0.05) / 0.62, lean * 1.05));
      if (goal > s.rip) {
        const before = s.rip;
        // paper gives way in small jerks
        s.rip = Math.min(goal, s.rip + dt * (1.4 + 3.4 * rnd(Math.floor(s.rip * 24))));
        if (Math.floor(before * 22) !== Math.floor(s.rip * 22)) {
          heard()?.rip();
          s.shake = 2.2;
          crumbs(x - s.side * (0.5 - s.rip) * WIDE * z, y - 3);
        }
      }
    }
    // it can only lean as far as it is torn
    const target =
      clamp(want, -0.03, 0.03) + s.side * Math.min(Math.max(want * s.side, 0), s.rip * 0.55);
    s.spin += ((target - s.angle) * 190 - s.spin * 17) * dt;
    s.angle += s.spin * dt;
    const curl =
      hand || s.auto >= 0
        ? clamp((want - s.angle) * 0.8, -0.5, 0.5)
        : less.matches
          ? 0
          : Math.sin(s.time * 1.1) * 0.018;
    s.bendV += ((curl - s.bend) * 95 - s.bendV * 7.5) * dt;
    s.bend += s.bendV * dt;
    if (s.rip >= 0.995) loosen();
  };
  const fly = (dt: number) => {
    s.since += dt;
    s.sink = Math.min(1, s.sink + dt * 1.5);
    if (hand) {
      const [x, y] = [s.x, s.y];
      s.since = 0;
      const k = 1 - Math.exp(-dt * 26);
      s.x = mix(s.x, hand.x, k);
      s.y = mix(s.y, hand.y, k);
      s.vx = (s.x - x) / dt;
      s.vy = (s.y - y) / dt;
      s.spin += (-s.angle * 42 - s.spin * 5 - s.vx * 0.012) * dt;
      s.wave = mix(s.wave, clamp(Math.hypot(s.vx, s.vy) / 2600, 0, 0.22), 0.1);
    } else {
      const to = rest();
      s.vx += ((to.x - s.x) * 21 - s.vx * 5.6) * dt;
      s.vy += ((to.y - s.y) * 21 - s.vy * 5.6) * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const swing = Math.sin(s.since * 7) * 0.09 * Math.exp(-s.since * 2.6);
      s.spin += ((swing - 0.032 - s.angle) * 48 - s.spin * 7) * dt;
      s.wave *= Math.exp(-dt * 2.7);
      if (s.wave < 0.002) s.wave = 0;
    }
    s.angle += s.spin * dt;
    s.bendV += ((clamp(-s.vx * 0.00016, -0.25, 0.25) - s.bend) * 70 - s.bendV * 8) * dt;
    s.bend += s.bendV * dt;
    // and then it is stamped
    if (!hand && s.stamp < 0 && s.since > 1.25) s.stamp = 0;
    if (s.stamp < 0 || s.stamp > 1.6) return;
    s.stamp += dt;
    if (s.sealed || s.stamp <= 0.2) return;
    stampIt();
    if (!word()) return;
    s.thud = 1;
    s.shake = 11;
    heard()?.stamp();
  };
  const step = (dt: number) => {
    s.time += dt;
    print(dt);
    s.shake *= Math.exp(-dt * 12);
    if (s.free) fly(dt);
    else hang(dt);
    s.thud *= Math.exp(-dt * 9);
    for (const bit of s.bits) {
      bit.age += dt;
      bit.vy += 520 * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
    }
    s.bits = s.bits.filter((bit) => bit.age < 0.9);
  };

  // ---- the picture
  /** The stamp on its way down. */
  const falling = () => {
    if (!word() || !seal || !bill || s.stamp < 0 || s.stamp > 0.2) return;
    const t = s.stamp / 0.2;
    const at = place();
    const low = foot();
    const [gx, gl] = [at.x - WIDE / 2, bill.long - at.y];
    const [cos, sin] = [Math.cos(s.angle), Math.sin(s.angle)];
    c.translate(low.x + (cos * gx + sin * gl) * z, low.y + (sin * gx - cos * gl) * z);
    c.rotate(s.angle - 0.2);
    const size = z * (1 + (1 - t * t) * 1.5);
    c.globalAlpha = 0.25 + t * 0.6;
    c.drawImage(
      seal.node,
      (-seal.w / 2) * size,
      (-seal.h / 2) * size,
      seal.w * size,
      seal.h * size,
    );
  };
  const paint = () => {
    if (!bill || !deck) return;
    const { x, y } = mouth();
    const jx = Math.sin(s.time * 90) * s.shake * 0.5;
    const jy = Math.cos(s.time * 77) * s.shake * 0.35;
    const till = (part: () => void) => {
      c.save();
      if (s.free) c.translate(0, ease(s.sink) * 74);
      else c.translate(jx, jy);
      part();
      c.restore();
    };
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.drawImage(deck.back, 0, 0, w, h);
    till(lid);
    const half = (WIDE * z) / 2;
    if (!s.free) {
      if (s.rip > 0.01) {
        // what stays behind in the printer
        c.fillStyle = "#E9E4D8";
        c.fillRect(x - half + jx, y - 1 + jy, half * 2, 12);
      }
      // it turns around the corner that still holds
      const corner = s.rip > 0 ? s.side * half : 0;
      paper(
        x + corner * (1 - Math.cos(s.angle)) + jx,
        y + 15 - Math.sin(s.angle) * corner + jy - ease(s.rip * 6) * 14,
        s.out,
      );
    }
    till(() => {
      c.drawImage(deck!.front, 0, 0, w, h);
      const on = s.row >= bill!.rows.length || Math.sin(s.time * 24) > 0;
      const light = x + Math.min(w / 2 - 10, 190) - 36;
      const g = c.createRadialGradient(light, y + 60, 0, light, y + 60, 20);
      g.addColorStop(0, `rgba(124,255,158,${on ? 0.6 : 0.08})`);
      g.addColorStop(1, "rgba(124,255,158,0)");
      c.fillStyle = g;
      c.fillRect(light - 20, y + 40, 40, 40);
      c.fillStyle = on ? "#7CFF9E" : "#1F6B3A";
      c.beginPath();
      c.arc(light, y + 60, 5, 0, TAU);
      c.fill();
    });
    if (s.free) {
      const low = foot();
      const push = 1 - s.thud * 0.025;
      c.save();
      c.translate(w / 2 + jx * 0.4, h / 2 + jy * 0.6);
      c.scale(push, push);
      c.translate(-w / 2, -h / 2);
      paper(low.x, low.y, bill.long, push);
      falling();
      c.restore();
    }
    c.fillStyle = PAPER;
    for (const bit of s.bits) {
      c.save();
      c.translate(bit.x, bit.y);
      c.rotate(bit.a + bit.age * 7);
      c.globalAlpha = 1 - bit.age / 0.9;
      c.fillRect(-2, -1.4, 4, 2.8);
      c.restore();
    }
  };

  const tick = (at: number) => {
    frame = 0;
    if (!seen || !bill) return;
    const go = met && !options.paused;
    const dt = last && go ? clamp((at - last) / 1000, 0, 0.04) : 0;
    last = at;
    if (dt) {
      step(dt / 2);
      step(dt / 2);
    }
    paint();
    const lies = s.free && s.stamp > 1.5 && !s.wave && s.shake < 0.05 && !s.bits.length;
    const hangs =
      less.matches && !s.free && s.auto < 0 && s.out >= bill.long && Math.abs(s.spin) < 0.001;
    if (!go || (!hand && (lies || hangs))) last = 0;
    else frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  // ---- a hand. Places are worked out by hand, because a parent may have been scaled
  const where = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const { left, top, width } = node.getBoundingClientRect();
    const scale = width / w || 1;
    return [(clientX - left) / scale, (clientY - top) / scale];
  };
  /** The place on the paper under a point. */
  const spot = (x: number, y: number) => {
    if (!bill || x < 0 || y < 0 || x > w || y > h) return null;
    const low = s.free ? foot() : { x: mouth().x, y: mouth().y + 6 };
    const [dx, dy] = [x - low.x, y - low.y];
    const [cos, sin] = [Math.cos(s.angle), Math.sin(s.angle)];
    const [gx, gl] = [(cos * dx + sin * dy) / z, (sin * dx - cos * dy) / z];
    return Math.abs(gx) < WIDE / 2 + 8 && gl > 0 && gl < (s.free ? bill.long : s.out)
      ? { gx, gl }
      : null;
  };
  const letGo = () => {
    if (!hand) return;
    hand = null;
    node.style.cursor = "";
    if (s.free && bill) {
      // from now on it is moved by its middle
      const low = foot();
      s.ax = 0;
      s.al = bill.long / 2;
      s.x = low.x + Math.sin(s.angle) * s.al * z;
      s.y = low.y - Math.cos(s.angle) * s.al * z;
      s.vx = clamp(s.vx, -900, 900);
      s.vy = clamp(s.vy, -900, 900);
      s.wave = Math.max(s.wave, 0.16);
      s.since = 0;
    }
    wake();
  };
  box.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button || options.paused || s.auto >= 0) return;
      if (event.isTrusted && event.target !== node) return;
      const [px, py] = where(event);
      const at = spot(px, py);
      if (!at) return;
      const { x, y } = mouth();
      const dist = Math.hypot(px - x, py - y);
      hand = { x: px, y: py, ...at, dist, angle: Math.atan2(px - x, y - py) };
      if (s.free) Object.assign(s, { ax: at.gx, al: at.gl, x: px, y: py });
      if (event.isTrusted) node.setPointerCapture(event.pointerId);
      node.style.cursor = "grabbing";
      wake();
    },
    { signal },
  );
  box.addEventListener(
    "pointermove",
    (event) => {
      const [x, y] = where(event);
      if (hand) [hand.x, hand.y] = [x, y];
      else if (event.target === node) node.style.cursor = spot(x, y) ? "grab" : "";
    },
    { signal },
  );
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    box.addEventListener(type, letGo, { signal });
  // a finger on the paper pulls it, and a finger next to it scrolls the page
  node.addEventListener(
    "touchstart",
    (event) => {
      if (options.paused || (phase !== "ready" && phase !== "torn")) return;
      const [x, y] = where(event.touches[0]);
      if (event.cancelable && spot(x, y)) event.preventDefault();
    },
    { signal, passive: false },
  );

  // ---- the buttons
  const picture = () => {
    if (!bill) return;
    const pad = 40;
    const [out, p] = sheet((WIDE + pad * 2) * 3, (bill.long + pad * 2) * 3);
    p.scale(3, 3);
    p.fillStyle = ramp(p, 0, 0, WIDE, bill.long, "#2FA45C", "#146034");
    p.fillRect(0, 0, WIDE + pad * 2, bill.long + pad * 2);
    p.shadowColor = "rgba(0,28,12,.5)";
    p.shadowBlur = 60;
    p.shadowOffsetY = 30;
    const fine = typeset(options, now, 3);
    press(fine);
    p.drawImage(fine.node, pad, pad, WIDE, bill.long);
    out.toBlob((blob) => {
      if (!blob) return;
      const name = "commit-receipt.png";
      if (options.onSave) return options.onSave(blob, name);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    });
  };
  tear.addEventListener(
    "click",
    () => {
      if (options.paused || phase !== "ready" || s.auto >= 0) return;
      if (less.matches) lieDown();
      else s.auto = 0;
      wake();
    },
    { signal },
  );
  again.addEventListener(
    "click",
    () => {
      reset();
      wake();
    },
    { signal },
  );
  save.addEventListener("click", picture, { signal });
  loud.addEventListener(
    "click",
    () => {
      quiet = !quiet;
      if (!quiet)
        try {
          sound ??= studio();
          sound.wake();
        } catch {
          // it prints without sound
        }
      mark();
    },
    { signal },
  );
  for (const one of [loud, tear, again, save]) {
    one.addEventListener(
      "focus",
      () => {
        if (one.matches(":focus-visible")) one.style.outline = "2px solid #FFFFFF";
      },
      { signal },
    );
    one.addEventListener("blur", () => (one.style.outline = "none"), { signal });
  }

  const measure = () => {
    [w, h] = [node.clientWidth, node.clientHeight];
    if (!w || !h) return;
    dpr = Math.min(devicePixelRatio || 1, 2);
    [node.width, node.height] = [Math.round(w * dpr), Math.round(h * dpr)];
    const { long } = typeset(options, now, 1);
    z = Math.min((w - 76) / WIDE, (h - 138) / long, 1.16);
    const printed = bill && s.row >= bill.rows.length;
    bill = typeset(options, now, Math.max(2, z * dpr));
    seal = inkStamp(word(), 3);
    if (printed) [s.row, s.out] = [bill.rows.length, bill.long];
    if (s.sealed) press(bill);
    build();
    if (s.free && !hand) Object.assign(s, { ax: 0, al: bill.long / 2 }, rest());
    wake();
  };
  /** Reads the options again. */
  let facts: string | undefined;
  const update = () => {
    const { commits, shop, cashier, date, most, notes, stamp, locale } = options;
    const next = JSON.stringify([commits, shop, cashier, date, most, notes, stamp, locale]);
    if (next !== facts) {
      facts = next;
      now = new Date();
      measure();
      reset();
    } else if (held && !options.paused) reset();
    wake();
  };

  const size = new ResizeObserver(() => {
    if (node.clientWidth !== w || node.clientHeight !== h) measure();
  });
  const view = new IntersectionObserver(
    ([entry]) => {
      seen = entry.isIntersecting;
      if (entry.intersectionRatio > 0.3) met = true;
      last = 0;
      if (seen) wake();
    },
    { threshold: [0, 0.35] },
  );
  mark();
  update();
  size.observe(node);
  view.observe(node);
  less.addEventListener("change", () => less.matches && phase === "print" && reset(), { signal });
  box.addEventListener("refresh", update, { signal });
  // Web fonts can arrive late: print it again once they are here.
  document.fonts?.load(`16px ${FONT}`).then(
    () => !signal.aborted && measure(),
    () => {},
  );

  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    size.disconnect();
    view.disconnect();
    sound?.close();
    sound = undefined;
  };
}

/* React */

const pill: CSSProperties = {
  flex: "1 0 auto",
  height: 44,
  padding: "0 20px",
  border: 0,
  borderRadius: 99,
  outline: "none",
  outlineOffset: 2,
  background: "#21262D",
  color: "#FFFFFF",
  font: "inherit",
  fontWeight: 700,
  whiteSpace: "nowrap",
  cursor: "pointer",
};

export function CommitReceipt({
  commits,
  shop,
  cashier,
  date,
  most,
  notes,
  stamp,
  onTear,
  onSave,
  locale,
  paused = false,
  className,
  style,
}: CommitReceiptOptions & {
  commits: Commit[];
  className?: string;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLElement>(null);
  // The till reads this as it prints.
  const live = useRef<CommitReceiptOptions>({});
  useEffect(() => {
    const words = { shop, cashier, date, most, notes, stamp, locale };
    Object.assign(live.current, { commits, onTear, onSave, paused, ...words });
  });
  useEffect(() => mountCommitReceipt(box.current!, live.current), []);
  // It only prints again if something on the receipt is different.
  useEffect(() => {
    box.current!.dispatchEvent(new Event("refresh"));
  }, [commits, shop, cashier, date, most, notes, stamp, locale, paused]);
  return (
    <section
      ref={box}
      data-slot="commit-receipt"
      aria-label="Commit receipt"
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: 540,
        maxWidth: "100%",
        overflow: "hidden",
        borderRadius: 16,
        background: "#0D1117",
        color: "#C5CED8",
        fontSize: 15,
        fontWeight: 500,
        lineHeight: 1.4,
        letterSpacing: "normal",
        textAlign: "left",
        containerType: "inline-size",
        ...style,
      }}
    >
      <p
        data-heading=""
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          margin: 0,
          overflow: "hidden",
          clipPath: "inset(50%)",
          whiteSpace: "nowrap",
        }}
      />
      {/* 640 pixels high if it is at least 480 wide, and 570 on a phone */}
      <canvas
        aria-hidden="true"
        style={{
          display: "block",
          width: "100%",
          height: "clamp(570px, (100cqw - 479px) * 999, 640px)",
          background: "#1E8346",
          touchAction: "pan-y",
          userSelect: "none",
          WebkitUserSelect: "none",
        }}
      />
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 10,
          padding: "14px 16px",
        }}
      >
        <div data-status="" role="status" style={{ flex: "1 1 180px", paddingLeft: 4 }} />
        <button
          type="button"
          data-sound=""
          aria-label="Sound"
          aria-pressed="false"
          style={{
            ...pill,
            display: "grid",
            flex: "none",
            placeItems: "center",
            width: 44,
            padding: 0,
          }}
        >
          <svg
            viewBox="0 0 24 24"
            width="24"
            height="24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor" />
            <path d={ICONS.quiet} />
          </svg>
        </button>
        <button type="button" data-tear="" style={pill}>
          Tear it off
        </button>
        <button type="button" data-again="" hidden style={pill}>
          Print again
        </button>
        <button type="button" data-save="" hidden style={{ ...pill, background: "#238636" }}>
          Save picture
        </button>
      </div>
    </section>
  );
}
