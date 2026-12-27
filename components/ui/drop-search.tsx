"use client";

// Drop search from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export interface DropItem {
  label: string;
  hint?: string;
}

export interface DropSearchOptions {
  /** Everything that can be found, up to 255. */
  items: DropItem[];
  label?: string;
  /** Called when the drop has filled the box. */
  onSelect?: (index: number) => void;
  /** Called as soon as somebody opens a word, and with null once they are back at the pool. */
  onOpen?: (index: number | null) => void;
  /** The pool: its color at the top and at the bottom, and its shadows. */
  paper?: string;
  light?: string;
  shade?: string;
  /** The words. */
  ink?: string;
  /** The letters that you typed. */
  hot?: string;
  /** Holds the water still. */
  paused?: boolean;
}

const COLORS = {
  paper: "#0A2BDB",
  light: "#0F86FF",
  shade: "#020B4A",
  ink: "#FFFFFF",
  hot: "#FFE24D",
};

type Point = { x: number; y: number };
type Word = Point & { text: string; hint: string; w: number; h: number; font: number };
/** All that a drop has: its middle, half the length of its straight part, its radius, how much it makes big, and what it looks at. */
const KEYS = ["x", "y", "a", "r", "m", "lx", "ly"] as const;
type State = Record<(typeof KEYS)[number], number>;
type Drop = State & {
  v: State;
  tx: number;
  ty: number;
  late: number;
  gone: boolean;
  fresh: boolean;
};

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const both = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/** The best first. A match at the start is better than one at the start of a word, and that is better than one inside. */
const find = (items: DropItem[], query: string) => {
  const q = plain(query.trim());
  if (!q) return [];
  const rankOf = (text: string, hint: string) => {
    if (text.startsWith(q)) return 0;
    if (text.includes(` ${q}`)) return 1;
    if (text.includes(q)) return 2;
    return hint.startsWith(q) || hint.includes(` ${q}`) ? 3 : 9;
  };
  return items
    .map((item, i) => {
      const text = plain(item.label);
      const rank = rankOf(text, plain(item.hint ?? ""));
      const at = rank === 1 ? text.indexOf(` ${q}`) + 1 : text.indexOf(q);
      return { i, rank, at, much: q.length, size: text.length };
    })
    .filter((one) => one.rank < 9)
    .sort((a, b) => a.rank - b.rank || a.size - b.size || a.i - b.i);
};

/** How many small drops there can be, next to the big one. */
const SIDE = 6;
const SPLASH = 10;
const WAVES = 9;
const MANY = (SIDE + 1) * 2 + 2 + SPLASH;
const MOST = 256;
const CAP = 0.729;
const VERTEX = `#version 300 es
in vec2 at; void main(){ gl_Position = vec4(at, 0., 1.); }`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D print, ids, strong, near;
uniform vec2 size;
uniform float dot_, count, goo, flat_, texel, gap;
uniform vec3 paper, light, shade, ink, hot;
uniform float time, swirl, front, ring;
uniform vec4 waves[${WAVES}];   // where, how old, how strong
uniform vec4 drops[${MANY}];   // middle, half its straight part, radius
uniform vec4 lens[${MANY}];    // what it looks at, how big, and 1 for the big one
uniform vec4 word;             // the best match on the page: its middle and its size
uniform vec4 sheet;            // the same word, drawn very big: its half size on the page, and its strength
out vec4 color;

vec3 ground;
/** The net of light that you see in a pool. */
float net(vec2 p) {
  vec2 q = mod(p, 6.2832) - 250.;
  vec2 i = q;
  float c = 1.;
  for (int n = 0; n < 4; n++) {
    float t = time * .55 * (1. - 3.5 / float(n + 1));
    i = q + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1. / length(vec2(q.x / (sin(i.x + t) / .005), q.y / (cos(i.y + t) / .005)));
  }
  c = 1.17 - pow(c / 4., 1.4);
  return clamp(pow(abs(c), 8.), 0., 1.);
}
vec3 page(vec2 p, float px, float big) {
  vec3 paper = ground;
  float gone = 0.;
  if (big > .5 && gap > 0.) {
    // the lines around the word make room for it
    float y = p.y - word.y;
    float edge = word.w * .5 + word.w * .1;
    if (abs(y) > edge) p.y = word.y + sign(y) * (abs(y) < edge + gap ? 1e5 : abs(y) - gap);
    if (abs(y) > edge && abs(y) < edge + gap) p.y = -1e5;
    vec2 q = vec2(p.x, word.y + y) - word.xy;
    if (abs(q.x) < sheet.x && abs(q.y) < sheet.y) {
      vec3 t = textureLod(near, .5 + q / sheet.xy * .5, log2(max(px * 1024. / sheet.x, 1.))).rgb;
      if (abs(q.x) < word.z * .5 + word.w * .12 || abs(y) > edge) {
        vec3 c = mix(paper, ink, clamp(t.r + t.g, 0., 1.));
        c = mix(c, hot, clamp(t.g * 1.02, 0., 1.));
        return mix(c, ink, t.b * .72 * sheet.w);
      }
    }
  }
  if (big < .5 && swirl > 0.) {
    // the rings: the words ride on them, away from the drop, until they are off the page
    vec2 o = p - drops[1].xy;
    vec2 core = vec2(clamp(o.x, -drops[1].z, drops[1].z), 0.);
    float far = length(o - core);
    // it starts slowly, so nothing jumps
    float start = smoothstep(0., .3, swirl);
    float from = far - front * start;
    if (from < 0.) return paper;
    px *= 1. + 1.5 * exp(-from / 60.) * start;
    p = drops[1].xy + core + (o - core) / max(far, .001) * from;
    gone = (1. - smoothstep(10., 90., from)) * start;
  }
  if (p.y < 0. || p.y > size.y || p.x < 0. || p.x > size.x) return paper;
  int id = int(floor(texture(ids, p / size).r * 255. + .5));
  if (id == 255) return paper;
  // every word floats by itself: its middle, how bright it is, and how deep
  vec4 me = texelFetch(strong, ivec2(id, 0), 0);
  float small = 1. - me.w * .42;
  vec2 at = me.xy + (p - me.xy - vec2(sin(time * 1.3 + float(id) * 2.1), cos(time * 1.7 + float(id) * 1.3)) * 1.3 * (1. - big * .5)) / small;
  float t = textureLod(print, at / size, log2(max(px * texel / small, 1.)) + me.w * 1.7).r;
  vec4 body = texelFetch(strong, ivec2(id, 1), 0);
  vec2 off = abs(at - me.xy) - body.xy;
  if (off.x > body.y * .16 || off.y > body.y * .3) return paper;
  return mix(paper, ink, t * (1. - gone) * me.z * (big > .5 ? 1. - smoothstep(0., .3, flat_) : 1.));
}
/** The edge of a drop is never quite round, and every drop has its own shape. */
float uneven(int i, vec2 to, float r) {
  float k = i == 0 ? .02 : .075;
  float n = drops[i].z * .013 + lens[i].x * .021 + float(i == 0);
  return k * min(r, 80.) * (sin(to.x / r * 1.25 + n + time * 1.1) * cos(to.y / r * 1.5 - n * 1.7) + .5 * sin(to.x / r * 2.6 - to.y / r * 1.9 + n * 2.3 + time * 1.6));
}
vec3 water(int i, vec2 p, float d) {
  vec4 me = drops[i], eye = lens[i];
  float ball = eye.w > .5 ? 1. - flat_ : 1.;
  vec2 to = p - me.xy;
  float s = clamp(to.x, -me.z, me.z);
  vec2 v = vec2(to.x - s, to.y);
  vec2 n = v / max(length(v), .0001);
  float q = clamp(1. + d / me.w, 0., .999);
  float q3 = q * q * q;
  float bend = pow(q, 9.) * 1.25 * ball;
  float px = (1. + pow(q, 6.) * 5. * ball) / eye.z;
  vec3 c;
  for (int k = 0; k < 3; k++) {
    // every color bends a little different
    float g = bend * (1. + (float(k) - 1.) * .11) + (float(k) - 1.) * .012 * q3 * ball;
    vec2 eyeAt = eye.xy + (vec2(s, 0.) + v + n * me.w * g) / eye.z;
    vec3 seen = page(eyeAt, px, eye.w);
    if (q < .3 && k == 0) { c = seen; break; }
    c[k] = seen[k];
  }
  // the light comes from the top left, goes through, and comes out at the other side
  float side = dot(n, normalize(vec2(-.62, -.78)));
  c = mix(c, shade, (.46 * pow(q, 5.) * smoothstep(-.3, 1., side) + .42 * pow(q, 26.)) * ball);
  c = mix(c, vec3(1.), (.85 * pow(q, 4.5) * pow(max(-side, 0.), 1.4) * (1. - pow(q, 30.)) + .09 * (1. - q3)) * ball);
  float arc = smoothstep(.8, .97, side) * smoothstep(.07, .02, abs(q - .8));
  float line = me.z > 2. ? smoothstep(.98, 1., -n.y) * smoothstep(.055, .015, abs(q - .8)) * smoothstep(me.z, me.z * .3, abs(to.x + me.z * .35)) * step(abs(to.x), me.z) : 0.;
  float spark = smoothstep(.985, .995, -side) * smoothstep(.04, .01, abs(q - .84));
  return mix(c, vec3(1.), max(max(arc, line * .8), spark * .8) * .95 * ball);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * dot_ - gl_FragCoord.y) / dot_;
  float one = 1. / dot_;
  vec2 real = p;
  // the waves move everything that floats, and the light plays on them
  vec2 push = vec2(0.);
  float glint = 0.;
  for (int i = 0; i < ${WAVES}; i++) {
    if (waves[i].w <= 0.) continue;
    vec2 to = p - waves[i].xy;
    float far = length(to) + .001;
    float x = (far - waves[i].z * 520.) / 46.;
    if (abs(x) > 3.) continue;
    float much = waves[i].w * exp(-x * x * .7) * exp(-waves[i].z * 1.5);
    push += to / far * sin(x * 2.2) * much;
    glint += dot(to / far, vec2(-.62, -.78)) * cos(x * 2.2) * much;
  }
  vec2 calm = push;
  if (swirl > 0. && flat_ < 1.) {
    // the rings. the first one is the highest, and all of them have the shape of the drop
    vec2 o = p - drops[1].xy;
    vec2 to = vec2(o.x - clamp(o.x, -drops[1].z, drops[1].z), o.y);
    float far = length(to) + .001;
    float x = (far - front) / ring;
    float train = smoothstep(.75, .1, x) * smoothstep(-6.2, -1., x) * (1. - flat_) * smoothstep(0., .16, swirl);
    float up = cos(x * 6.2832), slope = sin(x * 6.2832);
    vec2 n = to / far;
    push += n * slope * train * 1.9;
    glint += (dot(n, vec2(-.62, -.78)) * slope * .75 + pow(max(up, 0.), 3.) * .5 - pow(max(-up, 0.), 2.) * .3) * train;
  }
  p += push * 17.;
  float tall = clamp(real.y / size.y, 0., 1.);
  float web = net(p / 175.) * .55 + net(p.yx / 108. + 3.) * .25;
  ground = mix(paper, light, tall * tall * .35 + tall * .65);
  ground = mix(ground, vec3(.62, .93, 1.), web * .42);
  vec3 c = page(p, one, 0.);
  c = mix(c, vec3(1.), clamp(glint, 0., 1.) * .55);
  c = mix(c, shade, clamp(-glint, 0., 1.) * .4);
  p = real + calm * 6.;
  float total = 0., dark = 0., glow = 0., da = 1e9, db = 1e9;
  int a = 0, b = 0;
  for (int i = 0; i < int(count + .5); i++) {
    vec4 me = drops[i];
    vec2 to = p - me.xy;
    vec2 v = vec2(to.x - clamp(to.x, -me.z, me.z), to.y);
    float far = length(v);
    float d = far - me.w + uneven(i, to, me.w) * (lens[i].w > .5 ? 1. - flat_ : 1.);
    float side = dot(v / max(far, .001), vec2(.62, .78));
    float o = max(d, 0.);
    float r = min(me.w, 90.);
    dark = max(dark, exp(-o / (r * .3)) * .46 * smoothstep(-.35, 1., side) + exp(-o / (r * .06)) * .2);
    glow = max(glow, exp(-pow((o - r * .1) / (r * .11), 2.)) * pow(max(side, 0.), 6.) * .75);
    total += exp(clamp(-d / goo, -80., 80.));
    if (d < da) { db = da; b = a; da = d; a = i; }
    else if (d < db) { db = d; b = i; }
  }
  c = mix(c, shade, dark * .85);
  c = mix(c, vec3(1.), glow);
  float d = da < -60. ? da : -goo * log(max(total, 1e-34));
  float in_ = clamp(.5 - d * dot_, 0., 1.);
  if (in_ > 0.) {
    vec3 g = water(a, p, d);
    float close = clamp(1. - (db - da) / goo, 0., 1.);
    if (close > 0.) g = mix(g, water(b, p, d), close * .5);
    c = mix(c, g, in_);
  }
  color = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 255., 1.);
}`;

const STYLE = `
[data-pool] canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none }
[data-pool] [data-bar] { position: absolute; z-index: 1; display: flex; align-items: center; gap: 4px; box-sizing: border-box; transition: opacity 0.2s }
[data-pool]:not([data-state="pool"]) [data-bar] { opacity: 0 }
[data-pool] input { flex: 1; min-width: 0; height: 100%; margin: 0; padding: 0; border: 0; outline: 0; background: none; color: inherit; caret-color: var(--hot); font: inherit; font-weight: 800; letter-spacing: -0.02em; appearance: none }
[data-pool] input::placeholder { color: inherit; opacity: 0.85 }
[data-pool] [data-count] { flex: none; font-size: 0.7em; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap }
[data-pool] [data-clear] { display: grid; flex: none; place-items: center; width: 44px; height: 44px; margin: 0 -10px 0 0; padding: 0; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer; outline: 0 solid; outline-offset: -4px; -webkit-tap-highlight-color: transparent }
[data-pool] [data-clear][hidden] { display: none }
[data-pool] [data-clear] svg { width: 20px; height: 20px }
[data-pool] button:focus-visible { outline-width: 3px }
[data-pool] [data-status], [data-pool] ul { position: absolute; width: 1px; height: 1px; margin: 0; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
[data-pool] [data-back] { position: absolute; top: clamp(14px, 2.4cqw, 30px); left: clamp(14px, 2.4cqw, 30px); z-index: 2; height: clamp(44px, 10cqh, 56px); margin: 0; padding: 0 clamp(20px, 5cqh, 28px); border: 0; border-radius: 999px; background: var(--ink); color: var(--paper); font: inherit; font-size: clamp(16px, 3cqh, 18px); font-weight: 800; line-height: 1; cursor: pointer; outline: 0 solid var(--ink); outline-offset: 4px; opacity: 0; pointer-events: none; transition: opacity 0.1s, transform 0.2s; -webkit-tap-highlight-color: transparent }
[data-pool] [data-page] { position: absolute; left: 0; right: 0; bottom: clamp(20px, 6cqh, 64px); z-index: 2; padding: 0 24px; font-size: clamp(15px, 1.6cqw, 21px); font-weight: 600; line-height: 1.4; text-align: center; opacity: 0; pointer-events: none; transition: opacity 0.1s }
[data-pool] [data-page] a { color: inherit }
[data-pool][data-state="open"] :is([data-back], [data-page]) { opacity: 1; pointer-events: auto; transition-duration: 0.3s, 0.2s }
@media (hover: hover) { [data-pool] [data-back]:hover { transform: scale(1.05) } }
[data-pool] [data-back]:active { transform: scale(0.95) }
[data-pool="plain"] { overflow: auto !important }
[data-pool="plain"] ul { position: static; display: flex; flex-wrap: wrap; gap: 4px 20px; width: auto; height: auto; padding: 130px 20px 20px; clip-path: none; font-size: 28px; font-weight: 900; line-height: 1.2; list-style: none; text-transform: uppercase }
[data-pool="plain"] li { cursor: pointer }
[data-pool="plain"] li[aria-selected="true"] { color: var(--hot) }
@media (prefers-reduced-motion: reduce) { [data-pool] :is([data-bar], [data-back], [data-page]) { transition: none } }`;

/** Every search on a page needs its own names, for screen readers. */
let searches = 0;

/**
 * A search in a pool. Every word floats on the water. Every letter you type makes a wave, what does not fit sinks, and
 * drops run out of the search bar onto everything that fits. The best match gets the biggest drop. Open it, and rings
 * roll out of it, carry all the words away, and the last one is the drop.
 *
 * What is in `root` under `data-page` shows once the drop has filled the box. Returns a function that takes
 * everything away again.
 */
export function mountDropSearch(root: HTMLElement, options: DropSearchOptions): () => void {
  const items = options.items.slice(0, MOST - 1);
  if (!items.length) return () => {};
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const off: (() => void)[] = [() => signal.abort()];
  const name = `drop-search-${++searches}`;

  const add = <K extends keyof HTMLElementTagNameMap>(tag: K, data = "", to = root) => {
    const node = document.createElement(tag);
    if (data) node.setAttribute(`data-${data}`, "");
    to.append(node);
    off.push(() => node.remove());
    return node;
  };
  add("style").textContent = STYLE;
  root.dataset.pool = "";
  off.push(() => {
    delete root.dataset.pool;
    delete root.dataset.state;
    root.style.cursor = "";
    for (const color of ["paper", "ink", "hot"]) root.style.removeProperty(`--${color}`);
  });
  const stop = () => off.forEach((undo) => undo());

  const node = add("canvas");
  node.ariaHidden = "true";
  const strip = add("div", "bar");
  const field = add("input", "", strip);
  field.type = "text";
  field.role = "combobox";
  field.autocomplete = "off";
  field.spellcheck = false;
  field.maxLength = 40;
  field.setAttribute("aria-autocomplete", "list");
  field.setAttribute("aria-controls", name);
  field.enterKeyHint = "search";
  const counter = add("span", "count", strip);
  counter.ariaHidden = "true";
  const clear = add("button", "clear", strip);
  clear.type = "button";
  clear.ariaLabel = "Clear the search";
  clear.hidden = true;
  clear.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>';
  const status = add("p", "status");
  status.role = "status";
  const options_ = add("ul");
  options_.id = name;
  options_.role = "listbox";
  const back = add("button", "back");
  back.type = "button";
  back.textContent = "Back";

  const gl = node.getContext("webgl2", { antialias: false, alpha: false });
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let less = motion.matches;

  let list: ReturnType<typeof find> = [];
  /** Which of the matches the arrow keys are at. */
  let at = 0;
  let typed = false;
  /** The word under the big drop. */
  let best = 0;
  // the way into a word, 0 to 1
  let way = 0;
  let going = 0;
  let finger = false;

  const setState = (to: "pool" | "moving" | "open") => {
    root.dataset.state = to;
    strip.inert = options_.inert = to !== "pool";
    back.inert = to !== "open";
    const page = root.querySelector<HTMLElement>("[data-page]");
    if (page) page.inert = to !== "open";
  };
  /** Shows what is found to people who read or hear the list. */
  const tell = () => {
    const none = typed && !list.length;
    const shown = typed || gl ? list.slice(0, gl ? SIDE + 1 : MOST).map((one) => one.i) : null;
    options_.replaceChildren(
      ...(shown ?? items.map((_, i) => i)).map((i) => {
        const { label, hint } = items[i];
        const row = document.createElement("li");
        row.id = `${name}-${i}`;
        row.role = "option";
        row.ariaSelected = String(list[at]?.i === i);
        row.textContent = hint && gl ? `${label}, ${hint}` : label;
        row.addEventListener("click", () => open(i));
        return row;
      }),
    );
    field.ariaExpanded = String(list.length > 0);
    if (list[at]) field.setAttribute("aria-activedescendant", `${name}-${list[at].i}`);
    else field.removeAttribute("aria-activedescendant");
    counter.textContent = typed ? (none ? "No match" : String(list.length)) : "";
    clear.hidden = !field.value;
    status.textContent = !typed
      ? ""
      : none
        ? "No match"
        : `${list.length} found. ${items[list[at].i].label} is the best`;
  };
  const search = () => {
    list = find(items, field.value);
    typed = !!field.value.trim();
    at = 0;
    tell();
    show();
  };
  const open = (i: number) => {
    if (going) return;
    if (gl) return enter(i);
    options.onSelect?.(i);
  };
  const empty = () => {
    field.value = "";
    search();
  };

  let W = 0;
  let H = 0;
  let dense = 1;
  let quality = 1;
  let frame = 0;
  let last = 0;
  let clock = 0;
  let ready = false;
  let seen = true;
  let words: Word[] = [];
  let face = "";
  const strong = new Float32Array(MOST);
  const deep = new Float32Array(MOST);
  const facts = new Float32Array(MOST * 8);
  const wish = new Float32Array(MOST).fill(0.86);
  const waves = Array.from({ length: WAVES }, () => ({ x: 0, y: 0, age: 9, size: 0 }));
  const wave = (x: number, y: number, size: number) => {
    if (less) return;
    const old = waves.reduce((a, b) => (b.age > a.age ? b : a));
    Object.assign(old, { x, y, size, age: 0 });
  };

  const zero = (): State => ({ x: 0, y: 0, a: 0, r: 0, m: 1, lx: 0, ly: 0 });
  const birth = (x: number, y: number): Drop => ({
    ...zero(),
    x,
    y,
    lx: x,
    ly: y,
    tx: x,
    ty: y,
    v: { ...zero(), m: 0 },
    late: 0,
    gone: false,
    fresh: true,
  });
  const bar = { x: 0, y: 0, a: 0, r: 0, puff: 0, v: 0 };
  let big = birth(0, 0);
  const side = new Map<number, Drop>();
  let goals = new Map<number, State>();
  // drops that fly out when the big one lands, and come back to it
  let splash: (Point & { vx: number; vy: number; r: number; age: number })[] = [];
  let landed = true;
  /** How much room the big word has between its lines, 0 to 1. */
  let room = 0;
  let tour = 0;
  let hover = false;
  /** The closest place in the search bar. */
  const inBar = (x: number) => clamp(x, bar.x - bar.a, bar.x + bar.a);
  const land = () => {
    landed = true;
    if (less) return;
    wave(big.x, big.y, typed ? 1.5 : 0.75);
    if (!typed) return;
    splash = Array.from({ length: SPLASH }, (_, i) => {
      const a = (i / SPLASH) * Math.PI * 2 + 0.3 * Math.sin(i * 5);
      const v = 760 + 420 * Math.abs(Math.sin(i * 3.1));
      return {
        x: big.x + Math.cos(a) * (big.a + big.r * 0.7),
        y: big.y + Math.sin(a) * big.r * 0.7,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        r: 10 + 12 * Math.abs(Math.sin(i * 1.7)),
        age: 0,
      };
    });
  };

  // what goes to the graphics card
  let program: WebGLProgram;
  let spots = new Map<string, WebGLUniformLocation | null>();
  const set = (name: string, ...n: number[]) => {
    if (!gl) return;
    if (!spots.has(name)) spots.set(name, gl.getUniformLocation(program, name));
    const spot = spots.get(name)!;
    if (n.length === 1) gl.uniform1f(spot, n[0]);
    else if (n.length === 2) gl.uniform2f(spot, n[0], n[1]);
    else if (n.length === 3) gl.uniform3f(spot, n[0], n[1], n[2]);
    else gl.uniform4f(spot, n[0], n[1], n[2], n[3]);
  };
  const dress = () => {
    const label = options.label ?? "Search";
    field.placeholder = label;
    field.ariaLabel = options_.ariaLabel = label;
    for (const key of Object.keys(COLORS) as (keyof typeof COLORS)[]) {
      const color = options[key] ?? COLORS[key];
      set(key, ...rgb(color));
      if (key !== "light" && key !== "shade") root.style.setProperty(`--${key}`, color);
    }
  };
  const build = () => {
    if (!gl) return;
    spots = new Map();
    program = gl.createProgram()!;
    for (const [kind, code] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const place = gl.getAttribLocation(program, "at");
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    ["print", "ids", "strong", "near"].forEach((name, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      const soft = i === 0 || i === 3;
      const small = soft ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, soft ? gl.LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(gl.getUniformLocation(program, name), i);
    });
    dress();
  };

  /** Prints all the words, in lines that are as wide as the page. */
  const print = () => {
    if (!gl) return;
    const top = bar.y + bar.r + Math.min(H * 0.045, 34);
    const margin = Math.max(W * 0.014, 10);
    const high = H - top;
    const sharp = Math.min(devicePixelRatio || 1, 2);
    const scale = Math.min((W < 600 ? 3.4 : 2.6) * sharp, 4096 / W, 4096 / H);
    const paper = document.createElement("canvas");
    paper.width = Math.round(W * scale);
    paper.height = Math.round(H * scale);
    const c = paper.getContext("2d", { willReadFrequently: true })!;
    const font = (size: number) => `900 ${size}px ${face}`;
    c.font = font(100);
    const wides = items.map((one) => c.measureText(one.label.toUpperCase()).width / 100);
    const space = 0.3;
    const air = 0.17;
    /** The lines for letters of about this size. */
    const lines = (size: number) => {
      const out: { from: number; to: number; font: number }[] = [];
      for (let i = 0; i < items.length;) {
        let n = i;
        let sum = 0;
        while (
          n < items.length &&
          (n === i || (sum + space + wides[n] * 0.5) * size < W - margin * 2)
        ) {
          sum += wides[n] + (n > i ? space : 0);
          n++;
        }
        out.push({ from: i, to: n, font: Math.min((W - margin * 2) / sum, size * 1.7) });
        i = n;
      }
      return out;
    };
    let pick = lines(10);
    const tall = (all: typeof pick) =>
      all.reduce((sum, one) => sum + one.font * (CAP + air), 0) + margin;
    for (let size = 10; size < 200; size += 0.5) {
      const next = lines(size);
      if (tall(next) > high) break;
      pick = next;
    }
    const loose = clamp(1 + (high - tall(pick)) / (tall(pick) - margin), 1, 1.35);
    words = [];
    c.fillStyle = "#000";
    c.fillRect(0, 0, paper.width, paper.height);
    c.scale(scale, scale);
    c.fillStyle = "#F00";
    c.textBaseline = "alphabetic";
    const cell = Math.max(1, Math.ceil(Math.max(W, H) / 1024));
    const iw = Math.ceil(W / cell);
    const ih = Math.ceil(H / cell);
    const names = new Uint8Array(iw * ih).fill(255);
    let y = top;
    for (const line of pick) {
      const step = line.font * (CAP + air) * loose;
      const pad = (space / 2) * line.font;
      let x = margin;
      c.font = font(line.font);
      for (let i = line.from; i < line.to; i++) {
        const text = items[i].label.toUpperCase();
        const w = wides[i] * line.font;
        const h = CAP * line.font;
        const mid = y + step / 2;
        c.fillText(text, x, mid + h / 2);
        words.push({
          text,
          hint: items[i].hint ?? "",
          x: x + w / 2,
          y: mid,
          w,
          h,
          font: line.font,
        });
        const from = Math.max(Math.floor((x - pad) / cell), 0);
        const to = Math.min(Math.ceil((x + w + pad) / cell), iw);
        for (let b = Math.floor(y / cell); b < Math.min((y + step) / cell, ih); b++)
          names.fill(i, b * iw + from, b * iw + to);
        x += w + space * line.font;
      }
      y += step;
    }
    // the plain pixels, because not every browser takes them from a canvas in time
    const all = c.getImageData(0, 0, paper.width, paper.height).data;
    const red = new Uint8Array(paper.width * paper.height);
    for (let i = 0; i < red.length; i++) red[i] = all[i * 4];
    const { TEXTURE_2D, R8, RED, UNSIGNED_BYTE } = gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(TEXTURE_2D, 0, R8, paper.width, paper.height, 0, RED, UNSIGNED_BYTE, red);
    gl.generateMipmap(TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(TEXTURE_2D, 0, R8, iw, ih, 0, RED, UNSIGNED_BYTE, names);
    set("size", W, H);
    set("texel", scale);
  };
  /** The best match once more, but big enough to stay sharp, and with the letters that you typed. */
  const half = { x: 1, y: 1 };
  const sheet = document.createElement("canvas");
  sheet.width = 2048;
  sheet.height = 1024;
  const pen = sheet.getContext("2d", { willReadFrequently: true })!;
  const write = () => {
    const one = words[best];
    if (!one || !gl) return;
    const goal = wanted();
    const small = clamp(one.h * 0.27, 21 / goal.m, 27 / goal.m);
    half.y = one.h / 2 + 62 / goal.m + small * 1.4;
    half.x = one.w / 2 + one.h * 0.2;
    if (half.x < half.y * 2) half.x = half.y * 2;
    else half.y = half.x / 2;
    const k = 1024 / half.x;
    pen.save();
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, 2048, 1024);
    pen.translate(1024, 512);
    pen.scale(k, k);
    pen.globalCompositeOperation = "lighter";
    pen.font = `900 ${one.font}px ${face}`;
    const hit = typed ? list.find((entry) => entry.i === best) : undefined;
    const parts = hit && hit.rank < 3 ? [hit.at, hit.at + hit.much] : [0, 0];
    const left = -one.w / 2;
    const before = (n: number) => left + pen.measureText(one.text.slice(0, n)).width;
    const from = before(parts[0]);
    const to = before(parts[1]);
    const piece = (color: string, x: number, w: number) => {
      pen.save();
      pen.beginPath();
      pen.rect(x, -one.h, w, one.h * 2);
      pen.clip();
      pen.fillStyle = color;
      pen.fillText(one.text, left, one.h / 2);
      pen.restore();
    };
    piece("#F00", left - one.h, from - left + one.h);
    piece("#0F0", from, to - from);
    piece("#F00", to, one.w / 2 + one.h - to);
    pen.fillStyle = "#00F";
    pen.font = `700 ${small}px ${face}`;
    pen.textAlign = "center";
    pen.fillText(one.hint, 0, one.h / 2 + one.h * 0.1 + 7 / goal.m + small);
    pen.restore();
    const pixels = new Uint8Array(pen.getImageData(0, 0, 2048, 1024).data.buffer);
    const { TEXTURE_2D, RGBA, UNSIGNED_BYTE } = gl;
    gl.activeTexture(gl.TEXTURE3);
    gl.texImage2D(TEXTURE_2D, 0, RGBA, 2048, 1024, 0, RGBA, UNSIGNED_BYTE, pixels);
    gl.generateMipmap(TEXTURE_2D);
  };

  /** Where the big drop wants to be. */
  const wanted = (): State => {
    const one = words[best];
    const wide = Math.min(W * (W < 600 ? 0.66 : 0.46), 560);
    const m = Math.max(Math.min(wide / one.w, Math.min(H * 0.15, 108) / one.h), 1.25);
    const r = Math.min((one.h * m) / 2 + Math.min(H * 0.105, 76), W * 0.4);
    const a = clamp((one.w * m) / 2 + 30 - r * 0.72, 0, Math.max(W / 2 - r - 10, 0));
    return {
      x: clamp(one.x, a + r + 10, Math.max(W - a - r - 10, a + r + 10)),
      y: clamp(one.y, bar.y + bar.r + r + 26, Math.max(H - r - 14, bar.y + bar.r + r + 8)),
      a,
      r,
      m,
      lx: one.x,
      ly: one.y,
    };
  };
  /** The other matches: small drops, and never under the big one. */
  const beside = () => {
    const out = new Map<number, State>();
    const taken: State[] = [wanted()];
    for (const { i } of typed ? list.filter((entry) => entry.i !== best) : []) {
      if (out.size === SIDE) break;
      const one = words[i];
      const m = clamp(30 / one.h, 1.18, 1.7);
      const r = (one.h * m) / 2 + 15;
      const a = Math.max((one.w * m) / 2 + 13 - r * 0.72, 0);
      const me: State = { x: one.x, y: one.y, a, r, m, lx: one.x, ly: one.y };
      const free = (x: number, y: number) =>
        x - a - r > 6 &&
        x + a + r < W - 6 &&
        y - r > bar.y + bar.r + 12 &&
        y + r < H - 6 &&
        taken.every((o) => {
          const dx = Math.max(Math.abs(x - o.x) - a - o.a, 0);
          return Math.hypot(dx, y - o.y) > r + o.r + 12;
        });
      // on its word, or as close to it as there is room
      let fits = free(me.x, me.y);
      for (let far = 10; far < 230 && !fits; far += 10)
        for (let n = 0; n < 16 && !fits; n++) {
          const x = one.x + Math.cos(n * 2.4) * far * 1.3;
          const y = one.y + Math.sin(n * 2.4) * far;
          fits = free(x, y);
          if (fits) Object.assign(me, { x, y });
        }
      if (!fits) continue;
      taken.push(me);
      out.set(i, me);
    }
    return out;
  };
  /** The closest water to a place. New drops come out of it. */
  const source = (x: number, y: number): Point => {
    const bx = inBar(x);
    const near = Math.hypot(big.x - x, big.y - y) < Math.hypot(bx - x, bar.y - y);
    return typed && big.r > 8 && near ? big : { x: bx, y: bar.y };
  };
  const arrange = () => {
    goals = beside();
    let n = 0;
    for (const [i, goal] of goals) {
      const old = side.get(i);
      if (old) {
        old.gone = false;
        continue;
      }
      const from = source(goal.x, goal.y);
      const { lx, ly, m } = goal;
      side.set(i, { ...birth(from.x, from.y), lx, ly, m, late: 0.05 + n++ * 0.045 });
    }
    for (const [i, one] of side) if (!goals.has(i)) one.gone = true;
    wish.fill(typed ? 0.3 : 0.86);
    if (typed) list.forEach((one) => (wish[one.i] = 1));
    wake();
  };
  const wake = () => {
    if (frame || !ready || !seen) return;
    if (options.paused) return settle();
    last = 0;
    frame = requestAnimationFrame(tick);
  };
  /** The big drop goes to another word. */
  const look = (i: number) => {
    if (i === best) return;
    best = i;
    room = 0;
    landed = false;
    write();
    wake();
  };
  /** What is found has changed, or which one of it is the best. */
  let was = false;
  const show = () => {
    if (!words.length || going) return;
    const next = list[at]?.i ?? best;
    // the first letter: the big drop comes out of the bar again
    if (list.length && !was && big.r < 12) big = birth(inBar(words[next].x), bar.y);
    if (next !== best || !was) {
      room = 0;
      landed = false;
    }
    was = typed;
    best = next;
    write();
    arrange();
    tour = 1.5;
  };
  const enter = (i: number) => {
    if (going || !words.length) return;
    if (i !== best) room = 0;
    best = i;
    write();
    goals = new Map();
    for (const one of side.values()) one.gone = true;
    going = 1;
    root.style.cursor = "";
    setState("moving");
    options.onOpen?.(i);
    wake();
  };
  const leave = () => {
    if (way < 1) return;
    going = 0;
    setState("moving");
    wake();
  };
  /** True while the keyboard is not busy somewhere else on the page. */
  const mine = () => {
    const active = document.activeElement;
    return !active || active === document.body || root.contains(active);
  };

  const here = (e: PointerEvent) => {
    const spot = root.getBoundingClientRect();
    const zoom = spot.width / root.offsetWidth || 1;
    return {
      x: (e.clientX - spot.left) / zoom - root.clientLeft,
      y: (e.clientY - spot.top) / zoom - root.clientTop,
    };
  };
  const inside = (one: State, p: Point) =>
    Math.hypot(Math.max(Math.abs(p.x - one.x) - one.a, 0), p.y - one.y) < one.r;
  const wordAt = (p: Point) =>
    words.findIndex(
      (one) => Math.abs(p.x - one.x) < one.w / 2 + 6 && Math.abs(p.y - one.y) < one.h * 0.62 + 1,
    );
  /** What the pointer means: a drop first, and then the print. */
  const under = (p: Point) => {
    if (typed && list.length && inside(big, p)) return best;
    for (const [i, one] of side) if (!one.gone && inside(one, p)) return i;
    // while you search, only what fits can be opened
    const i = wordAt(p);
    return typed && !list.some((entry) => entry.i === i) ? -1 : i;
  };
  const byHand = (e: PointerEvent) => e.pointerType === "touch" || e.pointerType === "pen";
  const inWater = (e: PointerEvent) => !(e.target as Element).closest("[data-bar],[data-page],a");
  let trail = { x: 0, y: 0 };
  /** The word that the drop was at when the press began, or -1 without a press. */
  let before = -1;
  const move = (e: PointerEvent) => {
    if (going || options.paused || !words.length) return;
    const p = here(e);
    const wet = inWater(e) && p.y > bar.y + bar.r;
    const i = wet ? under(p) : -1;
    hover = wet && (!byHand(e) || e.buttons > 0);
    root.style.cursor = i >= 0 ? "pointer" : "";
    if (typed || !hover) return;
    if (Math.hypot(p.x - trail.x, p.y - trail.y) > 60) {
      wave(p.x, p.y, 0.32);
      trail = p;
    }
    const near = wordAt(p);
    if (near >= 0) look(near);
    wake();
  };
  const down = (e: PointerEvent) => {
    finger = byHand(e);
    if (e.button || going || options.paused || !inWater(e)) return;
    const p = here(e);
    if (p.y < bar.y + bar.r) {
      // next to the letters is still the search bar
      if (e.isTrusted) {
        e.preventDefault();
        field.focus();
      }
      return;
    }
    before = best;
    wave(p.x, p.y, 0.9);
    if (finger) move(e);
    wake();
  };
  const up = (e: PointerEvent) => {
    const from = before;
    before = -1;
    if (byHand(e)) hover = false;
    if (going || from < 0 || options.paused) return;
    tour = -3;
    const p = here(e);
    if (p.y < bar.y + bar.r) return;
    const i = byHand(e) && !typed && inside(big, p) ? best : under(p);
    // a finger looks first and then taps the drop. a mouse has already looked
    if (i >= 0 && (typed || !byHand(e) || from === best)) open(i);
  };
  const away = () => {
    hover = false;
    before = -1;
  };

  const flow = (one: Drop, goal: State, h: number, hard: number, slow: number) => {
    for (const k of KEYS) {
      const quick = k === "r" || k === "a";
      const f = quick ? hard * 1.5 : hard;
      const g = quick ? slow * 1.15 : slow;
      one.v[k] += ((goal[k] - one[k]) * f - one.v[k] * g) * h;
      one[k] += one.v[k] * h;
    }
    one.a = Math.max(one.a, 0);
    one.r = Math.max(one.r, 0);
    one.m = Math.max(one.m, 0.6);
    // the tail comes a little later
    one.tx += (one.x - one.tx) * (1 - Math.exp(-h * 11));
    one.ty += (one.y - one.ty) * (1 - Math.exp(-h * 11));
  };
  const paint = () => {
    if (!gl || !words.length || gl.isContextLost()) return;
    // first the rings, and the drop comes behind them
    const e = less ? going : both(clamp((way - 0.36) / 0.64));
    const pool = less ? going : clamp(way / 0.86);
    let n = 0;
    const put = (at: State, eye: Point, m: number, kind = 0) => {
      if (n >= MANY || at.r < 1) return;
      set(`drops[${n}]`, at.x, at.y, at.a, at.r);
      set(`lens[${n++}]`, eye.x, eye.y, m, kind);
    };
    /** A tail shows the same picture as its drop, not a second one. */
    const tail = (one: Drop, a: number, r: number, m: number, kind = 0) => {
      const eye = { x: one.lx + (one.tx - one.x) / m, y: one.ly + (one.ty - one.y) / m };
      put({ ...one, x: one.tx, y: one.ty, a, r }, eye, m, kind);
    };
    put({ ...zero(), ...bar, r: Math.max(bar.r * (1 + bar.puff * 0.01), 2) }, bar, 1);
    const one = words[best];
    const most = Math.hypot(W, H) * 0.75;
    const m = big.m * (Math.min((W * 0.84) / one.w, (H * 0.36) / one.h) / big.m) ** e;
    // it beats, and every beat is a ring
    const beat = 1 + 0.15 * Math.sin(Math.PI * 3 * clamp(way / 0.5)) * (1 - clamp(way / 0.5));
    const from = Math.max(big.r * beat, 1.01);
    const shape = {
      ...big,
      x: mix(big.x, W / 2, e),
      y: mix(big.y, H / 2, e),
      a: mix(big.a, W / 2, e),
      r: from * (most / from) ** e,
    };
    put(shape, { x: big.lx, y: big.ly }, m, 1);
    const late = Math.hypot(big.x - big.tx, big.y - big.ty);
    if (late > 3 && e < 0.05)
      tail(big, big.a * 0.5, big.r * 0.62 * clamp(1.5 - late / (big.r * 4)), m, 1);
    for (const drop of splash)
      put({ ...zero(), ...drop, r: drop.r * clamp(1.5 - drop.age * 1.5) }, drop, 1.35);
    for (const drop of side.values()) {
      put(drop, { x: drop.lx, y: drop.ly }, drop.m);
      const far = Math.hypot(drop.x - drop.tx, drop.y - drop.ty);
      if (far > 3) tail(drop, drop.a * 0.4, drop.r * 0.6 * clamp(1.6 - far / (drop.r * 5)), drop.m);
    }
    set("count", n);
    set("time", less ? 0 : clock);
    set("swirl", pool);
    set("ring", clamp(Math.min(W, H) * 0.13, 58, 104));
    const first = big.r * 0.75;
    set("front", first + (Math.hypot(W, H) * 1.02 - first) * (0.35 * pool + 0.65 * pool ** 2.2));
    waves.forEach((one, i) =>
      set(`waves[${i}]`, one.x, one.y, one.age, one.age < 3 ? one.size : 0),
    );
    set("dot_", dense);
    set("goo", clamp(Math.min(W, H) * 0.018, 6, 13));
    set("flat_", e);
    set("gap", mix((46 / big.m) * both(room), (H / m) * 1.2, e));
    set("word", one.x, one.y, one.w, one.h);
    set("sheet", half.x, half.y, 0, both(room));
    words.forEach((one, i) => {
      facts.set([one.x, one.y, strong[i], deep[i]], i * 4);
      facts.set([one.w / 2, one.h / 2], (MOST + i) * 4);
    });
    gl.activeTexture(gl.TEXTURE2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, MOST, 2, 0, gl.RGBA, gl.FLOAT, facts);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  /** The picture for when nothing moves. */
  const settle = () => {
    if (!words.length) return;
    if (big.r < 1) {
      Object.assign(big, wanted());
      big.tx = big.x;
      big.ty = big.y;
      room = 1;
      strong.set(wish);
    }
    paint();
  };

  /** All drops move, a little step at a time. */
  const swim = (h: number, goal: State, none: boolean) => {
    bar.v += (-bar.puff * 420 - bar.v * 15) * h;
    bar.puff += bar.v * h;
    if (less) Object.assign(big, goal, { tx: goal.x, ty: goal.y, v: { ...zero(), m: 0 } });
    else flow(big, goal, h, typed ? 105 : 58, typed ? 12.5 : 12);
    for (const [i, one] of side) {
      one.late -= h;
      if (one.late > 0 && !one.gone) continue;
      const to = goals.get(i);
      if (to && !one.gone) {
        if (less) Object.assign(one, to, { tx: to.x, ty: to.y });
        else flow(one, to, h, 92, 10.5);
        // it lands, and you see it on the water
        if (one.fresh && Math.hypot(one.x - to.x, one.y - to.y) < 14) {
          one.fresh = false;
          wave(one.x, one.y, 0.5);
        }
        continue;
      }
      // what does not fit any more goes back to the next water
      const toBig = !!going || (typed && !none);
      const home = toBig ? big : { x: inBar(one.x), y: bar.y };
      if (less) one.r = 0;
      else flow(one, { ...one, x: home.x, y: home.y, a: 0, r: one.r * 0.75 }, h, 120, 13);
      if (one.r < 3 || Math.hypot(one.x - home.x, one.y - home.y) < 18) {
        side.delete(i);
        if (toBig) big.v.r += 30;
        else bar.v += 40;
      }
    }
  };
  let slow = 0;
  let counted = 0;
  const tick = (time: number) => {
    const real = last ? (time - last) / 1000 : 1 / 60;
    const dt = Math.min(real, 0.04);
    // too slow: fewer pixels, the water still looks the same
    if (last && real < 0.3) {
      if (real > 0.04) slow++;
      if (++counted === 24) {
        if (slow > 17 && quality > 0.45) {
          quality *= 0.75;
          resize();
        }
        slow = counted = 0;
      }
    }
    last = time;
    clock += dt;
    // nobody is here: the drop has a look around by itself
    if (!typed && !hover && !going && !less && (tour += dt) > 2.1) {
      tour = 0;
      look(Math.floor(((clock * 0.618) % 1) * words.length));
    }
    const none = typed && !list.length;
    const goal = wanted();
    if (none && !going) Object.assign(goal, { x: inBar(big.x), y: bar.y, a: 0, r: 0 });
    const steps = Math.ceil(dt / 0.008);
    for (let s = 0; s < steps; s++) swim(dt / steps, goal, none);
    for (const one of waves) one.age += dt;
    for (const one of splash) {
      // out, and back to where they came from
      one.age += dt;
      const water = Math.exp(-dt * 4.2);
      const home = 5200 * one.age * dt * 0.45;
      const far = Math.hypot(big.x - one.x, big.y - one.y) + 1;
      one.vx = one.vx * water + ((big.x - one.x) / far) * home;
      one.vy = one.vy * water + ((big.y - one.y) / far) * home;
      one.x += one.vx * dt;
      one.y += one.vy * dt;
    }
    splash = splash.filter((one) => one.age < 0.98);
    const close = Math.hypot(goal.x - big.x, goal.y - big.y) < 60 && big.r > goal.r * 0.6;
    if (!landed && !none && close) land();
    const word = words[best];
    const there = !none && Math.hypot(big.lx - word.x, big.ly - word.y) < word.h * 2.5;
    room = there ? Math.min(room + dt / (less ? 0.001 : 0.34), 1) : 0;
    let change = 0;
    for (let i = 0; i < words.length; i++) {
      const to = way > 0 && !less ? 0.95 : wish[i];
      change = Math.max(change, Math.abs(to - strong[i]));
      strong[i] += (to - strong[i]) * (less ? 1 : 1 - Math.exp(-dt * 9));
      // what does not fit sinks, one after the other
      const sunk = typed && to < 0.9 ? 1 : 0;
      const speed = way > 0 ? 9 : 3 + ((i * 7) % 5);
      deep[i] += (sunk - deep[i]) * (less ? 1 : 1 - Math.exp(-dt * speed));
    }
    const old = way;
    way = less ? going : clamp(way + (going ? dt : -dt) / 2.1);
    if (way === 1 && old < 1) {
      const focus = mine();
      setState("open");
      if (focus) back.focus({ preventScroll: true });
      options.onSelect?.(best);
    }
    if (way === 0 && old > 0) {
      const focus = mine();
      setState("pool");
      // on a phone this would bring up the keyboard
      if (focus && !finger) field.focus({ preventScroll: true });
      options.onOpen?.(null);
      arrange();
    }
    paint();
    // a pool never stands still. it only rests when nobody can see it, or when somebody wants less motion
    const still = change < 0.01 && way === going && !side.size === !goals.size;
    const rest = options.paused || !seen || (less && still && (room === 1 || none));
    frame = rest ? 0 : requestAnimationFrame(tick);
  };

  const resize = () => {
    dense = Math.min(devicePixelRatio || 1, 2) * quality;
    node.width = Math.round(W * dense);
    node.height = Math.round(H * dense);
    gl?.viewport(0, 0, node.width, node.height);
  };
  const measure = () => {
    if (!root.clientWidth || !root.clientHeight) return;
    W = root.clientWidth;
    H = root.clientHeight;
    const r = W < 600 ? 34 : 42;
    const x = W / 2;
    const y = r + (W < 600 ? 16 : 26);
    Object.assign(bar, { x, y, r, a: Math.min(W / 2 - r - 14, 300) });
    const wide = (bar.a + r) * 2;
    strip.style.cssText = `left:${x - wide / 2}px;top:${y - r}px;width:${wide}px;height:${r * 2}px;padding:0 ${W < 600 ? 26 : 40}px;font-size:${W < 600 ? 23 : 30}px`;
    if (!ready || !gl) return;
    const first = !words.length;
    resize();
    print();
    if (first) {
      best = Math.floor(words.length * 0.46);
      big = birth(bar.x, bar.y);
      big.m = 1.2;
    }
    write();
    side.clear();
    arrange();
    if (!first) Object.assign(big, wanted());
    if (typed && !list.length) big.r = 0;
    if (!options.paused) paint();
  };

  field.addEventListener("input", () => {
    if (gl && !options.paused) {
      bar.v += 150;
      wave(inBar(bar.x - bar.a + field.value.length * 15), bar.y, 1.25);
    }
    search();
  });
  clear.addEventListener("click", () => {
    empty();
    if (mine()) field.focus({ preventScroll: true });
  });
  back.addEventListener("click", leave);
  const keys = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    if (e.key === "Escape") {
      if (root.dataset.state === "open") leave();
      else if (field.value && !going) empty();
      return;
    }
    if (e.target !== field) return;
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && list.length) {
      e.preventDefault();
      const many = Math.min(list.length, SIDE + 1);
      at = (at + step + many) % many;
      tell();
      show();
    } else if (e.key === "Enter" && list[at]) {
      e.preventDefault();
      finger = false;
      open(list[at].i);
    }
  };
  root.addEventListener("keydown", keys, listen);

  build();
  dress();
  setState("pool");
  tell();
  const refresh = () => {
    dress();
    if (options.paused) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    wake();
  };
  root.addEventListener("refresh", refresh, listen);
  let timer = 0;
  const sizes = new ResizeObserver(() => {
    // to print all the words again takes a moment, so it waits until the size is there
    clearTimeout(timer);
    if (words.length && (root.clientWidth !== W || root.clientHeight !== H))
      timer = window.setTimeout(measure, 80);
    else if (!words.length) measure();
  });
  sizes.observe(root);
  off.push(() => {
    clearTimeout(timer);
    sizes.disconnect();
  });
  measure();
  if (!gl) {
    // no water here: the words are a plain list that gets shorter
    node.remove();
    root.dataset.pool = "plain";
    return stop;
  }

  root.addEventListener("pointermove", move, listen);
  root.addEventListener("pointerdown", down, listen);
  root.addEventListener("pointerup", up, listen);
  root.addEventListener("pointercancel", away, listen);
  root.addEventListener("pointerleave", away, listen);
  motion.addEventListener("change", () => ((less = motion.matches), wake()), listen);
  node.addEventListener("webglcontextlost", (e) => e.preventDefault(), listen);
  node.addEventListener("webglcontextrestored", () => (build(), measure()), listen);
  // it rests while it is off the screen
  const eyes = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) wake();
  });
  eyes.observe(root);
  let alive = true;
  face = getComputedStyle(root).fontFamily;
  // one font of the list can be missing, and the others still have to load
  const fonts = face.split(",").map((one) => document.fonts.load(`900 100px ${one}`));
  Promise.allSettled(fonts).then(() => {
    if (!alive) return;
    ready = true;
    measure();
  });
  off.push(() => {
    alive = false;
    cancelAnimationFrame(frame);
    eyes.disconnect();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  });
  return stop;
}

/* React */

export interface DropSearchProps<T extends DropItem> extends Omit<
  DropSearchOptions,
  "items" | "onSelect" | "onOpen"
> {
  items: T[];
  onSelect?: (item: T) => void;
  /** What you see under the big word, once the drop has filled the box. */
  page?: (item: T) => ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function DropSearch<T extends DropItem>({
  items,
  label = "Search",
  onSelect,
  page,
  paper = COLORS.paper,
  light = COLORS.light,
  shade = COLORS.shade,
  ink = COLORS.ink,
  hot = COLORS.hot,
  paused = false,
  className,
  style,
}: DropSearchProps<T>) {
  const root = useRef<HTMLElement>(null);
  const [open, setOpen] = useState<number | null>(null);
  const live = useRef<DropSearchOptions>({ items, label, paper, light, shade, ink, hot, paused });
  const key = JSON.stringify(items.map((one) => [one.label, one.hint]));

  useEffect(() => {
    Object.assign(live.current, { items, label, paper, light, shade, ink, hot, paused });
    live.current.onSelect = (i) => onSelect?.(items[i]);
  });
  useEffect(() => {
    live.current.onOpen = setOpen;
    const stop = mountDropSearch(root.current!, live.current);
    return () => {
      stop();
      setOpen(null);
    };
  }, [key]);
  useEffect(() => {
    root.current!.dispatchEvent(new Event("refresh"));
  }, [label, paper, light, shade, ink, hot, paused]);

  return (
    <section
      ref={root}
      data-slot="drop-search"
      aria-label={label}
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: "100%",
        height: 520,
        overflow: "hidden",
        containerType: "size",
        background: `linear-gradient(${paper}, ${light})`,
        color: ink,
        ...style,
      }}
    >
      <div data-page="">{open !== null && items[open] && page?.(items[open])}</div>
    </section>
  );
}
