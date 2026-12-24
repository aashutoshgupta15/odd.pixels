"use client";

// Commit skyline from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useId, useRef, useState } from "react";

/** `date` is YYYY-MM-DD. */
export type Day = { date: string; count: number };
export type SkylineRange = "year" | "month" | "week";

interface CommitSkylineOptions {
  /** One entry for each day, oldest first, without gaps. */
  days?: Day[];
  /** Leave it out to go by the radio button that is checked. */
  range?: SkylineRange;
  /** Called when someone switches, unless `range` is set. */
  onRangeChange?: (range: SkylineRange) => void;
  /** Called with the day someone picks. */
  onDayClick?: (day: Day) => void;
  /** What is counted: one of them, and many. */
  unit?: [one: string, many: string];
  title?: (total: number, range: SkylineRange) => string;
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

/** One lit or dark room. In a year it is a day, in a month or a week it is a contribution. */
type Floor = {
  index: number;
  level: number;
  x: number;
  w: number;
  y: number;
  h: number;
  on: number;
};
type House = {
  x: number;
  w: number;
  top: number;
  floors: Floor[];
  date: string;
  index: number;
  kind: number;
  seed: number;
  best: boolean;
};

// each level of light: the top of a room, the bottom, and the shapes in front of it
const LIGHTS: [string, string, string][] = [
  ["#17683D", "#0B3D25", "#06241A"],
  ["#2BB457", "#12703A", "#073820"],
  ["#66E584", "#22A84C", "#0A5429"],
  ["#DBFFCF", "#63E983", "#15733A"],
];
const FLOOR = [9, 14, 20, 28, 37]; // how tall a day is
const PAD = 26;
const SKY = 366; // the street
const H = 530;
const TAU = Math.PI * 2;
const DAYS: Record<SkylineRange, number> = { year: Infinity, month: 30, week: 7 };
type Pen = CanvasRenderingContext2D;

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return x - Math.floor(x);
};
const at = (date: string) => new Date(`${date}T12:00:00`);

/** Works out every building. The power reaches them from the left, after they have risen. */
function plan(days: Day[], width: number, range: SkylineRange) {
  // level 0 to 4, by quarters of the busiest usual day, so one wild day doesn't turn off the rest
  const busy = days
    .map((day) => day.count)
    .filter(Boolean)
    .sort((a, b) => a - b);
  const usual = busy[Math.floor(busy.length * 0.95)] || 1;
  const level = (count: number) => (count ? clamp(Math.ceil((count / usual) * 4), 1, 4) : 0);
  const all = days.map((day, index) => ({ ...day, index }));
  const yearly = range === "year";
  const groups: (typeof all)[] = [];
  if (yearly)
    all.forEach((day) =>
      !groups.length || at(day.date).getDay() === 0
        ? groups.push([day])
        : groups[groups.length - 1].push(day),
    );
  else all.slice(-DAYS[range]).forEach((day) => groups.push([day]));

  const least = { year: 13.4, month: 24, week: 44 }[range];
  const room = Math.max(width, PAD * 2 + groups.length * least);
  const wide = (room - PAD * 2) / Math.max(groups.length, 1);
  const gap = { year: 1.4, month: 3.4, week: Math.min(wide * 0.13, 15) }[range];
  const span = { year: 2.3, month: 1.7, week: 1.2 }[range];
  const totals = groups.map((group) => group.reduce((sum, day) => sum + day.count, 0));
  const most = Math.max(...totals, 0);
  const best = totals.indexOf(most);
  // a day in a month: one window for each contribution, or for a few of them on a very busy one
  const cols = range === "month" ? 2 : Math.max(Math.round((wide - gap) / 20), 2);
  const tall = range === "month" ? 18 : 30;
  const per = yearly ? 1 : Math.max(Math.ceil(most / (cols * (range === "month" ? 11 : 6))), 1);

  const houses = groups.map((group, i): House => {
    const [x, w] = [PAD + i * wide + gap / 2, wide - gap];
    const floors: Floor[] = [];
    const wait = (n: number) => 0.75 + (i / groups.length) * span + rnd(n * 1.7) * 0.34;
    let y = SKY - 14;
    if (yearly)
      for (const day of [...group].reverse()) {
        const h = FLOOR[level(day.count)];
        y -= h;
        floors.unshift({
          index: day.index,
          level: level(day.count),
          x,
          w,
          y,
          h,
          on: wait(day.index),
        });
      }
    else {
      const [day] = group;
      const lit = Math.ceil(day.count / per);
      const rows = Math.max(Math.ceil(lit / cols), 1) + 1;
      const cells = Array.from({ length: rows * cols }, (_, k) => k).sort(
        (a, b) => rnd(a * 3.7 + i * 11) - rnd(b * 3.7 + i * 11),
      );
      const on = new Set(cells.slice(0, lit));
      const one = (w - 1) / cols;
      for (let r = 0; r < rows; r++) {
        y -= tall;
        for (let k = 0; k < cols; k++) {
          const n = r * cols + k;
          const light = on.has(n)
            ? clamp(Math.max(level(day.count), 2) + Math.round(rnd(n * 2.3 + i) * 1.8 - 0.6), 2, 4)
            : 0;
          floors.push({
            index: day.index,
            level: light,
            x: x + 0.5 + k * one,
            w: one,
            y,
            h: tall,
            on: wait(n + i * 40),
          });
        }
      }
    }
    return {
      x,
      w,
      top: y - 5,
      floors,
      date: group[0].date,
      index: group[0].index,
      kind: Math.floor(rnd(yearly ? i * 3.1 : i * 7.13 + 2.4) * 7),
      seed: i,
      best: i === best && most > 0,
    };
  });
  return { houses, room, wide, span, per, range };
}

const sheet = (w: number, h: number, dpr: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * dpr);
  canvas.height = Math.ceil(h * dpr);
  const c = canvas.getContext("2d")!;
  c.scale(dpr, dpr);
  return [canvas, c] as const;
};

class City {
  houses: House[] = [];
  room = 0;
  wide = 0;
  /** How long the lights need to cross the city. */
  span = 2.3;
  /** Contributions for each window. */
  per = 1;
  range: SkylineRange = "year";
  private rise = 0;
  chosen = -1;
  /** With reduced motion: the finished city, and nothing moves. */
  calm = false;
  paused = false;
  /** Nobody has seen it yet, so nothing is built. */
  waiting = true;
  font = "sans-serif";
  seen = false;
  time = 0;
  /** Seconds since the switch, or -1 in a power cut. */
  power = 0;
  /** Runs on every frame. */
  onPower: (seconds: number) => void = () => {};
  private dpr = 1;
  private art: Record<
    "back" | "far" | "walls" | "lit" | "bloom" | "bank" | "bankLit" | "curtain" | "soft",
    HTMLCanvasElement
  > | null = null;
  private view = document.createElement("canvas");
  private frame = 0;
  private last = 0;
  private glow = new Map<number, number>();
  private lamps: number[] = [];
  private moon = { x: 0, y: 92, left: true };
  private locale?: string;

  constructor(
    private canvas: HTMLCanvasElement,
    private c: Pen,
  ) {}

  build(days: Day[], width: number, range: SkylineRange, locale?: string) {
    this.locale = locale;
    Object.assign(this, plan(days, width, range));
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    for (const canvas of [this.canvas, this.view]) {
      canvas.width = Math.ceil(this.room * this.dpr);
      canvas.height = Math.ceil((canvas === this.view ? SKY : H) * this.dpr);
    }
    this.canvas.style.width = `${this.room}px`;
    const best = this.houses.find((house) => house.best);
    const left = !!best && best.x > this.room / 2;
    this.moon = { x: this.room * (left ? 0.2 : 0.8), y: 92, left }; // away from the tower
    this.lamps = [];
    for (let x = PAD + 20; x < this.room - PAD; x += 62) this.lamps.push(x);
    const lit = this.paintRooms();
    this.art = {
      back: this.paintSky(),
      far: this.paintFar(),
      walls: this.paintWalls(),
      lit,
      bloom: this.blur(lit),
      curtain: this.paintCurtain(),
      soft: sheet(this.room, SKY, 0.6)[0],
      ...this.paintBank(),
    };
    this.wake();
  }
  private get still() {
    return this.calm || this.paused;
  }
  /** New buildings come up from the ground, then the lights. */
  raise() {
    this.waiting = false;
    this.rise = this.still ? 9 : 0;
    this.restart();
  }
  restart() {
    this.power = this.still ? 99 : 0;
    this.wake();
  }
  wake() {
    if (this.frame || !this.seen || !this.room) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }
  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
  /** The day under a point, or the nearest floor of that building. */
  find(x: number, y: number) {
    const house = this.houses[clamp(Math.floor((x - PAD) / this.wide), 0, this.houses.length - 1)];
    if (!house || x < PAD - 6 || x > this.room - PAD + 6 || y < house.top - 46 || y > SKY + 6)
      return -1;
    if (this.range !== "year") return house.index;
    return (
      house.floors.find((floor) => y < floor.y + floor.h) ?? house.floors[house.floors.length - 1]
    ).index;
  }
  /** What to point at for a day: its floor in a year, its whole building otherwise. */
  spot(index: number) {
    for (const house of this.houses) {
      const floor =
        this.range === "year"
          ? house.floors.find((one) => one.index === index)
          : house.index === index && house.floors[0];
      if (floor)
        return {
          house,
          floor,
          y: this.range === "year" ? floor.y : house.top - (house.best ? 50 : 14),
        };
    }
    return null;
  }

  // ---- everything that stands still is painted once
  private paintSky() {
    const [art, c] = sheet(this.room, SKY, this.dpr);
    const w = this.room;
    const sky = c.createLinearGradient(0, 0, 0, SKY);
    for (const [t, color] of [
      [0, "#0D1117"],
      [0.3, "#0C1626"],
      [0.58, "#0E2A3D"],
      [0.8, "#14505A"],
      [1, "#2B8C6E"],
    ] as const)
      sky.addColorStop(t, color);
    c.fillStyle = sky;
    c.fillRect(0, 0, w, SKY);
    for (let i = 0; i < w / 3.4; i++) {
      const y = rnd(i * 2.3) ** 1.5 * 230;
      const x = rnd(i * 7.7) * w;
      const big = rnd(i * 5.1);
      const r = big > 0.97 ? 1.35 : big > 0.85 ? 0.85 : 0.5;
      c.fillStyle = `rgba(${big > 0.6 ? "214,238,255" : "255,240,214"},${(0.3 + rnd(i) * 0.6) * (1 - y / 260)})`;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
      if (r > 1) {
        c.fillStyle = `rgba(214,238,255,${0.24 * (1 - y / 260)})`;
        c.fillRect(x - 5, y - 0.25, 10, 0.5);
        c.fillRect(x - 0.25, y - 5, 0.5, 10);
      }
    }
    const { x, y } = this.moon;
    const halo = c.createRadialGradient(x, y, 20, x, y, 92);
    halo.addColorStop(0, "rgba(206,255,228,.34)");
    halo.addColorStop(0.25, "rgba(170,240,215,.12)");
    halo.addColorStop(1, "rgba(150,230,210,0)");
    c.fillStyle = halo;
    c.fillRect(x - 92, 0, 184, 184);
    c.save();
    c.beginPath();
    c.arc(x, y, 27, 0, TAU);
    c.clip();
    const ball = c.createRadialGradient(x - 9, y - 10, 3, x, y, 32);
    ball.addColorStop(0, "#FFFFFF");
    ball.addColorStop(0.6, "#E4F6EA");
    ball.addColorStop(1, "#A9CFC4");
    c.fillStyle = ball;
    c.fillRect(x - 30, y - 30, 60, 60);
    for (const [dx, dy, r] of [
      [-9, -5, 7],
      [6, 3, 9],
      [-5, 13, 5],
      [12, -13, 4],
      [-17, 8, 3.4],
      [2, -17, 3],
      [17, 11, 4],
    ]) {
      const pit = c.createRadialGradient(
        x + dx - r * 0.25,
        y + dy - r * 0.3,
        r * 0.1,
        x + dx,
        y + dy,
        r,
      );
      pit.addColorStop(0, "rgba(112,158,152,.42)");
      pit.addColorStop(0.75, "rgba(112,158,152,.26)");
      pit.addColorStop(1, "rgba(112,158,152,0)");
      c.fillStyle = pit;
      c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
    c.restore();
    // long thin clouds, built up from soft puffs
    for (const [cx, cy, long, strong] of [
      [x + 4, y + 17, 96, 0.5],
      [x - 48, y + 26, 66, 0.4],
      [w * 0.52, 66, 150, 0.2],
      [w * 0.88, 150, 120, 0.22],
      [w * 0.05, 176, 110, 0.22],
    ]) {
      for (let i = 0; i < 26; i++) {
        const t = rnd(i * 3.3 + cx) * 2 - 1;
        const r = 15 * (1 - t * t) + 5;
        c.save();
        c.translate(cx + t * long, cy + (rnd(i * 7.1) - 0.5) * 7);
        c.scale(3.4, 0.42);
        const puff = c.createRadialGradient(0, 0, 0, 0, 0, r);
        puff.addColorStop(0, `rgba(22,48,66,${strong * 0.4})`);
        puff.addColorStop(1, "rgba(22,48,66,0)");
        c.fillStyle = puff;
        c.fillRect(-r, -r, r * 2, r * 2);
        c.restore();
      }
    }
    return art;
  }

  /** Three rows of a city further away, each paler and deeper in the mist. */
  private paintFar() {
    const [art, c] = sheet(this.room, SKY, this.dpr);
    const w = this.room;
    const rows = [
      { color: "#1E6A69", foot: "#2B8C6E", tall: 150, wide: 24, light: 0.2 },
      { color: "#144C54", foot: "#226F62", tall: 112, wide: 19, light: 0.34 },
      { color: "#0E323D", foot: "#174F4F", tall: 78, wide: 17, light: 0.5 },
    ];
    rows.forEach((row, k) => {
      const wall = c.createLinearGradient(0, SKY - row.tall, 0, SKY);
      wall.addColorStop(0, row.color);
      wall.addColorStop(1, row.foot);
      let x = -12;
      for (let i = k * 100; x < w + 12; i++) {
        const wide = row.wide * (0.6 + rnd(i * 1.9) * 1.1);
        const high = row.tall * (0.35 + rnd(i * 2.7) ** 1.6 * 0.68);
        const top = SKY - high;
        c.fillStyle = wall;
        c.fillRect(x, top, wide, high);
        const roof = rnd(i * 4.4);
        if (roof > 0.8) {
          c.beginPath();
          c.moveTo(x + wide * 0.3, top);
          c.lineTo(x + wide / 2, top - 22);
          c.lineTo(x + wide * 0.7, top);
          c.fill();
        } else if (roof > 0.62) c.fillRect(x + wide * 0.22, top - 7, wide * 0.56, 7);
        else if (roof > 0.52) {
          c.beginPath();
          c.arc(x + wide / 2, top, wide * 0.36, Math.PI, 0);
          c.fill();
        }
        for (let y = top + 5; y < SKY - 22; y += 5.4)
          for (let q = x + 3; q < x + wide - 3; q += 4.4)
            if (rnd(q * 1.31 + y * 2.17) > 0.78) {
              c.fillStyle =
                rnd(q + y) > 0.86
                  ? `rgba(255,226,160,${row.light})`
                  : `rgba(176,255,204,${row.light})`;
              c.fillRect(q, y, 1.6, 2.2);
            }
        x += wide + rnd(i * 6) * 3;
      }
      const mist = c.createLinearGradient(0, SKY - row.tall * 0.9, 0, SKY);
      mist.addColorStop(0, "rgba(43,140,110,0)");
      mist.addColorStop(1, `rgba(52,150,120,${0.4 - k * 0.08})`);
      c.fillStyle = mist;
      c.fillRect(0, SKY - row.tall, w, row.tall);
    });
    return art;
  }

  private look(seed: number) {
    return Math.floor(rnd(seed * 4.7 + 1) * 5);
  }
  /** Where the glass is on a floor, for each style of building. */
  private panes(house: House, floor: Floor): [number, number, number, number][] {
    const { x, w } = floor;
    const big = this.range === "week" ? 1.6 : this.range === "month" ? 0.8 : 0;
    const [y, h] = [floor.y + 2.2 + big, floor.h - 4.4 - big * 2];
    const style = this.look(house.seed);
    if (style === 1) {
      const one = (w - 6) / 3;
      return [0, 1, 2].map((i) => [x + 2 + i * (one + 1), y, one, h]);
    }
    if (style === 3) return [[x + 1.5, y - 0.7, w - 3, h + 1.4]];
    const inset = style === 2 ? 2.8 : 2.2;
    const one = (w - inset * 2 - 1.3) / 2;
    return [0, 1].map((i) => [x + inset + i * (one + 1.3), y, one, h]);
  }
  private pane(c: Pen, [x, y, w, h]: [number, number, number, number], style: number) {
    c.beginPath();
    if (style === 2) c.roundRect(x, y, w, h, [w / 2, w / 2, 0.4, 0.4]);
    else c.roundRect(x, y, w, h, 0.5);
  }

  private paintWalls() {
    const [art, c] = sheet(this.room, SKY, this.dpr);
    // slate, plum, teal, brick and ink, so that neighbours stand apart
    const tones = [
      ["#2A3646", "#151D28"],
      ["#33304A", "#1A1828"],
      ["#1F3E47", "#101F27"],
      ["#43303A", "#211820"],
      ["#263040", "#111720"],
      ["#2C4040", "#162222"],
    ];
    this.houses.forEach((house, n) => {
      const { x, w, top, seed, best } = house;
      const tone = tones[(Math.floor(rnd(seed * 5.3) * 3) * 2 + (n % 2) + n) % tones.length];
      const style = this.look(seed);
      const mid = x + w / 2;
      const wall = c.createLinearGradient(0, top - 10, 0, SKY);
      wall.addColorStop(0, tone[0]);
      wall.addColorStop(1, tone[1]);
      c.fillStyle = wall;
      c.fillRect(x, top, w, SKY - top);
      // a wide building carries bigger things on its roof
      const size = best || house.kind % 4 === 0 || house.kind > 4 ? 1 : clamp(w / 15, 1, 2);
      c.save();
      c.translate(mid, top);
      c.scale(size, size);
      c.translate(-mid, -top);
      this.roof(c, { ...house, w: w / size, x: mid - w / size / 2 }, tone, wall, mid);
      c.restore();

      // stone, brick or steel
      if (style === 0 || style === 2)
        for (let i = 0; i < (SKY - top) * w * 0.04; i++) {
          c.fillStyle = rnd(i * 1.7 + seed) > 0.5 ? "rgba(255,255,255,.045)" : "rgba(0,0,0,.13)";
          c.fillRect(
            x + 0.6 + rnd(i * 3.1 + seed) * (w - 3),
            top + rnd(i * 5.9 + seed) * (SKY - top - 16),
            2,
            0.8,
          );
        }
      for (const floor of house.floors) {
        c.fillStyle = "rgba(0,0,0,.26)";
        c.fillRect(floor.x, floor.y + floor.h - 0.5, floor.w, 0.9);
        c.fillStyle = "rgba(200,235,240,.09)";
        c.fillRect(floor.x, floor.y + floor.h + 0.4, floor.w, 0.5);
        for (const pane of this.panes(house, floor)) {
          const [px, py, pw, ph] = pane;
          c.fillStyle = "rgba(0,0,0,.42)";
          c.fillRect(px - 0.6, py - 0.6, pw + 1.2, ph + 1.6);
          const glass = c.createLinearGradient(px, py, px + pw, py + ph);
          glass.addColorStop(0, "#1B3442");
          glass.addColorStop(0.5, "#0C1820");
          glass.addColorStop(1, "#11242C");
          this.pane(c, pane, style);
          c.fillStyle = glass;
          c.fill();
          c.fillStyle = "rgba(210,240,240,.16)";
          c.fillRect(px - 0.7, py + ph + 0.5, pw + 1.4, 0.7);
        }
        // a balcony, or an air cooler that drips
        if (style === 0 && floor.h > 17 && rnd(floor.on * 29) > 0.45) {
          c.strokeStyle = "rgba(196,226,232,.4)";
          c.lineWidth = 0.6;
          c.beginPath();
          const by = floor.y + floor.h - 1;
          c.moveTo(floor.x + 0.6, by - 4.4);
          c.lineTo(floor.x + floor.w - 0.6, by - 4.4);
          for (let q = floor.x + 1; q < floor.x + floor.w; q += 1.9) {
            c.moveTo(q, by - 4.4);
            c.lineTo(q, by);
          }
          c.stroke();
        } else if (style === 4 && rnd(floor.on * 61) > 0.72) {
          c.fillStyle = "#8396A3";
          c.fillRect(floor.x + floor.w - 4.8, floor.y + floor.h - 4.4, 3.8, 2.8);
          c.fillStyle = "#3C4A55";
          c.fillRect(floor.x + floor.w - 4.2, floor.y + floor.h - 3.7, 2.6, 0.5);
          c.fillRect(floor.x + floor.w - 4.2, floor.y + floor.h - 2.7, 2.6, 0.5);
        }
      }
      // moonlight on one side, shade on the other
      const round = c.createLinearGradient(x, 0, x + w, 0);
      const [bright, shade] = ["rgba(190,240,232,.26)", "rgba(2,6,12,.46)"];
      round.addColorStop(0, this.moon.left ? bright : shade);
      round.addColorStop(0.16, "rgba(20,40,50,0)");
      round.addColorStop(0.72, "rgba(4,8,14,.06)");
      round.addColorStop(1, this.moon.left ? shade : bright);
      c.fillStyle = round;
      c.fillRect(x, top, w, SKY - top);
      c.fillStyle = "rgba(214,246,240,.5)";
      if (!best) c.fillRect(x - 0.4, top - 0.4, w + 0.8, 0.9);
      // the street door
      c.fillStyle = "#070B10";
      c.fillRect(x + 1, SKY - 12, w - 2, 12);
      const awning = [
        ["#C8453B", "#F3E7D3"],
        ["#1F8A57", "#F3E7D3"],
        ["#2F5DA8", "#F3E7D3"],
        ["#D79A2B", "#5A2A1A"],
      ][seed % 4];
      const stripes = Math.round(w / 2.2);
      for (let q = 0; q < stripes; q++) {
        c.fillStyle = awning[q % 2];
        c.beginPath();
        c.moveTo(x + 0.6 + (q * (w - 1.2)) / stripes, SKY - 14);
        c.lineTo(x + 0.6 + ((q + 1) * (w - 1.2)) / stripes, SKY - 14);
        c.lineTo(x + ((q + 1) * w) / stripes, SKY - 10.4);
        c.lineTo(x + (q * w) / stripes, SKY - 10.4);
        c.fill();
      }
      c.fillStyle = "rgba(4,10,16,.42)";
      c.fillRect(x, SKY - 14, w, 3.6);
    });
    return art;
  }

  private roof(
    c: Pen,
    { x, w, top, kind, best }: House,
    tone: string[],
    wall: CanvasGradient,
    mid: number,
  ) {
    c.fillStyle = tone[0];
    const block = (inset: number, y: number, h: number) => {
      c.fillStyle = tone[0];
      c.fillRect(x + inset, y, w - inset * 2, h);
      c.fillStyle = "rgba(214,246,240,.34)";
      c.fillRect(x + inset, y, w - inset * 2, 0.7);
      c.fillStyle = "rgba(2,6,12,.34)";
      if (this.moon.left) c.fillRect(x + w - inset - 2, y, 2, h);
      else c.fillRect(x + inset, y, 2, h);
    };
    if (best) {
      block(1.4, top - 7, 7);
      block(3, top - 15, 8);
      const spire = c.createLinearGradient(mid - 4, 0, mid + 4, 0);
      spire.addColorStop(this.moon.left ? 0 : 1, "#9CC6C6");
      spire.addColorStop(this.moon.left ? 1 : 0, "#1B2733");
      c.fillStyle = spire;
      c.beginPath();
      c.moveTo(mid - 3.6, top - 15);
      c.lineTo(mid - 0.6, top - 44);
      c.lineTo(mid + 0.6, top - 44);
      c.lineTo(mid + 3.6, top - 15);
      c.fill();
      c.fillStyle = "#D6F0EA";
      for (const y of [22, 29, 36])
        c.fillRect(mid - 2.6 + (y - 22) * 0.09, top - y, 5.2 - (y - 22) * 0.18, 0.8);
      return;
    }
    if (kind === 0) {
      // stairs to the roof, and a line of washing
      block(w * 0.52, top - 6.5, 6.5);
      c.strokeStyle = "rgba(200,225,230,.6)";
      c.lineWidth = 0.4;
      c.beginPath();
      c.moveTo(x + 0.8, top - 5.4);
      c.lineTo(x + w * 0.52, top - 4.8);
      c.stroke();
      ["#F3E7D3", "#C8453B", "#7FB6D8"].forEach((color, i) => {
        c.fillStyle = color;
        c.fillRect(x + 1.4 + i * 1.9, top - 5.2, 1.4, 2.6);
      });
      c.fillStyle = "#33424E";
      c.fillRect(x + 0.6, top - 5.6, 0.5, 5.6);
    } else if (kind === 1) {
      // a water tank on legs
      c.strokeStyle = "#1A242D";
      c.lineWidth = 0.7;
      c.beginPath();
      c.moveTo(mid - 3.4, top);
      c.lineTo(mid - 2.8, top - 5);
      c.moveTo(mid + 3.4, top);
      c.lineTo(mid + 2.8, top - 5);
      c.moveTo(mid - 3.2, top - 1);
      c.lineTo(mid + 2.9, top - 4.4);
      c.stroke();
      const wood = c.createLinearGradient(mid - 4, 0, mid + 4, 0);
      wood.addColorStop(this.moon.left ? 0 : 1, "#9A7356");
      wood.addColorStop(this.moon.left ? 1 : 0, "#38261F");
      c.fillStyle = wood;
      c.fillRect(mid - 3.9, top - 12.4, 7.8, 7.6);
      c.beginPath();
      c.moveTo(mid - 4.7, top - 12.4);
      c.lineTo(mid, top - 16.4);
      c.lineTo(mid + 4.7, top - 12.4);
      c.fill();
      c.fillStyle = "rgba(0,0,0,.34)";
      c.fillRect(mid - 3.9, top - 10.2, 7.8, 0.5);
      c.fillRect(mid - 3.9, top - 7.2, 7.8, 0.5);
    } else if (kind === 2) {
      c.strokeStyle = "#7E939E";
      c.lineWidth = 0.7;
      c.beginPath();
      c.moveTo(mid - 2.6, top);
      c.lineTo(mid, top - 21);
      c.lineTo(mid + 2.6, top);
      for (const y of [4, 8.4, 12.6]) {
        c.moveTo(mid - 2.6 + y * 0.124, top - y);
        c.lineTo(mid + 2.6 - y * 0.124, top - y - 3);
      }
      c.stroke();
    } else if (kind === 3) {
      // a dome with ribs
      const dome = c.createRadialGradient(
        mid + (this.moon.left ? -2.4 : 2.4),
        top - 4,
        0.5,
        mid,
        top,
        w * 0.5,
      );
      dome.addColorStop(0, "#A7DCCB");
      dome.addColorStop(0.5, "#3C8074");
      dome.addColorStop(1, "#173A3B");
      c.fillStyle = dome;
      c.beginPath();
      c.ellipse(mid, top + 0.4, w * 0.42, Math.min(w * 0.52, 17), 0, Math.PI, 0);
      c.fill();
      c.fillStyle = "#D6F0EA";
      c.fillRect(mid - 0.4, top - Math.min(w * 0.52, 17) - 4.6, 0.8, 5);
    } else if (kind === 4) {
      block(1.8, top - 5, 5);
      block(3.6, top - 9.4, 4.4);
    } else if (kind === 5) {
      // a gable
      c.fillStyle = wall;
      c.beginPath();
      c.moveTo(x - 0.6, top + 0.4);
      c.lineTo(mid, top - 8.4 - Math.min(w * 0.1, 9));
      c.lineTo(x + w + 0.6, top + 0.4);
      c.fill();
      c.strokeStyle = "rgba(214,246,240,.5)";
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(x - 0.6, top + 0.4);
      c.lineTo(mid, top - 8.4 - Math.min(w * 0.1, 9));
      c.stroke();
    } else {
      // a garden
      for (let i = 0; i < w / 1.7; i++) {
        c.fillStyle = ["#1E5B3C", "#2C7A4B", "#174A33"][i % 3];
        c.beginPath();
        c.arc(
          x + 1.6 + i * 1.7 * ((w - 3) / w),
          top - 1.4 - rnd(i + x) * 2.6,
          2 + rnd(i * 3 + x) * 1.1,
          0,
          TAU,
        );
        c.fill();
      }
    }
  }

  /** Every room with its light on. A dark city borrows from this picture, one window at a time. */
  private paintRooms() {
    const [art, c] = sheet(this.room, SKY, this.dpr);
    for (const house of this.houses) {
      const style = this.look(house.seed);
      for (const floor of house.floors) {
        if (!floor.level) continue;
        const key = floor.on * 97;
        const [high, low, deep] = LIGHTS[floor.level - 1];
        const panes = this.panes(house, floor);
        const left = panes[0][0];
        const wide = panes[panes.length - 1][0] + panes[panes.length - 1][2] - left;
        const [, y, , h] = panes[0];
        c.save();
        c.beginPath();
        for (const [px, py, pw, ph] of panes)
          if (style === 2) c.roundRect(px, py, pw, ph, [pw / 2, pw / 2, 0.4, 0.4]);
          else c.rect(px, py, pw, ph);
        c.clip();
        const air = c.createLinearGradient(0, y, 0, y + h);
        air.addColorStop(0, high);
        air.addColorStop(1, low);
        c.fillStyle = air;
        c.fillRect(left, y, wide, h);
        // the lamp of the room
        const lx = left + wide * (0.25 + rnd(key * 1.3) * 0.5);
        const lamp = c.createRadialGradient(
          lx,
          y + h * 0.28,
          0,
          lx,
          y + h * 0.28,
          Math.max(h * 0.62, 6),
        );
        lamp.addColorStop(0, `rgba(255,255,240,${0.25 + floor.level * 0.16})`);
        lamp.addColorStop(1, "rgba(255,255,240,0)");
        c.fillStyle = lamp;
        c.fillRect(left, y, wide, h);
        c.fillStyle = deep;
        const inside = rnd(key * 9.7);
        const foot = y + h;
        if (h > 9) {
          if (inside < 0.2) {
            // someone at a desk, screen on
            const px = left + wide * 0.34;
            c.beginPath();
            c.arc(px, foot - 6.4, 1.55, 0, TAU);
            c.fill();
            c.beginPath();
            c.roundRect(px - 2, foot - 4.8, 4, 5, [1.6, 1.6, 0, 0]);
            c.fill();
            c.fillRect(px + 2, foot - 2.4, wide, 0.8);
            c.fillStyle = "#F4FFF4";
            c.fillRect(px + 3, foot - 4.8, 2.6, 2.2);
          } else if (inside < 0.34) {
            // a plant in the window
            c.fillRect(lx - 1.2, foot - 2.4, 2.4, 2.4);
            for (const [dx, dy] of [
              [-1.8, -4],
              [0, -5.6],
              [1.8, -4],
            ]) {
              c.beginPath();
              c.ellipse(lx + dx, foot + dy, 0.85, 2.1, dx * 0.3, 0, TAU);
              c.fill();
            }
          } else if (inside < 0.5) {
            // shelves
            for (let q = foot - 3; q > y + h * 0.42; q -= 4) {
              c.fillRect(left, q, wide, 0.6);
              for (let b = 0; b < 7; b++)
                if (rnd(b + q + key) > 0.35)
                  c.fillRect(left + 0.5 + b * 1.5, q - 1.4 - rnd(b * 3 + q) * 1.1, 0.95, 2.6);
            }
          } else if (inside < 0.64) {
            // curtains
            c.globalAlpha = 0.6;
            for (const way of [1, -1]) {
              const edge = way > 0 ? left : left + wide;
              c.beginPath();
              c.moveTo(edge, y);
              c.lineTo(edge + way * wide * 0.36, y);
              c.quadraticCurveTo(
                edge + way * wide * 0.26,
                y + h * 0.6,
                edge + way * wide * 0.12,
                foot,
              );
              c.lineTo(edge, foot);
              c.fill();
            }
            c.globalAlpha = 1;
          } else if (inside < 0.72) {
            // a cat
            c.beginPath();
            c.ellipse(lx, foot - 1.9, 1.7, 2.2, 0, 0, TAU);
            c.arc(lx, foot - 4.6, 1.25, 0, TAU);
            c.fill();
            c.fillRect(lx - 1.2, foot - 6.4, 0.8, 1.2);
            c.fillRect(lx + 0.4, foot - 6.4, 0.8, 1.2);
          }
        }
        if (inside > 0.72 && inside < 0.88) {
          // blinds, half down
          c.globalAlpha = 0.5;
          for (let q = y + 0.6; q < y + h * (0.3 + rnd(key * 4) * 0.35); q += 1.7)
            c.fillRect(left, q, wide, 0.75);
          c.globalAlpha = 1;
        }
        c.restore();
        // thin bars and a bright sill
        c.fillStyle = "rgba(6,16,20,.8)";
        if (style === 3)
          for (let q = 1; q < 4; q++) c.fillRect(left + (wide * q) / 4 - 0.25, y, 0.5, h);
        if (style === 4 && h > 11)
          for (const [px, , pw] of panes) c.fillRect(px, y + h * 0.42, pw, 0.6);
        c.fillStyle = high;
        c.globalAlpha = 0.42;
        c.fillRect(left - 0.8, y + h + 0.5, wide + 1.6, 0.8);
        c.globalAlpha = 1;
      }
    }
    return art;
  }

  /** Light that spills into the air: the rooms, made small and large again. */
  private blur(from: HTMLCanvasElement) {
    let now = from;
    for (const k of [0.5, 0.25, 0.125]) {
      const [next, c] = sheet(this.room, SKY, k);
      c.imageSmoothingQuality = "high";
      c.drawImage(now, 0, 0, this.room, SKY);
      now = next;
    }
    const [art, c] = sheet(this.room, SKY, 0.125);
    // a few shifted copies make it round
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 16; i++) {
      const [a, r] = [(i / 16) * TAU, i % 2 ? 5 : 11];
      c.globalAlpha = i % 2 ? 0.12 : 0.07;
      c.drawImage(now, Math.cos(a) * r, Math.sin(a) * r, this.room, SKY);
    }
    return art;
  }

  private paintCurtain() {
    const [art, c] = sheet(2, 128, 1);
    const g = c.createLinearGradient(0, 0, 0, 128);
    for (const [t, color] of [
      [0, "rgba(120,110,255,0)"],
      [0.35, "rgba(70,190,200,.16)"],
      [0.75, "rgba(70,240,140,.5)"],
      [0.93, "rgba(170,255,180,.75)"],
      [1, "rgba(120,255,160,0)"],
    ] as const)
      g.addColorStop(t, color);
    c.fillStyle = g;
    c.fillRect(0, 0, 2, 128);
    return art;
  }

  /** The bank of the river: a wall, a rail, trees and lamps. */
  private paintBank() {
    const tall = 80;
    const [bank, c] = sheet(this.room, tall, this.dpr);
    const [bankLit, l] = sheet(this.room, tall, this.dpr);
    const w = this.room;
    const ground = 42; // y of the street in this picture
    c.fillStyle = "#0A1219";
    c.fillRect(0, ground, w, tall - ground);
    c.fillStyle = "#23323D";
    c.fillRect(0, ground, w, 1.6);
    c.fillStyle = "#4A5D69";
    c.fillRect(0, ground + 10.6, w, 0.9);
    // stones of the wall
    const wall = c.createLinearGradient(0, ground + 13, 0, tall);
    wall.addColorStop(0, "#1C2A34");
    wall.addColorStop(1, "#0D171E");
    c.fillStyle = wall;
    c.fillRect(0, ground + 13, w, tall);
    c.fillStyle = "#33454F";
    c.fillRect(0, ground + 12.4, w, 1.6);
    for (let i = 0; i < w / 9; i++) {
      c.fillStyle = rnd(i) > 0.5 ? "rgba(180,220,225,.045)" : "rgba(0,0,0,.2)";
      c.fillRect(
        rnd(i * 3.7) * w,
        ground + 15 + Math.floor(rnd(i * 2.1) * 4) * 5.4,
        9 + rnd(i * 5) * 10,
        4.8,
      );
    }
    // trees between the lamps
    for (let i = 0; i < this.lamps.length; i++) {
      const x = this.lamps[i] + 31;
      if (x > w - PAD || rnd(i * 8.3) < 0.22) continue;
      c.fillStyle = "#0B1216";
      c.fillRect(x - 0.8, ground - 8, 1.6, 20);
      for (let k = 0; k < 15; k++) {
        const a = rnd(k * 2.7 + i) * TAU;
        const r = Math.sqrt(rnd(k * 5.1 + i)) * 7.4;
        const near = Math.cos(a) * (this.moon.left ? -1 : 1);
        c.fillStyle = near > 0.3 ? "#27694A" : near > -0.3 ? "#17483A" : "#0E2F29";
        c.beginPath();
        c.arc(
          x + Math.cos(a) * r,
          ground - 13 + Math.sin(a) * r * 0.86,
          2.7 + rnd(k) * 1.5,
          0,
          TAU,
        );
        c.fill();
      }
    }
    for (const x of this.lamps) {
      c.fillStyle = "#0C141A";
      c.fillRect(x - 0.7, ground - 19, 1.4, 31);
      c.fillRect(x - 1.7, ground + 7, 3.4, 5);
      c.fillRect(x - 2.6, ground - 20.4, 5.2, 1.4);
      const halo = l.createRadialGradient(x, ground - 22, 0, x, ground - 22, 24);
      halo.addColorStop(0, "rgba(255,226,150,.75)");
      halo.addColorStop(0.18, "rgba(255,206,120,.3)");
      halo.addColorStop(1, "rgba(255,190,90,0)");
      l.fillStyle = halo;
      l.fillRect(x - 24, 0, 48, 48);
      l.fillStyle = "#FFF4CF";
      l.beginPath();
      l.arc(x, ground - 22.6, 2.3, 0, TAU);
      l.fill();
      // its pool on the pavement
      l.save();
      l.translate(x, ground + 6);
      l.scale(1, 0.24);
      const pool = l.createRadialGradient(0, 0, 0, 0, 0, 23);
      pool.addColorStop(0, "rgba(255,214,130,.42)");
      pool.addColorStop(1, "rgba(255,200,110,0)");
      l.fillStyle = pool;
      l.fillRect(-23, -23, 46, 46);
      l.restore();
    }
    // shop windows, seen behind the trees
    for (const house of this.houses) {
      if (rnd(house.seed * 12.9) < 0.25) continue;
      const g = l.createLinearGradient(0, ground - 10, 0, ground);
      g.addColorStop(0, "rgba(255,226,160,.95)");
      g.addColorStop(1, "rgba(255,176,90,.75)");
      l.globalCompositeOperation = "destination-over";
      l.fillStyle = g;
      l.fillRect(house.x + 2, ground - 10, house.w - 7.4, 8.4);
      l.globalCompositeOperation = "source-over";
    }
    return { bank, bankLit };
  }

  private tick = (now: number) => {
    const dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    if (!this.still) {
      this.time += dt;
      if (this.power >= 0) this.power += dt;
      if (!this.waiting) this.rise += dt;
      this.onPower(this.power);
    }
    for (const [index, n] of this.glow) {
      const to = index === this.chosen ? 1 : 0;
      const next = this.still ? to : n + (to - n) * Math.min(dt * 14, 1);
      if (next < 0.01 && !to) this.glow.delete(index);
      else this.glow.set(index, next);
    }
    this.draw();
    this.frame = this.still ? 0 : requestAnimationFrame(this.tick);
  };
  choose(index: number) {
    this.chosen = index;
    if (index >= 0 && !this.glow.has(index)) this.glow.set(index, 0);
    this.wake();
  }

  /** How bright a window is just now. A tube flickers before it stays on. */
  private light(on: number) {
    const t = this.power - on;
    if (this.power < 0 || t < 0) return 0;
    return t < 0.07 ? 0.8 : t < 0.15 ? 0.12 : t < 0.21 ? 1 : t < 0.26 ? 0.35 : 1;
  }

  private draw() {
    const { c, dpr, time, room, art, power } = this;
    if (!art) return;
    const v = this.view.getContext("2d")!;
    const all = (picture: HTMLCanvasElement) => v.drawImage(picture, 0, 0, room, SKY);
    v.setTransform(dpr, 0, 0, dpr, 0, 0);
    all(art.back);
    const done = power - this.span - 1;
    const lit = power > this.span + 1.4;
    this.aurora(v, power < 0 ? 0 : 0.25 + 0.75 * ease((power - 0.9) / 3));
    this.plane(v);
    const best = this.houses.find((house) => house.best);
    all(art.far);
    if (best && done > 0) this.beam(v, best, ease(done / 0.8));
    const front = power < 0 ? 0 : clamp((power - 0.75) / (this.span + 0.34)) * room; // how far the power has come
    if (this.rise > 1.6) all(art.walls);
    else
      this.houses.forEach((house, i) => {
        // out of the ground, one after another
        const e = 1 - (1 - clamp((this.rise - (i / this.houses.length) * 0.55) / 0.75)) ** 3;
        const from = Math.max(house.top - 48, 0);
        const h = (SKY - from) * e;
        if (h > 0.5)
          v.drawImage(
            art.walls,
            (house.x - 1) * dpr,
            from * dpr,
            (house.w + 2) * dpr,
            h * dpr,
            house.x - 1,
            SKY - h,
            house.w + 2,
            h,
          );
      });
    // light in the air first, so that the rooms stay clear in front of it
    if (front > 0) {
      v.save();
      v.globalCompositeOperation = "lighter";
      v.globalAlpha = 0.72;
      v.beginPath();
      v.rect(0, 0, lit ? room : front, SKY);
      v.clip();
      all(art.bloom);
      v.restore();
    }

    if (lit) all(art.lit);
    else
      for (const house of this.houses)
        for (const floor of house.floors) {
          const on = floor.level ? this.light(floor.on) : 0;
          if (!on) continue;
          v.globalAlpha = on;
          const [x, y, w, h] = [floor.x - 1, floor.y, floor.w + 2, floor.h + 0.5];
          v.drawImage(art.lit, x * dpr, y * dpr, w * dpr, h * dpr, x, y, w, h);
        }
    v.globalAlpha = 1;
    for (const house of this.houses) {
      if (house.kind !== 2 || house.best || power < 1.4) continue;
      const n = clamp(Math.sin(time * 2.2 + house.seed) * 2.4);
      if (!n) continue;
      const x = house.x + house.w / 2;
      const g = v.createRadialGradient(
        x,
        house.top - 21.5 * clamp(house.w / 15, 1, 2),
        0,
        x,
        house.top - 21.5 * clamp(house.w / 15, 1, 2),
        6,
      );
      g.addColorStop(0, `rgba(255,150,140,${n})`);
      g.addColorStop(0.25, `rgba(255,70,70,${n * 0.7})`);
      g.addColorStop(1, "rgba(255,60,60,0)");
      v.fillStyle = g;
      v.fillRect(x - 6, house.top - 21.5 * clamp(house.w / 15, 1, 2) - 6, 12, 12);
    }
    if (best && done > 0) {
      const [x, y] = [best.x + best.w / 2, best.top - 45];
      const g = v.createRadialGradient(x, y, 0, x, y, 24);
      const n = ease(done / 0.4) * (0.86 + 0.14 * Math.cos(time * 1.1));
      g.addColorStop(0, `rgba(255,252,232,${n})`);
      g.addColorStop(0.12, `rgba(255,232,170,${n * 0.85})`);
      g.addColorStop(0.4, `rgba(255,204,110,${n * 0.2})`);
      g.addColorStop(1, "rgba(255,200,90,0)");
      v.fillStyle = g;
      v.fillRect(x - 24, y - 24, 48, 48);
    }
    for (const [index, n] of this.glow) this.open(v, index, ease(n));

    // ---- on the card: the city, the river and its bank
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.drawImage(this.view, 0, 0, room, SKY);
    this.river(c, front);
    c.drawImage(art.bank, 0, SKY - 42, room, 80);
    if (front > 0) {
      const w = lit ? room : Math.max(front, 1);
      c.drawImage(art.bankLit, 0, 0, w * dpr, 80 * dpr, 0, SKY - 42, w, 80);
    }
    this.street(c);
  }

  /** The chosen room comes closer. */
  private open(v: Pen, index: number, e: number) {
    const hit = this.spot(index);
    if (!hit) return;
    const { house, floor } = hit;
    const { dpr, art } = this;
    v.fillStyle = `rgba(170,255,195,${0.14 * e})`;
    v.fillRect(house.x - 0.5, house.top, house.w + 1, SKY - house.top - 14);
    if (this.range !== "year") {
      v.save();
      v.strokeStyle = "#FFFFFF";
      v.globalAlpha = e;
      v.lineWidth = 2;
      v.shadowColor = "#9BFFB4";
      v.shadowBlur = 16 * dpr;
      v.beginPath();
      v.roundRect(house.x - 2, house.top - 2, house.w + 4, SKY - house.top - 11, 3);
      v.stroke();
      v.restore();
      return;
    }
    const zoom = 1 + e * 0.75;
    const [w, h] = [house.w * zoom, floor.h * zoom];
    const [x, y] = [house.x + house.w / 2 - w / 2, floor.y + floor.h / 2 - h / 2];
    v.save();
    v.shadowColor = floor.level ? LIGHTS[Math.max(floor.level - 1, 2)][0] : "#8FB0C4";
    v.shadowBlur = 20 * e * dpr;
    v.fillStyle = "#0B141B";
    v.globalAlpha = Math.min(e * 1.6, 1);
    v.beginPath();
    v.roundRect(x, y, w, h, 3);
    v.fill();
    v.shadowBlur = 0;
    v.clip();
    for (const picture of [art!.walls, art!.lit])
      if (picture === art!.walls || this.power > floor.on)
        v.drawImage(
          picture,
          house.x * dpr,
          floor.y * dpr,
          house.w * dpr,
          floor.h * dpr,
          x,
          y,
          w,
          h,
        );
    v.restore();
    v.globalAlpha = Math.min(e * 1.6, 1);
    v.strokeStyle = "#FFFFFF";
    v.lineWidth = 1.8;
    v.beginPath();
    v.roundRect(x, y, w, h, 3);
    v.stroke();
    v.globalAlpha = 1;
  }

  private aurora(c: Pen, strong: number) {
    if (strong <= 0) return;
    const { time, room, art } = this;
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const [k, base, size] of [
      [0, 178, 124],
      [1, 142, 96],
    ]) {
      for (let x = 0; x < room; x += 3) {
        const fold =
          Math.sin(x * 0.0085 + time * 0.09 + k * 2.4) * 34 +
          Math.sin(x * 0.021 - time * 0.13 + k) * 13;
        const veil = clamp(0.5 + 0.62 * Math.sin(x * 0.0072 - time * 0.07 + k * 2.1 + 0.6)) ** 1.5;
        const ray =
          0.62 +
          0.24 * Math.sin(x * 0.13 + time * 0.5 + fold * 0.1) +
          0.14 * Math.sin(x * 0.31 - time * 0.8);
        const a = veil * ray * strong * (k ? 0.26 : 0.42);
        if (a < 0.01) continue;
        const h = size * (0.7 + 0.4 * ray);
        c.globalAlpha = a;
        c.drawImage(art!.curtain, 0, 0, 2, 128, x, base + fold - h, 3.6, h);
      }
    }
    c.restore();
  }

  private plane(c: Pen) {
    const t = (this.time * 0.028 + 0.25) % 1.25;
    const x = t * (this.room + 200) - 100;
    const y = 50 - t * 18 + Math.sin(t * 5) * 5;
    const trail = c.createLinearGradient(x - 60, 0, x, 0);
    trail.addColorStop(0, "rgba(200,230,240,0)");
    trail.addColorStop(1, "rgba(200,230,240,.26)");
    c.fillStyle = trail;
    c.fillRect(x - 60, y - 0.4, 60, 0.9);
    if (this.time % 1.1 < 0.14) {
      c.fillStyle = "#FFFFFF";
      c.beginPath();
      c.arc(x, y, 1.9, 0, TAU);
      c.fill();
    }
    c.fillStyle = "#FF6B6B";
    c.beginPath();
    c.arc(x + 3, y, 0.9, 0, TAU);
    c.fill();
  }

  private beam(c: Pen, best: House, strong: number) {
    const [x, y] = [best.x + best.w / 2, best.top - 45];
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const turn of [0, Math.PI]) {
      // it goes round, so seen from here it gets longer and shorter
      const a = this.time * 0.5 + turn + 0.4;
      const long = 420 * Math.cos(a);
      const wide = 10 + (1 + Math.sin(a)) * 20;
      const g = c.createRadialGradient(x, y, 0, x, y, Math.max(Math.abs(long), 20));
      g.addColorStop(0, `rgba(255,240,190,${0.13 * strong})`);
      g.addColorStop(0.45, `rgba(255,236,180,${0.05 * strong})`);
      g.addColorStop(1, "rgba(255,236,180,0)");
      c.fillStyle = g;
      // many thin cones on top of each other, so that it has no hard edge
      for (let i = 1; i <= 7; i++) {
        const k = i / 7;
        c.beginPath();
        c.moveTo(x, y - 0.8);
        c.lineTo(x + long, y - 22 - wide * k);
        c.lineTo(x + long, y - 22 + wide * k);
        c.lineTo(x, y + 0.8);
        c.fill();
      }
    }
    c.restore();
  }

  private river(c: Pen, front: number) {
    const from = SKY + 36;
    const { room, time, art } = this;
    const deep = H - from;
    c.fillStyle = "#06121A";
    c.fillRect(0, SKY, room, H - SKY);
    // the city upside down. It is softer than the real one, and the water bends it row by row
    const soft = art!.soft;
    const s = soft.getContext("2d")!;
    s.drawImage(this.view, 0, 0, room, SKY);
    const step = 1.5;
    const k = soft.width / room;
    for (let y = 0; y < deep; y += step) {
      const t = y / deep;
      const near = 0.5 + t * 1.6;
      const slide =
        (Math.sin(y * (0.62 - t * 0.3) - time * 2.1) * 1.1 +
          Math.sin(y * 0.19 + time * 1.2) * 1.5) *
        near;
      const squeeze = 1 + Math.sin(y * 0.33 - time * 1.4) * 0.12;
      const source = SKY - 3 - y * 1.95 * squeeze;
      c.globalAlpha = 0.86 - t * 0.5;
      c.drawImage(
        soft,
        0,
        Math.max(source * k, 0),
        soft.width,
        step * 2 * k,
        slide,
        from + y,
        room,
        step + 0.4,
      );
    }
    // lamps draw long lines on the water
    c.globalCompositeOperation = "lighter";
    this.lamps.forEach((x, i) => {
      if (x > front) return;
      for (let y = 2; y < 62; y += 2.6) {
        const w = 1.6 + Math.sin(y * 0.8 - time * 3 + i) * 1.3 + y * 0.03;
        c.globalAlpha = 0.34 * (1 - y / 62);
        c.fillStyle = "#FFCF7A";
        c.fillRect(x - w + Math.sin(y * 0.5 - time * 2.4 + i * 2) * 1.6, from + y, w * 2, 1.5);
      }
    });
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
    // small waves that catch the sky
    c.lineCap = "round";
    for (let i = 0; i < room / 7; i++) {
      const t = rnd(i * 3.3);
      const n = Math.sin(time * 0.9 + i * 1.7);
      if (n < 0) continue;
      c.strokeStyle = `rgba(196,255,226,${0.2 * n * (0.4 + t * 0.6)})`;
      c.lineWidth = 0.6 + t * 0.6;
      const x = rnd(i * 5.9) * room + Math.sin(time * 0.4 + i) * 6;
      const y = from + 4 + t * (deep - 12);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 5 + t * 20, y);
      c.stroke();
    }
    const end = c.createLinearGradient(0, H - 44, 0, H);
    end.addColorStop(0, "rgba(13,17,23,0)");
    end.addColorStop(1, "#0D1117");
    c.fillStyle = end;
    c.fillRect(0, H - 44, room, 44);
    const lip = c.createLinearGradient(0, from, 0, from + 9);
    lip.addColorStop(0, "rgba(2,8,12,.75)");
    lip.addColorStop(1, "rgba(2,8,12,0)");
    c.fillStyle = lip;
    c.fillRect(0, from, room, 11);
  }

  private street(c: Pen) {
    const { room, time } = this;
    // months, cut into the river wall
    c.font = `650 13.5px ${this.font}`;
    c.textBaseline = "middle";
    let before = -1;
    let free = 0;
    const carve = (text: string, x: number, align: CanvasTextAlign) => {
      c.textAlign = align;
      c.fillStyle = "#04090D";
      c.fillText(text, x, SKY + 24.4);
      c.fillStyle = "#D3E3EA";
      c.fillText(text, x, SKY + 25.4);
    };
    this.houses.forEach((house, i) => {
      const date = at(house.date);
      const month = date.getMonth();
      const name = () => date.toLocaleDateString(this.locale, { month: "short" });
      if (this.range !== "year") {
        // days: "Thu 24" in a week, "24" in a month, and the name of the month where it starts
        const day = date.getDate();
        const weekly = this.range === "week";
        const text = weekly
          ? `${date.toLocaleDateString(this.locale, { weekday: house.w > 52 ? "short" : "narrow" })} ${day}`
          : day === 1
            ? name()
            : String(day);
        const half = c.measureText(text).width / 2;
        const mid = house.x + house.w / 2;
        const next = this.houses[i + 1];
        if (!weekly && (mid - half < free || (next && at(next.date).getDate() === 1))) return;
        carve(text, mid, "center");
        free = mid + half + 9;
        return;
      }
      if (month === before) return;
      before = month;
      const soon = this.houses[i + 2];
      if (house.x < free || !soon || at(soon.date).getMonth() !== month) return; // too short for its name
      carve(name(), house.x + 1, "left");
      free = house.x + c.measureText(name()).width + 8;
    });
    // the last tram home
    if (this.power < 1.4) return;
    const long = 96;
    const x = ((time * 46) % (room + 700)) - long;
    if (x > room + 60) return;
    const ahead = c.createLinearGradient(x + long, 0, x + long + 46, 0);
    ahead.addColorStop(0, "rgba(255,240,190,.4)");
    ahead.addColorStop(1, "rgba(255,240,190,0)");
    c.fillStyle = ahead;
    c.beginPath();
    c.moveTo(x + long - 1, SKY + 6);
    c.lineTo(x + long + 46, SKY + 2.6);
    c.lineTo(x + long + 46, SKY + 11);
    c.lineTo(x + long - 1, SKY + 9);
    c.fill();
    const body = c.createLinearGradient(0, SKY - 2, 0, SKY + 10.5);
    body.addColorStop(0, "#F5FBF8");
    body.addColorStop(0.6, "#C6D8D6");
    body.addColorStop(1, "#7F979A");
    c.fillStyle = body;
    c.beginPath();
    c.roundRect(x, SKY - 2, long, 12, [3, 6, 2, 2]);
    c.fill();
    c.fillStyle = "#1F9D55";
    c.fillRect(x, SKY + 6.4, long, 1.7);
    c.fillStyle = "#16242C";
    c.beginPath();
    c.roundRect(x + 3, SKY - 0.2, long - 7, 5, 1.4);
    c.fill();
    for (let i = 0; i < 10; i++) {
      c.fillStyle = "#FFE7A6";
      c.fillRect(x + 4 + i * 8.8, SKY + 0.4, 7.4, 3.8);
      if (rnd(i * 4.3) > 0.45) {
        c.fillStyle = "#4A3420";
        c.beginPath();
        c.arc(x + 7.6 + i * 8.8, SKY + 2.4, 1.1, 0, TAU);
        c.fill();
        c.fillRect(x + 6.2 + i * 8.8, SKY + 3.2, 2.8, 1);
      }
    }
    c.fillStyle = "#0A1015";
    c.fillRect(x + 47.4, SKY - 2, 0.9, 12);
    c.strokeStyle = "#5D717C";
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(x + 30, SKY - 2);
    c.lineTo(x + 34, SKY - 6);
    c.lineTo(x + 30, SKY - 10);
    c.stroke();
  }
}

/**
 * Makes `box` a city at night, with a building for every week or day.
 * After changing `options`, send a "refresh" event to `box`.
 */
export function mountCommitSkyline(
  box: HTMLElement,
  options: CommitSkylineOptions = {},
): () => void {
  const get = <T extends Element>(name: string) => box.querySelector<T>(name)!;
  const heading = get<HTMLElement>("[data-title]");
  const lights = get<HTMLButtonElement>("[data-lights]");
  const road = get<HTMLElement>("[data-road]");
  const slider = get<HTMLElement>("[role=slider]");
  const canvas = get<HTMLCanvasElement>("canvas");
  const tip = get<HTMLElement>("[data-tip]");
  const facts = get<HTMLElement>("[data-facts]");
  const radios = [...box.querySelectorAll<HTMLInputElement>("[type=radio]")];

  const city = new City(canvas, canvas.getContext("2d")!);
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;

  let days: Day[] = [];
  let range: SkylineRange = "year";
  let locale = "en";
  let width = 0;
  let low = 0;
  let chosen = -1;
  let follow = true; // on a phone the view travels with the power

  const unit = (count: number) =>
    (options.unit ?? ["contribution", "contributions"])[+(count !== 1)];
  const say = ({ date, count }: Day) =>
    `${count ? count.toLocaleString(locale) : "No"} ${unit(count)} on ${at(date).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}`;

  /** Points at a day, or at none with -1. The label sits above its window. */
  const choose = (index: number) => {
    chosen = index;
    city.choose(index);
    const last = Math.max(days.length - 1, 0);
    const now = index < 0 ? last : index;
    slider.setAttribute("aria-valuemin", String(low));
    slider.setAttribute("aria-valuemax", String(last));
    slider.setAttribute("aria-valuenow", String(now));
    slider.setAttribute("aria-valuetext", days[now] ? say(days[now]) : "");
    slider.style.cursor = index >= 0 && options.onDayClick ? "pointer" : "";
    const hit = city.spot(index);
    tip.style.visibility = hit ? "visible" : "hidden";
    if (!hit) return;
    tip.firstElementChild!.textContent = say(days[index]);
    tip.style.maxWidth = `${road.clientWidth - 16}px`;
    const half = tip.offsetWidth / 2;
    const x = hit.house.x + hit.house.w / 2;
    const from = road.scrollLeft;
    const middle = clamp(
      x,
      from + half + 8,
      Math.max(from + road.clientWidth - half - 8, from + half + 8),
    );
    tip.style.transform = `translate(${middle - half}px, ${Math.max(hit.y - tip.offsetHeight - 13, 6)}px)`;
    const point = tip.lastElementChild as HTMLElement;
    point.style.left = `${clamp(x - middle + half, 12, half * 2 - 12)}px`;
  };

  const write = () => {
    const shown = days.slice(low);
    let [total, run, longest] = [0, 0, 0];
    let busiest = shown[0];
    for (const day of shown) {
      total += day.count;
      run = day.count ? run + 1 : 0;
      longest = Math.max(longest, run);
      if (day.count > busiest.count) busiest = day;
    }
    const number = (n: number) => n.toLocaleString(locale);
    heading.textContent =
      options.title?.(total, range) ?? `${number(total)} ${unit(total)} in the last ${range}`;
    const fact = (words: string, value = "") => {
      const span = document.createElement("span");
      const bold = document.createElement("b");
      bold.style.color = "#F0F6FC";
      bold.textContent = value;
      span.append(words, bold);
      return span;
    };
    facts.replaceChildren(
      fact("Longest streak ", `${number(longest)} ${longest === 1 ? "day" : "days"}`),
    );
    if (total) {
      const when = at(busiest.date).toLocaleDateString(locale, { day: "numeric", month: "short" });
      facts.append(fact("Busiest day ", `${number(busiest.count)} on ${when}`));
    }
    if (city.per > 1) facts.append(fact(`Each window is ${number(city.per)} ${unit(city.per)}`));
  };

  const build = () => {
    width = road.clientWidth;
    if (!width) return;
    city.font = getComputedStyle(box).fontFamily;
    city.build(days, width, range, locale);
    choose(-1);
    write();
  };
  const toEnd = () => (road.scrollLeft = road.scrollWidth);
  const switched = (on: boolean) => {
    lights.setAttribute("aria-pressed", String(on));
    lights.style.color = on ? "#9BFFA8" : "#8B98A5";
  };

  /** Reads the options again. New days or another range get a new city. */
  const update = () => {
    const picked = radios.find((radio) => radio.checked)?.value as SkylineRange | undefined;
    const next = {
      days: options.days ?? [],
      range: options.range ?? picked ?? "year",
      locale: options.locale ?? "en",
    };
    const other = next.days !== days || next.range !== range || next.locale !== locale;
    ({ days, range, locale } = next);
    low = range === "year" ? 0 : Math.max(days.length - DAYS[range], 0);
    city.paused = !!options.paused;
    if (other || !width) {
      build();
      switched(true);
      if (!city.waiting) {
        follow = true;
        city.raise();
      }
      if (city.calm) toEnd();
    } else {
      write();
      choose(chosen);
    }
    city.wake();
  };

  city.onPower = (seconds) => {
    if (!follow || seconds < 0) return;
    const far = road.scrollWidth - road.clientWidth;
    if (far > 4) road.scrollLeft = far * ease((seconds - 0.75) / (city.span + 0.2));
    if (seconds > city.span + 1) follow = false;
  };
  const calm = () => {
    city.calm = less.matches;
    if (city.calm) {
      city.raise();
      switched(true);
      toEnd();
    }
    city.wake();
  };

  // ---- pointing. The place is worked out by hand, because a parent may have been scaled
  const find = (event: MouseEvent) => {
    if (event.isTrusted && !slider.contains(event.target as Node)) return -1;
    const { left, top, width: wide } = canvas.getBoundingClientRect();
    const scale = wide / city.room || 1;
    return city.find((event.clientX - left) / scale, (event.clientY - top) / scale);
  };
  const look = (event: PointerEvent) => {
    const index = find(event);
    if (index !== chosen) choose(index);
  };
  const pick = (index: number) => days[index] && options.onDayClick?.(days[index]);
  box.addEventListener("pointermove", look, { signal });
  box.addEventListener("pointerdown", look, { signal });
  box.addEventListener("pointerleave", (event) => event.pointerType === "mouse" && choose(-1), {
    signal,
  });
  box.addEventListener("click", (event) => pick(find(event)), { signal });
  const mine = () => (follow = false);
  road.addEventListener("pointerdown", mine, { signal });
  road.addEventListener("wheel", mine, { signal, passive: true });

  // ---- keys
  slider.addEventListener(
    "keydown",
    (event) => {
      const last = days.length - 1;
      const from = chosen < 0 ? last : chosen;
      const side = range === "year" ? 7 : 1;
      const to = {
        ArrowLeft: from - side,
        ArrowRight: from + side,
        ArrowUp: from - 1,
        ArrowDown: from + 1,
        Home: low,
        End: last,
      }[event.key];
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        return pick(chosen);
      }
      if (event.key === "Escape") return choose(-1);
      if (to === undefined || last < 0) return;
      event.preventDefault();
      follow = false;
      const index = clamp(chosen < 0 && event.key !== "Home" ? from : to, low, last);
      const hit = city.spot(index);
      if (hit)
        road.scrollLeft = clamp(
          road.scrollLeft,
          hit.house.x - road.clientWidth + 90,
          hit.house.x - 80,
        );
      choose(index);
    },
    { signal },
  );
  slider.addEventListener(
    "focus",
    () => {
      if (!slider.matches(":focus-visible") || chosen >= 0 || !days.length) return;
      follow = false;
      toEnd();
      choose(days.length - 1);
    },
    { signal },
  );
  slider.addEventListener("blur", () => choose(-1), { signal });
  for (const one of [lights, ...radios]) {
    const ring = one === lights ? one : one.parentElement!;
    one.addEventListener(
      "focus",
      () => one.matches(":focus-visible") && (ring.style.outline = "2px solid #FFFFFF"),
      { signal },
    );
    one.addEventListener("blur", () => (ring.style.outline = "none"), { signal });
  }

  // ---- the two switches
  for (const radio of radios)
    radio.addEventListener(
      "change",
      () => {
        if (options.range) return;
        options.onRangeChange?.(radio.value as SkylineRange);
        update();
      },
      { signal },
    );
  lights.addEventListener(
    "click",
    () => {
      const on = lights.getAttribute("aria-pressed") !== "true";
      switched(on);
      if (on) city.restart();
      else city.power = -1;
      city.wake();
    },
    { signal },
  );

  const resize = new ResizeObserver(() => {
    if (road.clientWidth === width) return;
    build();
    if (city.calm) toEnd();
  });
  // the switch is thrown when the city comes into view
  const view = new IntersectionObserver(
    ([entry]) => {
      city.seen = entry.isIntersecting;
      if (!city.seen) return city.stop();
      if (city.waiting && entry.intersectionRatio > 0.4) {
        city.raise();
        if (!city.calm && lights.getAttribute("aria-pressed") !== "true") city.power = -1;
      }
      city.wake();
    },
    { threshold: [0, 0.45] },
  );

  city.power = -1;
  calm();
  update();
  resize.observe(road);
  view.observe(road);
  less.addEventListener("change", calm, { signal });
  box.addEventListener("refresh", update, { signal });
  void document.fonts?.load(`650 14px ${city.font}`).then(
    () => city.wake(),
    () => {},
  );

  return () => {
    stop.abort();
    resize.disconnect();
    view.disconnect();
    city.stop();
  };
}

/* React */

export function CommitSkyline({
  days,
  range: given,
  defaultRange = "year",
  onRangeChange,
  ranges = { year: "Year", month: "Month", week: "Week" },
  onDayClick,
  unit,
  title,
  locale,
  paused = false,
  className,
  style,
}: CommitSkylineOptions & {
  days: Day[];
  defaultRange?: SkylineRange;
  /** The words on the three buttons. */
  ranges?: Record<SkylineRange, string>;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const box = useRef<HTMLElement>(null);
  const [own, setOwn] = useState(defaultRange);
  const range = given ?? own;
  // The city reads this as it goes.
  const live = useRef<CommitSkylineOptions>({});
  useEffect(() => {
    Object.assign(live.current, { days, range, onDayClick, unit, title, locale, paused });
  });
  useEffect(() => mountCommitSkyline(box.current!, live.current), []);
  const [one, many] = unit ?? [];
  useEffect(() => {
    box.current!.dispatchEvent(new Event("refresh"));
  }, [days, range, one, many, locale, paused]);
  return (
    <section
      ref={box}
      data-slot="commit-skyline"
      aria-labelledby={id}
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: 860,
        maxWidth: "100%",
        overflow: "hidden",
        borderRadius: 16,
        background: "#0D1117",
        boxShadow: "0 0 0 1px #30363D",
        color: "#F0F6FC",
        fontSize: 15.5,
        fontWeight: 400,
        lineHeight: 1.5,
        letterSpacing: "normal",
        textAlign: "left",
        ...style,
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "12px 16px",
          padding: "18px clamp(20px, 3%, 26px) 16px",
        }}
      >
        <p
          id={id}
          data-title=""
          style={{
            flex: "999 1 240px",
            minHeight: 28,
            margin: 0,
            color: "inherit",
            fontSize: 21,
            fontWeight: 700,
            lineHeight: "28px",
            letterSpacing: "-0.015em",
            textWrap: "balance",
          }}
        />
        <div style={{ display: "flex", flex: "1 1 254px", alignItems: "center", gap: 10 }}>
          <div
            role="radiogroup"
            aria-label="Time"
            style={{
              display: "flex",
              flex: 1,
              padding: 4,
              borderRadius: 10,
              background: "#1B222B",
            }}
          >
            {(["year", "month", "week"] as const).map((name) => (
              <label
                key={name}
                style={{
                  position: "relative",
                  display: "grid",
                  flex: 1,
                  placeItems: "center",
                  minHeight: 36,
                  padding: "0 8px",
                  borderRadius: 7,
                  background: range === name ? "#238636" : "transparent",
                  color: range === name ? "#FFFFFF" : "#B6C2CD",
                  fontSize: 15,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <input
                  type="radio"
                  name={`${id}-range`}
                  value={name}
                  checked={range === name}
                  onChange={() => {
                    setOwn(name);
                    onRangeChange?.(name);
                  }}
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    margin: 0,
                    opacity: 0,
                    cursor: "pointer",
                  }}
                />
                {ranges[name]}
              </label>
            ))}
          </div>
          <button
            type="button"
            data-lights=""
            aria-label="City lights"
            aria-pressed="true"
            style={{
              display: "grid",
              flexShrink: 0,
              placeItems: "center",
              width: 44,
              height: 44,
              marginRight: -8,
              padding: 0,
              border: 0,
              borderRadius: 8,
              background: "none",
              color: "#9BFFA8",
              cursor: "pointer",
            }}
          >
            <svg
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M12 3.5v8M7 6.6a7.6 7.6 0 1 0 10 0" />
            </svg>
          </button>
        </div>
      </div>
      <div
        data-road=""
        style={{
          position: "relative",
          height: H,
          overflow: "auto hidden",
          overscrollBehaviorX: "contain",
          scrollbarWidth: "none",
        }}
      >
        <div
          role="slider"
          tabIndex={0}
          aria-label="Days"
          aria-valuenow={0}
          style={{ position: "relative", width: "max-content", outline: "none" }}
        >
          <canvas aria-hidden="true" style={{ display: "block", height: H }} />
          <div
            data-tip=""
            aria-hidden="true"
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              visibility: "hidden",
              padding: "6px 12px",
              borderRadius: 8,
              background: "#FFFFFF",
              boxShadow: "0 6px 18px #000A",
              color: "#0D1117",
              fontSize: 15,
              fontWeight: 600,
              lineHeight: "20px",
              boxSizing: "border-box",
              width: "max-content",
              textAlign: "center",
              pointerEvents: "none",
            }}
          >
            <span />
            <i
              style={{
                position: "absolute",
                top: "100%",
                marginLeft: -6,
                border: "6px solid transparent",
                borderTopColor: "#FFFFFF",
                borderBottomWidth: 0,
              }}
            />
          </div>
        </div>
      </div>
      <div
        data-facts=""
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "4px 36px",
          minHeight: 24,
          padding: "16px clamp(20px, 3%, 26px)",
          color: "#B6C2CD",
        }}
      />
    </section>
  );
}
