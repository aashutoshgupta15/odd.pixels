"use client";

// Missing o tabs from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export interface MissingOTabsOptions {
  /** Which page is open first, counted from 0. */
  start?: number;
  /** What the row of tabs is called for screen readers. */
  label?: string;
  /** Called with the place of the page that opens, counted from 0. */
  onChange?: (index: number) => void;
  /** Holds the marble still. */
  paused?: boolean;
}

type Point = { x: number; y: number };
type Slot = Point & { r: number };
/** One jump of the marble. `key` is the letter that it lands on, and -1 is the hole. */
type Hop = {
  from: Point;
  to: Point;
  r: [number, number];
  at: number;
  long: number;
  high: number;
  key: number;
};
/** A letter that goes down like the key of a piano. */
type Key = {
  x: number;
  top: number;
  w: number;
  tab: number;
  node: HTMLElement;
  press: number;
  v: number;
};
type Trip = {
  hops: Hop[];
  from: number;
  to: number;
  /** When each stripe of the new page falls. */
  drops: number[];
  end: number;
  hit: number;
  landed: boolean;
};

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const INK = "#15131A";
/** Falls, hits the ground, and jumps up once more, a little. */
const fall = (t: number) => {
  if (t <= 0) return 0;
  if (t < 0.62) return (t / 0.62) ** 2;
  if (t < 1) return 1 - 0.055 * (1 - ((t - 0.81) / 0.19) ** 2);
  return 1;
};
/** Where the marble belongs in a word: at its first o, or behind its last letter. */
const hole = (word: string) => {
  const at = word.search(/[oO0]/);
  return at < 0 ? word.length : at;
};

const STYLE = `
[data-marbles] > [data-page] { position: absolute; inset: 0; box-sizing: border-box; overflow: hidden auto; border-top: calc(var(--bar) * 2.2 + 16px) solid transparent }
[data-marbles] > [data-bar] { position: absolute; top: 0; left: 0; right: 0; z-index: 2; display: flex; justify-content: space-between; box-sizing: border-box; padding: 0 calc(var(--bar) * 0.3); font-size: var(--bar); font-weight: 900; line-height: 1; letter-spacing: 0; user-select: none; -webkit-user-select: none }
[data-marbles] > [data-bar] button { min-height: 56px; margin: 0; padding: 0.98em 0.06em 0.32em; border: 0; border-radius: 0.12em; background: none; font: inherit; letter-spacing: inherit; white-space: nowrap; cursor: pointer; outline: 0 solid; outline-offset: -4px; touch-action: manipulation; -webkit-tap-highlight-color: transparent }
[data-marbles] > [data-bar] button:focus-visible { outline-width: 4px }
[data-marbles] > [data-bar] span { display: inline-block; transform-origin: 50% 85% }
[data-marbles] > [data-bar] [data-base] { width: 0; height: 0 }
[data-marbles] > [data-bar] [data-hole] { opacity: 0.14 }
[data-marbles] > [data-ball] { position: absolute; top: 0; left: 0; z-index: 3; border-radius: 50%; background: var(--marble); cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent }
[data-marbles] > [data-ball]::after { content: ""; position: absolute; inset: 50% auto auto 50%; width: 44px; height: 44px; border-radius: 50%; transform: translate(-50%, -50%) }
[data-marbles] > [data-ball]:active { cursor: grabbing }
[data-marbles] > [data-ball] svg { display: block; width: 100%; height: 100% }
@keyframes marble-drop { 0% { transform: translateY(-120cqh) } 55% { transform: translateY(0) scale(1.14, 0.8) } 72% { transform: translateY(-0.2em) } 88% { transform: translateY(0) scale(1.05, 0.94) } 100% { transform: none } }
[data-marbles] > [data-on] [data-o] { animation: marble-drop 0.85s cubic-bezier(0.5, 0, 0.9, 1) calc(var(--wait, 0.5s) + var(--late, 0ms)) backwards }
[data-marbles="wait"] [data-o] { visibility: hidden }
[data-marbles="still"] > [data-on] [data-o] { animation: none }
@media (prefers-reduced-motion: reduce) { [data-marbles] > [data-on] [data-o] { animation: none } }`;

const HIDDEN =
  "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
const escape = (text: string) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);

/** The HTML for big type with a marble for every o. Screen readers get the plain words. */
export function marbled(text: string): string {
  let n = 0;
  const marble = () =>
    `<span data-o style="--late:${n++ * 70}ms;display:inline-block;width:.56em;height:.56em;margin:0 .035em;border-radius:50%;background:var(--marble,#FF3A1D);position:relative;top:.012em"></span>`;
  const words = text.split(" ").map((word) => {
    const letters = [...word].map((one) => (/o/i.test(one) ? marble() : escape(one)));
    return `<span style="display:inline-block;white-space:nowrap">${letters.join("")}</span>`;
  });
  return `<span style="${HIDDEN}">${escape(text)}</span><span aria-hidden="true">${words.join(" ")}</span>`;
}

/** Every row of tabs on a page needs its own names, for screen readers. */
let rows = 0;

/**
 * Tabs with one marble, and the marble is the letter o. Every word has a hole where its o should be. Choose one, and the
 * marble jumps out of its word, runs over the other letters like over the keys of a piano, and falls into the hole. Every
 * letter that it hits lets a piece of the new page fall down. A word without an o gets the marble as its full stop.
 *
 * `root` holds one <div data-page data-label="Home" data-color="#F4EFE6"> for each tab, and can give each a `data-ink`
 * for its type. Returns a function that takes everything away again.
 */
export function mountMissingOTabs(
  root: HTMLElement,
  options: MissingOTabsOptions = {},
): () => void {
  const pages = [...root.querySelectorAll<HTMLElement>(":scope > [data-page]")];
  if (!pages.length) return () => {};
  const words = pages.map((page) => page.dataset.label ?? "");
  const ink = (i: number) => pages[i].dataset.ink || INK;
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const name = `missing-o-${++rows}`;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let less = motion.matches;

  const style = document.createElement("style");
  style.textContent = STYLE;
  const bar = document.createElement("div");
  bar.dataset.bar = "";
  bar.role = "tablist";
  const buttons = words.map((word, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.role = "tab";
    button.id = `${name}-tab-${i}`;
    button.ariaLabel = word;
    button.setAttribute("aria-controls", `${name}-page-${i}`);
    const base = document.createElement("span");
    base.dataset.base = "";
    const gap = hole(word);
    const letters = [...word, ...(gap === word.length ? ["."] : [])].map((letter, n) => {
      const span = document.createElement("span");
      span.ariaHidden = "true";
      span.dataset.letter = "";
      if (n === gap) span.dataset.hole = "";
      span.style.whiteSpace = "pre";
      span.textContent = letter;
      return span;
    });
    button.append(base, ...letters);
    return button;
  });
  bar.append(...buttons);
  const ball = document.createElement("div");
  ball.dataset.ball = "";
  ball.ariaHidden = "true";
  ball.style.opacity = "0";
  // a dot, so that you see it roll
  ball.innerHTML = '<svg viewBox="0 0 100 100"><circle cx="50" cy="24" r="11" fill="#fff" /></svg>';
  const spin = ball.firstElementChild as SVGElement;
  root.prepend(style, bar);
  root.append(ball);
  root.dataset.marbles = options.paused ? "still" : "wait";
  pages.forEach((page, i) => {
    page.id ||= `${name}-page-${i}`;
    buttons[i].setAttribute("aria-controls", page.id);
    page.role = "tabpanel";
    page.setAttribute("aria-labelledby", buttons[i].id);
    page.style.background = page.dataset.color ?? "";
    page.style.color = ink(i);
  });
  root.querySelectorAll<HTMLElement>('[data-marbled=""]').forEach((node) => {
    node.innerHTML = marbled(node.textContent.trim());
    node.dataset.marbled = "done";
  });

  let now = clamp(options.start ?? 0, 0, pages.length - 1);
  /** The page that is still behind the new one. */
  let old = -1;
  let busy = false;
  let next = -1;
  let near = -1;
  let held: Point | null = null;
  let W = 0;
  let H = 0;
  let frame = 0;
  let last = 0;
  let clock = 0;
  let ready = false;
  let seen = false;
  let begun = false;
  let keys: Key[] = [];
  let slots: Slot[] = [];
  let holes: { x: number; node: HTMLElement }[] = [];
  let floor = 0;
  let trip: Trip | null = null;
  const pos = { x: 0, y: 0, r: 0, turn: 0, squash: 0, sv: 0 };
  const lean = words.map(() => ({ n: 0, v: 0 }));

  const show = () => {
    bar.ariaLabel = options.label ?? "Pages";
    pages.forEach((page, i) => {
      const is = i === now;
      page.style.visibility = is || i === old ? "visible" : "hidden";
      page.style.zIndex = is ? "1" : "0";
      page.inert = !is;
      page.toggleAttribute("data-on", is);
      buttons[i].ariaSelected = String(is);
      buttons[i].tabIndex = is ? 0 : -1;
    });
  };
  const dye = (i: number) => {
    [...keys, ...holes].forEach((one) => (one.node.style.color = ink(i)));
    buttons.forEach((one) => (one.style.color = ink(i)));
  };

  const measure = () => {
    if (!ready || !root.clientWidth) return;
    const wide = root.clientWidth !== W;
    W = root.clientWidth;
    H = root.clientHeight;
    const pen = document.createElement("canvas").getContext("2d")!;
    const look = getComputedStyle(bar);
    // so that all words fit into one line
    pen.font = `${look.fontWeight} 100px ${look.fontFamily}`;
    const ems = words.reduce((sum, word) => {
      const text = hole(word) === word.length ? `${word}.` : word;
      return sum + [...text].reduce((w, one) => w + pen.measureText(one).width / 100, 0.44);
    }, 0.4);
    const em = Math.min(104, W / ems);
    root.style.setProperty("--bar", `${em.toFixed(2)}px`);
    pen.font = `${look.fontWeight} ${em}px ${look.fontFamily}`;

    const o = root.getBoundingClientRect();
    const zoom = o.width / root.offsetWidth || 1;
    const x0 = o.left + root.clientLeft * zoom;
    const y0 = o.top + root.clientTop * zoom;
    const before = keys;
    before.forEach((one) => (one.node.style.transform = ""));
    keys = [];
    slots = [];
    holes = [];
    words.forEach((word, t) => {
      const base = (buttons[t].firstElementChild!.getBoundingClientRect().bottom - y0) / zoom;
      const gap = hole(word);
      buttons[t].querySelectorAll<HTMLElement>("[data-letter]").forEach((node, i) => {
        const spot = node.getBoundingClientRect();
        const w = spot.width / zoom;
        const x = (spot.left - x0) / zoom + w / 2;
        const size = pen.measureText(i === gap ? (word[gap] ?? "o") : [...word][i]);
        if (i === gap) {
          holes.push({ x, node });
          const tall = size.actualBoundingBoxAscent + size.actualBoundingBoxDescent;
          const stop = gap === word.length;
          const r = stop ? em * 0.13 : tall / 2;
          slots[t] = { x, y: stop ? base - r : base - size.actualBoundingBoxAscent + r, r };
          return;
        }
        const was = before.find((one) => one.node === node);
        const top = base - size.actualBoundingBoxAscent;
        keys.push({ x, top, w, tab: t, node, press: was?.press ?? 0, v: was?.v ?? 0 });
      });
      floor = Math.max(base + em * 0.35, 0);
    });
    // on its way in a row that has just changed, it goes straight to the end
    if (trip && wide) clock = 99;
    if (!trip) Object.assign(pos, slots[now]);
    begin();
    wake();
  };
  /** The tab whose hole is the closest. */
  const closest = (x: number) =>
    slots.reduce(
      (best, one, i) => (Math.abs(one.x - x) < Math.abs(slots[best].x - x) ? i : best),
      0,
    );

  /** The new page comes down in stripes. */
  const curtain = (i: number, heights: number[]) => {
    const n = heights.length;
    const points = ["0% 0%", "100% 0%"];
    for (let k = n - 1; k >= 0; k--) {
      const y = `${(heights[k] * 100).toFixed(2)}%`;
      const right = `${(((k + 1) / n) * 100).toFixed(3)}% ${y}`;
      points.push(right, `${((k / n) * 100).toFixed(3)}% ${y}`);
    }
    pages[i].style.clipPath = `polygon(${points.join()})`;
  };

  const go = (from: number, to: number) => {
    busy = true;
    const a: Point = { x: pos.x, y: pos.y };
    const b = slots[to];
    const r = pos.r;
    const way = b.x > a.x ? 1 : -1;
    // the letters on its way. it takes at most six of them
    const path = keys
      .map((one, i) => ({ one, i }))
      .filter(({ one }) => (one.x - a.x) * way > r * 1.5 && (b.x - one.x) * way > b.r * 1.2)
      .sort((p, q) => (p.one.x - q.one.x) * way);
    const count = Math.min(path.length, Math.max(Math.round(path.length / 2.4), 1), 6);
    let at = 0.09;
    let spot = a;
    const hops: Hop[] = Array.from({ length: count }, (_, n) => {
      const { one, i } = path[Math.round(((n + 0.5) / count) * path.length - 0.5)];
      const to = { x: one.x, y: one.top - r };
      const far = Math.abs(to.x - spot.x);
      const long = n ? 0.145 + Math.min(far / W, 0.3) * 0.22 : 0.25;
      const high = Math.min(r * (n ? 1.5 : 2.6) + far * 0.16, spot.y - r);
      const hop: Hop = { from: spot, to, r: [r, r], at, long, high, key: i };
      at += long;
      spot = to;
      return hop;
    });
    // the last one goes high, and straight down into the hole
    const long = from === to && Math.hypot(a.x - b.x, a.y - b.y) < 2 ? 0.34 : 0.36;
    const high = Math.max(Math.min(r * 3.4, Math.min(spot.y, b.y) - r * 1.1), r);
    hops.push({ from: spot, to: b, r: [r, b.r], at, long, high, key: -1 });
    // a long way is not a slow way
    const speed = Math.min(1, 1.1 / (at + long));
    for (const hop of hops) {
      hop.at *= speed;
      hop.long *= speed;
    }
    const end = (at + long) * speed;
    root.style.setProperty("--wait", `${(end * 0.62).toFixed(2)}s`);
    const n = W < 600 ? 7 : 12;
    const drops = Array.from({ length: n }, (_, k) => {
      const x = ((k + 0.5) / n) * W;
      const hit = hops.find(
        (hop) => hop.key >= 0 && (hop.to.x - x) * way >= -W / n / 2 && (x - a.x) * way >= 0,
      );
      return hit ? hit.at + hit.long : end + (Math.abs(x - b.x) / W) * 0.42;
    });
    trip = { hops, from, to, drops, end, hit: 0, landed: false };
    clock = 0;
    if (from !== to && !less)
      curtain(
        to,
        drops.map(() => 0),
      );
    wake();
  };
  const open = (i: number) => {
    if (options.paused || !slots.length) return;
    if (busy) {
      next = i;
      return;
    }
    const from = now;
    // the same one: it only jumps back into its hole
    if (i === from) return go(from, i);
    old = from;
    now = i;
    go(from, i);
    show();
    options.onChange?.(i);
  };
  const finish = () => {
    if (!trip) return;
    pages[trip.to].style.clipPath = "";
    dye(trip.to);
    trip = null;
    old = -1;
    show();
    busy = false;
    const to = next;
    next = -1;
    if (to >= 0 && to !== now) open(to);
  };
  /** It comes from above, and falls into the first word. */
  const begin = () => {
    if (begun || !slots.length) return;
    if (!seen && !options.paused) return;
    begun = true;
    ball.style.opacity = "1";
    root.dataset.marbles = options.paused ? "still" : "";
    if (less || options.paused) return;
    const b = slots[now];
    const from = { x: b.x, y: -b.r * 2 };
    Object.assign(pos, from, { r: b.r });
    busy = true;
    root.style.setProperty("--wait", "0.75s");
    const hop: Hop = { from, to: b, r: [b.r, b.r], at: 0.25, long: 0.5, high: 1, key: -1 };
    trip = { hops: [hop], from: now, to: now, drops: [], end: 0.75, hit: 0, landed: false };
    clock = 0;
  };

  /** Puts everything where it ends up. */
  const settle = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    held = null;
    next = near = -1;
    finish();
    for (const one of keys) one.press = one.v = 0;
    for (const one of lean) one.n = one.v = 0;
    Object.assign(pos, slots[now], { turn: 0, squash: 0, sv: 0 });
  };

  const press = (x: number, much: number, wide: number) => {
    for (const one of keys) one.v += much * Math.exp(-(((one.x - x) / wide) ** 2));
  };
  /** The marble on its way, and the page behind it. */
  const travel = ({ hops, from, to, drops, end }: Trip) => {
    const hop = hops.find((one) => clock < one.at + one.long) ?? hops[hops.length - 1];
    const t = clamp((clock - hop.at) / hop.long);
    const lastOne = hop.key < 0;
    // over the hole it is already above it, and then it only falls
    const across = lastOne ? 1 - (1 - clamp(t / 0.62)) ** 1.6 : t;
    const y0 = hop.from.y;
    const y1 = hop.to.y;
    const top = Math.min(y0, y1) - hop.high;
    const up = Math.sqrt(y0 - top);
    const peak = lastOne ? 0.5 : up / (up + Math.sqrt(y1 - top));
    pos.x = mix(hop.from.x, hop.to.x, across);
    pos.y =
      t < peak
        ? top + (y0 - top) * (1 - t / peak) ** 2
        : top + (y1 - top) * ((t - peak) / (1 - peak)) ** 2;
    pos.r = mix(hop.r[0], hop.r[1], t);
    while (trip!.hit < hops.length && clock >= hops[trip!.hit].at + hops[trip!.hit].long) {
      const one = hops[trip!.hit++];
      if (one.key >= 0) {
        press(one.to.x, 15, keys[one.key].w * 0.6);
        pos.sv += 9;
      } else {
        // it is an o again, and the word is happy
        press(one.to.x, -11, pos.r * 6);
        pos.sv += 15;
        trip!.landed = true;
      }
    }
    if (trip!.landed) Object.assign(pos, slots[to]);
    if (from === to) return void (clock > end + 0.05 && finish());
    const heights = drops.map((start) => fall((clock - start) / 0.62));
    curtain(to, heights);
    // the type on a stripe gets the new color when the stripe is behind it
    for (const one of [...keys, ...holes]) {
      const h = heights[clamp(Math.floor((one.x / W) * drops.length), 0, drops.length - 1)];
      one.node.style.color = ink(h * H > floor * 0.72 ? to : from);
    }
    if (clock > Math.max(...drops, end) + 0.64) finish();
  };
  const paint = () => {
    for (const one of keys) {
      // a word that you point at opens its hole
      const side = Math.sign(one.x - slots[one.tab].x);
      const push = lean[one.tab].n * side * slots[one.tab].r * 0.32;
      const p = clamp(one.press, -0.7, 0.6);
      const lift = -Math.max(-p, 0) * 34;
      one.node.style.transform = `translate(${push.toFixed(2)}px, ${lift.toFixed(2)}px) scale(${(1 + p * 0.16).toFixed(3)}, ${(1 - Math.max(p, -0.25) * 0.72).toFixed(3)})`;
    }
    const q = clamp(pos.squash, -0.3, 0.4);
    const x = pos.x - pos.r + away() * pos.r * 0.12;
    const y = pos.y - pos.r + q * pos.r * 0.6;
    ball.style.width = ball.style.height = `${(pos.r * 2).toFixed(2)}px`;
    ball.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(1 + q * 0.5).toFixed(3)}, ${(1 - q * 0.6).toFixed(3)})`;
    spin.style.transform = `rotate(${pos.turn.toFixed(3)}rad)`;
  };
  /** The marble leans to the word that you point at. */
  const away = () =>
    near >= 0 && near !== now && !trip ? Math.sign(slots[near].x - pos.x) * lean[near].n : 0;
  const tick = (time: number) => {
    const dt = Math.min(last ? (time - last) / 1000 : 1 / 60, 0.04);
    last = time;
    const before = pos.x;
    let moving = trip || held ? 9 : 0;
    if (trip && less) {
      Object.assign(pos, slots[trip.to]);
      finish();
    } else if (trip) {
      clock += dt * (next >= 0 ? 2 : 1);
      travel(trip);
    } else if (held) {
      const ease = less ? 1 : 1 - Math.exp(-dt * 30);
      pos.x += (held.x - pos.x) * ease;
      pos.y += (held.y - pos.y) * ease;
    } else Object.assign(pos, slots[now]);

    pos.turn += (pos.x - before) / Math.max(pos.r, 1);
    const over = held ? closest(held.x) : near;
    const steps = Math.ceil(dt / 0.006);
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const one of keys) {
        one.v += (-one.press * 520 - one.v * 17) * h;
        one.press += one.v * h;
        moving = Math.max(moving, Math.abs(one.press) * 40 + Math.abs(one.v));
      }
      pos.sv += (-pos.squash * 480 - pos.sv * 16) * h;
      pos.squash += pos.sv * h;
      lean.forEach((one, i) => {
        const goal = i === over && (i !== now || held) ? 1 : 0;
        one.v += ((goal - one.n) * 340 - one.v * 19) * h;
        one.n += one.v * h;
        if (less) Object.assign(one, { n: goal, v: 0 });
        moving = Math.max(moving, Math.abs(goal - one.n) * 30 + Math.abs(one.v));
      });
      moving = Math.max(moving, Math.abs(pos.squash) * 40 + Math.abs(pos.sv));
    }
    if (!trip && !held) {
      // it turns until its dot is at the top again
      const rest = Math.round(pos.turn / (Math.PI * 2)) * Math.PI * 2 + away() * 0.5;
      pos.turn += (rest - pos.turn) * (less ? 1 : 1 - Math.exp(-dt * 12));
      moving = Math.max(moving, Math.abs(rest - pos.turn) * 30);
    }
    paint();
    frame = moving > 0.12 && !options.paused ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    if (frame || !begun) return;
    if (options.paused) return paint();
    last = 0;
    frame = requestAnimationFrame(tick);
  };

  const here = (e: MouseEvent): Point => {
    const o = root.getBoundingClientRect();
    const zoom = o.width / root.offsetWidth || 1;
    return {
      x: (e.clientX - o.left) / zoom - root.clientLeft,
      y: (e.clientY - o.top) / zoom - root.clientTop,
    };
  };
  const tabAt = (e: MouseEvent) =>
    buttons.findIndex((one) => {
      const o = one.getBoundingClientRect();
      const inside = e.clientX >= o.left && e.clientX <= o.right;
      return inside && e.clientY >= o.top && e.clientY <= o.bottom;
    });
  const point = (i: number) => {
    if (i === near || options.paused) return;
    near = i;
    wake();
  };
  const down = (e: PointerEvent) => {
    if (e.button || busy || held || options.paused || !slots.length) return;
    const p = here(e);
    const far = Math.hypot(p.x - pos.x, p.y - pos.y);
    if (e.target !== ball && (e.isTrusted || far > pos.r)) return;
    held = p;
    if (e.isTrusted) ball.setPointerCapture(e.pointerId);
    wake();
  };
  const move = (e: PointerEvent) => {
    if (held) held = here(e);
    else if (e.pointerType !== "touch") point(tabAt(e));
  };
  const up = (e: PointerEvent) => {
    if (!held) return;
    const to = closest(held.x);
    held = null;
    if (e.type === "pointerup") open(to);
    else wake();
  };
  const click = (e: MouseEvent) => {
    // a click that comes from the page itself has no tab as its target, only a place
    const button = (e.target as Element).closest<HTMLButtonElement>("[role=tab]");
    const i = button ? buttons.indexOf(button) : e.isTrusted ? -1 : tabAt(e);
    if (i >= 0 && i !== now) open(i);
    else if (i >= 0 && busy) next = -1;
  };
  const type = (e: KeyboardEvent) => {
    const at = buttons.indexOf(e.target as HTMLButtonElement);
    if (at < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
    const last = buttons.length - 1;
    const goals: Record<string, number> = {
      ArrowLeft: at ? at - 1 : last,
      ArrowRight: at < last ? at + 1 : 0,
      Home: 0,
      End: last,
    };
    const to = goals[e.key];
    if (to === undefined) return;
    e.preventDefault();
    buttons[to].focus();
  };
  root.addEventListener("pointerdown", down, listen);
  root.addEventListener("pointermove", move, listen);
  root.addEventListener("pointerup", up, listen);
  root.addEventListener("pointercancel", up, listen);
  root.addEventListener("pointerleave", () => !held && point(-1), listen);
  root.addEventListener("click", click, listen);
  bar.addEventListener("keydown", type);
  bar.addEventListener("focusin", (e) => {
    const button = e.target as HTMLButtonElement;
    if (button.matches(":focus-visible")) point(buttons.indexOf(button));
  });
  bar.addEventListener("focusout", () => point(-1));
  motion.addEventListener("change", () => ((less = motion.matches), wake()), listen);
  root.addEventListener(
    "refresh",
    () => {
      bar.ariaLabel = options.label ?? "Pages";
      if (options.paused && begun) settle();
      if (begun) root.dataset.marbles = options.paused ? "still" : "";
      begin();
      wake();
    },
    listen,
  );

  show();
  dye(now);
  let alive = true;
  const sizes = new ResizeObserver(measure);
  const eyes = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (!seen) return;
    begin();
    wake();
  });
  eyes.observe(root);
  // one font of the list can be missing, and the others still have to load
  const face = getComputedStyle(root).fontFamily;
  const fonts = face.split(",").map((one) => document.fonts.load(`900 60px ${one}`));
  Promise.allSettled(fonts).then(() => {
    if (!alive) return;
    ready = true;
    measure();
    sizes.observe(root);
  });

  return () => {
    alive = false;
    signal.abort();
    cancelAnimationFrame(frame);
    sizes.disconnect();
    eyes.disconnect();
    for (const node of [style, bar, ball]) node.remove();
    delete root.dataset.marbles;
    pages.forEach((page) => {
      if (page.id.startsWith(name)) page.removeAttribute("id");
      page.removeAttribute("aria-labelledby");
      page.removeAttribute("data-on");
      page.style.clipPath = "";
    });
  };
}

/* React */

export interface MissingOTab {
  label: string;
  page: ReactNode;
  /** The color of the page, and of the type on it. */
  color: string;
  ink?: string;
}

export interface MissingOTabsProps extends MissingOTabsOptions {
  tabs: MissingOTab[];
  marble?: string;
  className?: string;
  style?: CSSProperties;
}

/** Big type for your pages. Every o is a marble too, and they fall into the words when the page opens. */
export function Marbled({ children }: { children: string }) {
  return <span data-marbled="done" dangerouslySetInnerHTML={{ __html: marbled(children) }} />;
}

export function MissingOTabs({
  tabs,
  label = "Pages",
  start = 0,
  marble = "#FF3A1D",
  onChange,
  paused = false,
  className,
  style,
}: MissingOTabsProps) {
  const root = useRef<HTMLElement>(null);
  const live = useRef<MissingOTabsOptions>({ start, label, paused });
  const [first] = useState(start);
  // about the size that the words get, until they are measured
  const ems = tabs.reduce((sum, one) => sum + one.label.length * 0.62 + 0.52, 0);
  const key = JSON.stringify(tabs.map((one) => [one.label, one.color, one.ink]));

  useEffect(() => {
    Object.assign(live.current, { label, paused, onChange });
  });
  useEffect(() => mountMissingOTabs(root.current!, live.current), [key]);
  useEffect(() => {
    root.current!.dispatchEvent(new Event("refresh"));
  }, [label, paused]);

  return (
    <section
      ref={root}
      data-slot="missing-o-tabs"
      className={className}
      style={
        {
          "--marble": marble,
          "--bar": `min(104px, ${(100 / ems).toFixed(2)}cqw)`,
          position: "relative",
          boxSizing: "border-box",
          width: "100%",
          height: 460,
          overflow: "hidden",
          containerType: "size",
          background: tabs[first]?.color,
          ...style,
        } as CSSProperties
      }
    >
      {tabs.map((one, i) => (
        <div
          key={i}
          data-page=""
          data-label={one.label}
          data-color={one.color}
          data-ink={one.ink}
          style={{
            position: "absolute",
            inset: 0,
            borderTop: "calc(var(--bar) * 2.2 + 16px) solid transparent",
            background: one.color,
            color: one.ink ?? INK,
            visibility: i === first ? "visible" : "hidden",
          }}
        >
          {one.page}
        </div>
      ))}
    </section>
  );
}
