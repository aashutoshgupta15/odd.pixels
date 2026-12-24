"use client";

// Commit vinyl from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

/** `date` is YYYY-MM-DD. */
export type Day = { date: string; count: number };

interface CommitVinylOptions {
  /** One entry for each day, oldest first, without gaps. */
  days?: Day[];
  /** The name on the sleeve and on the label. */
  artist?: string;
  title?: string;
  /** What is counted: one of them, and many. */
  unit?: [one: string, many: string];
  /** Totals that turn the record to silver, gold and platinum at the end. */
  awards?: { silver: number; gold: number; platinum: number };
  /** Called when the needle gets to a new day. */
  onDay?: (day: Day) => void;
  /** Set it to false to start with the sound off. The button can still turn it on. */
  sound?: boolean;
  /** The language of the dates and numbers. */
  locale?: string;
  paused?: boolean;
}

/** Turns the contributionCalendar of GitHub's GraphQL API into days. */
export const fromGitHub = (calendar: {
  weeks: { contributionDays: { date: string; contributionCount: number }[] }[];
}): Day[] =>
  calendar.weeks.flatMap((week) =>
    week.contributionDays.map((day) => ({ date: day.date, count: day.contributionCount })),
  );

const TAU = Math.PI * 2;
const GREENS = ["#2A323C", "#0E7A3C", "#1FA548", "#39D353", "#9BF6A8"];
const METAL = {
  silver: {
    name: "Silver",
    line: ["#5E6673", "#8A93A3", "#B4BDCC", "#E2E8F2", "#FFFFFF"],
    base: ["#3A414D", "#1F242D"],
    ink: "#DDE5F2",
  },
  gold: {
    name: "Gold",
    line: ["#8A5A12", "#B97C1A", "#E3A52C", "#FFD057", "#FFF3B8"],
    base: ["#7A4C0C", "#3E2404"],
    ink: "#FFD057",
  },
  platinum: {
    name: "Platinum",
    line: ["#66788C", "#8FB0C4", "#B8DCEB", "#DDF6FF", "#FFFFFF"],
    base: ["#45586A", "#1F2C38"],
    ink: "#C9F1FF",
  },
};
/** What is printed on the label and the sleeve. */
type Words = { artist: string; title: string; total: string; font: string };
type Award = keyof typeof METAL;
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
const disc = (c: Pen, x: number, y: number, r: number, color: string | CanvasGradient) => {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, Math.max(r, 0), 0, TAU);
  c.fill();
};
const ramp = (c: Pen, x0: number, y0: number, x1: number, y1: number, ...colors: string[]) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
};

// ---- the year
type Pressing = {
  days: Day[];
  levels: number[];
  /** How far each day is from the first groove, 0 to 1. */
  depth: number[];
  tracks: { from: number; to: number; date: Date }[];
  track: number[];
  max: number;
  total: number;
  best: number;
};
const at = (date: string) => new Date(`${date}T12:00:00Z`);
const press = (days: Day[]): Pressing => {
  const busy = days
    .map((d) => d.count)
    .filter(Boolean)
    .sort((a, b) => a - b);
  const mark = (q: number) => busy[Math.floor(busy.length * q)] ?? 1;
  const [a, b, c] = [mark(0.25), mark(0.5), mark(0.78)];
  const levels = days.map(({ count }) =>
    !count ? 0 : count <= a ? 1 : count <= b ? 2 : count <= c ? 3 : 4,
  );
  const tracks: Pressing["tracks"] = [];
  const track = days.map((day, i) => {
    if (!i || day.date.slice(0, 7) !== days[i - 1].date.slice(0, 7)) {
      // the first days of a cut month go with the next one
      const last = tracks.at(-1);
      if (last && last.to - last.from < 6) [last.to, last.date] = [i, at(day.date)];
      else tracks.push({ from: i, to: i, date: at(day.date) });
    }
    tracks.at(-1)!.to = i + 1;
    return tracks.length - 1;
  });
  const tail = tracks.at(-1)!;
  if (tracks.length > 1 && tail.to - tail.from < 6) {
    tracks.pop();
    tracks.at(-1)!.to = tail.to;
    for (let i = tail.from; i < tail.to; i++) track[i] = tracks.length - 1;
  }
  // the groove runs faster between two tracks, so there is a dark band
  const GAP = 6;
  const all = days.length + GAP * (tracks.length - 1);
  const depth = Array.from({ length: days.length + 1 }, (_, i) => {
    let gaps = 0;
    for (const { from } of tracks) if (from) gaps += ease((i - from + 0.8) / 1.6);
    return (i + gaps * GAP) / all;
  });
  let best = 0;
  days.forEach((day, i) => {
    if (day.count > days[best].count) best = i;
  });
  return {
    days,
    levels,
    depth,
    tracks,
    track,
    max: Math.max(1, ...days.map((d) => d.count)),
    total: days.reduce((n, d) => n + d.count, 0),
    best,
  };
};

// ---- the sound: soft keys, a small drum and a little dust
const CHORDS = [
  [53, 57, 60, 64, 67, 72],
  [52, 55, 59, 62, 67, 71],
  [50, 53, 57, 60, 65, 69],
  [48, 55, 59, 62, 64, 71],
];
const WALK = [0, 2, 4, 1, 3, 5, 2];
const studio = () => {
  const ac = new AudioContext();
  const out = ac.createGain();
  const soft = ac.createBiquadFilter();
  soft.type = "lowpass";
  soft.frequency.value = 5200;
  const limit = ac.createDynamicsCompressor();
  out.connect(soft).connect(limit).connect(ac.destination);
  // an echo
  const echo = ac.createDelay(1);
  echo.delayTime.value = 0.36;
  const again = ac.createGain();
  again.gain.value = 0.3;
  echo.connect(again).connect(echo);
  again.connect(out);
  const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const dust = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
  const specks = dust.getChannelData(0);
  for (let i = 0; i < specks.length; i++)
    specks[i] =
      Math.random() < 0.0005 ? (Math.random() * 2 - 1) * 0.8 : (Math.random() * 2 - 1) * 0.012;
  const loop = (buffer: AudioBuffer, type: BiquadFilterType, hz: number) => {
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ac.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    const gain = ac.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(out);
    src.start();
    return { filter, gain };
  };
  const crackle = loop(dust, "highpass", 900);
  const scratch = loop(noise, "bandpass", 900);
  scratch.filter.Q.value = 1.6;
  const tone = (note: number, loud: number, long: number, bend: number) => {
    const t = ac.currentTime;
    const hz = 440 * 2 ** ((note - 69) / 12) * bend;
    for (const [part, level, cut] of [
      [1, 1, 1],
      [2, 0.26, 0.55],
      [4.02, 0.08, 0.16],
    ]) {
      const osc = ac.createOscillator();
      osc.type = part === 1 ? "triangle" : "sine";
      osc.frequency.value = hz * part;
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(loud * level, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0004, t + long * cut);
      osc.connect(g);
      g.connect(out);
      if (part === 1) g.connect(echo);
      osc.start(t);
      osc.stop(t + long * cut + 0.02);
    }
  };
  const hit = (from: number, to: number, long: number, loud: number) => {
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + long * 0.6);
    const g = ac.createGain();
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.0004, t + long);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + long);
  };
  const tss = (hz: number, long: number, loud: number) => {
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noise;
    const f = ac.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = hz;
    const g = ac.createGain();
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.0004, t + long);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random());
    src.stop(t + long);
  };
  return {
    wake: () => void ac.resume(),
    volume: (n: number) => out.gain.setTargetAtTime(n, ac.currentTime, 0.03),
    close: () => void ac.close(),
    /** The needle comes down. */
    drop: () => {
      hit(150, 40, 0.16, 0.5);
      tss(1200, 0.1, 0.12);
    },
    run: (speed: number, hand: boolean) => {
      const t = ac.currentTime;
      crackle.gain.gain.setTargetAtTime(speed ? 0.5 : 0, t, 0.05);
      scratch.gain.gain.setTargetAtTime(hand ? clamp(Math.abs(speed) / 26) * 1.3 : 0, t, 0.018);
      scratch.filter.frequency.setTargetAtTime(380 + clamp(Math.abs(speed) / 40) * 2600, t, 0.018);
    },
    play: (index: number, level: number, bend: number) => {
      const [week, day] = [Math.floor(index / 7), index % 7];
      const chord = CHORDS[Math.floor(week / 2) % 4];
      if (day === 0) hit(120, 42, 0.24, 0.55);
      if (day === 4) tss(1700, 0.13, 0.13);
      if (!level) return;
      tss(7000, 0.045, 0.035 + level * 0.012);
      if (day === 0 || level === 4) tone(chord[0] - 12, 0.2, 1.3, bend);
      tone(chord[WALK[day]] + (level > 2 ? 12 : 0), 0.07 + level * 0.032, 0.7 + level * 0.25, bend);
      if (level > 2) tone(chord[(WALK[day] + 2) % 6] + 12, 0.08, 1, bend);
      if (level > 3) for (const n of chord.slice(1, 5)) tone(n + 12, 0.055, 1.7, bend);
    },
    cheer: () =>
      [60, 64, 67, 71, 76, 79].forEach((n, i) =>
        setTimeout(() => ac.state === "running" && tone(n, 0.15, 2.4, 1), i * 95),
      ),
  };
};

// ---- things that are drawn once
const sheet = (size: number, high = size) => {
  const node = document.createElement("canvas");
  node.width = Math.round(size);
  node.height = Math.round(high);
  return [node, node.getContext("2d")!] as const;
};
/** Groove geometry, as parts of the radius of the record. */
const OUTER = 0.955;
const INNER = 0.42;
const LABEL = 0.345;
const reach = (it: Pressing, pos: number) => {
  const p = clamp(pos, 0, it.days.length);
  const i = Math.min(Math.floor(p), it.days.length - 1);
  return mix(OUTER, INNER, mix(it.depth[i], it.depth[i + 1], p - i));
};
/** The groove of one day, as a line that shakes more when the day was busy. */
const groove = (c: Pen, it: Pressing, R: number, i: number, from = 0, to = 1) => {
  const step = (OUTER - INNER) * R * (7 / (it.days.length + 70));
  const level = it.levels[i];
  const steps = 26;
  for (let k = Math.floor(from * steps); k <= Math.ceil(to * steps); k++) {
    const q = clamp(k / steps, from, to);
    const a = -((i + q) / 7) * TAU;
    const wave = Math.sin(q * Math.PI) * Math.sin(k * 2.3 + i * 1.7) * step * 0.15 * level;
    const r = reach(it, i + q) * R + wave;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
};
const cut = (it: Pressing, R: number, dpr: number, words: Words, award?: Award) => {
  const [node, c] = sheet(R * 2 * dpr);
  c.scale(dpr, dpr);
  c.translate(R, R);
  const metal = award && METAL[award];
  const base = c.createRadialGradient(0, 0, R * LABEL, 0, 0, R);
  const [hi, lo] = metal ? metal.base : ["#14181E", "#07090C"];
  base.addColorStop(0, hi);
  base.addColorStop(0.7, lo);
  base.addColorStop(1, hi);
  disc(c, 0, 0, R, base);
  c.lineCap = "butt";
  // plain vinyl still has fine lines
  for (let r = R * LABEL; r < R; r += 1.5) {
    c.strokeStyle = `rgba(${metal ? "255,240,200" : "190,210,230"},${0.025 + rnd(r) * 0.03})`;
    c.lineWidth = 0.6;
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();
  }
  const wide = (OUTER - INNER) * R * (7 / (it.days.length + 70));
  const colors = metal ? metal.line : GREENS;
  it.days.forEach((_, i) => {
    const level = it.levels[i];
    c.strokeStyle = colors[level];
    c.globalAlpha = level ? 1 : 0.8;
    c.lineWidth = wide * (level ? 0.5 + level * 0.06 : 0.3);
    c.beginPath();
    groove(c, it, R, i);
    c.stroke();
  });
  c.globalAlpha = 1;
  // run-out: the last turns to the label
  c.strokeStyle = metal ? "rgba(255,255,255,.3)" : "rgba(180,200,220,.2)";
  c.lineWidth = 0.9;
  c.beginPath();
  const end = -(it.days.length / 7) * TAU;
  for (let k = 0; k <= 90; k++) {
    const q = k / 90;
    const r = mix(INNER, LABEL + 0.022, 1 - (1 - q) ** 1.5) * R;
    c.lineTo(Math.cos(end - q * TAU * 1.6) * r, Math.sin(end - q * TAU * 1.6) * r);
  }
  c.stroke();
  // the rim
  c.lineWidth = 2;
  c.strokeStyle = "rgba(0,0,0,.6)";
  c.beginPath();
  c.arc(0, 0, R - 3.4, 0, TAU);
  c.stroke();
  // ---- the paper label
  const L = R * LABEL;
  const paper = metal ? ["#FFF8E6", "#EBDCB8", "#241A08"] : ["#4BE37A", "#1C8F47", "#04260F"];
  disc(c, 0, 0, L, ramp(c, -L, -L, L, L, paper[0], paper[1]));
  c.save();
  c.beginPath();
  c.arc(0, 0, L, 0, TAU);
  c.clip();
  // small squares, as in the graph
  const s = L * 0.105;
  for (let x = -10; x < 10; x++)
    for (let y = 1; y < 9; y++) {
      c.fillStyle = metal
        ? `rgba(150,96,10,${rnd(x * 9 + y) * 0.3 * (y / 8)})`
        : `rgba(3,50,22,${rnd(x * 9 + y) * 0.5 * (y / 8)})`;
      c.beginPath();
      c.roundRect(x * s, y * s + s * 0.6, s * 0.84, s * 0.84, s * 0.2);
      c.fill();
    }
  c.restore();
  for (const [r, a] of [
    [0.965, 0.3],
    [0.33, 0.22],
  ]) {
    c.strokeStyle = `rgba(0,30,10,${a})`;
    c.lineWidth = 1;
    c.beginPath();
    c.arc(0, 0, L * r, 0, TAU);
    c.stroke();
  }
  c.fillStyle = paper[2];
  c.textAlign = "center";
  c.textBaseline = "middle";
  const fit = (text: string, size: number, weight: number, y: number, max: number) => {
    let px = size;
    do c.font = `${weight} ${px}px ${words.font}`;
    while (c.measureText(text).width > max && (px *= 0.94) > 3);
    c.fillText(text, 0, y);
  };
  fit(words.title, L * 0.24, 850, -L * 0.6, L * 1.2);
  fit(words.artist, L * 0.15, 650, -L * 0.37, L * 1.3);
  c.save();
  c.font = `750 ${L * 0.105}px ${words.font}`;
  for (const [text, x] of [
    ["SIDE A", -L * 0.64],
    ["33⅓", L * 0.64],
  ] as const)
    c.fillText(text, x, 0);
  c.restore();
  fit(words.total, L * 0.14, 750, L * 0.52, L * 1.36);
  disc(c, 0, 0, Math.max(R * 0.019, 3), "#05070A");
  return node;
};
/** The front of the sleeve: the year as a sun of weeks. */
const cover = (it: Pressing, size: number, dpr: number, words: Words) => {
  const [node, c] = sheet(size * dpr);
  c.scale(dpr, dpr);
  const S = size;
  c.fillStyle = ramp(c, 0, 0, S * 0.3, S, "#063B22", "#0A6B38", "#052716");
  c.fillRect(0, 0, S, S);
  c.save();
  c.translate(S / 2, S * 0.9);
  // one ray for each day, from left to right
  const n = it.days.length;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (1.06 - (i / n) * 1.12);
    const long = 0.27 + Math.sqrt(it.days[i].count / it.max) * 0.42;
    c.strokeStyle = ["#0C5A31", "#1FA548", "#39D353", "#9BF6A8", "#F2FFD0"][it.levels[i]];
    c.lineWidth = S * 0.0052;
    c.beginPath();
    c.moveTo(Math.cos(a) * S * 0.24, Math.sin(a) * S * 0.24);
    c.lineTo(Math.cos(a) * S * long, Math.sin(a) * S * long);
    c.stroke();
  }
  disc(c, 0, 0, S * 0.215, ramp(c, 0, -S * 0.2, 0, S * 0.1, "#F2FFD0", "#7CF08E"));
  c.restore();
  c.fillStyle = "#04180D";
  c.fillRect(0, S * 0.9, S, S * 0.1);
  c.fillStyle = "#F2FFD0";
  c.textBaseline = "alphabetic";
  const fit = (text: string, px: number, weight: number, max: number) => {
    let p = px;
    do c.font = `${weight} ${p}px ${words.font}`;
    while (c.measureText(text).width > max && (p *= 0.95) > 4);
  };
  fit(words.title, S * 0.125, 850, S * 0.86);
  c.fillText(words.title, S * 0.065, S * 0.155);
  fit(words.artist, S * 0.062, 600, S * 0.8);
  c.fillStyle = "#9BF6A8";
  c.fillText(words.artist, S * 0.068, S * 0.235);
  // worn by the record inside
  c.strokeStyle = "rgba(255,255,255,.07)";
  c.lineWidth = S * 0.012;
  c.beginPath();
  c.arc(S / 2, S / 2, S * 0.475, 0, TAU);
  c.stroke();
  c.fillStyle = ramp(c, 0, 0, S, 0, "rgba(255,255,255,.3)", "rgba(255,255,255,0)");
  c.fillRect(0, 0, S * 0.012, S);
  c.fillStyle = ramp(c, S * 0.9, 0, S, 0, "rgba(0,0,0,0)", "rgba(0,0,0,.34)");
  c.fillRect(S * 0.9, 0, S * 0.1, S);
  return node;
};

/** Days a second at each speed. One turn is one week. */
const RATE = { 33: (33.333 / 60) * 7, 45: (45 / 60) * 7 };
const ICONS = {
  play: "M8 5.200v13.600a.8.8 0 0 0 1.200.7l11-6.800a.8.8 0 0 0 0-1.400l-11-6.800a.8.8 0 0 0-1.200.7z",
  pause: "M7 5h3.600v14H7zM13.400 5H17v14h-3.600z",
  again: "M12 5a7 7 0 1 1-6.700 5h2.600a4.500 4.500 0 1 0 4.100-2.600V10.500L6.500 6.200 12 2z",
  loud: "M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.300a8 8 0 0 1 0 11.400",
  quiet: "m16 9.500 5 5M21 9.500l-5 5",
};
const GREEN = "#57F287";
const SOFT = "#C5CED8";

/**
 * Makes `box` a record player for a year of days.
 * After changing `options`, send a "refresh" event to `box`.
 */
export function mountCommitVinyl(box: HTMLElement, options: CommitVinylOptions = {}): () => void {
  const get = <T extends Element>(name: string) => box.querySelector<T>(name)!;
  const node = get<HTMLCanvasElement>("[data-stage] canvas");
  const text = get<HTMLElement>("[data-words]");
  const bar = get<HTMLElement>("[data-bar]");
  const strip = get<HTMLElement>("[role=slider]");
  const wave = get<HTMLCanvasElement>("[role=slider] canvas");
  const play = get<HTMLButtonElement>("[data-play]");
  const loud = get<HTMLButtonElement>("[data-sound]");
  const speeds = [...box.querySelectorAll<HTMLButtonElement>("[data-speed]")];
  const [c, s] = [node.getContext("2d")!, wave.getContext("2d")!];

  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;

  const blank: Day[] = [{ date: "2026-01-01", count: 0 }];
  let it = press(blank);
  let N = 1;
  let months: string[] = [];
  let award: Award | undefined;
  let words: Words = { artist: "", title: "", total: "", font: "sans-serif" };
  let locale = "en";
  let tops = new Float32Array(1);
  let quiet = options.sound === false;
  let sound: ReturnType<typeof studio> | undefined;
  let place = { w: 0, h: 0, x: 0, y: 0, R: 0 };
  let [frame, last, dpr, sw, sh] = [0, 0, 1, 0, 0];
  let [seen, met] = [false, false];
  let art: {
    black: HTMLCanvasElement;
    shiny?: HTMLCanvasElement;
    front: HTMLCanvasElement;
    deck: HTMLCanvasElement;
  } | null = null;
  /** Everything that moves. */
  const m = {
    pos: 0, // the day under the needle
    vel: 0,
    on: false,
    hand: null as null | "record" | "strip",
    grab: 0,
    stamp: 0,
    swing: 0, // the arm: 0 at rest, 1 over the groove
    lift: 1,
    age: 0, // seconds since people first saw it
    over: 0, // seconds since the end
    bounce: 0,
    bounceVel: 0,
    shown: 0,
    speed: 33 as keyof typeof RATE,
    turn: 0,
  };

  // ---- the words
  const amount = (count: number) =>
    `${count.toLocaleString(locale)} ${(options.unit ?? ["contribution", "contributions"])[+(count !== 1)]}`;
  const name = (date: Date, how: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString(locale, { ...how, timeZone: "UTC" });
  const line = (value: string, size: number, weight: number, color: string, leading = 1.4) => {
    const p = document.createElement("p");
    p.textContent = value;
    p.style.cssText = `margin:0;font-size:${size}px;font-weight:${weight};line-height:${leading};color:${color}`;
    return p;
  };
  const wide = () => place.w >= 600;
  const write = () => {
    const day = it.days[m.shown];
    const track = it.track[m.shown];
    const metal = award && METAL[award];
    if (m.over) {
      const hit = it.days[it.best];
      const much = line(
        `${amount(it.total)}.${it.total ? ` The biggest hit was ${name(at(hit.date), { month: "long", day: "numeric" })}, with ${hit.count.toLocaleString(locale)}.` : ""}`,
        15,
        400,
        SOFT,
      );
      much.style.marginTop = "8px";
      text.style.display = "block";
      text.replaceChildren(
        line(
          metal ? `Certified ${metal.name.toLowerCase()}` : "End of side A",
          22,
          800,
          metal?.ink ?? GREEN,
          1.25,
        ),
        much,
      );
    } else {
      const [left, right] = [document.createElement("div"), document.createElement("div")];
      left.append(
        line(`Track ${track + 1} of ${it.tracks.length}`, 14, 500, "#AEB9C6"),
        line(name(it.tracks[track].date, { month: "long" }), 26, 800, "#FFFFFF", 1.25),
      );
      right.append(
        line(
          name(at(day.date), { weekday: "short", month: "short", day: "numeric" }),
          15,
          500,
          SOFT,
        ),
        day.count
          ? line(amount(day.count), 15, 700, GREEN)
          : line("A quiet day", 15, 700, "#AEB9C6"),
      );
      if (wide()) right.style.marginTop = "16px";
      else right.style.textAlign = "right";
      text.style.display = wide() ? "block" : "flex";
      text.replaceChildren(left, right);
    }
    strip.setAttribute("aria-valuemax", String(N));
    strip.setAttribute("aria-valuenow", String(m.shown + 1));
    strip.setAttribute(
      "aria-valuetext",
      `${name(at(day.date), { month: "long", day: "numeric" })}, ${amount(day.count)}`,
    );
  };
  const mark = () => {
    play.setAttribute("aria-label", m.on ? "Pause" : m.over ? "Play again" : "Play");
    play
      .querySelector("path")!
      .setAttribute("d", ICONS[m.on ? "pause" : m.over ? "again" : "play"]);
    loud.setAttribute("aria-pressed", String(!quiet));
    [...loud.querySelectorAll("path")].at(-1)!.setAttribute("d", ICONS[quiet ? "quiet" : "loud"]);
    for (const button of speeds) {
      const on = Number(button.dataset.speed) === m.speed;
      button.setAttribute("aria-pressed", String(on));
      button.style.background = on ? "#FFFFFF" : "transparent";
      button.style.color = on ? "#0D1117" : SOFT;
    }
    box.dataset.playing = String(m.on);
  };

  // ---- what the buttons do
  /** Browsers only allow sound after a click, a tap or a key. */
  const hear = () => {
    if (quiet) return;
    try {
      sound ??= studio();
      sound.wake();
      sound.volume(0.8);
    } catch {
      // it plays without sound
    }
  };
  const seek = (to: number) => {
    m.pos = clamp(to, 0, N - 0.001);
    if (m.over) {
      m.over = 0;
      write();
      mark();
    }
    wake();
  };
  const power = (on: boolean) => {
    if (on) hear();
    if (on && m.pos >= N - 0.01) seek(0);
    m.on = on;
    mark();
    wake();
  };

  const deck = (w: number, h: number, x: number, y: number, R: number) => {
    const [sheetNode, d] = sheet(w * dpr, h * dpr);
    d.scale(dpr, dpr);
    d.fillStyle = ramp(d, 0, 0, w * 0.5, h, "#2B333E", "#1A2029", "#12161D");
    d.fillRect(0, 0, w, h);
    // brushed metal
    for (let i = 0; i < h * 1.4; i++) {
      d.fillStyle = `rgba(${rnd(i) > 0.5 ? "255,255,255" : "0,0,0"},${rnd(i * 3) * 0.045})`;
      d.fillRect(0, i / 1.4, w, 0.7);
    }
    const g = d.createRadialGradient(x - R * 0.5, y - R, 0, x - R * 0.5, y - R, R * 2.6);
    g.addColorStop(0, "rgba(190,225,255,.17)");
    g.addColorStop(1, "rgba(190,225,255,0)");
    d.fillStyle = g;
    d.fillRect(0, 0, w, h);
    // the well of the platter
    for (let i = 6; i > 0; i--)
      disc(d, x + i * 0.8, y + i * 2, R * 1.065 + i * 1.6, "rgba(0,0,0,.13)");
    disc(d, x, y, R * 1.075, ramp(d, x, y - R, x, y + R, "#05070A", "#3E4855"));
    disc(d, x, y, R * 1.062, "#0A0D11");
    // the foot of the arm
    const k = R / 186;
    const [px, py] = [x + 234 * k, y - 124 * k];
    for (let i = 5; i > 0; i--) disc(d, px + i, py + i * 2, 37 * k + i, "rgba(0,0,0,.12)");
    disc(d, px, py, 37 * k, ramp(d, px - 30, py - 30, px + 30, py + 30, "#5A6573", "#1D232C"));
    disc(d, px, py, 33 * k, ramp(d, px - 30, py - 30, px + 30, py + 30, "#20262F", "#343D49"));
    d.strokeStyle = "rgba(255,255,255,.3)";
    d.lineWidth = 1;
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU;
      d.beginPath();
      d.moveTo(px + Math.cos(a) * 28 * k, py + Math.sin(a) * 28 * k);
      d.lineTo(px + Math.cos(a) * 31 * k, py + Math.sin(a) * 31 * k);
      d.stroke();
    }
    return sheetNode;
  };

  const measure = () => {
    const w = node.parentElement!.clientWidth;
    if (!w) return;
    // beside the record if there is room, or else under it
    const roomy = w >= 600;
    Object.assign(
      text.style,
      roomy
        ? { position: "absolute", right: "24px", top: "214px", width: "168px", padding: "0" }
        : { position: "static", width: "auto", padding: "16px 20px 0" },
    );
    bar.style.flexWrap = roomy ? "nowrap" : "wrap";
    bar.style.padding = roomy ? "16px 24px 20px" : "16px 20px 20px";
    strip.style.order = roomy ? "0" : "-1";
    strip.style.flex = roomy ? "1 1 0" : "1 0 100%";
    speeds[0].parentElement!.style.marginLeft = roomy ? "0" : "auto";

    dpr = Math.min(devicePixelRatio || 1, 2);
    const h = node.clientHeight;
    const R = roomy ? Math.min(h / 2 - 26, 190) : Math.min((w - 26) / 2.45, h / 2 - 20);
    const [x, y] = [roomy ? R + 30 : R + 14, h / 2];
    place = { w, h, x, y, R };
    [node.width, node.height] = [Math.round(w * dpr), Math.round(h * dpr)];
    [sw, sh] = [wave.clientWidth, wave.clientHeight];
    [wave.width, wave.height] = [Math.round(sw * dpr), Math.round(sh * dpr)];
    words = {
      artist: options.artist ?? "You",
      title: options.title ?? "The year in commits",
      total: amount(it.total),
      font: getComputedStyle(box).fontFamily,
    };
    if (R > 20)
      art = {
        black: cut(it, R, dpr, words),
        shiny: award && cut(it, R, dpr, words, award),
        front: cover(it, 400, dpr, words),
        deck: deck(w, h, x, y, R),
      };
    write();
    wake();
  };

  // ---- the arm. It turns around its foot, and the needle meets the groove
  const arm = (r: number, swing: number) => {
    const { x, y, R } = place;
    const k = R / 186;
    const foot = [x + 234 * k, y - 124 * k];
    const long = 276 * k;
    const far = Math.hypot(foot[0] - x, foot[1] - y);
    const middle = Math.atan2(y - foot[1], x - foot[0]);
    const bend = Math.acos(clamp((far * far + long * long - r * r) / (2 * far * long), -1, 1));
    const angle = mix(1.63, middle - bend, ease(swing));
    const tip = [foot[0] + Math.cos(angle) * long, foot[1] + Math.sin(angle) * long];
    return { foot, long, angle, tip, k, at: Math.atan2(tip[1] - y, tip[0] - x) };
  };
  const physics = (dt: number) => {
    const wants = m.on || !!m.hand;
    // up, across, down
    const over = wants ? 1 : 0;
    const there = Math.abs(m.swing - over) < 0.004;
    const up = there && wants ? 0 : 1;
    const was = m.lift;
    m.lift = clamp(m.lift + Math.sign(up - m.lift) * dt * (up ? 6 : 3.4) * (m.hand ? 3 : 1));
    if (there) m.swing = over;
    else if (m.lift > 0.7)
      m.swing = clamp(m.swing + Math.sign(over - m.swing) * dt * (m.hand ? 4 : 1.25));
    if (was > 0 && m.lift === 0) {
      sound?.drop();
      m.bounceVel += 9;
    }
    const ready = m.swing === 1 && m.lift === 0;
    const before = m.pos;
    if (m.hand)
      m.vel *= Math.exp(-dt * 9); // a hand that holds still stops the record
    else {
      const goal = m.on && ready && m.pos < N ? RATE[m.speed] : 0;
      m.vel += (goal - m.vel) * (1 - Math.exp(-dt * (goal > Math.abs(m.vel) ? 3.4 : 5)));
      if (!goal && Math.abs(m.vel) < 0.02) m.vel = 0;
      m.pos = clamp(m.pos + m.vel * dt, 0, N);
      // the platter goes on turning while the arm moves
      if (m.on && !ready) m.turn += dt * TAU * (RATE[m.speed] / 7);
    }
    // every new day is a note
    const [a, b] = [Math.floor(before), Math.min(Math.floor(m.pos), N - 1)];
    if (b !== m.shown) {
      const step = b > a ? 1 : -1;
      const jump = Math.abs(b - a);
      if (ready && jump < 6)
        for (let i = jump > 2 ? b : a + step; i !== b + step; i += step)
          sound?.play(i, it.levels[i], clamp(Math.abs(m.vel) / RATE[33], 0.72, 1.36));
      m.bounceVel += it.levels[b] * 2.6;
      tops[b] = 1.5;
      m.shown = b;
      write();
      options.onDay?.(it.days[b]);
    }
    m.bounceVel += (-m.bounce * 420 - m.bounceVel * 17) * dt;
    m.bounce += m.bounceVel * dt;
    sound?.run(ready ? m.vel : 0, !!m.hand);
    if (m.pos >= N && !m.hand) {
      const first = !m.over;
      m.over += dt;
      if (first && m.over) {
        m.on = false;
        if (award) sound?.cheer();
        write();
        mark();
      }
    }
    for (let i = 0; i < N; i++) if (tops[i]) tops[i] = Math.max(0, tops[i] - dt * 2.2);
  };

  const paint = (intro: number) => {
    const { w, h, x, y, R } = place;
    if (!art) return;
    const wide = w >= 600;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.drawImage(art.deck, 0, 0, w, h);
    const r = reach(it, m.pos) * R;
    const spin = arm(r, 1).at + (m.pos / 7) * TAU + m.turn;
    // the edge of the platter has dots, and a small lamp that shows them
    c.fillStyle = "#8C98A6";
    for (let i = 0; i < 84; i++) {
      const a = (i / 84) * TAU + spin;
      const q = 0.35 + 0.65 * Math.max(0, Math.cos(a - 2.3)) ** 6;
      c.globalAlpha = q;
      c.fillRect(x + Math.cos(a) * R * 1.036 - 1.2, y + Math.sin(a) * R * 1.036 - 1.2, 2.4, 2.4);
    }
    c.globalAlpha = 1;
    const lamp = [x + Math.cos(2.3) * R * 1.13, y + Math.sin(2.3) * R * 1.13];
    const halo = R * 0.17;
    const heat = m.on || m.vel ? 1 : 0.25;
    const shine = c.createRadialGradient(lamp[0], lamp[1], 0, lamp[0], lamp[1], halo);
    shine.addColorStop(0, `rgba(87,242,135,${0.75 * heat})`);
    shine.addColorStop(1, "rgba(87,242,135,0)");
    c.fillStyle = shine;
    c.fillRect(lamp[0] - halo, lamp[1] - halo, halo * 2, halo * 2);
    disc(c, lamp[0], lamp[1], 4.4, "#0A0D11");
    disc(c, lamp[0], lamp[1], 3, heat > 0.5 ? "#B6FFCB" : "#2E7D4A");

    // ---- the sleeve, and the record that comes out of it
    const big = R * 2.1;
    const small = wide ? Math.min(168, w - x - R - 128) : 0;
    const leave = ease((intro - 0.35) / 0.95);
    const shrink = ease((intro - 1.25) / 0.7);
    const home = [w - small - 24, 24];
    const start = [w - big * (wide ? 0.72 : 0.5), y - big / 2];
    const sx = wide ? mix(start[0], home[0], shrink) : start[0] + shrink * big;
    const sy = wide ? mix(start[1], home[1], shrink) : start[1];
    const size = wide ? mix(big, small, shrink) : big;
    const rx = mix(start[0] + big / 2, x, leave);
    const landed = ease((intro - 1.1) / 0.3);
    // a slightly warped record moves a little
    const warp = Math.sin(spin) * 0.7;
    c.fillStyle = "rgba(0,0,0,.45)";
    c.beginPath();
    c.ellipse(rx + 4 + (1 - landed) * 16, y + 5 + (1 - landed) * 26, R, R, 0, 0, TAU);
    c.fill();
    c.save();
    c.translate(rx, y);
    const lift = 1 + (1 - landed) * 0.03;
    c.scale(lift, lift);
    c.save();
    c.rotate(spin - (1 - leave) * 3);
    c.drawImage(art.black, -R, -R, R * 2, R * 2);
    // it turns to gold from the last groove out
    const flood = award && m.over ? ease((m.over - 0.35) / 1.7) : 0;
    if (flood && art.shiny) {
      c.save();
      c.beginPath();
      c.arc(0, 0, R * 1.01 * flood, 0, TAU);
      c.clip();
      c.drawImage(art.shiny, -R, -R, R * 2, R * 2);
      c.restore();
    }
    // the groove that was just played still glows
    if (m.pos > 0 && !m.over && m.lift < 1) {
      c.lineCap = "round";
      c.globalCompositeOperation = "lighter";
      const end = Math.min(m.pos, N - 0.001);
      for (let i = Math.floor(end); i > end - 7 && i >= 0; i--) {
        const fade = (1 - (end - i) / 7) * (1 - m.lift);
        const level = it.levels[i];
        c.strokeStyle = level ? "#57F287" : "#5D6B7A";
        for (const [wide2, a] of [
          [7, 0.16],
          [2.2, 0.95],
        ]) {
          c.globalAlpha = clamp(fade) * a * (level ? 0.6 + level * 0.1 : 0.45);
          c.lineWidth = wide2;
          c.beginPath();
          groove(c, it, R, i, 0, i === Math.floor(end) ? end - i : 1);
          c.stroke();
        }
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }
    c.restore();
    // light lies on the grooves and does not turn with them
    if (c.createConicGradient) {
      const g = c.createConicGradient(-0.75 + warp * 0.03, 0, 0);
      const strong = flood ? 0.62 : 0.24;
      for (const [q, a] of [
        [0, 0],
        [0.05, 0.25],
        [0.085, 1],
        [0.12, 0.25],
        [0.2, 0],
        [0.48, 0],
        [0.55, 0.3],
        [0.59, 0.9],
        [0.625, 0.3],
        [0.7, 0],
        [1, 0],
      ])
        g.addColorStop(q, `rgba(${flood ? "255,246,214" : "214,236,255"},${a * strong})`);
      c.globalCompositeOperation = "lighter";
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, R * 0.985, 0, TAU);
      c.arc(0, 0, R * LABEL, 0, TAU, true);
      c.fill();
      c.globalCompositeOperation = "source-over";
    }
    // a ring runs over the gold when it is done
    const ring = (m.over - 0.35) / 1.7;
    if (award && ring > 0 && ring < 1) {
      c.strokeStyle = METAL[award].ink;
      c.lineWidth = 5 * (1 - ring) + 1;
      c.beginPath();
      c.arc(0, 0, R * 1.01 * flood, 0, TAU);
      c.stroke();
    }
    c.strokeStyle = "rgba(255,255,255,.2)";
    c.lineWidth = 1;
    c.beginPath();
    c.arc(0, 0, R - 0.6, Math.PI * 1.05, Math.PI * 1.75);
    c.stroke();
    // the pin in the middle
    if (landed > 0.5) {
      disc(c, 1, 2, 5, "rgba(0,0,0,.5)");
      disc(c, 0, 0, 4.4, ramp(c, -4, -4, 4, 4, "#FFFFFF", "#6F7B89"));
    }
    c.restore();
    if (size > 4 && sx < w) {
      c.fillStyle = "rgba(0,0,0,.34)";
      c.fillRect(sx + 5, sy + 8, size, size);
      c.drawImage(art.front, sx, sy, size, size);
      if (award && m.over > 1.5 && wide) {
        // a sticker on the sleeve
        const q = clamp((m.over - 1.5) / 0.3);
        const pop = 1 + 1.6 * (1 - q) ** 3;
        c.save();
        c.globalAlpha = q;
        c.translate(sx + size * 0.8, sy + size * 0.76);
        c.rotate(-0.22);
        c.scale(pop, pop);
        c.fillStyle = ramp(c, -26, -26, 26, 26, METAL[award].line[4], METAL[award].line[2]);
        c.beginPath();
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * TAU;
          const q2 = i % 2 ? 27 : 30;
          c.lineTo(Math.cos(a) * q2, Math.sin(a) * q2);
        }
        c.fill();
        c.fillStyle = "#2A1A02";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.font = `850 ${METAL[award].name.length > 6 ? 10 : 14}px ${words.font}`;
        c.fillText(METAL[award].name, 0, 0);
        c.restore();
      }
    }

    // ---- the arm
    const { foot, long, angle, tip, k } = arm(r, m.swing);
    const show = ease((intro - 1.5) / 0.5);
    if (show <= 0) return;
    c.globalAlpha = show;
    const high = m.lift * 9 + clamp(m.bounce, -0.4, 3) * 1.2;
    const draw = (shadow: boolean) => {
      c.save();
      c.translate(
        foot[0] + (shadow ? 5 + high * 0.7 : 0),
        foot[1] + (shadow ? 8 + high * 1.3 : -high * 0.35),
      );
      c.rotate(angle);
      c.lineCap = "round";
      c.lineJoin = "round";
      const dark = "rgba(0,0,0,.36)";
      const tube = () => {
        c.beginPath();
        c.moveTo(-26 * k, 0);
        c.lineTo(long * 0.42, 0);
        c.bezierCurveTo(long * 0.62, 0, long * 0.66, -13 * k, long * 0.8, -11 * k);
        c.lineTo(long - 26 * k, -3 * k);
      };
      if (shadow) {
        c.strokeStyle = dark;
        c.lineWidth = 9 * k;
        tube();
        c.stroke();
        c.fillStyle = dark;
        c.fillRect(-62 * k, -15 * k, 34 * k, 30 * k);
        c.beginPath();
        c.roundRect(long - 30 * k, -11 * k, 37 * k, 20 * k, 6 * k);
        c.fill();
      } else {
        for (const [color, wide2, dy] of [
          ["#3F4854", 9, 0],
          ["#AEB9C6", 7, 0],
          ["#F4F8FC", 2.2, -1.4],
        ] as const) {
          c.save();
          c.translate(0, dy * k);
          c.strokeStyle = color;
          c.lineWidth = wide2 * k;
          tube();
          c.stroke();
          c.restore();
        }
        // the weight
        c.fillStyle = ramp(c, 0, -16 * k, 0, 16 * k, "#D8E0EA", "#77828F", "#2A313B");
        c.beginPath();
        c.roundRect(-64 * k, -16 * k, 30 * k, 32 * k, 4 * k);
        c.fill();
        c.fillStyle = "rgba(0,0,0,.28)";
        for (let i = 0; i < 5; i++) c.fillRect((-60 + i * 5) * k, -16 * k, 1.6 * k, 32 * k);
        c.fillStyle = ramp(c, 0, -10 * k, 0, 10 * k, "#F4F8FC", "#77828F");
        c.beginPath();
        c.roundRect(-34 * k, -7 * k, 12 * k, 14 * k, 2 * k);
        c.fill();
        disc(c, 0, 0, 16 * k, ramp(c, -12, -12, 12, 12, "#E8EEF5", "#59636F"));
        disc(c, 0, 0, 9.5 * k, ramp(c, -9, -9, 9, 9, "#39424D", "#141920"));
        // the head, and the needle under it
        c.save();
        c.translate(long - 30 * k, -2.4 * k);
        c.rotate(0.12);
        c.fillStyle = ramp(c, 0, -11 * k, 0, 11 * k, "#4A5563", "#1B212A");
        c.beginPath();
        c.roundRect(0, -10 * k, 37 * k, 20 * k, [3 * k, 7 * k, 7 * k, 3 * k]);
        c.fill();
        c.fillStyle = ramp(c, 0, -7 * k, 0, 7 * k, "#7CF08E", "#1FA548");
        c.beginPath();
        c.roundRect(11 * k, -6.4 * k, 20 * k, 12.8 * k, 3 * k);
        c.fill();
        c.fillStyle = "rgba(255,255,255,.55)";
        c.fillRect(13 * k, -5 * k, 15 * k, 1.6 * k);
        c.strokeStyle = "#AEB9C6";
        c.lineWidth = 2.6 * k;
        c.beginPath();
        c.moveTo(29 * k, 9 * k);
        c.quadraticCurveTo(38 * k, 16 * k, 46 * k, 15 * k);
        c.stroke();
        c.restore();
      }
      c.restore();
    };
    draw(true);
    if (m.lift < 0.4 && m.swing === 1 && !m.over) {
      const level = it.levels[Math.min(Math.floor(m.pos), N - 1)];
      const q = (20 + level * 9 + m.bounce * 16) * (m.vel ? 1 : 0.6);
      const g = c.createRadialGradient(tip[0], tip[1], 0, tip[0], tip[1], Math.max(q, 1));
      g.addColorStop(0, "rgba(160,255,190,.85)");
      g.addColorStop(1, "rgba(60,220,110,0)");
      c.globalCompositeOperation = "lighter";
      c.fillStyle = g;
      c.fillRect(tip[0] - q, tip[1] - q, q * 2, q * 2);
      c.globalCompositeOperation = "source-over";
    }
    draw(false);
    c.globalAlpha = 1;
  };

  // ---- the whole year as one wave. A lens makes the days near the needle large
  const LENS = 5;
  const along = (i: number, p: number) => {
    const u = i / N;
    const side = u > p ? 1 - p : p;
    if (!side) return p * sw;
    const t = Math.abs(u - p) / side;
    return (p + Math.sign(u - p) * side * (((LENS + 1) * t) / (LENS * t + 1))) * sw;
  };
  const ribbon = () => {
    if (!sw) return;
    s.setTransform(dpr, 0, 0, dpr, 0, 0);
    s.clearRect(0, 0, sw, sh);
    const p = clamp(m.pos / N);
    const mid = (sh - 18) / 2;
    const gold = award && m.over ? ease((m.over - 0.35) / 1.7) : 0;
    let x0 = along(0, p);
    for (let i = 0; i < N; i++) {
      const x1 = along(i + 1, p);
      const wide = x1 - x0;
      const level = it.levels[i];
      const near = 1 / (1 + Math.abs(i + 0.5 - m.pos) * 0.1);
      const tall = Math.max(
        level ? 3 : 1.6,
        Math.sqrt(it.days[i].count / it.max) *
          mid *
          (0.5 + 0.42 * near) *
          (1 + tops[i] * 0.16 * Math.cos(tops[i] * 16)),
      );
      const played = i + 0.5 < m.pos;
      const now = i === Math.floor(m.pos) && !m.over;
      s.fillStyle =
        gold && 1 - i / N < gold * 1.02
          ? METAL[award!].line[Math.max(level, 1)]
          : now
            ? "#FFFFFF"
            : played
              ? level
                ? GREENS[level]
                : "#2F6B45"
              : level
                ? "#59636F"
                : "#343C46";
      const gap = Math.min(wide * 0.26, 2.4);
      s.beginPath();
      s.roundRect(
        x0 + gap / 2,
        mid - tall,
        Math.max(wide - gap, 0.5),
        tall * 2,
        Math.min(wide / 2.4, 3),
      );
      s.fill();
      x0 = x1;
    }
    s.font = `600 12px ${words.font}`;
    s.textBaseline = "alphabetic";
    s.textAlign = "left";
    const here = it.track[Math.min(Math.floor(m.pos), N - 1)];
    // the month that plays is written first, and others where there is room
    const order = months.map((_, i) => i).sort((a, b) => Math.abs(a - here) - Math.abs(b - here));
    const taken: [number, number][] = [];
    for (const i of order) {
      const wide = s.measureText(months[i]).width;
      const x = clamp(along(it.tracks[i].from, p), 0, sw - wide);
      if (taken.some(([a, b]) => x < b + 7 && x + wide > a - 7)) continue;
      taken.push([x, x + wide]);
      s.fillStyle = i === here ? "#FFFFFF" : "#9AA5B1";
      s.fillText(months[i], x, sh - 3);
    }
  };

  const tick = (now: number) => {
    frame = 0;
    if (!seen || !art) return;
    const dt = last && !options.paused ? clamp((now - last) / 1000, 0, 0.05) : 0;
    last = now;
    if (dt) physics(dt);
    if (met) m.age += dt;
    const intro = less.matches || (options.paused && !m.age) ? 9 : m.age;
    paint(intro);
    ribbon();
    text.style.opacity = wide() ? String(ease((intro - 1.5) / 0.5)) : "1";
    const still =
      options.paused ||
      (!met && !less.matches) ||
      (intro > 2.2 &&
        !m.on &&
        !m.hand &&
        !m.vel &&
        m.swing === 0 &&
        m.lift === 1 &&
        m.shown === Math.min(Math.floor(m.pos), N - 1) &&
        !tops.some(Boolean) &&
        Math.abs(m.bounce) < 0.002 &&
        (!m.over || m.over > 3));
    if (still) {
      last = 0;
      sound?.run(0, false);
    } else frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  // ---- hands. Places are worked out by hand, because a parent may have been scaled
  const spot = (event: PointerEvent, on: HTMLElement) => {
    const { left, top, width } = on.getBoundingClientRect();
    const scale = width / on.clientWidth || 1;
    return [(event.clientX - left) / scale, (event.clientY - top) / scale];
  };
  const under = (event: PointerEvent, on: HTMLElement) => {
    if (event.isTrusted) return on.contains(event.target as Node);
    const [x, y] = spot(event, on);
    return x >= 0 && y >= 0 && x <= on.clientWidth && y <= on.clientHeight;
  };
  const onRecord = (event: PointerEvent) => {
    const [x, y] = spot(event, node);
    const far = Math.hypot(x - place.x, y - place.y);
    return under(event, node) && far < place.R && far > place.R * 0.08;
  };
  const bearing = (event: PointerEvent) => {
    const [x, y] = spot(event, node);
    return Math.atan2(y - place.y, x - place.x);
  };
  const slide = (event: PointerEvent) => seek(clamp(spot(event, strip)[0] / strip.clientWidth) * N);
  const release = (go: boolean) => {
    if (!m.hand) return;
    m.hand = null;
    m.vel = clamp(m.vel, -60, 60);
    // whoever scratches wants to hear the rest
    if (go && !m.on) power(true);
    wake();
  };
  box.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button || options.paused) return;
      const record = onRecord(event);
      if (!record && !under(event, strip)) return;
      if (event.isTrusted) (record ? node : strip).setPointerCapture(event.pointerId);
      hear();
      m.vel = 0;
      if (record) {
        if (m.pos >= N) seek(N - 0.001);
        m.grab = bearing(event);
        m.stamp = performance.now();
        m.hand = "record";
        node.style.cursor = "grabbing";
      } else {
        m.hand = "strip";
        slide(event);
      }
      wake();
    },
    { signal },
  );
  box.addEventListener(
    "pointermove",
    (event) => {
      if (m.hand === "strip") return slide(event);
      if (m.hand !== "record") {
        node.style.cursor = onRecord(event) ? "grab" : "";
        return;
      }
      const a = bearing(event);
      let d = a - m.grab;
      d -= Math.round(d / TAU) * TAU;
      m.grab = a;
      const by = (d / TAU) * 7;
      const now = performance.now();
      const dt = Math.max((now - m.stamp) / 1000, 0.008);
      m.stamp = now;
      m.vel = mix(m.vel, by / dt, 0.5);
      m.pos = clamp(m.pos + by, 0, N - 0.001);
      wake();
    },
    { signal },
  );
  box.addEventListener("pointerup", () => release(true), { signal });
  // a finger that scrolls the page doesn't want music
  box.addEventListener("pointercancel", () => release(false), { signal });

  strip.addEventListener(
    "keydown",
    (event) => {
      const here = it.track[Math.min(Math.floor(m.pos), N - 1)];
      const to = {
        ArrowRight: Math.floor(m.pos) + 1,
        ArrowLeft: Math.ceil(m.pos) - 1,
        ArrowUp: m.pos + 7,
        ArrowDown: m.pos - 7,
        PageUp: it.tracks[here + 1]?.from ?? N - 1,
        PageDown: it.tracks[Math.max(here - 1, 0)].from,
        Home: 0,
        End: N - 1,
      }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      seek(Math.min(to, N - 1));
    },
    { signal },
  );
  play.addEventListener("click", () => power(!m.on), { signal });
  loud.addEventListener(
    "click",
    () => {
      quiet = !quiet;
      if (quiet) sound?.volume(0);
      else hear();
      mark();
    },
    { signal },
  );
  for (const button of speeds)
    button.addEventListener(
      "click",
      () => {
        m.speed = Number(button.dataset.speed) as keyof typeof RATE;
        mark();
      },
      { signal },
    );
  for (const one of [play, loud, strip, ...speeds]) {
    one.addEventListener(
      "focus",
      () => {
        if (one.matches(":focus-visible")) one.style.outline = "2px solid #FFFFFF";
      },
      { signal },
    );
    one.addEventListener("blur", () => (one.style.outline = "none"), { signal });
  }

  /** Reads the options again. */
  let days: Day[] | undefined;
  const update = () => {
    if (!days || (options.days && options.days !== days)) {
      days = options.days ?? [];
      it = press(days.length ? days : blank);
      N = it.days.length;
      tops = new Float32Array(N);
      m.pos = m.vel = m.shown = m.over = 0;
    }
    locale = options.locale ?? "en";
    months = it.tracks.map((track) => name(track.date, { month: "short" }));
    const { silver, gold, platinum } = options.awards ?? {
      silver: 500,
      gold: 1000,
      platinum: 5000,
    };
    award =
      it.total >= platinum
        ? "platinum"
        : it.total >= gold
          ? "gold"
          : it.total >= silver
            ? "silver"
            : undefined;
    if (options.paused) sound?.run(0, false);
    mark();
    measure();
  };

  /** Out of sight, out of mind. */
  const rest = () => {
    last = 0;
    m.hand = null;
    m.on = false;
    m.vel = 0;
    mark();
    sound?.run(0, false);
  };
  const size = new ResizeObserver(() => {
    if (node.parentElement!.clientWidth !== place.w) measure();
  });
  const view = new IntersectionObserver(
    ([entry]) => {
      seen = entry.isIntersecting;
      if (entry.intersectionRatio > 0.3) met = true;
      if (seen) wake();
      else rest();
    },
    { threshold: [0, 0.35] },
  );
  update();
  size.observe(node.parentElement!);
  view.observe(node);
  less.addEventListener("change", wake, { signal });
  box.addEventListener("refresh", update, { signal });
  document.addEventListener("visibilitychange", () => document.hidden && rest(), { signal });
  // Web fonts can arrive late: print the label again once they are here.
  document.fonts?.load(`800 20px ${words.font}`).then(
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

const round: CSSProperties = {
  display: "grid",
  flexShrink: 0,
  placeItems: "center",
  width: 44,
  height: 44,
  padding: 0,
  border: 0,
  borderRadius: "50%",
  outline: "none",
  outlineOffset: 2,
  background: "#21262D",
  color: "#FFFFFF",
  cursor: "pointer",
};

export function CommitVinyl({
  days,
  artist = "You",
  title = "The year in commits",
  unit,
  awards,
  onDay,
  sound = true,
  locale,
  paused = false,
  className,
  style,
}: CommitVinylOptions & {
  days: Day[];
  className?: string;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLElement>(null);
  // The player reads this as it goes.
  const live = useRef<CommitVinylOptions>({ sound });
  useEffect(() => {
    const words = { artist, title, unit, locale };
    Object.assign(live.current, { days, awards, onDay, paused, ...words });
  });
  useEffect(() => mountCommitVinyl(box.current!, live.current), []);
  const [one, many] = unit ?? [];
  const { silver, gold, platinum } = awards ?? {};
  useEffect(() => {
    box.current!.dispatchEvent(new Event("refresh"));
  }, [days, artist, title, one, many, silver, gold, platinum, locale, paused]);
  return (
    <section
      ref={box}
      data-slot="commit-vinyl"
      aria-label={`${title}, ${artist}`}
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: 760,
        maxWidth: "100%",
        overflow: "hidden",
        borderRadius: 16,
        background: "#0D1117",
        color: "#FFFFFF",
        fontSize: 15,
        fontWeight: 400,
        letterSpacing: "normal",
        textAlign: "left",
        userSelect: "none",
        WebkitUserSelect: "none",
        ...style,
      }}
    >
      <div data-stage="" style={{ position: "relative", containerType: "inline-size" }}>
        {/* 430 pixels high if it is at least 600 wide, and less on a phone */}
        <canvas
          aria-hidden="true"
          style={{
            display: "block",
            width: "100%",
            height: "clamp(clamp(290px, 84cqw, 350px), (100cqw - 599px) * 999, 430px)",
            touchAction: "pan-y",
          }}
        />
        <div
          data-words=""
          style={{ justifyContent: "space-between", gap: 16, minHeight: 53, pointerEvents: "none" }}
        />
      </div>
      <div
        data-bar=""
        style={{ display: "flex", alignItems: "center", gap: "12px 16px", padding: 20 }}
      >
        <button
          type="button"
          data-play=""
          aria-label="Play"
          style={{ ...round, width: 56, height: 56, background: "#238636" }}
        >
          <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true">
            <path d={ICONS.play} />
          </svg>
        </button>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Day"
          aria-valuemin={1}
          aria-valuenow={1}
          style={{
            flex: 1,
            minWidth: 0,
            height: 84,
            borderRadius: 8,
            outline: "none",
            outlineOffset: 4,
            cursor: "ew-resize",
            touchAction: "pan-y",
          }}
        >
          <canvas aria-hidden="true" style={{ display: "block", width: "100%", height: "100%" }} />
        </div>
        <div
          role="group"
          aria-label="Speed"
          style={{ display: "flex", padding: 4, borderRadius: 99, background: "#21262D" }}
        >
          {[33, 45].map((speed) => (
            <button
              key={speed}
              type="button"
              data-speed={speed}
              aria-label={`${speed} turns a minute`}
              style={{
                minWidth: 44,
                height: 40,
                padding: "0 12px",
                border: 0,
                borderRadius: 99,
                outline: "none",
                background: "transparent",
                color: SOFT,
                font: "inherit",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {speed}
            </button>
          ))}
        </div>
        <button type="button" data-sound="" aria-label="Sound" style={round}>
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
            <path d={ICONS.loud} />
          </svg>
        </button>
      </div>
    </section>
  );
}
