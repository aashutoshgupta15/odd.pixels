"use client";

// Commit rangoli from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

/** `date` is YYYY-MM-DD. */
export type Day = { date: string; count: number };
export type Powder = "green" | "festival" | "peacock";

interface CommitRangoliOptions {
  /** One entry for each day, oldest first, without gaps. */
  days?: Day[];
  /** The heading, or a function that gets the total and returns it. */
  title?: string | ((total: number) => string);
  /** What is counted: one of them, and many. */
  unit?: [one: string, many: string];
  /** The colours it starts with. */
  powder?: Powder;
  /** Set it to false to show the finished rangoli at once. */
  animate?: boolean;
  /** Called when the last grain is in place. */
  onDone?: () => void;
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
const QUARTER = Math.PI / 2;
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

// ---- the powders. Each ring takes the next set
type Tone = { band: string; low: string; mid: string; high: string; pop: string };
const tone = (band: string, low: string, mid: string, high: string, pop: string): Tone => ({
  band,
  low,
  mid,
  high,
  pop,
});
const POWDERS: Record<Powder, { name: string; dots: string[]; soft?: string; tones: Tone[] }> = {
  green: {
    name: "Green",
    soft: "#2FC05A",
    dots: ["#0E6B38", "#39D353", "#FFC23D"],
    tones: [
      tone("#0B4426", "#16803D", "#39D353", "#D9FF9E", "#FFC23D"),
      tone("#08351E", "#0E5C30", "#8CF07A", "#FFFFFF", "#FF5A7A"),
      tone("#0B4426", "#D9780F", "#FFB52E", "#FFF1A8", "#1B8A45"),
      tone("#08351E", "#1B8A45", "#52E06E", "#F4FFD0", "#FFA51F"),
    ],
  },
  festival: {
    name: "Festival",
    dots: ["#E0218A", "#FF8A1F", "#FFD52E"],
    tones: [
      tone("#B3125F", "#FF5AA5", "#FFB01F", "#FFF07A", "#FFFFFF"),
      tone("#F0660F", "#C21A4B", "#FFD52E", "#FFFBE0", "#E0218A"),
      tone("#6A1B9A", "#E0218A", "#FF9BD2", "#FFE45C", "#2BD9C0"),
      tone("#0B8F6A", "#0A5C8C", "#8CF05A", "#FFF07A", "#FF4F5E"),
      tone("#D91E3C", "#FF8A1F", "#FFD52E", "#FFFFFF", "#7A1FB8"),
      tone("#1449B8", "#7A3FE0", "#46C8FF", "#FFFFFF", "#FFB01F"),
    ],
  },
  peacock: {
    name: "Peacock",
    dots: ["#1B3FC4", "#12B5A6", "#F2C230"],
    tones: [
      tone("#12226E", "#2456E0", "#1FC8D8", "#D8FFF2", "#F2C230"),
      tone("#0A6E72", "#12308F", "#3FE0B0", "#F6FFB8", "#8A3FE0"),
      tone("#3B1C82", "#2456E0", "#A06BFF", "#8CF5E0", "#F2C230"),
      tone("#0B5A3C", "#0E8F8A", "#8CE04A", "#FFF3A0", "#1B3FC4"),
    ],
  },
};
const WHITE = "#FFF7E6";
const blend = (a: string, b: string, t: number) => {
  const [p, q] = [a, b].map((s) => parseInt(s.slice(1), 16));
  const one = (shift: number) => Math.round(mix((p >> shift) & 255, (q >> shift) & 255, t));
  return `rgb(${one(16)},${one(8)},${one(0)})`;
};

// ---- the year
type Ring = { from: number; to: number; first: number; places: number; date: Date };
const at = (date: string) => new Date(`${date}T12:00:00Z`);
const plan = (days: Day[]) => {
  const busy = days
    .map((d) => d.count)
    .filter(Boolean)
    .sort((a, b) => a - b);
  const mark = (q: number) => busy[Math.floor(busy.length * q)] ?? 1;
  const [a, b, c] = [mark(0.25), mark(0.5), mark(0.78)];
  const levels = days.map(({ count }) =>
    !count ? 0 : count <= a ? 1 : count <= b ? 2 : count <= c ? 3 : 4,
  );
  const rings: Ring[] = [];
  days.forEach((day, i) => {
    if (i && day.date.slice(0, 7) === days[i - 1].date.slice(0, 7)) {
      rings.at(-1)!.to = i + 1;
      return;
    }
    const date = at(day.date);
    rings.push({
      from: i,
      to: i + 1,
      first: date.getUTCDate() - 1,
      places: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate(),
      date,
    });
  });
  // the calendar starts in the middle of a week: those few days join the first month
  if (rings.length > 12 && rings[0].to < 16) {
    const [cut, next] = rings.splice(0, 2);
    const extra = cut.to - cut.from;
    rings.unshift({ ...next, from: 0, first: 0, places: next.places + extra });
  }
  const ring = new Int16Array(days.length);
  rings.forEach((r, k) => ring.fill(k, r.from, r.to));
  let best = 0;
  days.forEach((day, i) => {
    if (day.count > days[best].count) best = i;
  });
  return { days, levels, rings, ring, best, total: days.reduce((n, d) => n + d.count, 0) };
};
type Plan = ReturnType<typeof plan>;

// ---- the drawing, in units where the board is 600 wide and the middle is 0, 0
const HALF = 300;
const START = 47;
const END = 242;
const LAMPS = 12;
const LAMP_AT = 268;
/** Rings get taller on the way out, as the motifs get wider. */
const edges = (n: number) => {
  const parts = Array.from({ length: n }, (_, k) => 1 + (k / Math.max(n - 1, 1)) * 1.15);
  const all = parts.reduce((p, q) => p + q, 0);
  let r = START;
  return [START, ...parts.map((part) => (r += (part / all) * (END - START)))];
};
const leaf = (c: Pen, x: number, y: number, w: number, h: number, turn = 0) => {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-w * 0.72, -h * 0.3, -w * 0.5, -h * 0.72, 0, -h);
  c.bezierCurveTo(w * 0.5, -h * 0.72, w * 0.72, -h * 0.3, 0, 0);
  c.closePath();
  c.restore();
};
const round = (c: Pen, x: number, y: number, r: number) => {
  c.beginPath();
  c.arc(x, y, Math.max(r, 0.1), 0, TAU);
};
let edge = WHITE;
const lay = (c: Pen, color: string, wide = 0) => {
  if (wide) {
    c.strokeStyle = edge;
    c.lineWidth = wide * 2;
    c.lineJoin = "round";
    c.stroke();
  }
  c.fillStyle = color;
  c.fill();
};
type Motif = (c: Pen, w: number, h: number, t: Tone, level: number) => void;
const nested = (shape: (k: number) => void, c: Pen, t: Tone, level: number, wide: number) => {
  shape(1);
  lay(c, level > 1 ? t.low : t.mid, wide);
  if (level > 1) {
    shape(0.7);
    lay(c, t.mid);
  }
  if (level > 2) {
    shape(0.42);
    lay(c, t.high);
  }
};
const MOTIFS: Motif[] = [
  // a petal
  (c, w, h, t, n) =>
    nested((k) => leaf(c, 0, -h * 0.05 * (1 / k), w * k, h * 0.92 * k), c, t, n, 0.8),
  // a bead
  (c, w, h, t, n) => nested((k) => round(c, 0, -h / 2, Math.min(w, h) * 0.45 * k), c, t, n, 0.9),
  // a drop that hangs inwards
  (c, w, h, t, n) =>
    nested(
      (k) => {
        c.beginPath();
        const r = Math.min(w * 0.42, h * 0.32) * k;
        c.moveTo(0, -h * 0.04 - (1 - k) * h * 0.3);
        c.bezierCurveTo(-r * 1.3, -h * 0.42, -r * 1.25, -h * 0.62 - r, 0, -h * 0.62 - r);
        c.bezierCurveTo(
          r * 1.25,
          -h * 0.62 - r,
          r * 1.3,
          -h * 0.42,
          0,
          -h * 0.04 - (1 - k) * h * 0.3,
        );
        c.closePath();
      },
      c,
      t,
      n,
      1,
    ),
  // a diamond between two dots
  (c, w, h, t, n) => {
    nested(
      (k) => {
        c.beginPath();
        c.moveTo(0, -h / 2 - h * 0.46 * k);
        c.lineTo(w * 0.42 * k, -h / 2);
        c.lineTo(0, -h / 2 + h * 0.46 * k);
        c.lineTo(-w * 0.42 * k, -h / 2);
        c.closePath();
      },
      c,
      t,
      n,
      1,
    );
    if (n > 3) {
      round(c, 0, -h / 2, h * 0.09);
      lay(c, t.pop);
    }
  },
  // two leaves and a bud
  (c, w, h, t, n) => {
    for (const s of [-1, 1]) {
      leaf(c, 0, -h * 0.04, w * 0.42, h * 0.86, s * 0.62);
      lay(c, n > 1 ? t.mid : t.low, 0.9);
    }
    if (n > 1) {
      leaf(c, 0, -h * 0.04, w * 0.4, h * 0.94);
      lay(c, n > 2 ? t.high : t.low, 0.9);
    }
    if (n > 3) {
      round(c, 0, -h * 0.5, h * 0.1);
      lay(c, t.pop);
    }
  },
  // a small flower
  (c, w, h, t, n) => {
    const r = Math.min(w, h) * 0.48;
    const petals = 4 + n;
    for (let i = 0; i < petals; i++) {
      leaf(c, 0, -h / 2, r * 0.62, r, (i / petals) * TAU);
      lay(c, n > 2 ? t.high : t.mid, 0.9);
    }
    round(c, 0, -h / 2, r * 0.32);
    lay(c, n > 1 ? t.pop : t.low);
  },
  // a rainbow of arches
  (c, w, h, t, n) => {
    const colors = [t.low, t.mid, t.high, t.pop].slice(0, n);
    colors.forEach((color, i) => {
      const k = 1 - i / (n + 0.55);
      c.beginPath();
      c.ellipse(0, 0, w * 0.47 * k, h * 0.92 * k, 0, Math.PI, TAU);
      c.closePath();
      lay(c, color, i ? 0 : 1.1);
    });
  },
  // a lotus
  (c, w, h, t, n) => {
    const sides = n > 2 ? [2, 1] : n > 1 ? [1] : [];
    for (const i of sides)
      for (const s of [-1, 1]) {
        leaf(c, 0, -h * 0.03, w * 0.3, h * (0.98 - i * 0.05), s * i * 0.56);
        lay(c, i > 1 ? t.low : t.mid, 1);
      }
    leaf(c, 0, -h * 0.03, w * 0.36, h * 0.95);
    lay(c, n > 1 ? t.high : t.mid, 1);
    if (n > 3) {
      leaf(c, 0, -h * 0.08, w * 0.17, h * 0.52);
      lay(c, t.pop);
    }
  },
  // two mangoes that look at each other
  (c, w, h, t, n) => {
    for (const s of [-1, 1])
      for (const k of n > 2 ? [1, 0.62, 0.32] : n > 1 ? [1, 0.6] : [0.92]) {
        const x = s * w * 0.23;
        const r = Math.min(w * 0.2, h * 0.34) * k;
        c.beginPath();
        c.arc(
          x,
          -h * 0.38,
          r,
          s > 0 ? -0.3 : Math.PI + 0.3,
          s > 0 ? Math.PI * 1.02 : -0.02 * Math.PI,
          s < 0,
        );
        c.quadraticCurveTo(
          x - s * r * 1.05,
          -h * 0.38 - r * 1.35,
          x + s * r * 0.75,
          -h * 0.38 - r * 1.75,
        );
        c.quadraticCurveTo(
          x + s * r * 0.1,
          -h * 0.38 - r * 1.05,
          x + s * r * 0.96,
          -h * 0.38 - r * 0.28,
        );
        c.closePath();
        lay(c, k > 0.9 ? (n > 1 ? t.low : t.mid) : k > 0.5 ? t.mid : t.pop, k > 0.9 ? 1 : 0);
      }
  },
  // a peak of three
  (c, w, h, t, n) => {
    for (const [x, k, color] of [
      [-0.3, 0.62, t.low],
      [0.3, 0.62, t.low],
      [0, 1, t.mid],
    ] as const) {
      if (x && n < 2) continue;
      for (const q of n > 2 ? [1, 0.55] : [1]) {
        c.beginPath();
        c.moveTo(x * w - w * 0.19 * k * q * 1.25, 0);
        c.lineTo(x * w, -h * 0.94 * k * q);
        c.lineTo(x * w + w * 0.19 * k * q * 1.25, 0);
        c.closePath();
        lay(c, q < 1 ? (x ? t.mid : t.high) : color, q < 1 ? 0 : 1);
      }
    }
    if (n > 3) {
      round(c, 0, -h * 0.2, h * 0.09);
      lay(c, t.pop);
    }
  },
  // the eye of a peacock feather
  (c, w, h, t, n) => {
    const wings = n > 2 ? 4 : n > 1 ? 2 : 0;
    for (let i = wings; i > 0; i--)
      for (const s of [-1, 1]) {
        leaf(c, 0, -h * 0.02, w * 0.13, h * 0.9, s * (0.26 + i * 0.27));
        lay(c, i % 2 ? t.mid : t.low, 0.7);
      }
    for (const [k, color] of [
      [1, t.high],
      [0.72, t.low],
      [0.45, n > 2 ? t.pop : t.mid],
    ] as const) {
      c.beginPath();
      c.ellipse(0, -h * 0.6, Math.min(w * 0.2, h * 0.3) * k, h * 0.36 * k, 0, 0, TAU);
      lay(c, color, k === 1 ? 1 : 0);
    }
  },
  // a wide open lotus
  (c, w, h, t, n) => {
    for (let i = n; i > 0; i--)
      for (const s of [-1, 1]) {
        leaf(c, s * w * 0.015 * i, -h * 0.02, w * 0.22, h * (0.98 - i * 0.045), s * i * 0.33);
        lay(c, i % 2 ? t.mid : t.low, 1);
      }
    leaf(c, 0, -h * 0.02, w * 0.27, h * 0.95);
    lay(c, t.high, 1);
    if (n > 2) {
      leaf(c, 0, -h * 0.06, w * 0.14, h * 0.58);
      lay(c, t.pop);
    }
  },
];
/** Small ones for the narrow rings in the middle, wide ones further out. */
const ORDER = [0, 2, 0, 4, 0, 7, 6, 2, 11, 4, 10, 11];
/** With ids it paints the number of the day in place of its colours. */
const paint = (it: Plan, powder: Powder, size: number, ids = false) => {
  const node = document.createElement("canvas");
  node.width = node.height = size;
  const c = node.getContext("2d", { willReadFrequently: true })!;
  c.scale(size / (HALF * 2), size / (HALF * 2));
  c.translate(HALF, HALF);
  const { tones, soft } = POWDERS[powder];
  const E = edges(it.rings.length);
  const last = tones[it.rings.length % tones.length];
  // the hem
  for (let i = 0; i < 60; i++) {
    c.save();
    c.rotate((i / 60) * TAU);
    leaf(c, 0, -END + 1, 22, 11);
    lay(c, i % 2 ? last.mid : last.pop, 1);
    c.restore();
  }
  // from the outside in, so that every month lies over the next like the petals of a flower
  it.rings.forEach((_, k) => {
    c.beginPath();
    c.arc(0, 0, E[k + 1], 0, TAU);
    c.arc(0, 0, E[k] - 0.5, 0, TAU, true);
    c.fillStyle = tones[k % tones.length].band;
    c.fill();
  });
  c.strokeStyle = WHITE;
  c.lineWidth = 1.7;
  c.beginPath();
  c.arc(0, 0, END, 0, TAU);
  c.stroke();
  const n = it.rings.length;
  for (let k = n - 1; k >= 0; k--) {
    const ring = it.rings[k];
    const t = tones[k % tones.length];
    const [r0, r1] = [E[k], E[k + 1]];
    const h = r1 - r0;
    const w = (TAU * (r0 + h * 0.62)) / ring.places;
    const order = Array.from({ length: ring.places }, (_, i) => i);
    const level = (i: number) => {
      const day = i - ring.first + ring.from;
      return day >= ring.from && day < ring.to ? it.levels[day] : 0;
    };
    // the busiest days lie on top
    for (const i of order.sort((a, b) => level(a) - level(b))) {
      const much = level(i);
      const code = `rgb(${10 + k * 16},${10 + i * 5},200)`;
      const own = ids ? { band: code, low: code, mid: code, high: code, pop: code } : t;
      c.save();
      c.rotate(((i + 0.5) / ring.places) * TAU);
      c.translate(0, -r0 + 1.5);
      edge = ids ? code : WHITE;
      if (!much) {
        // a quiet day is a petal in the colour of the ground, with one white dot
        const long = h * (k === n - 1 ? 0.8 : 1.12);
        for (const [q, color] of [
          [1, blend(t.band, soft ?? t.mid, 0.42)],
          [0.66, blend(t.band, soft ?? t.mid, 0.17)],
        ] as const) {
          leaf(c, 0, -h * 0.06 * (1 / q), w * 1.06 * q, long * q);
          lay(c, ids ? code : color);
        }
        round(c, 0, -long * 0.46, 1.1 + k * 0.07);
        lay(c, edge);
      } else {
        const grow = [0, 1.02, 1.24, 1.44, 1.62][much] * (k === n - 1 ? 0.76 : 1);
        MOTIFS[ORDER[k % ORDER.length]](
          c,
          w * [0, 0.86, 0.94, 1.02, 1.08][much],
          h * grow,
          own,
          much,
        );
      }
      c.restore();
    }
    edge = WHITE;
  }
  // the lotus in the middle
  round(c, 0, 0, START - 1);
  lay(c, tones[1].band);
  for (const [n, long, wide, color, turn] of [
    [8, 43, 25, tones[0].low, 0.5],
    [8, 40, 21, tones[0].mid, 0],
    [8, 26, 14, tones[1].high, 0.5],
  ] as const)
    for (let i = 0; i < n; i++) {
      leaf(c, 0, 0, wide, long, ((i + turn) / n) * TAU);
      lay(c, color, 1.1);
    }
  round(c, 0, 0, 9);
  lay(c, tones[0].pop, 1.2);
  round(c, 0, 0, 4);
  lay(c, WHITE);
  // the four corners
  for (let q = 0; q < 4; q++) {
    c.save();
    c.rotate((q * Math.PI) / 2);
    c.translate(-HALF + 9, -HALF + 9);
    for (const [r, n, color] of [
      [54, 6, last.mid],
      [30, 4, last.pop],
    ] as const)
      for (let i = 0; i < n; i++) {
        leaf(c, 0, 0, r * 0.36, r, Math.PI / 2 + ((i + 0.5) / n) * (Math.PI / 2));
        lay(c, color, 1.2);
      }
    c.strokeStyle = WHITE;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 62, 0, Math.PI / 2);
    c.stroke();
    for (let i = 0; i < 7; i++) {
      const a = ((i + 0.5) / 7) * (Math.PI / 2);
      round(c, Math.cos(a) * 71, Math.sin(a) * 71, 2.5);
      lay(c, WHITE);
    }
    c.restore();
  }
  return node;
};

// ---- the powder is drawn by the graphics card
const LIGHTS = `
uniform vec3 lamps[${LAMPS}];
uniform float night;
vec3 light(vec2 p) {
  vec3 sum = mix(vec3(1.0), vec3(0.22, 0.24, 0.34), night);
  for (int i = 0; i < ${LAMPS}; i++) {
    vec2 d = p - lamps[i].xy;
    sum += vec3(1.0, 0.72, 0.40) * lamps[i].z * night * (0.92 / (1.0 + dot(d, d) * 0.000115) - 0.022 + 0.3 / (1.0 + dot(d, d) * 0.004)) * 0.82;
  }
  return sum;
}`;
const GRAIN = `
attribute vec4 place;
attribute vec2 off;
attribute vec4 one;
attribute vec4 two;
attribute vec3 info;
uniform float time, wind, wave, size, pick, month, lift, shade;
varying vec4 tint;
${LIGHTS}
void main() {
  float p = clamp((time - info.x) / 0.62, 0.0, 1.0);
  float q = p - 1.0;
  float open = 1.0 + 2.3 * q * q * q + 1.3 * q * q;
  vec2 at = mix(place.zw, place.xy, open);
  float mine = step(abs(info.y - pick), 0.5) * lift;
  float ring = step(abs(info.z - month), 0.5);
  at = mix(place.zw, at, 1.0 + 0.24 * mine) + off;
  // somebody blows it away
  float gone = clamp(wind * 1.9 - (place.x + 300.0) / 900.0 - one.a * 0.35, 0.0, 1.0);
  at += vec2(gone * gone * (420.0 + one.a * 520.0), -gone * (40.0 + 190.0 * two.a) + sin(gone * 9.0 + one.a * 20.0) * 26.0 * gone);
  vec3 color = mix(one.rgb, two.rgb, smoothstep(-24.0, 24.0, wave - length(place.xy)));
  float fall = 1.0 - p;
  if (shade > 0.5) {
    at += vec2(1.0, 1.7) * (1.0 + fall * 7.0 + mine * 4.0 + gone * 12.0);
    tint = vec4(0.0, 0.0, 0.0, 0.55 * step(0.001, p) * (1.0 - gone));
  } else {
    color *= 0.86 + 0.28 * two.a;
    color *= mix(1.0, ring > 0.5 ? 1.12 : 0.6, lift * step(-0.5, month));
    color += 0.16 * mine;
    tint = vec4(color * light(at), step(0.001, p) * (1.0 - gone));
  }
  gl_Position = vec4(at.x / 300.0, -at.y / 300.0, 0.0, 1.0);
  gl_PointSize = size * (1.0 + fall * 0.9 + mine * 0.35 + length(off) * 0.004) * (0.85 + 0.35 * one.a);
}`;
const GRAIN_COLOR = `
precision highp float;
varying vec4 tint;
uniform float shade;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  if (dot(p, p) > 0.27 || tint.a < 0.02) discard;
  float a = tint.a;
  gl_FragColor = vec4(tint.rgb * (shade > 0.5 ? 1.0 : 1.14 - 0.42 * gl_PointCoord.y) * a, a);
}`;
const FLOOR = `
attribute vec2 corner;
varying vec2 at;
void main() { at = corner * vec2(300.0, -300.0); gl_Position = vec4(corner, 0.0, 1.0); }`;
const FLOOR_COLOR = `
precision highp float;
varying vec2 at;
uniform sampler2D stone;
${LIGHTS}
void main() {
  vec3 c = texture2D(stone, at / 600.0 + 0.5).rgb;
  gl_FragColor = vec4(c * light(at) * mix(1.0, 1.25, night), 1.0);
}`;
/** Dark stone, in four slabs. */
const stone = (size: number) => {
  const node = document.createElement("canvas");
  node.width = node.height = size;
  const c = node.getContext("2d")!;
  const s = size / 600;
  c.scale(s, s);
  for (let x = 0; x < 2; x++)
    for (let y = 0; y < 2; y++) {
      const g = c.createLinearGradient(x * 300, y * 300, x * 300 + 300, y * 300 + 300);
      const k = rnd(x * 3 + y * 7);
      g.addColorStop(0, k > 0.5 ? "#2B323C" : "#272E38");
      g.addColorStop(1, k > 0.5 ? "#20262F" : "#242B34");
      c.fillStyle = g;
      c.fillRect(x * 300, y * 300, 300, 300);
    }
  for (let i = 0; i < 5200; i++) {
    c.fillStyle = `rgba(${rnd(i * 3) > 0.5 ? "190,205,225" : "0,4,10"},${rnd(i) * 0.13})`;
    c.fillRect(
      rnd(i * 1.7) * 600,
      rnd(i * 2.9) * 600,
      0.6 + rnd(i * 5) * 1.8,
      0.6 + rnd(i * 7) * 1.4,
    );
  }
  c.fillStyle = "#12161C";
  c.fillRect(299, 0, 2.4, 600);
  c.fillRect(0, 299, 600, 2.4);
  c.fillStyle = "rgba(200,215,235,.12)";
  c.fillRect(301.4, 0, 0.9, 600);
  c.fillRect(0, 301.4, 600, 0.9);
  return node;
};
const lampSpot = (i: number) => {
  const a = -Math.PI / 2 + (i / LAMPS) * TAU;
  return [Math.cos(a) * LAMP_AT, Math.sin(a) * LAMP_AT, a] as const;
};

/** One lamp of clay, seen from above. `heat` is how well it burns, `flame` how high right now. */
const lamp = (c: Pen, dim: number, heat: number, flame: number, sway: number) => {
  const clay = (r: number, g: number, b: number) => `rgb(${r * dim},${g * dim},${b * dim})`;
  const cup = (k: number, color: string | CanvasGradient) => {
    c.beginPath();
    c.moveTo(0, -15.5 * k);
    c.bezierCurveTo(4.5 * k, -10 * k, 13 * k, -5 * k, 13 * k, 2.5 * k);
    c.arc(0, 2.5 * k, 13 * k, 0, Math.PI);
    c.bezierCurveTo(-13 * k, -5 * k, -4.5 * k, -10 * k, 0, -15.5 * k);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  c.save();
  c.translate(1.5, 3);
  cup(1.06, "rgba(0,0,0,.45)");
  c.restore();
  const wall = c.createLinearGradient(-12, -12, 12, 14);
  wall.addColorStop(0, clay(240, 140, 84));
  wall.addColorStop(1, clay(140, 58, 32));
  cup(1, wall);
  cup(0.8, clay(104, 38, 20));
  const oil = c.createRadialGradient(0, -3, 0, 0, 2, 11);
  oil.addColorStop(0, heat > 0.1 ? "#FFE08A" : clay(214, 150, 48));
  oil.addColorStop(1, clay(168, 96, 22));
  cup(0.68, oil);
  c.fillStyle = clay(255, 236, 200);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI;
    c.beginPath();
    c.arc(Math.cos(a) * 11.7, 2.5 + Math.sin(a) * 11.7, 0.85, 0, TAU);
    c.fill();
  }
  // the wick
  c.strokeStyle = clay(250, 236, 214);
  c.lineWidth = 2.2;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(1.5, 5);
  c.quadraticCurveTo(-2, -2, 0, -11);
  c.stroke();
  if (heat < 0.01) return;
  c.globalCompositeOperation = "lighter";
  const halo = c.createRadialGradient(0, -14, 0, 0, -14, 34);
  halo.addColorStop(0, `rgba(255,190,90,${0.62 * flame})`);
  halo.addColorStop(0.35, `rgba(255,130,40,${0.2 * flame})`);
  halo.addColorStop(1, "rgba(255,110,30,0)");
  c.fillStyle = halo;
  c.fillRect(-34, -48, 68, 68);
  c.globalCompositeOperation = "source-over";
  for (const [k, color] of [
    [1, "#FF8A1E"],
    [0.72, "#FFC93C"],
    [0.42, "#FFFBE6"],
  ] as const) {
    const tall = 17 * k * heat * (0.88 + flame * 0.16);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, -8.5);
    c.bezierCurveTo(-5.4 * k, -10.5, -4.4 * k, -11 - tall * 0.5, sway * k, -11 - tall);
    c.bezierCurveTo(4.4 * k, -11 - tall * 0.5, 5.4 * k, -10.5, 0, -8.5);
    c.fill();
  }
};

/** All grains of powder: where each one belongs, where it comes from and what it is part of. */
type Grains = {
  count: number;
  /** Its place on the drawing, and the place it is poured from. */
  place: Float32Array;
  /** When it falls, its day and its month. */
  info: Float32Array;
  /** Its pixel on the drawing. */
  px: Uint32Array;
};
const SIZE = 1200;
const pour = (it: Plan, picture: Uint8ClampedArray, codes: Uint8ClampedArray, gap: number) => {
  const E = edges(it.rings.length);
  const n = it.rings.length;
  const most = Math.ceil((HALF * 2) / gap) ** 2;
  const place = new Float32Array(most * 4);
  const info = new Float32Array(most * 3);
  const px = new Uint32Array(most);
  let count = 0;
  for (let y = -HALF; y < HALF; y += gap)
    for (let x = -HALF; x < HALF && count < most; x += gap) {
      const k = count * 4;
      const gx = x + (rnd(k * 0.71) - 0.5) * gap * 1.25;
      const gy = y + (rnd(k * 0.37 + 5) - 0.5) * gap * 1.25;
      const at =
        Math.floor(clamp((gy + HALF) * 2, 0, SIZE - 1)) * SIZE +
        Math.floor(clamp((gx + HALF) * 2, 0, SIZE - 1));
      if (picture[at * 4 + 3] < 120) continue;
      const r = Math.hypot(gx, gy);
      const a = (Math.atan2(gx, -gy) + TAU) % TAU;
      let [ring, day, ax, ay, wait] = [-1, -9, 0, 0, 0];
      if (r < START) wait = 0.15 + r * 0.007;
      else if (r > END) {
        const corner = r > 330;
        const turn = (a / TAU) * 4;
        ring = n + 1;
        ax = corner ? Math.sign(gx) * 291 : (gx / r) * END;
        ay = corner ? Math.sign(gy) * 291 : (gy / r) * END;
        wait = 0.55 + n * 0.52 + (corner ? 0.35 : 0.1 + (turn - Math.floor(turn)) * 0.3);
      } else {
        ring = 0;
        while (ring < n - 1 && r > E[ring + 1]) ring++;
        let spot = Math.floor((a / TAU) * it.rings[ring].places);
        // a petal can lie over the next month
        const [red, green] = [codes[at * 4] - 10, codes[at * 4 + 1] - 10];
        const other =
          codes[at * 4 + 2] === 200 && red % 16 === 0 && green % 5 === 0
            ? it.rings[red / 16]
            : undefined;
        if (other && green / 5 < other.places) [ring, spot] = [red / 16, green / 5];
        const { places, first, from, to } = it.rings[ring];
        spot = Math.min(spot, places - 1);
        day = spot - first + from;
        if (day < from || day >= to) day = -9;
        const middle = ((spot + 0.5) / places) * TAU;
        ax = Math.sin(middle) * E[ring];
        ay = -Math.cos(middle) * E[ring];
        // four hands go round at the same time
        const turn = (a / TAU) * 4 + ring * 0.37;
        wait = 0.5 + ring * 0.52 + (turn - Math.floor(turn)) * 0.62;
      }
      place.set([gx, gy, ax, ay], k);
      info.set([wait + rnd(k * 0.13) * 0.16, day, ring], count * 3);
      px[count++] = at;
    }
  // in random order, so that a slow device can draw only the first part
  const swap = (list: Float32Array | Uint32Array, size: number, i: number, j: number) => {
    for (let q = 0; q < size; q++) {
      const was = list[i * size + q];
      list[i * size + q] = list[j * size + q];
      list[j * size + q] = was;
    }
  };
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rnd(i * 0.917 + 3) * (i + 1));
    swap(place, 4, i, j);
    swap(info, 3, i, j);
    swap(px, 1, i, j);
  }
  return {
    count,
    place: place.slice(0, count * 4),
    info: info.slice(0, count * 3),
    px: px.slice(0, count),
  };
};

const BUFFERS = {
  place: { size: 4, bytes: false },
  off: { size: 2, bytes: false },
  one: { size: 4, bytes: true },
  two: { size: 4, bytes: true },
  info: { size: 3, bytes: false },
  corner: { size: 2, bytes: false },
};
type Buffers = keyof typeof BUFFERS;
/** Draws the powder and the floor. Returns nothing if there is no WebGL. */
const studio = (node: HTMLCanvasElement) => {
  const gl = node.getContext("webgl", { alpha: false, antialias: false });
  if (!gl || gl.isContextLost()) return;
  const build = (vertex: string, color: string, names: Buffers[]) => {
    const program = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, color],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    const places = new Map<string, WebGLUniformLocation | null>();
    const uniform = (name: string) => {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
      return places.get(name)!;
    };
    const inputs = names.map((name) => [name, gl.getAttribLocation(program, name)] as const);
    return { program, uniform, inputs };
  };
  const grain = build(GRAIN, GRAIN_COLOR, ["place", "off", "one", "two", "info"]);
  const floor = build(FLOOR, FLOOR_COLOR, ["corner"]);
  const buffers = Object.fromEntries(
    Object.keys(BUFFERS).map((name) => [name, gl.createBuffer()]),
  ) as Record<Buffers, WebGLBuffer>;
  const fill = (name: Buffers, data: Float32Array | Uint8Array, often = false) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[name]);
    gl.bufferData(gl.ARRAY_BUFFER, data, often ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
  };
  fill("corner", new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, stone(1024));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const ready = ({ program, uniform, inputs }: typeof grain, lamps: Float32Array) => {
    gl.useProgram(program);
    gl.uniform3fv(uniform("lamps"), lamps);
    for (let i = 0; i < 5; i++) gl.disableVertexAttribArray(i);
    for (const [name, place] of inputs) {
      if (place < 0) continue;
      const { size, bytes } = BUFFERS[name];
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[name]);
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, bytes ? gl.UNSIGNED_BYTE : gl.FLOAT, bytes, 0, 0);
    }
  };
  return {
    fill,
    draw: (count: number, lamps: Float32Array, values: Record<string, number>) => {
      gl.viewport(0, 0, node.width, node.height);
      ready(floor, lamps);
      gl.uniform1f(floor.uniform("night"), values.night);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      ready(grain, lamps);
      for (const name in values) gl.uniform1f(grain.uniform(name), values[name]);
      // first the shadows, then the grains
      for (const shade of [1, 0]) {
        gl.uniform1f(grain.uniform("shade"), shade);
        gl.drawArrays(gl.POINTS, 0, count);
      }
    },
    close: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
};

/** Pours the rangoli in `box`. Returns a function that removes everything again. */
export function mountCommitRangoli(box: HTMLElement, options: CommitRangoliOptions = {}) {
  const find = <T extends Element>(selector: string) => box.querySelector<T>(selector)!;
  const heading = find<HTMLElement>("[data-title]");
  const light = find<HTMLButtonElement>("[data-light]");
  const again = find<HTMLButtonElement>("[data-again]");
  const board = find<HTMLElement>("[data-board]");
  const facts = find<HTMLElement>("[data-facts]");
  const powders = find<HTMLElement>("[data-powders]");
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;
  const [node, over] = [0, 1].map(() => {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none";
    board.append(canvas);
    return canvas;
  });
  const c = over.getContext("2d")!;
  const blank: Day[] = [{ date: new Date().toISOString().slice(0, 10), count: 0 }];

  let it = plan(blank);
  let locale = "en";
  let gpu = studio(node);
  let grains: Grains = {
    count: 0,
    place: new Float32Array(),
    info: new Float32Array(),
    px: new Uint32Array(),
  };
  /** How far each grain was pushed, and how long it stays there. */
  let off = new Float32Array();
  let rest = new Float32Array();
  const loose = new Set<number>();
  let [frame, last, side, painted] = [0, 0, 0, 0];
  let [seen, met] = [false, false];

  // the state, in seconds and from 0 to 1
  let t = 0;
  let finish = 0;
  /** It was paused before it began, so it shows the end until it may start. */
  let held = false;
  let wind = 0;
  let blown = false;
  let lit = false;
  let told = false;
  let [night, lift] = [0, 0];
  let hover: number | null = null;
  let hand: { x: number; y: number } | null = null;
  let shown: Powder = "green";
  /** New colours run out from the middle. */
  let wave = 999;
  const lamps = new Float32Array(LAMPS * 3);
  const heat = new Float32Array(LAMPS);
  // a slow device gets fewer grains
  let [detail, slow, before] = [1, 0, 0];

  // ---- the drawings, each made once
  let pictures = new Map<string, HTMLCanvasElement>();
  const picture = (powder: Powder, ids = false) => {
    const key = ids ? "ids" : powder;
    if (!pictures.has(key)) pictures.set(key, paint(it, powder, SIZE, ids));
    return pictures.get(key)!;
  };
  const pixels = (powder: Powder, ids = false) =>
    picture(powder, ids).getContext("2d")!.getImageData(0, 0, SIZE, SIZE).data;
  /** The colours of all grains. The last number of each is its own size or shade. */
  const tints = (powder: Powder, seed: number) => {
    const data = pixels(powder);
    const { count, px } = grains;
    const out = new Uint8Array(count * 4);
    for (let i = 0; i < count; i++) {
      const p = px[i] * 4;
      out[i * 4] = data[p];
      out[i * 4 + 1] = data[p + 1];
      out[i * 4 + 2] = data[p + 2];
      out[i * 4 + 3] = rnd(i * 1.37 + seed) * 255;
    }
    return out;
  };
  const fill = () => {
    if (!gpu || !side) return;
    const gap = clamp((600 / node.width) * 1.15, 0.86, 1.2);
    grains = pour(it, pixels(shown), pixels(shown, true), gap);
    pictures.delete("ids");
    off = new Float32Array(grains.count * 2);
    rest = new Float32Array(grains.count);
    loose.clear();
    wave = 999;
    gpu.fill("place", grains.place);
    gpu.fill("info", grains.info);
    gpu.fill("off", off, true);
    gpu.fill("one", tints(shown, 1));
    gpu.fill("two", tints(shown, 2));
  };
  const recolor = (next: Powder) => {
    if (next === shown) return;
    if (gpu && side) {
      gpu.fill("one", tints(shown, 1));
      gpu.fill("two", tints(next, 2));
    }
    shown = next;
    wave = less.matches || options.paused ? 999 : -30;
    mark();
    refresh();
  };
  const refresh = () => {
    painted = 0;
    wake();
  };
  /** A finger goes through the powder. */
  const push = (x: number, y: number, dx: number, dy: number) => {
    const reach = 25;
    const { count, place } = grains;
    for (let i = 0; i < count; i++) {
      const px = place[i * 4] + off[i * 2] - x;
      const py = place[i * 4 + 1] + off[i * 2 + 1] - y;
      if (px > reach || px < -reach || py > reach || py < -reach) continue;
      const d = Math.hypot(px, py);
      if (d > reach) continue;
      const near = 1 - d / reach;
      const k = near ** 0.8 * (0.55 + rnd(i) * 0.5);
      const out = near * 1.7 * rnd(i * 3);
      off[i * 2] += dx * k + (px / (d + 1)) * out;
      off[i * 2 + 1] += dy * k + (py / (d + 1)) * out;
      rest[i] = 0.9 + rnd(i * 7) * 0.5;
      loose.add(i);
    }
    wake();
  };

  // ---- the words
  const amount = (n: number) => {
    const [one, many] = options.unit ?? ["contribution", "contributions"];
    return n ? `${n.toLocaleString(locale)} ${n === 1 ? one : many}` : `No ${many}`;
  };
  const say = () => {
    const long = (i: number) =>
      at(it.days[i].date).toLocaleDateString(locale, {
        weekday: "short",
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      });
    const i = hover ?? it.days.length - 1;
    const words =
      hover === null
        ? ["One ring is one month", "Drag to smudge it"]
        : [amount(it.days[hover].count), long(hover)];
    facts.replaceChildren(
      ...words.map((text, k) => {
        const line = document.createElement("div");
        line.textContent = text;
        if (!k) Object.assign(line.style, { color: "#FFFFFF", fontWeight: "700" });
        return line;
      }),
    );
    board.setAttribute("aria-valuemax", String(it.days.length));
    board.setAttribute("aria-valuenow", String(i + 1));
    board.setAttribute("aria-valuetext", `${long(i)}, ${amount(it.days[i].count)}`);
  };
  const mark = () => {
    light.setAttribute("aria-pressed", String(lit));
    light.style.background = lit ? "#FFC23D" : "#21262D";
    light.style.color = lit ? "#3A1E00" : "#FFFFFF";
    light.querySelector("path")!.style.fill = lit ? "currentColor" : "none";
    box.dataset.done = String(told && !blown);
    for (const one of powders.children as HTMLCollectionOf<HTMLElement>) {
      const on = one.dataset.powder === shown;
      one.setAttribute("aria-pressed", String(on));
      one.style.background = on ? "#30363D" : "transparent";
      one.style.boxShadow = on ? "inset 0 0 0 2px #FFFFFF" : "none";
    }
  };
  const reset = () => {
    held = !!options.paused;
    const end = held || options.animate === false || less.matches;
    finish = 0.5 + it.rings.length * 0.52 + 1.5;
    t = end ? finish : 0;
    [wind, blown, told, lit, hover] = [0, false, held, held, null];
    [night, lift] = [Number(held), 0];
    heat.fill(night);
    say();
    mark();
    refresh();
  };

  // ---- everything that moves
  const step = (dt: number, time: number) => {
    // too slow for this many grains? Then fewer and larger ones
    const real = performance.now();
    if (t < finish && before && real - before < 1500)
      slow = Math.max(0, slow + (real - before > 42 ? 1 : -1));
    before = real;
    if (slow > 12 && detail > 0.3) [detail, slow] = [detail * 0.6, 0];
    if (blown) {
      wind += dt / 1.25;
      if (wind >= 1) {
        [wind, blown, t, told] = [0, false, 0, false];
        off.fill(0);
        loose.clear();
        gpu?.fill("off", off, true);
      }
    } else t += dt;
    if (less.matches && t < finish) t = finish;
    if (!told && t >= finish) {
      told = lit = true;
      mark();
      options.onDone?.();
    }
    if (wave < 999) wave = wave > 470 ? 999 : wave + dt * 430;
    const goal = Number(lit && !blown);
    night = less.matches ? goal : mix(night, goal, 1 - Math.exp(-dt * (goal ? 1.9 : 4)));
    if (Math.abs(goal - night) < 0.003) night = goal;
    // one lamp lights the next
    for (let i = 0; i < LAMPS; i++) {
      const to = Number(goal && (less.matches || i === 0 || heat[i - 1] > 0.42));
      heat[i] = less.matches ? to : clamp(heat[i] + Math.sign(to - heat[i]) * dt * 4.2);
    }
    const want = Number(hover !== null);
    lift = Math.abs(want - lift) < 0.01 ? want : mix(lift, want, 1 - Math.exp(-dt * 18));
    if (loose.size) {
      const k = Math.exp(-dt * 5.2);
      for (const i of loose) {
        rest[i] -= dt;
        if (rest[i] > 0) continue;
        off[i * 2] *= k;
        off[i * 2 + 1] *= k;
        if (Math.abs(off[i * 2]) + Math.abs(off[i * 2 + 1]) > 0.04) continue;
        off[i * 2] = off[i * 2 + 1] = 0;
        loose.delete(i);
      }
      gpu?.fill("off", off, true);
    }
    return (
      t > finish + 1.5 &&
      !blown &&
      wave === 999 &&
      night === goal &&
      lift === want &&
      !loose.size &&
      heat.every((one) => one === goal) &&
      time > 0
    );
  };
  const show = (time: number) => {
    const alive = !less.matches && !options.paused;
    for (let i = 0; i < LAMPS; i++) {
      const [x, y] = lampSpot(i);
      const flick = alive
        ? 0.9 + 0.07 * Math.sin(time * 7.1 + i * 1.9) + 0.05 * Math.sin(time * 17.3 + i * 4.1)
        : 1;
      lamps.set([x, y, heat[i] * flick], i * 3);
    }
    gpu?.draw(Math.floor(grains.count * detail), lamps, {
      night,
      time: t,
      wind,
      wave,
      size: clamp((node.width / 600) * 1.62, 1.8, 6) / Math.sqrt(detail),
      pick: hover ?? -5,
      month: hover === null ? -5 : it.ring[hover],
      lift,
    });
    // the lamps are drawn on top
    const s = over.width / 600;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, over.width, over.height);
    if (!gpu) {
      // without WebGL there is no powder, but there is a picture
      c.fillStyle = "#242B34";
      c.fillRect(0, 0, over.width, over.height);
      c.drawImage(picture(shown), 0, 0, over.width, over.height);
    }
    for (let i = 0; i < LAMPS; i++) {
      const [x, y, a] = lampSpot(i);
      const come = ease((t - (finish - 0.9) - i * 0.05) / 0.35);
      if (come <= 0) continue;
      c.setTransform(s, 0, 0, s, over.width / 2, over.height / 2);
      c.translate(x, y);
      c.rotate(a + QUARTER);
      c.scale(come * 0.98, come * 0.98);
      c.globalAlpha = clamp(come * 2) * clamp((1 - wind) * 1.6);
      const sway = alive ? Math.sin(time * 5 + i * 2.1) * 1.5 + Math.sin(time * 13 + i) * 0.7 : 0;
      lamp(c, 1 - night * 0.42 * (1 - heat[i] * 0.55), heat[i], lamps[i * 3 + 2], sway);
      c.globalAlpha = 1;
    }
  };
  const tick = (now: number) => {
    frame = 0;
    if (!seen || !side) return;
    const time = now / 1000;
    const go = (met || t >= finish) && !options.paused;
    const dt = last && go ? clamp(time - last, 0, 0.05) : 0;
    last = time;
    const calm = go ? step(dt, time) : false;
    // flames alone do not need every frame
    if (!calm || time - painted > 0.032) {
      painted = time;
      show(time);
    }
    if (!go || (calm && (!lit || less.matches))) last = before = 0;
    else frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  // ---- a hand. Places are worked out by hand, because a parent may have been scaled
  const choose = (i: number | null) => {
    if (hover === i) return;
    hover = i;
    say();
    wake();
  };
  const spot = (event: PointerEvent) => {
    const { left, top, width, height } = board.getBoundingClientRect();
    return {
      x: ((event.clientX - left) / width - 0.5) * 600,
      y: ((event.clientY - top) / height - 0.5) * 600,
    };
  };
  const dayAt = ({ x, y }: { x: number; y: number }) => {
    const r = Math.hypot(x, y);
    if (r < START || r > END || t < finish - 0.8 || blown) return null;
    const E = edges(it.rings.length);
    const k = Math.max(E.findIndex((e, k) => k > 0 && r <= e) - 1, 0);
    const { places, first, from, to } = it.rings[k];
    const i = Math.floor((((Math.atan2(x, -y) + TAU) % TAU) / TAU) * places) - first + from;
    return i >= from && i < to ? i : null;
  };
  const onBoard = (event: PointerEvent) => {
    if (event.isTrusted) return board.contains(event.target as Node);
    const { x, y } = spot(event);
    return Math.abs(x) < HALF && Math.abs(y) < HALF;
  };
  const up = () => {
    hand = null;
    board.style.cursor = "grab";
  };
  box.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button || options.paused || !onBoard(event)) return;
      if (event.isTrusted) board.setPointerCapture(event.pointerId);
      hand = spot(event);
      board.style.cursor = "grabbing";
      if (event.pointerType === "touch") choose(dayAt(hand));
    },
    { signal },
  );
  box.addEventListener(
    "pointermove",
    (event) => {
      if (options.paused) return;
      const now = spot(event);
      if (!hand) {
        if (event.pointerType !== "touch") choose(onBoard(event) ? dayAt(now) : null);
        return;
      }
      const [dx, dy] = [now.x - hand.x, now.y - hand.y];
      const far = Math.hypot(dx, dy);
      if (far < 1.5) return;
      choose(null);
      // long jumps are walked in steps, so the trail has no holes
      const steps = Math.ceil(far / 9);
      for (let i = 1; i <= steps; i++)
        push(hand.x + (dx * i) / steps, hand.y + (dy * i) / steps, dx / steps, dy / steps);
      hand = now;
    },
    { signal },
  );
  box.addEventListener("pointerup", up, { signal });
  box.addEventListener("pointercancel", up, { signal });
  box.addEventListener(
    "pointerleave",
    (event) => {
      // a finger always leaves, and the day it chose stays
      if (!hand && event.pointerType !== "touch") choose(null);
    },
    { signal },
  );
  board.addEventListener(
    "keydown",
    (event) => {
      const end = it.days.length - 1;
      const by = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowUp: 30,
        ArrowDown: -30,
        Home: -end,
        End: end,
      }[event.key];
      if (event.key === "Escape") return choose(null);
      if (by === undefined || t < finish) return;
      event.preventDefault();
      if (hover === null) choose(event.key === "Home" ? 0 : end);
      else choose(clamp(hover + by, 0, end));
    },
    { signal },
  );
  board.addEventListener("blur", () => choose(null), { signal });
  light.addEventListener(
    "click",
    () => {
      if (options.paused || blown) return;
      if (t < finish) {
        t = finish;
        return refresh();
      }
      lit = !lit;
      mark();
      refresh();
    },
    { signal },
  );
  again.addEventListener(
    "click",
    () => {
      if (options.paused || blown || less.matches) return;
      choose(null);
      blown = true;
      lit = false;
      mark();
      refresh();
    },
    { signal },
  );
  const ring = (one: HTMLElement) => {
    one.addEventListener(
      "focus",
      () => {
        if (one.matches(":focus-visible")) one.style.outline = "2px solid #FFFFFF";
      },
      { signal },
    );
    one.addEventListener("blur", () => (one.style.outline = "none"), { signal });
  };
  powders.replaceChildren(
    ...(Object.keys(POWDERS) as Powder[]).map((powder) => {
      const { name, dots } = POWDERS[powder];
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.powder = powder;
      button.title = name;
      button.setAttribute("aria-label", name);
      button.style.cssText =
        "display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;outline:none;outline-offset:2px;cursor:pointer";
      const parts = dots.map((color, i) => `${color} ${i * 120}deg ${i * 120 + 120}deg`);
      const dot = document.createElement("span");
      dot.style.cssText = `width:28px;height:28px;border-radius:50%;background:conic-gradient(${parts.join()})`;
      button.append(dot);
      button.addEventListener("click", () => recolor(powder), { signal });
      return button;
    }),
  );
  for (const one of [light, again, board, ...(powders.children as HTMLCollectionOf<HTMLElement>)])
    ring(one);

  /** Reads the options again. */
  let days: Day[] | undefined;
  let animate: boolean | undefined;
  let powder: Powder | undefined;
  const update = () => {
    const next = options.days ?? [];
    const fresh = !days || next !== days;
    const anew = fresh || options.animate !== animate || (held && !options.paused);
    if (fresh) {
      it = plan(next.length ? next : blank);
      pictures = new Map();
    }
    days = next;
    animate = options.animate;
    locale = options.locale ?? "en";
    const { title } = options;
    heading.textContent =
      typeof title === "function"
        ? title(it.total)
        : (title ?? `${amount(it.total)} in the last year`);
    if (options.powder !== powder) {
      powder = options.powder;
      if (fresh) shown = powder ?? "green";
      else recolor(powder ?? "green");
    }
    if (fresh) fill();
    if (anew) reset();
    else say();
    refresh();
  };
  const measure = () => {
    // as many pixels as it takes on the screen, also if a parent has scaled it
    const wide = board.getBoundingClientRect().width;
    const px = Math.round(wide * Math.min(devicePixelRatio || 1, 2));
    if (!px || (px === node.width && side)) return;
    side = wide;
    node.width = node.height = over.width = over.height = px;
    fill();
    refresh();
  };
  const size = new ResizeObserver(measure);
  const view = new IntersectionObserver(
    ([entry]) => {
      seen = entry.isIntersecting;
      if (entry.intersectionRatio > 0.25) met = true;
      last = before = 0;
      if (seen) wake();
    },
    { threshold: [0, 0.3] },
  );
  update();
  measure();
  size.observe(board);
  view.observe(board);
  box.addEventListener("refresh", update, { signal });
  less.addEventListener("change", refresh, { signal });
  // the graphics card can be taken away for a while
  node.addEventListener("webglcontextlost", (event) => event.preventDefault(), { signal });
  node.addEventListener(
    "webglcontextrestored",
    () => {
      gpu = studio(node);
      fill();
      refresh();
    },
    { signal },
  );

  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    size.disconnect();
    view.disconnect();
    gpu?.close();
    node.remove();
    over.remove();
    powders.replaceChildren();
  };
}

/* React */

const pill: CSSProperties = {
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
const icon = {
  viewBox: "0 0 24 24",
  width: 24,
  height: 24,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export function CommitRangoli({
  days,
  title,
  unit,
  powder,
  animate = true,
  onDone,
  locale,
  paused = false,
  className,
  style,
}: CommitRangoliOptions & {
  days: Day[];
  className?: string;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLElement>(null);
  // The rangoli reads this as it is made.
  const live = useRef<CommitRangoliOptions>({});
  useEffect(() => {
    const words = { title, unit, locale };
    Object.assign(live.current, { days, powder, animate, onDone, paused, ...words });
  });
  useEffect(() => mountCommitRangoli(box.current!, live.current), []);
  const [one, many] = unit ?? [];
  // A function is often a new one each time, so it is read again when something else changes.
  const words = typeof title === "string" ? title : undefined;
  useEffect(() => {
    box.current!.dispatchEvent(new Event("refresh"));
  }, [days, words, one, many, powder, animate, locale, paused]);
  return (
    <section
      ref={box}
      data-slot="commit-rangoli"
      aria-label="Contributions"
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: 600,
        maxWidth: "100%",
        overflow: "hidden",
        borderRadius: 16,
        background: "#0D1117",
        color: "#C5CED8",
        fontSize: 15,
        fontWeight: 400,
        lineHeight: 1.4,
        letterSpacing: "normal",
        textAlign: "left",
        userSelect: "none",
        WebkitUserSelect: "none",
        ...style,
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", gap: 8, padding: "14px 16px 14px 20px" }}
      >
        <div
          data-title=""
          style={{ flex: 1, minWidth: 0, color: "#FFFFFF", fontSize: 18, fontWeight: 700 }}
        />
        <button
          type="button"
          data-light=""
          aria-label="Light the lamps"
          aria-pressed="false"
          style={pill}
        >
          <svg {...icon}>
            <path d="M12 3c2.600 2.800 3.400 4.600 3.400 6.200a3.400 3.400 0 0 1-6.800 0C8.600 7.600 9.400 5.800 12 3z" />
            <path d="M3.500 14.500h17c-.6 3.800-4 6-8.500 6s-7.900-2.200-8.500-6z" />
          </svg>
        </button>
        <button type="button" data-again="" aria-label="Make it again" style={pill}>
          <svg {...icon}>
            <path d="M5 12a7 7 0 1 0 2.300-5.200M5 4.500v4h4" />
          </svg>
        </button>
      </div>
      <div
        data-board=""
        role="slider"
        tabIndex={0}
        aria-label="Days of the year"
        aria-valuemin={1}
        aria-valuenow={1}
        style={{
          position: "relative",
          aspectRatio: "1",
          overflow: "hidden",
          outline: "none",
          outlineOffset: -2,
          background: "#242B34",
          cursor: "grab",
          touchAction: "pan-y",
        }}
      />
      <div
        style={{
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          gap: 16,
          minHeight: 76,
          padding: "12px 20px",
        }}
      >
        <div data-facts="" style={{ flex: 1, minWidth: 0 }} />
        <div data-powders="" role="group" aria-label="Powder" style={{ display: "flex", gap: 4 }} />
      </div>
    </section>
  );
}
