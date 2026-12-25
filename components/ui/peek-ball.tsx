"use client";

// Peek ball from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

export interface PeekBallOptions {
  /** Seconds until it rolls on by itself. It stops for good once somebody touches it. 0 turns it off. */
  auto?: number;
  /** Called when people go into a project, with its place in the list, counted from 0. */
  onOpen?: (index: number) => void;
  /** Holds everything still. */
  paused?: boolean;
}

type Point = { x: number; y: number };
/** One piece of the liquid. */
type Drop = Point & {
  r: number;
  vx: number;
  vy: number;
  vr: number;
  home: boolean;
  late: number;
  hot: number;
};
type Cell = Point & { w: number; item: number };
/** A card, and the copy of it that is at x and y. */
type Copy = Point & { cell: Cell };

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const both = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const mod = (n: number, by: number) => ((n % by) + by) % by;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** The wall: rows with three cards. All rows are equally long, so they can repeat for ever. A card is 1 high. */
const GAP = 0.085;
const ROW = 1 + GAP;
const LONG = 3.75 + GAP * 3;
const WIDE = [
  [1.5, 1, 1.25],
  [1.25, 1.5, 1],
  [1, 1.25, 1.5],
];
const SHIFT = [0, -1.02, 0.62];
const MOST = 8;
/** The ball and its bubbles. */
const MANY = 25;
/** How far it comes out of a project on the way to the next one. */
const OUT = 0.33;

function makeWall(count: number): Cell[] {
  const rows = clamp(Math.ceil(count / 3), 3, MOST);
  return Array.from({ length: rows * 3 }, (_, i) => {
    const row = Math.floor(i / 3);
    const k = i % 3;
    const wide = WIDE[row % 3];
    const left = SHIFT[row % 3] + wide.slice(0, k).reduce((a, w) => a + w + GAP, 0);
    return { w: wide[k], x: left + wide[k] / 2, y: (row + 0.5) * ROW, item: i % count };
  });
}

const TW = 1200;
const TH = 800;
const VERTEX = `#version 300 es
in vec2 at; void main(){ gl_Position = vec4(at, 0., 1.); }`;
const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray art;
uniform vec2 size, cam, pull;
uniform float unit, flat_, rows, turn, goo, picked, round_, more;
uniform vec3 night;
uniform vec4 cells[${MOST * 3}];
uniform vec4 pick;      // the one that opens: its middle and half its size
uniform float layer, open;
uniform vec4 drops[${MANY}];  // middle, radius, picture. the first one is the ball
uniform vec4 hues[${MANY}];   // the light of each one, and if it is looked at
uniform float count;
uniform vec4 waves[3];  // where, how old, how strong
out vec4 color;

float corner(vec2 p, vec2 half_, float r) {
  vec2 q = abs(p) - half_ + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
vec3 cover(vec2 p, vec2 full, float which, vec2 slide, float px, float zoom) {
  float a = full.x / full.y;
  vec2 crop = a < 1.5 ? vec2(a / 1.5, 1.) : vec2(1., 1.5 / a);
  vec2 uv = .5 + (p / full) * crop * zoom + slide;
  return textureLod(art, vec3(uv, which), log2(max(px / full.y * crop.y * ${TH}., .01))).rgb;
}
/** The flat wall at q. px is how much of it one pixel sees. */
vec3 wall(vec2 q, float px) {
  vec3 back = night * .55;
  vec3 c = back;
  float j = floor(q.y / ${ROW.toFixed(4)});
  float y = q.y - (j + .5) * ${ROW.toFixed(4)};
  int row = int(mod(j, rows) + .5) * 3;
  for (int k = 0; k < 3; k++) {
    vec4 cell = cells[row + k];
    float x = mod(q.x - cell.x + ${(LONG / 2).toFixed(4)}, ${LONG.toFixed(4)}) - ${(LONG / 2).toFixed(4)};
    float d = corner(vec2(x, y), vec2(cell.y * .5, .5), .085);
    float a = clamp(.5 - d / px, 0., 1.);
    if (a <= 0.) continue;
    vec2 away = q - vec2(x, y) - cam;
    c = mix(back, cover(vec2(x, y), vec2(cell.y, 1.), cell.z, clamp(away * -.022, -.045, .045) * (1. - open), px, .9), a);
  }
  if (picked > .5) {
    vec2 p = q - pick.xy;
    float d = corner(p, pick.zw + more, round_);
    c = mix(c, cover(p, pick.zw * 2., layer, vec2(0.), px, mix(.9, 1., open)), clamp(.5 - d / px, 0., 1.));
  }
  return c;
}
/** What a drop shows at q, 0 is its middle and 1 its edge. The ball shows the wall, a bubble only its own project. */
vec3 look(int i, vec2 n, float q, float flatter) {
  float bend = mix(asin(q), q, flatter);
  float R = drops[i].z;
  float px = mix(pow(1. / (1. - q * q), .36), 1., flatter);
  if (i == 0) return wall(cam + n * bend * R / unit, px / unit);
  return cover(n * bend / 2.4166, vec2(1.), drops[i].w, vec2(0.), px / (2.4166 * R), .9);
}
vec3 shine(int i, float angle) {
  vec3 rainbow = .62 + .38 * cos(angle + turn + float(i) + vec3(0., 2.2, 4.3));
  return mix(rainbow, hues[i].rgb, .5);
}
vec3 glass(int i, vec2 p, float d) {
  float ball = i == 0 ? 1. - flat_ : 1.;
  vec2 to = p - drops[i].xy;
  vec2 n = to / max(length(to), .0001);
  float angle = atan(to.y, to.x);
  float q = clamp(1. + d / drops[i].z, 0., .9985);
  vec3 c;
  // light splits into its colors, more and more to the edge
  float split = ball * .06 * pow(q, 6.);
  if (split < .0016) c = look(i, n, q, 1. - ball);
  else {
    vec3 sum = vec3(0.);
    c = vec3(0.);
    for (int k = 0; k < 9; k++) {
      float x = float(k) / 4. - 1.;
      vec3 w = max(vec3(0.), 1. - abs(x - vec3(-.7, 0., .7)));
      c += w * look(i, n, min(q * (1. + x * split), .9985), 1. - ball);
      sum += w;
    }
    c /= sum;
  }
  vec3 light = shine(i, angle);
  c *= 1. - .62 * pow(q, 9.) * ball;
  // the thin light on the inside, and two reflections
  c += light * (.5 * pow(q, 26.) + .1 * pow(q, 5.)) * ball;
  float up = smoothstep(.62, 0., abs(angle + 2.25)) * smoothstep(.045, 0., abs(q - .885));
  float low = smoothstep(.34, 0., abs(angle - .85)) * smoothstep(.03, 0., abs(q - .905));
  c += (up * .42 + low * .24) * ball;
  float edge = max(drops[i].z * .0085, 1.4) * (1. + hues[i].w * .9);
  return mix(c, mix(light, vec3(1.), .5 + hues[i].w * .5), clamp(edge + d + .5, 0., 1.) * ball);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  // the waves in the glass
  float crest = 0.;
  for (int i = 0; i < 3; i++) {
    if (waves[i].w <= 0.) continue;
    vec2 to = p - waves[i].xy;
    float far = length(to) + .001;
    float unit_ = waves[i].w;
    float x = (far - waves[i].z * unit_ * 2.6) / (unit_ * .17);
    float much = exp(-x * x) * exp(-waves[i].z * 2.6);
    p += to / far * sin(x * 2.4) * much * unit_ * .08;
    crest += much * max(0., cos(x * 2.4)) * step(.001, waves[i].z);
  }
  // soft glass: it gets long where it is pulled
  float s = length(pull);
  if (s > .0001) {
    vec2 n = pull / s;
    vec2 to = p - drops[0].xy;
    float along = dot(to, n);
    p += n * along * (1. / (1. + s) - 1.) + (to - n * along) * s * .5;
  }
  vec3 c = night;
  float ball = 1. - flat_;
  float total = 0.;
  int a = 0, b = 0;
  float da = 1e9, db = 1e9;
  for (int i = 0; i < int(count + .5); i++) {
    vec2 to = p - drops[i].xy;
    float R = drops[i].z;
    float d = length(to) - R;
    float own = i == 0 ? ball : 1.;
    vec3 light = shine(i, atan(to.y, to.x));
    c += light * (exp(-max(d, 0.) / (R * .16)) * .34 + exp(-max(d, 0.) / (R * .03)) * .5) * own;
    total += exp(clamp(-d / goo, -80., 80.));
    if (d < da) { db = da; b = a; da = d; a = i; }
    else if (d < db) { db = d; b = i; }
  }
  // where two drops touch, they are one surface
  float d = count < 1.5 ? da : -goo * log(max(total, 1e-34));
  float in_ = clamp(.5 - d, 0., 1.);
  if (in_ > 0.) {
    vec3 g = glass(a, p, d);
    float near = clamp(1. - (db - da) / goo, 0., 1.);
    if (near > 0.) g = mix(g, glass(b, p, d), near * .5);
    g += crest * .2 * (a == 0 ? ball : 1.);
    c = mix(c, g, in_);
  }
  color = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 255., 1.);
}`;

const STYLE = `
[data-peek] canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none }
[data-peek] [data-ball] { position: absolute; border-radius: 50%; touch-action: none; -webkit-tap-highlight-color: transparent }
[data-peek]:not([data-state="ball"]) [data-ball] { display: none }
[data-peek] [data-list] { position: absolute; width: 1px; height: 1px; margin: 0; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
[data-peek] [data-caption] { position: absolute; left: 0; right: 0; top: calc(var(--below) + min(5cqh - 8px, 34px)); padding: 0 20px; text-align: center; pointer-events: none; transition: opacity 0.3s }
[data-peek]:not([data-state="ball"]) [data-caption] { opacity: 0 }
[data-peek] [data-caption] p { margin: 0; font-size: clamp(18px, 8px + 4.2cqh, 52px); font-weight: 800; line-height: 1; letter-spacing: -0.03em }
[data-peek] [data-caption] p + p { margin-top: clamp(4px, 1.4cqh, 12px); color: rgba(255, 255, 255, 0.7); font-size: clamp(13px, 8px + 1.7cqh, 17px); font-weight: 500; line-height: 1.3; letter-spacing: 0; animation: peek-in 0.45s 0.12s cubic-bezier(0.2, 0.8, 0.2, 1) both }
[data-peek] [data-caption] span { display: inline-block; white-space: pre; animation: peek-roll 0.6s cubic-bezier(0.2, 1.3, 0.4, 1) both }
[data-peek] [data-names] { position: absolute; inset: 0; pointer-events: none }
[data-peek] [data-names] span { position: absolute; font-size: clamp(12px, 1.35cqw, 18px); font-weight: 700; line-height: 1.5; white-space: nowrap; opacity: 0; transform: translate(-50%, 8px); transition: opacity 0.1s, transform 0.1s }
[data-peek][data-state="apart"] [data-names] span { opacity: 1; transform: translate(-50%, 0); transition: opacity 0.3s var(--late), transform 0.3s var(--late) }
[data-peek] article { position: absolute; inset: 0; z-index: 1; margin: 0; overflow: hidden; opacity: 0; pointer-events: none; touch-action: none; transition: opacity 0.2s }
[data-peek] article[data-on] { opacity: 1; pointer-events: auto; transition-duration: 0.3s }
[data-peek] article > img { position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; object-fit: cover; user-select: none; -webkit-user-drag: none }
[data-peek] article::before { content: ""; position: absolute; inset: 0; z-index: 1; background: linear-gradient(to top, rgba(10, 8, 16, 0.86), rgba(10, 8, 16, 0.4) 30%, transparent 62%) }
[data-peek] article > div { position: absolute; left: 0; right: 0; bottom: 0; z-index: 2; padding: clamp(20px, 4cqw, 56px); font-size: clamp(16px, 1.5cqw, 21px); font-weight: 500; line-height: 1.4; text-align: start; transform: translateY(40px); transition: transform 0.7s cubic-bezier(0.16, 1, 0.3, 1) }
[data-peek] article[data-on] > div { transform: none }
[data-peek] article h2 { margin: 0 0 clamp(8px, 2cqh, 16px); font-size: clamp(36px, min(9cqw, 20cqh), 132px); font-weight: 800; line-height: 0.95; letter-spacing: -0.045em }
[data-peek] article > div > :not(h2) { max-width: 58ch; margin: 0 }
[data-peek] article a { color: inherit }
[data-peek] [data-tools] { opacity: 0; pointer-events: none; transition: opacity 0.2s }
[data-peek][data-state="inside"] [data-tools] { opacity: 1; pointer-events: auto; transition-duration: 0.3s }
[data-peek] > button, [data-peek] [data-tools] button { position: absolute; z-index: 2; top: clamp(14px, 3cqw, 36px); display: grid; place-items: center; box-sizing: border-box; height: clamp(44px, 10cqh, 56px); min-width: clamp(44px, 10cqh, 56px); margin: 0; padding: 0; border: 0; border-radius: 999px; background: #fff; color: #0a0810; font: inherit; font-size: clamp(15px, 3cqh, 17px); font-weight: 700; line-height: 1; letter-spacing: 0; cursor: pointer; outline: 0 solid rgba(255, 255, 255, 0.6); touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: transform 0.2s, opacity 0.2s, background-color 0.2s }
[data-peek] [data-split], [data-peek] [data-close] { right: clamp(14px, 3cqw, 36px) }
[data-peek] > [data-split] { background: rgba(255, 255, 255, 0.12); color: #fff }
[data-peek][data-state="moving"] > [data-split], [data-peek][data-state="inside"] > [data-split] { opacity: 0; pointer-events: none }
[data-peek] [data-tools] [data-next] { left: clamp(14px, 3cqw, 36px); display: flex; align-items: center; gap: 10px; max-width: calc(100% - 100px); padding: 0 22px 0 8px }
[data-peek] [data-next] img { flex: none; width: 36px; height: 36px; max-width: none; border-radius: 50%; object-fit: cover }
[data-peek] [data-next] span { overflow: hidden; line-height: 1.3; text-overflow: ellipsis; white-space: nowrap }
[data-peek] svg { width: 50%; height: 50% }
[data-peek] [data-close] svg { width: 24px; height: 24px }
[data-peek] [data-split] svg { width: 28px; height: 28px }
[data-peek] circle { transform-origin: 12px 12px; transition: transform 0.5s cubic-bezier(0.3, 1.5, 0.5, 1) }
[data-peek] circle:nth-child(1) { transform: translate(-5px, -5px) }
[data-peek] circle:nth-child(2) { transform: translate(5px, -5px) }
[data-peek] circle:nth-child(3) { transform: translate(-5px, 5px) }
[data-peek] circle:nth-child(4) { transform: translate(5px, 5px) }
[data-peek][data-state="apart"] circle { transform: scale(2.3) }
@media (hover: hover) {
  [data-peek] > [data-split]:hover { background: rgba(255, 255, 255, 0.22) }
  [data-peek] [data-next]:hover { transform: scale(1.05) }
  [data-peek] [data-close]:hover { transform: scale(1.1) }
}
[data-peek] > button:active, [data-peek] [data-tools] button:active { transform: scale(0.93) }
[data-peek] > button:focus-visible, [data-peek] [data-tools] button:focus-visible { outline-width: 4px }
[data-peek="plain"] { overflow: auto !important }
[data-peek="plain"] > div { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 12px; padding: 16px }
[data-peek="plain"] article { position: relative; aspect-ratio: 3 / 2; border-radius: 16px; opacity: 1; pointer-events: auto; touch-action: auto }
[data-peek="plain"] article > div { padding: 20px; transform: none }
[data-peek="plain"] article h2 { font-size: 32px }
@media (prefers-reduced-motion: reduce) {
  [data-peek] *, [data-peek] article > div { animation: none !important; transition-duration: 0.01s !important; transition-delay: 0s !important }
}
@keyframes peek-roll { from { opacity: 0; transform: translateX(calc(var(--roll, 1) * 0.7em)) rotate(calc(var(--roll, 1) * 50deg)) scale(0.5) } }
@keyframes peek-in { from { opacity: 0; transform: translateY(14px) } }`;

const newDrop = (): Drop => ({
  x: 0,
  y: 0,
  r: 0,
  vx: 0,
  vy: 0,
  vr: 0,
  home: true,
  late: 0,
  hot: 0,
});

/**
 * A gallery inside a glass ball. Roll it, and it stops with one project in the middle. Tap a project, and the ball swells
 * and gets flat, until you are inside of it.
 *
 * It is not a 3D model. The projects lie on one flat wall that never ends, and a shader looks at it through a lens.
 *
 * `root` holds one <article data-color="#FFB300" data-note="Juice bar app"> for each project, with its cover as an <img>
 * and a <div> that starts with an <h2>. Returns a function that takes everything away again.
 */
export function mountPeekBall(root: HTMLElement, options: PeekBallOptions = {}): () => void {
  const pages = [...root.querySelectorAll<HTMLElement>("article")].slice(0, MANY - 1);
  if (!pages.length) return () => {};
  const items = pages.map((page) => ({
    title: page.querySelector("h2")?.textContent ?? "",
    note: page.dataset.note ?? "",
    image: page.querySelector("img")?.src ?? "",
    color: rgb(page.dataset.color ?? "#FFFFFF"),
    page,
  }));
  const holder = pages[0].parentElement!;
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const off: (() => void)[] = [() => signal.abort()];

  const add = <T extends HTMLElement>(tag: string, name: string, inner = "", to = root) => {
    const node = document.createElement(tag) as T;
    if (name) node.setAttribute(`data-${name}`, "");
    if (tag === "button") (node as unknown as HTMLButtonElement).type = "button";
    node.innerHTML = inner;
    to.append(node);
    off.push(() => node.remove());
    return node;
  };
  add("style", "").textContent = STYLE;
  root.dataset.peek = "";
  root.dataset.state = "ball";
  holder.style.visibility = "visible";
  off.push(() => {
    delete root.dataset.peek;
    delete root.dataset.state;
    root.style.removeProperty("--roll");
    root.style.removeProperty("--below");
    holder.style.visibility = "hidden";
    pages.forEach((page) => {
      page.inert = false;
      delete page.dataset.on;
    });
  });
  const stop = () => off.forEach((undo) => undo());

  const node = add<HTMLCanvasElement>("canvas", "");
  node.ariaHidden = "true";
  const gl = node.getContext("webgl2", { antialias: false, alpha: false });
  if (!gl) {
    // no lens here: the projects become a plain list of cards
    node.remove();
    root.dataset.peek = "plain";
    root.dataset.state = "plain";
    return stop;
  }
  off.push(() => gl.getExtension("WEBGL_lose_context")?.loseContext());

  const ball = add("div", "ball");
  const list = add("ul", "list");
  const buttons = items.map((one) => {
    const button = add<HTMLButtonElement>("button", "", "", add("li", "", "", list));
    button.textContent = one.note ? `${one.title}, ${one.note}` : one.title;
    return button;
  });
  const caption = add("div", "caption");
  caption.ariaHidden = "true";
  const names = add("div", "names");
  names.ariaHidden = "true";
  const labels = items.map((one, i) => {
    const label = add("span", "", "", names);
    label.textContent = one.title;
    label.style.setProperty("--late", `${850 + i * 35}ms`);
    return label;
  });
  const dots = '<circle cx="12" cy="12" r="3.4" />'.repeat(4);
  const splitter = add<HTMLButtonElement>(
    "button",
    "split",
    `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${dots}</svg>`,
  );
  const tools = add("div", "tools");
  const nextButton = add<HTMLButtonElement>("button", "next", '<img alt="" /><span></span>', tools);
  nextButton.hidden = items.length < 2;
  if (nextButton.hidden) nextButton.style.display = "none";
  const closer = add<HTMLButtonElement>(
    "button",
    "close",
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>',
    tools,
  );
  closer.ariaLabel = "Back to all projects";

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let less = motion.matches;

  const cells = makeWall(items.length);
  const rows = cells.length / 3;
  const high = rows * ROW;

  // 0: the ball, 1: on the way in or out, 2: inside
  let stage = 0;
  let split = false;
  /** The project in the middle. */
  let front = 0;

  const show = () => {
    root.dataset.state = stage ? (stage === 2 ? "inside" : "moving") : split ? "apart" : "ball";
    list.inert = splitter.inert = stage > 0;
    splitter.ariaLabel = split ? "Back to the ball" : "See all projects";
    tools.inert = stage < 2;
    pages.forEach((page, i) => {
      const on = stage === 2 && i === front;
      page.inert = !on;
      page.toggleAttribute("data-on", on);
    });
  };
  /** The keyboard goes in with you, and comes back out. */
  const setStage = (to: number) => {
    if (to === stage) return;
    const active = document.activeElement;
    const mine = !active || active === document.body || root.contains(active);
    const was = stage;
    stage = to;
    show();
    if (!mine) return;
    if (stage === 2) closer.focus({ preventScroll: true });
    else if (!stage && was) buttons[front].focus({ preventScroll: true });
  };
  const setFront = (to: number, roll: number) => {
    if (to === front && caption.firstChild) return;
    front = to;
    const { title, note } = items[front];
    root.style.setProperty("--roll", String(roll));
    const big = document.createElement("p");
    [...title].forEach((letter, i) => {
      const span = document.createElement("span");
      span.textContent = letter;
      span.style.animationDelay = `${i * 28}ms`;
      big.append(span);
    });
    const small = document.createElement("p");
    small.textContent = note;
    caption.replaceChildren(big, ...(note ? [small] : []));
    const next = items[(front + 1) % items.length];
    nextButton.querySelector("img")!.src = next.image;
    nextButton.querySelector("span")!.textContent = `Next: ${next.title}`;
    show();
  };

  // the covers, one layer for each. until a picture is there, it is its color
  let spots = new Map<string, WebGLUniformLocation | null>();
  let program: WebGLProgram;
  const set = (name: string, ...n: number[]) => {
    if (!spots.has(name)) spots.set(name, gl.getUniformLocation(program, name));
    const at = spots.get(name)!;
    if (n.length === 1) gl.uniform1f(at, n[0]);
    else if (n.length === 2) gl.uniform2f(at, n[0], n[1]);
    else if (n.length === 3) gl.uniform3f(at, n[0], n[1], n[2]);
    else gl.uniform4f(at, n[0], n[1], n[2], n[3]);
  };
  /** The covers changed, so their small versions have to be made again. */
  let fresh = false;
  const sheet = document.createElement("canvas");
  sheet.width = TW;
  sheet.height = TH;
  const pen = sheet.getContext("2d", { willReadFrequently: true })!;
  const pictures = items.map((one) => {
    const picture = new Image();
    picture.crossOrigin = "anonymous";
    picture.src = one.image;
    return picture;
  });
  const give = (i: number) => {
    const picture = pictures[i];
    pen.fillStyle = `rgb(${items[i].color.map((n) => n * 255).join(" ")})`;
    pen.fillRect(0, 0, TW, TH);
    if (picture.complete && picture.naturalWidth) {
      const fit = Math.max(TW / picture.naturalWidth, TH / picture.naturalHeight);
      const w = picture.naturalWidth * fit;
      const h = picture.naturalHeight * fit;
      pen.drawImage(picture, (TW - w) / 2, (TH - h) / 2, w, h);
    }
    // the plain pixels, because not every browser takes them from a canvas in time
    const pixels = new Uint8Array(pen.getImageData(0, 0, TW, TH).data.buffer);
    const { RGBA, TEXTURE_2D_ARRAY, UNSIGNED_BYTE } = gl;
    gl.texSubImage3D(TEXTURE_2D_ARRAY, 0, 0, 0, i, TW, TH, 1, RGBA, UNSIGNED_BYTE, pixels);
  };
  const build = () => {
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
    cells.forEach((one, i) => set(`cells[${i}]`, one.x, one.w, one.item, 0));
    set("rows", rows);
    set("night", ...rgb("#0A0810"));
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
    const levels = Math.floor(Math.log2(TW)) + 1;
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, TW, TH, items.length);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    items.forEach((_, i) => give(i));
    fresh = true;
  };

  let W = 0;
  let H = 0;
  let dot = 1;
  let quality = 1;
  let slow = 0;
  let counted = 0;
  let frame = 0;
  let last = 0;
  let timer = 0;
  let seen = true;
  // where the ball looks at, how fast it rolls, and where it wants to stop
  const cam = { x: cells[0].x, y: cells[0].y, vx: 0, vy: 0 };
  const goal = { x: cam.x, y: cam.y };
  const jelly = { x: 0, y: 0, vx: 0, vy: 0 };
  const tint = [...items[0].color];
  let grow = 0;
  let focus = 0;
  let way = 0;
  let going = 0;
  let chosen: Copy | null = null;
  let next = -1;
  /** Which bubble is looked at. */
  let hot = -1;
  let focused = false;
  let hover = false;
  let used = false;
  let tug: (Point & { id: number; on: boolean }) | null = null;
  let hand: (Point & { id: number; from: Point; moved: boolean; time: number }) | null = null;

  const settle = () => {
    grow = 1;
    Object.assign(cam, goal, { vx: 0, vy: 0 });
  };
  if (!less && !options.paused) {
    cam.x -= LONG * 1.4;
    cam.y -= ROW * 2.3;
  } else settle();

  const small = () => Math.min(W * 0.43, H * 0.385);
  const middle = () => ({ x: W / 2, y: H * 0.435 });
  const scale = () => small() * 0.8;
  const here = (e: PointerEvent) => {
    const spot = root.getBoundingClientRect();
    const zoom = spot.width / root.offsetWidth || 1;
    return {
      x: (e.clientX - spot.left) / zoom - root.clientLeft,
      y: (e.clientY - spot.top) / zoom - root.clientTop,
    };
  };
  const inBall = (at: Point) => {
    const c = middle();
    const x = at.x - c.x;
    const y = at.y - c.y;
    const r = Math.hypot(x, y) / small();
    return r > 1 || split ? null : { x, y, r };
  };

  // the liquid: the ball is one drop, and every other project is one that can come out of it
  let main = newDrop();
  const others = items.map(newDrop);
  let view = 0;
  let keep = false;
  let ages = 0;
  const eye = { x: 0, y: 0, tx: 0, ty: 0 };
  const waves = [0, 1, 2].map(() => ({ x: 0, y: 0, age: 9, size: 0 }));

  const wake = () => {
    clearTimeout(timer);
    timer = 0;
    if (frame || !seen) return;
    if (options.paused) return paint();
    last = 0;
    frame = requestAnimationFrame(tick);
  };
  const wave = (x: number, y: number, size: number) => {
    if (less) return;
    const old = waves.reduce((a, b) => (b.age > a.age ? b : a));
    Object.assign(old, { x, y, age: 0, size });
    wake();
  };
  /** A place for every bubble. It takes the number of columns that makes them the biggest. */
  const slots = () => {
    const top = H * 0.1;
    const side = W * 0.04;
    const n = items.length;
    const w = W - side * 2;
    const h = H - top - H * 0.05;
    let cell = 0;
    let cols = 1;
    for (let k = 1; k <= n; k++) {
      const size = Math.min(w / (k + (n > k ? 0.5 : 0)), h / (Math.ceil(n / k) * 1.08));
      if (size > cell) [cell, cols] = [size, k];
    }
    cell = Math.min(cell, 300);
    const lines = Math.ceil(n / cols);
    return items.map((_, i) => {
      const line = Math.floor(i / cols);
      const full = line === lines - 1 ? n - line * cols : cols;
      const push = lines > 1 && full === cols ? (line % 2 ? 0.25 : -0.25) : 0;
      return {
        x: W / 2 + ((i % cols) - (full - 1) / 2 + push) * cell,
        y: top + h / 2 + (line - (lines - 1) / 2) * cell * 1.08 - cell * 0.07,
        r: cell * (0.385 + 0.02 * Math.sin(i * 2.4)),
      };
    });
  };
  let homes = items.map(() => ({ x: 0, y: 0, r: 0 }));

  /** Splits the ball into bubbles, and back. */
  const setSplit = (to: boolean) => {
    if (going || way > 0 || to === split) return;
    used = true;
    split = to;
    hot = -1;
    if (split) {
      chosen = nearest(goal.x, goal.y);
      others.forEach((one, i) => {
        // it leaves in the direction of its place
        const a = Math.atan2(homes[i].y - main.y, homes[i].x - main.x);
        Object.assign(one, newDrop(), {
          x: main.x,
          y: main.y,
          vx: Math.cos(a) * 500,
          vy: Math.sin(a) * 500,
          home: false,
          late: ((i * 5) % items.length) * 0.035,
        });
      });
      main.late = 0.42;
      wave(main.x, main.y, small() * 0.8);
    } else others.forEach((one, i) => (one.late = ((i * 5) % items.length) * 0.03));
    show();
    wake();
  };
  /** The card that is closest to a place on the wall, and the copy of it that is there. */
  const nearest = (x: number, y: number): Copy => {
    let best = { cell: cells[0], x: 0, y: 0, far: Infinity };
    for (const cell of cells) {
      const cx = cell.x + Math.round((x - cell.x) / LONG) * LONG;
      const cy = cell.y + Math.round((y - cell.y) / high) * high;
      const far =
        Math.hypot(Math.max(Math.abs(x - cx) - cell.w / 2 + 0.5, 0), y - cy) +
        Math.abs(x - cx) * 0.01;
      if (far < best.far) best = { cell, x: cx, y: cy, far };
    }
    return best;
  };
  const aim = (one: Copy) => {
    goal.x = one.x;
    goal.y = one.y;
    setFront(one.cell.item, one.x < cam.x ? -1 : 1);
    wake();
  };
  const rollTo = (item: number) => {
    let best = { cell: cells[0], x: 0, y: 0, far: Infinity };
    for (const cell of cells) {
      if (cell.item !== item) continue;
      const x = cell.x + Math.round((goal.x - cell.x) / LONG) * LONG;
      const y = cell.y + Math.round((goal.y - cell.y) / high) * high;
      const far = Math.hypot(x - goal.x, y - goal.y);
      if (far < best.far) best = { cell, x, y, far };
    }
    aim(best);
  };
  const enter = (one: Copy) => {
    used = true;
    if (going) return;
    aim(one);
    chosen = one;
    going = 1;
    setStage(1);
    options.onOpen?.(one.cell.item);
  };
  /** Into a bubble. It becomes the ball, and the ball becomes one of the bubbles. Both look the same. */
  const into = (item: number) => {
    if (item !== front) {
      others[front] = main;
      main = others[item];
      others[item] = newDrop();
      rollTo(item);
      Object.assign(cam, goal, { vx: 0, vy: 0 });
      others.forEach((one, i) => i !== item && (one.home = false));
      items[item].color.forEach((n, i) => (tint[i] = n));
    }
    split = false;
    keep = true;
    enter(nearest(goal.x, goal.y));
  };
  /** From one project straight into another one: half out of the page, roll on, and into the next. */
  const hop = (item: number) => {
    if (going !== 1 || way < 1 || next >= 0) return;
    if (less) {
      rollTo(item);
      chosen = nearest(goal.x, goal.y);
      return;
    }
    next = item;
    going = OUT;
    setStage(1);
    wake();
  };
  const open = (item: number) => {
    if (going) return;
    if (split) return into(item);
    if (item !== front) rollTo(item);
    enter(nearest(goal.x, goal.y));
  };
  const shut = () => {
    if (next >= 0) return;
    going = 0;
    setStage(1);
    wake();
  };

  const bubbleAt = (p: Point) =>
    items.findIndex((_, i) => {
      const one = i === front ? main : others[i];
      return Math.hypot(p.x - one.x, p.y - one.y) < one.r;
    });
  const down = (e: PointerEvent) => {
    const at = e.target as Element;
    if (options.paused || e.button || hand || tug || at.closest("a,button,input,textarea,select"))
      return;
    if (stage === 2) {
      // inside: pull the page down, and it bends back into the ball under your finger
      if (less || going !== 1 || way < 1) return;
      if (e.pointerType === "mouse" && at.closest("article > div")) return;
      tug = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
      return;
    }
    const p = here(e);
    if (way > 0 || going || (!split && !inBall(p))) return;
    used = true;
    hand = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      from: { x: e.clientX, y: e.clientY },
      moved: false,
      time: e.timeStamp,
    };
    if (split) return;
    if (e.isTrusted) root.setPointerCapture(e.pointerId);
    cam.vx = cam.vy = 0;
    wave(p.x, p.y, small() * 0.75);
  };
  const pull = (e: PointerEvent) => {
    const far = e.clientY - tug!.y;
    if (!tug!.on) {
      if (far < 10) return;
      tug!.on = true;
      if (e.isTrusted) root.setPointerCapture(e.pointerId);
      setStage(1);
    }
    going = 1 - clamp((far - 10) / (H * 0.75)) ** 0.7 * 0.8;
    wake();
  };
  const move = (e: PointerEvent) => {
    if (options.paused) return;
    if (tug) return tug.id === e.pointerId ? pull(e) : undefined;
    const at = here(e);
    hover = !!inBall(at);
    if (split) {
      if (e.pointerType !== "touch") hot = bubbleAt(at);
      root.style.cursor = hot < 0 ? "" : "pointer";
      if (hand && Math.hypot(e.clientX - hand.from.x, e.clientY - hand.from.y) > 9)
        hand.moved = true;
      return;
    }
    root.style.cursor = way > 0 ? "" : hand?.moved ? "grabbing" : hover ? "pointer" : "";
    // it looks where you look
    const c = middle();
    const look = e.pointerType !== "touch" && !hand && !less && way === 0;
    const away = small() * Math.max(Math.hypot(at.x - c.x, at.y - c.y) / small(), 1);
    eye.tx = look ? ((at.x - c.x) / away) * 0.2 : 0;
    eye.ty = look ? ((at.y - c.y) / away) * 0.2 : 0;
    if (look) wake();
    if (hand?.id !== e.pointerId) return;
    const dx = e.clientX - hand.x;
    const dy = e.clientY - hand.y;
    const far = Math.hypot(e.clientX - hand.from.x, e.clientY - hand.from.y);
    if (!hand.moved && far < 6) return;
    hand.moved = true;
    const dt = Math.max((e.timeStamp - hand.time) / 1000, 0.004);
    const old = Math.exp(-dt * 18);
    cam.x -= dx / scale();
    cam.y -= dy / scale();
    cam.vx = mix(-dx / scale() / dt, cam.vx, old);
    cam.vy = mix(-dy / scale() / dt, cam.vy, old);
    Object.assign(hand, { x: e.clientX, y: e.clientY, time: e.timeStamp });
    setFront(nearest(cam.x, cam.y).cell.item, cam.vx < 0 ? -1 : 1);
    wake();
  };
  const up = (e: PointerEvent) => {
    const done = e.type === "pointerup";
    if (tug?.id === e.pointerId) {
      const { on } = tug;
      tug = null;
      if (!on) return;
      if (going < 0.68 && done) shut();
      else {
        going = 1;
        if (way === 1) setStage(2);
      }
      return wake();
    }
    if (hand?.id !== e.pointerId) return;
    const { moved, time } = hand;
    hand = null;
    const at = here(e);
    if (split) {
      if (!done || moved) return;
      const i = bubbleAt(at);
      if (i < 0) return setSplit(false);
      wave(at.x, at.y, homes[i].r);
      into(i);
    } else if (moved) {
      // it rolls on, and stops at the card that it would have reached
      if (e.timeStamp - time > 90) cam.vx = cam.vy = 0;
      const push = Math.min(3.2 / (Math.hypot(cam.vx, cam.vy) + 0.001), 0.24);
      aim(nearest(cam.x + cam.vx * push, cam.y + cam.vy * push));
    } else if (done) {
      const p = inBall(at);
      if (!p) return aim(nearest(cam.x, cam.y));
      const far = p.r < 0.001 ? 0 : Math.asin(p.r) / p.r / scale();
      enter(nearest(cam.x + eye.x + p.x * far, cam.y + eye.y + p.y * far));
    } else aim(nearest(cam.x, cam.y));
  };
  const leave = () => {
    hover = false;
    if (split && !focused) hot = -1;
    eye.tx = eye.ty = 0;
    if (!options.paused) wake();
  };

  const paint = () => {
    if (!W || !H || gl.isContextLost()) return;
    if (fresh) gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    fresh = false;
    const e = less ? (way > 0 ? 1 : 0) : both(way);
    const dip = going === 1 && next < 0 && !tug;
    const breath = 1 - (dip ? 0.07 * Math.sin(Math.PI * clamp(way / 0.34)) ** 2 : 0);
    const from = Math.max(main.r, 1) * mix(0.02, 1, grow);
    const most = Math.hypot(W, H) * 0.62;
    const R = from * (most / from) ** e * breath;
    // how close the ball is to its wall. as a bubble, one project fills it
    const near = scale() / small();
    const base = near * main.r * (Math.PI / 1.3 / near) ** both(view) * mix(0.3, 1, grow);
    const loose = (1 - e) * (1 - view);
    set("size", W * dot, H * dot);
    set("cam", cam.x + eye.x * loose, cam.y + eye.y * loose);
    set("unit", base * (H / base) ** e * breath * dot);
    set("flat_", e);
    set("turn", (cam.x + cam.y) * 0.5);
    set("pull", jelly.x * loose, jelly.y * loose);
    set("goo", Math.max(small() * 0.085, 4) * dot);
    set("open", e);
    set("round_", 0.085 * loose);
    set("more", 0.17 * both(view) * (1 - e));
    set("picked", chosen ? 1 : 0);
    if (chosen) {
      // the chosen card takes the shape of the page
      const wide = mix(mix(chosen.cell.w, 1, both(view)), W / H, e);
      set("pick", chosen.x, chosen.y, wide / 2, 0.5);
      set("layer", chosen.cell.item);
    }
    set("drops[0]", mix(main.x, W / 2, e) * dot, mix(main.y, H / 2, e) * dot, R * dot, front);
    set("hues[0]", tint[0], tint[1], tint[2], Math.max(focus, main.hot));
    let count = 1;
    others.forEach((one, i) => {
      if (one.r < 1.5) return;
      const float = less ? 0 : Math.sin(ages * 1.3 + i * 1.9) * homes[i].r * 0.03;
      const [r, g, b] = items[i].color;
      set(`drops[${count}]`, one.x * dot, (one.y + float) * dot, one.r * dot, i);
      set(`hues[${count++}]`, r, g, b, one.hot);
    });
    set("count", count);
    waves.forEach((one, i) => {
      const size = one.age < 2 ? one.size * dot : 0;
      set(`waves[${i}]`, one.x * dot, one.y * dot, one.age, size);
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const draw = (one: Drop, to: Point & { r: number }, hard: number, drag: number, h: number) => {
    one.vx += ((to.x - one.x) * hard - one.vx * drag) * h;
    one.vy += ((to.y - one.y) * hard - one.vy * drag) * h;
    one.vr += ((to.r - one.r) * 210 - one.vr * 17) * h;
    one.x += one.vx * h;
    one.y += one.vy * h;
    one.r = Math.max(one.r + one.vr * h, 0);
  };
  /** Where a bubble wants to be. The one that is looked at pushes the others away a little. */
  const spot = (i: number) => {
    const me = homes[i];
    if (hot === i) return { ...me, r: me.r * 1.13 };
    if (hot < 0) return me;
    const it = homes[hot];
    const far = Math.hypot(me.x - it.x, me.y - it.y);
    const much = (it.r * 0.14 * Math.exp(-far / it.r / 2.4) * 2.6) / far;
    return { x: me.x + (me.x - it.x) * much, y: me.y + (me.y - it.y) * much, r: me.r * 0.97 };
  };
  /** The liquid moves. */
  const flow = (h: number) => {
    const c = middle();
    const rest = others.filter((_, i) => i !== front);
    const out = rest.filter((one) => !one.home).length / Math.max(rest.length, 1);
    if (split) main.late -= h;
    const born = rest.filter((one) => one.late <= 0).length / items.length;
    const at = !split
      ? { ...c, r: mix(small(), homes[front].r * 1.1, going || way ? 0 : out) }
      : main.late > 0
        ? { ...c, r: mix(small(), homes[front].r * 1.15, born) }
        : spot(front);
    if (less) Object.assign(main, at, { vx: 0, vy: 0, vr: 0 });
    else draw(main, at, 120, 17, h);
    others.forEach((one, i) => {
      if (i === front || one.home) {
        one.r = i === front ? 0 : Math.max(one.r - h * small() * 2, 0);
        return;
      }
      if (less) {
        Object.assign(one, split ? homes[i] : { r: 0, home: true });
        return;
      }
      one.late -= h;
      if (one.late > 0) return;
      if (split) return draw(one, spot(i), 95, 13, h);
      draw(one, { x: main.x, y: main.y, r: homes[i].r * 0.8 }, 110, 12, h);
      const far = Math.hypot(one.x - main.x, one.y - main.y);
      if (far < Math.max(main.r * 0.55, 26)) {
        // it is back in the ball, and the ball feels it
        one.home = true;
        main.vr += small() * 0.35;
        const a = Math.atan2(one.y - main.y, one.x - main.x);
        jelly.vx -= Math.cos(a) * 0.5;
        jelly.vy -= Math.sin(a) * 0.5;
        if (i % 3 === 0 && !going)
          wave(main.x + Math.cos(a) * main.r, main.y + Math.sin(a) * main.r, small() * 0.6);
      }
    });
  };
  /** The ball rolls, and the glass is a little soft. */
  const roll = (h: number) => {
    if (hand?.moved) {
      cam.vx *= Math.exp(-h * 5);
      cam.vy *= Math.exp(-h * 5);
    } else if (less) Object.assign(cam, goal, { vx: 0, vy: 0 });
    else {
      const hard = next >= 0 ? 60 : going ? 90 : grow < 1 ? 14 : 38;
      const soft = (going || grow < 1 ? 1 : 0.8) * (next >= 0 ? 0.86 : 1);
      const drag = 2 * Math.sqrt(hard) * soft;
      cam.vx += ((goal.x - cam.x) * hard - cam.vx * drag) * h;
      cam.vy += ((goal.y - cam.y) * hard - cam.vy * drag) * h;
      cam.x += cam.vx * h;
      cam.y += cam.vy * h;
    }
    const fast = Math.hypot(cam.vx, cam.vy);
    const much = less ? 0 : Math.min(fast * 0.016, 0.085) / (fast || 1);
    jelly.vx += ((cam.vx * much - jelly.x) * 260 - jelly.vx * 15) * h;
    jelly.vy += ((cam.vy * much - jelly.y) * 260 - jelly.vy * 15) * h;
    jelly.x += jelly.vx * h;
    jelly.y += jelly.vy * h;
  };
  /** It rolls on by itself, until somebody wants to do it. */
  const rollOn = () => {
    timer = 0;
    if (used || options.paused || !seen) return;
    if (hover || focused) return plan();
    const odd = mod(Math.round((goal.x + goal.y) * 7), 2);
    aim(nearest(goal.x + (odd ? 1.35 : 0.5), goal.y + (odd ? 0 : ROW)));
  };
  const plan = () => {
    const auto = options.auto ?? 3.4;
    clearTimeout(timer);
    if (!used && !less && auto > 0) timer = window.setTimeout(rollOn, auto * 1000);
  };
  const tick = (time: number) => {
    const real = last ? (time - last) / 1000 : 1 / 60;
    const dt = Math.min(real, 0.04);
    // a device that can't keep up gets fewer pixels
    if (last && real < 0.3) {
      if (real > 0.04) slow++;
      if (++counted === 24) {
        if (slow > 17 && quality > 0.5) {
          quality *= 0.75;
          resize();
        }
        slow = counted = 0;
      }
    }
    last = time;
    if (grow < 1) grow = Math.min(grow + dt / 1.3, 1);
    const steps = Math.ceil(dt / 0.008);
    for (let i = 0; i < steps; i++) {
      flow(dt / steps);
      roll(dt / steps);
    }
    ages += dt;
    for (const one of waves) one.age += dt;
    const ease = (speed: number) => 1 - Math.exp(-dt * speed);
    eye.x += (eye.tx - eye.x) * ease(9);
    eye.y += (eye.ty - eye.y) * ease(9);
    view += ((split || keep ? 1 : 0) - view) * (less ? 1 : ease(6));
    if (!split && !keep && view < 0.002) view = 0;
    others.forEach((one, i) => (one.hot += ((split && hot === i ? 1 : 0) - one.hot) * ease(14)));
    main.hot += ((split && hot === front ? 1 : 0) - main.hot) * ease(14);
    const lit = focused && !split ? 1 : 0;
    focus += (lit - focus) * ease(14);
    let still =
      Math.abs(cam.vx) + Math.abs(cam.vy) + Math.abs(goal.x - cam.x) + Math.abs(goal.y - cam.y) <
        0.0015 &&
      Math.abs(jelly.x) + Math.abs(jelly.y) < 0.0004 &&
      Math.abs(focus - lit) < 0.01;
    items[front].color.forEach((to, i) => {
      tint[i] += (to - tint[i]) * ease(5);
      still &&= Math.abs(to - tint[i]) < 0.004;
    });

    const before = way;
    if (less) way = going;
    else if (tug?.on) way += (going - way) * ease(16);
    else if (way < going) way = Math.min(way + dt / 1.25, going);
    else way = Math.max(way - dt / (next >= 0 ? 0.95 : 1.25), going);
    if (next >= 0 && way === OUT && front !== next) rollTo(next);
    if (next >= 0 && front === next && going < 1) {
      // on the way the new one takes over
      const far = Math.hypot(goal.x - cam.x, goal.y - cam.y);
      if (far < 0.9 && chosen?.cell.item !== next) chosen = nearest(goal.x, goal.y);
      if (far < 0.32) going = 1;
    }
    if (way !== before && way === 1 && !tug) {
      next = -1;
      keep = false;
      view = 0;
      others.forEach((one) => Object.assign(one, { r: 0, home: true }));
      setStage(2);
    }
    if (way !== before && way === 0) setStage(0);
    if (chosen && way === 0 && !going && !split && !view) chosen = null;
    paint();

    const flat = Math.abs(main.vx) + Math.abs(main.vy) + Math.abs(main.vr) < 0.5 && !view;
    const calm =
      waves.every((one) => one.age > 2) &&
      Math.abs(eye.tx - eye.x) + Math.abs(eye.ty - eye.y) < 0.001 &&
      others.every((one) => one.r < 1.5);
    still &&= calm && !split && (flat || way === 1);
    if (options.paused || !seen) frame = 0;
    else if (still && grow === 1 && way === going && next < 0 && !hand && !tug) {
      frame = 0;
      plan();
    } else frame = requestAnimationFrame(tick);
  };

  const resize = () => {
    dot = Math.min(devicePixelRatio || 1, 2) * quality;
    node.width = Math.round(W * dot);
    node.height = Math.round(H * dot);
    gl.viewport(0, 0, node.width, node.height);
  };
  const measure = () => {
    W = root.clientWidth;
    H = root.clientHeight;
    if (!W || !H) return;
    resize();
    homes = slots();
    const c = middle();
    if (!split) Object.assign(main, c, { r: small() });
    homes.forEach((one, i) => {
      labels[i].style.left = `${one.x}px`;
      labels[i].style.top = `${one.y + one.r * 1.17}px`;
    });
    ball.style.cssText = `left:${c.x - small()}px;top:${c.y - small()}px;width:${small() * 2}px;height:${small() * 2}px`;
    root.style.setProperty("--below", `${c.y + small()}px`);
    paint();
    wake();
  };

  buttons.forEach((button, i) => {
    button.addEventListener("focus", () => {
      focused = button.matches(":focus-visible");
      if (!focused) return;
      used = true;
      if (split) hot = i;
      else if (i !== front) rollTo(i);
      wake();
    });
    button.addEventListener("blur", () => {
      focused = false;
      hot = -1;
      wake();
    });
    button.addEventListener("click", () => open(i));
  });
  splitter.addEventListener("click", () => setSplit(!split));
  nextButton.addEventListener("click", () => hop((front + 1) % items.length));
  closer.addEventListener("click", shut);
  const keys = (e: KeyboardEvent) => {
    if (options.paused || e.altKey || e.ctrlKey || e.metaKey) return;
    if ((e.target as Element).closest("input,textarea,select,[contenteditable]")) return;
    if (e.key === "Escape") {
      if (stage === 2) shut();
      else if (split && !stage) setSplit(false);
      return;
    }
    const x = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const y = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (stage === 2 && x) return hop(mod(front + x, items.length));
    if ((!x && !y) || stage) return;
    e.preventDefault();
    used = true;
    // the focus goes along, so Enter opens the one that you see
    let to = front;
    if (split)
      to = mod(buttons.indexOf(document.activeElement as HTMLButtonElement) + x + y, items.length);
    else {
      const from = nearest(goal.x, goal.y);
      aim(nearest(goal.x + x * (from.cell.w / 2 + GAP + 0.4), goal.y + y * ROW));
      to = front;
    }
    buttons[to].focus({ preventScroll: true });
  };

  root.addEventListener("keydown", keys, listen);
  root.addEventListener("pointerdown", down, listen);
  root.addEventListener("pointermove", move, listen);
  root.addEventListener("pointerup", up, listen);
  root.addEventListener("pointercancel", up, listen);
  root.addEventListener("pointerleave", leave, listen);
  root.addEventListener(
    "refresh",
    () => {
      if (options.paused) {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        frame = timer = 0;
        hand = tug = null;
        if (grow < 1) settle();
      }
      wake();
    },
    listen,
  );
  motion.addEventListener("change", () => ((less = motion.matches), wake()), listen);
  node.addEventListener("webglcontextlost", (e) => e.preventDefault(), listen);
  node.addEventListener("webglcontextrestored", () => (build(), measure()), listen);
  pictures.forEach((picture, i) =>
    picture.addEventListener(
      "load",
      () => {
        if (gl.isContextLost()) return;
        give(i);
        fresh = true;
        wake();
      },
      listen,
    ),
  );

  setFront(0, 1);
  build();
  measure();
  const sizes = new ResizeObserver(measure);
  sizes.observe(root);
  // it rests while it is off the screen
  const eyes = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) wake();
  });
  eyes.observe(root);
  off.push(() => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    sizes.disconnect();
    eyes.disconnect();
    root.style.cursor = "";
  });
  return stop;
}

/* React */

export interface PeekItem {
  title: string;
  note?: string;
  /** The cover. 3:2 is best, with the important part in the middle. */
  image: string;
  /** The light of the ball while this one is in the middle, such as "#FFB300". */
  color: string;
  /** What you read when you are inside, on top of the cover. */
  page?: ReactNode;
}

export interface PeekBallProps {
  items: PeekItem[];
  label?: string;
  auto?: number;
  onOpenItem?: (item: PeekItem) => void;
  paused?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function PeekBall({
  items,
  label = "Projects",
  auto = 3.4,
  onOpenItem,
  paused = false,
  className,
  style,
}: PeekBallProps) {
  const root = useRef<HTMLElement>(null);
  const live = useRef<PeekBallOptions>({ auto, paused });
  const key = JSON.stringify(items.map((one) => [one.title, one.note, one.image, one.color]));

  useEffect(() => {
    Object.assign(live.current, {
      auto,
      paused,
      onOpen: (i: number) => onOpenItem?.(items[i]),
    });
  });
  useEffect(() => mountPeekBall(root.current!, live.current), [key]);
  useEffect(() => {
    root.current!.dispatchEvent(new Event("refresh"));
  }, [auto, paused]);

  return (
    <section
      ref={root}
      data-slot="peek-ball"
      aria-label={label}
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: "100%",
        height: 560,
        overflow: "hidden",
        containerType: "size",
        background: "#0A0810",
        color: "#FFFFFF",
        ...style,
      }}
    >
      <div style={{ visibility: "hidden" }}>
        {items.map((one, i) => (
          <article key={i} data-color={one.color} data-note={one.note}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={one.image} alt="" draggable={false} />
            <div>
              <h2>{one.title}</h2>
              <div>{one.page ?? one.note}</div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
