"use client";

// Sundial number from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

export interface SundialNumberOptions {
  label: string;
  unit?: string;
  /** What it is now: a whole number from 0 to 999. */
  value: number;
  /** What it will be at t, from 0 (now) to 1 (the end of the dial). */
  forecast: (t: number) => number;
  /** The words for a moment. */
  time: (t: number) => string;
  /** What to say when nothing is left, with the first moment that it happens. */
  empty?: (t: number) => string;
  /** The value of the longest mark. */
  max?: number;
  /** How soft the shadow is at the end of the dial: 0 is sure. */
  doubt?: number;
  /** Where the shadow turns to when it is first seen. */
  start?: number;
  /** The shadow, and the dark when nothing is left. */
  shade?: string;
  night?: string;
  /** Holds everything still. */
  paused?: boolean;
}

const TURN = (48 * Math.PI) / 180;
/** For a width of 560: the foot of the number, how tall it is, and how far its shadow, the marks and the words reach. */
const [TOP, CAP, REACH, MARKS, WORDS] = [226, 128, 188, 220, 263];
const [WIDE, HIGH, STEPS] = [560, 512, 48];
/** One digit in the atlas, and how tall the digit in it is. */
const [CELL, INK] = [224, 150];
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

const VERT = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D atlas;
uniform vec2 size, origin;
uniform float px, turn, soft, dead, reach;
uniform vec3 shade, dusk;
uniform vec4 now[3], later[3]; // per digit: from, to, how far, middle
out vec4 color;
float digit(float d, vec2 p) {
  if (d < -.5) return -.34;
  vec2 q = vec2(p.x * ${(INK / CELL).toFixed(5)} + .5, (p.y * ${INK}. + ${(CELL - INK) / 2}.) / ${CELL}.);
  vec2 c = clamp(q, .004, .996);
  return textureLod(atlas, vec2((d + c.x) / 10., c.y), 0.).r - length(q - c) * 1.5;
}
float word(vec4 w[3], vec2 p) {
  float best = -9.;
  for (int i = 0; i < 3; i++) {
    vec2 q = vec2(p.x - w[i].w, p.y);
    if (w[i].x < -.5 && w[i].y < -.5) continue;
    best = max(best, mix(digit(w[i].x, q), digit(w[i].y, q), w[i].z));
  }
  return best;
}
void main() {
  // the middle of the dial is 0, 0
  vec2 q = (vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) - origin) / px;
  // the shadow lies on the floor: it leans, and gets wider towards us
  float len = ${REACH}. * cos(turn), v = q.y / len, wide = 1. + .2 * max(v, 0.);
  vec2 s = vec2((q.x - q.y * tan(turn)) / (${CAP}. * wide), v);
  float d = word(later, s);
  float edge = .007 + soft * clamp(v, 0., 1.);
  float dark = smoothstep(-edge, edge, d) * smoothstep(-.004, .004, v) * mix(.96, .8, clamp(v, 0., 1.));
  // nothing is left: the shadow of the zero grows until there is no light
  vec2 mid = vec2(len * .5 * tan(turn), len * .5);
  float far = length(q - mid) - dead * reach + 20.;
  float night = dead < .002 ? 0. : 1. - smoothstep(-34., 34., far);
  dark = max(dark * (1. - night), night);
  float n = word(now, vec2(q.x / ${CAP}., q.y / ${CAP}. + 1.));
  float body = smoothstep(-.6, .6, n * ${CAP}. * px);
  vec3 ink = mix(shade, dusk, night);
  vec3 white = mix(vec3(1., .995, .97), vec3(.25, .37, .31), night);
  color = vec4(mix(ink * dark, white, body), max(dark, body));
}`;

/** The squared distance to the closest zero in a row, by the lower envelope of parabolas. */
function nearest(f: Float64Array) {
  const n = f.length;
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const out = new Float64Array(n);
  let k = 0;
  z[0] = -1e20;
  z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = 0;
    for (;;) {
      s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * (q - v[k]));
      if (s > z[k]) break;
      k--;
    }
    v[++k] = q;
    z[k] = s;
    z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    out[q] = (q - v[k]) ** 2 + f[v[k]];
  }
  return out;
}
function spread(grid: Float64Array) {
  const one = new Float64Array(CELL);
  for (let i = 0; i < CELL; i++) {
    for (let j = 0; j < CELL; j++) one[j] = grid[j * CELL + i];
    nearest(one).forEach((n, j) => (grid[j * CELL + i] = n));
  }
  for (let j = 0; j < CELL; j++) grid.set(nearest(grid.slice(j * CELL, j * CELL + CELL)), j * CELL);
  return grid;
}
/** How far every point is from the edge of its digit, in digit heights. It makes the digits melt into each other. */
function makeAtlas(font: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = CELL;
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.font = `800 100px ${font}`;
  pen.font = `800 ${(INK / pen.measureText("1").actualBoundingBoxAscent) * 100}px ${font}`;
  pen.textAlign = "center";
  const all = new Float32Array(CELL * 10 * CELL);
  const widths: number[] = [];
  for (let d = 0; d < 10; d++) {
    pen.clearRect(0, 0, CELL, CELL);
    pen.fillText(String(d), CELL / 2, (CELL + INK) / 2);
    widths.push(pen.measureText(String(d)).width / INK);
    const pixels = pen.getImageData(0, 0, CELL, CELL).data;
    const out = new Float64Array(CELL * CELL);
    const inside = new Float64Array(CELL * CELL);
    for (let i = 0; i < CELL * CELL; i++) {
      const n = pixels[i * 4 + 3] / 255;
      out[i] = n >= 1 ? 0 : n <= 0 ? 1e9 : Math.max(0, 0.5 - n) ** 2;
      inside[i] = n <= 0 ? 0 : n >= 1 ? 1e9 : Math.max(0, n - 0.5) ** 2;
    }
    spread(out);
    spread(inside);
    for (let j = 0; j < CELL; j++)
      for (let i = 0; i < CELL; i++) {
        const at = j * CELL + i;
        all[j * CELL * 10 + d * CELL + i] = (Math.sqrt(inside[at]) - Math.sqrt(out[at])) / INK;
      }
  }
  return { all, widths };
}

/** The digits of a value that may be halfway between two numbers: from, to, how far, middle. */
function digits(value: number, widths: number[]) {
  const low = Math.floor(value);
  const part = ease(clamp((value - low - 0.12) / 0.76));
  const wide = (d: number) => (d < 0 ? 0 : widths[d]);
  const slots = [2, 1, 0].map((p) => {
    const at = (n: number) => (p && n < 10 ** p ? -1 : Math.floor(n / 10 ** p) % 10);
    const [a, b] = [at(low), at(low + 1)];
    return { a, b, t: a === b ? 0 : part, w: mix(wide(a), wide(b), part) };
  });
  const half = slots.reduce((sum, one) => sum + one.w, 0) / 2;
  const out = new Float32Array(12);
  let x = -half;
  slots.forEach((one, i) => {
    out.set([one.a, one.b, one.t, x + one.w / 2], i * 4);
    x += one.w;
  });
  return { out, half };
}

const STYLE = `
[data-sundial] { user-select: none; -webkit-user-select: none }
[data-sundial] > :is(canvas, svg, p, span) { position: absolute; top: 0; left: 0; margin: 0; pointer-events: none; white-space: nowrap; line-height: 1.2 }
[data-sundial] > canvas { width: 100%; height: 100% }
[data-sundial] > svg { overflow: visible }
[data-sundial] rect { transform-origin: 0 ${MARKS}px; transition: transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.3s }
[data-sundial] > [data-label] { font-size: clamp(14px, calc(var(--k) * 17px), 20px); font-weight: 600 }
[data-sundial] > [data-unit] { font-size: clamp(16px, calc(var(--k) * 28px), 40px); font-weight: 700; line-height: 1 }
[data-sundial] > [data-end] { font-size: clamp(12px, calc(var(--k) * 15px), 17px); font-weight: 500 }
[data-sundial] > [data-tip] { font-size: clamp(15px, calc(var(--k) * 19px), 22px); font-weight: 700 }
[data-sundial] > [data-plain] { top: 22%; width: 100%; text-align: center; font-size: clamp(40px, calc(var(--k) * 64px), 80px); font-weight: 800 }
[data-sundial] > [role="slider"] { position: absolute; inset: 0 0 auto; border-radius: 36px; cursor: grab; touch-action: pan-y; outline: 0 solid #fff; outline-offset: -8px; -webkit-tap-highlight-color: transparent }
[data-sundial] > [role="slider"]:focus-visible { outline-width: 3px }
[data-sundial] > [role="slider"]:active { cursor: grabbing }
[data-sundial] > [data-foot] { position: absolute; bottom: 24px; left: 0; right: 0; display: flex; justify-content: center; pointer-events: none }
[data-sundial] > [data-foot] > * { pointer-events: auto }
@media (prefers-reduced-motion: reduce) { [data-sundial] rect { transition: none } }`;

/**
 * A number that stands in the sun. Its shadow is another number: what it will be later. Turn the shadow like the shadow
 * of a sundial, and it shows the value at that time.
 *
 * The edge of the shadow gets softer with time, because a forecast gets less sure. The marks around it are as long as
 * the value at their time. At zero, the light goes out.
 *
 * A <div data-foot> in `root` stays at the bottom, for something that changes the forecast, such as a switch. After you
 * change the options, send `root` a "refresh" event. Returns a function that takes everything away again.
 */
export function mountSundialNumber(root: HTMLElement, options: SundialNumberOptions): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  const make = (tag: string, name?: string) => {
    const node = document.createElement(tag);
    if (name) node.dataset[name] = "";
    node.ariaHidden = "true";
    return node;
  };
  const style = make("style");
  style.textContent = STYLE;
  const view = make("canvas") as HTMLCanvasElement;
  const title = make("p", "label");
  const sign = make("span", "unit");
  const ends = [make("span", "end"), make("span", "end")];
  const tip = make("span", "tip");
  const flat = make("p", "plain");
  const dial = document.createElement("div");
  dial.role = "slider";
  dial.tabIndex = 0;
  dial.ariaValueMin = "0";
  dial.ariaValueMax = "100";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.ariaHidden = "true";
  svg.setAttribute("viewBox", `0 0 ${WIDE} ${HIGH}`);
  const marks = Array.from({ length: STEPS + 1 }, (_, i) => {
    const g = document.createElementNS(svg.namespaceURI, "g");
    const angle = (mix(TURN, -TURN, i / STEPS) * 180) / Math.PI;
    g.setAttribute("transform", `translate(${WIDE / 2} ${TOP}) rotate(${angle.toFixed(2)})`);
    g.innerHTML = `<rect x="-1.75" y="${MARKS}" width="3.5" height="26" rx="1.75" fill="#fff" />`;
    svg.append(g);
    return g.firstElementChild as SVGElement;
  });
  const parts = [style, view, title, sign, svg, ...ends, dial, tip];
  root.prepend(...parts);
  root.dataset.sundial = "";

  /** `to` is where the shadow turns to, `t` where it is, and `v` the number that it shows. */
  const m = { to: 0, t: 0, v: 0, dead: 0, sweep: -1, held: false };
  let frame = 0;
  let last = 0;
  let seen = false;
  let begun = false;
  let alive = true;
  let widths: number[] = [];
  let atlas: ReturnType<typeof makeAtlas> | null = null;
  /** The first moment with nothing left. */
  let zero = 2;
  const box = { w: 0, h: 0, k: 1, x: 0, y: 0 };
  const present = () => clamp(Math.round(options.value), 0, 999);
  const future = (t: number) => clamp(Math.round(options.forecast(t)), 0, 999);
  const first = () => clamp(options.start ?? 0.6);
  m.v = present();

  /** The words, and what a screen reader hears. */
  const say = () => {
    const later = future(m.to);
    const gone = m.to >= zero && !later && options.empty;
    const words = gone ? gone(zero) : m.to < 0.01 ? "Now" : options.time(m.to);
    const unit = options.unit ?? "";
    if (tip.textContent !== words) tip.textContent = words;
    flat.textContent = `${present()} → ${later}`;
    dial.ariaValueNow = String(Math.round(m.to * 100));
    dial.ariaValueText = `${words}: ${later}${unit}. Now it is ${present()}${unit}.`;
    marks.forEach((mark, i) => {
      const t = i / STEPS;
      const n = clamp(options.forecast(t) / (options.max ?? 100));
      const here = Math.abs(t - m.to) < 0.0105;
      mark.style.transform = `scaleY(${here ? 1 : (0.14 + 0.86 * n).toFixed(3)})`;
      mark.style.opacity = String(here ? 1 : n < 0.005 ? 0.28 : 0.62);
    });
  };
  const read = () => {
    zero = 2;
    for (let i = 0; i <= 400 && zero > 1; i++) if (options.forecast(i / 400) < 0.5) zero = i / 400;
    title.textContent = options.label;
    sign.textContent = options.unit ?? "";
    dial.ariaLabel = `${options.label}, later`;
    ends[0].textContent = "Now";
    ends[1].textContent = options.time(1);
    say();
  };

  /** Makes the dial as big as the box allows, above what is at the bottom. */
  const layout = () => {
    const foot = root.querySelector<HTMLElement>(":scope > [data-foot]");
    const below = foot?.childElementCount ? foot.offsetHeight + 28 : 0;
    box.w = root.clientWidth;
    box.h = root.clientHeight;
    const high = box.h - below;
    box.k = Math.max(Math.min(box.w / WIDE, high / HIGH), 0.1);
    box.x = box.w / 2;
    box.y = (high - HIGH * box.k) / 2 + TOP * box.k;
    root.style.setProperty("--k", box.k.toFixed(4));
    dial.style.height = `${high}px`;
    svg.style.width = `${WIDE * box.k}px`;
    svg.style.transform = `translate(${box.x - (WIDE / 2) * box.k}px, ${box.y - TOP * box.k}px)`;
    title.style.transform = `translate(${box.x}px, ${box.y - (TOP - 32) * box.k}px) translateX(-50%)`;
    ends.forEach((node, i) => {
      const side = i ? 1 : -1;
      const half = node.offsetWidth / 2;
      const x = box.x + side * (Math.sin(TURN) * (WORDS + 4) * box.k + half * 0.52);
      put(node, x, box.y + Math.cos(TURN) * WORDS * box.k, 6);
    });
  };
  /** Puts words around a place, but never outside the box. */
  const put = (node: HTMLElement, x: number, y: number, edge: number) => {
    const half = node.offsetWidth / 2;
    const left = clamp(x, half + edge, box.w - half - edge);
    // words that have to move aside also move down, away from the marks
    const top = y + Math.min(Math.abs(left - x), 22);
    node.style.transform = `translate(${left.toFixed(2)}px, ${top.toFixed(2)}px) translate(-50%, -50%)`;
  };

  const gl = view.getContext("webgl2", { premultipliedAlpha: true, antialias: false });
  let at: Record<string, WebGLUniformLocation | null> = {};
  const build = () => {
    if (!gl || !atlas) return;
    const program = gl.createProgram()!;
    for (const [type, code] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    const names = "size origin px turn soft dead reach shade dusk now later".split(" ");
    at = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]));
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, CELL * 10, CELL, 0, gl.RED, gl.FLOAT, atlas.all);
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
  };
  const draw = () => {
    layout();
    const { k } = box;
    const angle = mix(-TURN, TURN, m.t);
    const today = digits(present(), widths);
    if (gl) {
      const dense = Math.min(devicePixelRatio || 1, 2);
      const w = Math.round(box.w * dense);
      const h = Math.round(box.h * dense);
      if (view.width !== w || view.height !== h) [view.width, view.height] = [w, h];
      gl.viewport(0, 0, w, h);
      gl.uniform2f(at.size, w, h);
      gl.uniform2f(at.origin, box.x * dense, box.y * dense);
      gl.uniform1f(at.px, k * dense);
      gl.uniform1f(at.turn, angle);
      gl.uniform1f(at.soft, 0.012 + (options.doubt ?? 0.06) * m.t);
      gl.uniform1f(at.dead, m.dead);
      // far enough for the dark to fill the corners
      gl.uniform1f(at.reach, Math.max(620, Math.hypot(box.w / 2, box.h) / k + 130));
      gl.uniform3fv(at.shade, rgb(options.shade ?? "#092819"));
      gl.uniform3fv(at.dusk, rgb(options.night ?? "#08130E"));
      gl.uniform4fv(at.now, today.out);
      gl.uniform4fv(at.later, digits(clamp(m.v, 0, 998.999), widths).out);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // the words stay outside the marks
    const lean = (angle / TURN) * tip.offsetWidth * 0.3;
    const x = box.x + Math.sin(angle) * WORDS * k + lean;
    put(tip, x, box.y + Math.cos(angle) * WORDS * k, 14);
    sign.style.transform = `translate(${box.x + (today.half * CAP + 6) * k}px, ${box.y - (CAP + 5) * k}px)`;
    sign.style.opacity = String(1 - 0.65 * clamp(m.dead * 2));
    ends.forEach((node, i) => {
      node.style.opacity = String(clamp((Math.abs(m.t - i) - 0.14) * 9) * 0.85);
    });
  };

  const tick = (clock: number) => {
    frame = 0;
    const dt = last ? Math.min(0.05, (clock - last) / 1000) : 1 / 60;
    last = clock;
    const still = calm.matches || options.paused;
    if (m.sweep >= 0) {
      // once, at the start: from now to a later moment
      m.sweep += dt;
      const n = still ? 1 : clamp((m.sweep - 0.7) / 2.1);
      m.to = ease(n) * first();
      if (n >= 1) m.sweep = -1;
      say();
    }
    const near = (from: number, to: number, speed: number) =>
      still ? to : to + (from - to) * Math.exp(-dt * speed);
    m.t = near(m.t, m.to, m.held ? 26 : 11);
    if (Math.abs(m.t - m.to) < 2e-4) m.t = m.to;
    const goal = future(m.t);
    m.v = near(m.v, goal, 13);
    if (Math.abs(m.v - goal) < 2e-3) m.v = goal;
    const night = m.t >= zero && m.v < 0.6 ? 1 : 0;
    m.dead = still ? night : clamp(m.dead + (night ? dt / 0.9 : -dt / 0.55));
    draw();
    if (m.sweep >= 0 || m.t !== m.to || m.v !== goal || m.dead !== night)
      frame = requestAnimationFrame(tick);
    else last = 0;
  };
  const wake = () => {
    if (!frame && begun && alive) frame = requestAnimationFrame(tick);
  };
  const begin = () => {
    if (begun || !widths.length || !(seen || options.paused)) return;
    begun = true;
    m.sweep = 0;
    wake();
  };

  const turnTo = (t: number) => {
    if (options.paused) return;
    m.sweep = -1;
    m.to = clamp(t);
    say();
    wake();
  };
  const pull = (e: PointerEvent) => {
    const o = root.getBoundingClientRect();
    const zoom = o.width / root.offsetWidth || 1;
    const x = (e.clientX - o.left) / zoom - root.clientLeft - box.x;
    const y = (e.clientY - o.top) / zoom - root.clientTop - box.y;
    turnTo((Math.atan2(x, Math.max(y, 30 * box.k)) + TURN) / (2 * TURN));
  };
  const down = (e: PointerEvent) => {
    if (e.button || !begun || (e.isTrusted && e.target !== dial)) return;
    m.held = true;
    if (e.isTrusted) dial.setPointerCapture(e.pointerId);
    // a finger may only want to scroll the page, so it has to move or let go first
    if (e.pointerType !== "touch") pull(e);
  };
  const up = (e: PointerEvent) => {
    if (m.held && e.type === "pointerup") pull(e);
    m.held = false;
  };
  const type = (e: KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowRight: 1,
      ArrowUp: 1,
      ArrowLeft: -1,
      ArrowDown: -1,
      PageUp: 6,
      PageDown: -6,
      Home: -99,
      End: 99,
    };
    const step = steps[e.key];
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    turnTo(m.to + step / STEPS);
  };
  root.addEventListener("pointerdown", down, listen);
  root.addEventListener("pointermove", (e) => m.held && pull(e), listen);
  root.addEventListener("pointerup", up, listen);
  root.addEventListener("pointercancel", up, listen);
  dial.addEventListener("keydown", type);
  root.addEventListener("refresh", () => (read(), begin(), wake()), listen);
  view.addEventListener("webglcontextlost", (e) => e.preventDefault(), listen);
  view.addEventListener("webglcontextrestored", () => (build(), wake()), listen);

  if (!gl) {
    view.remove();
    root.insertBefore(flat, sign);
    sign.remove();
  }
  read();
  layout();
  const sizes = new ResizeObserver(() => (begun ? wake() : layout()));
  sizes.observe(root);
  const eyes = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) begin();
  });
  eyes.observe(root);
  // one font of the list can be missing, and the others still have to load
  const face = getComputedStyle(root).fontFamily;
  const fonts = face.split(",").map((one) => document.fonts.load(`800 100px ${one}`, "0123456789"));
  Promise.allSettled(fonts).then(() => {
    if (!alive) return;
    atlas = makeAtlas(face);
    widths = atlas.widths;
    build();
    begin();
  });

  return () => {
    alive = false;
    signal.abort();
    cancelAnimationFrame(frame);
    sizes.disconnect();
    eyes.disconnect();
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    for (const node of [...parts, flat]) node.remove();
    delete root.dataset.sundial;
  };
}

/* React */

export interface SundialNumberProps extends SundialNumberOptions {
  /** The floor that the shadow falls on. */
  color?: string;
  /** Something that changes the forecast, such as a switch. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function SundialNumber({
  color = "#2F8155",
  children,
  className,
  style,
  ...options
}: SundialNumberProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<SundialNumberOptions>(options);
  const { label, unit, value, forecast, time, empty, max, doubt, start, shade, night, paused } =
    options;

  useEffect(() => mountSundialNumber(root.current!, live.current), []);
  useEffect(() => {
    const now = { label, unit, value, forecast, time, empty, max, doubt, start, shade, night };
    Object.assign(live.current, now, { paused });
    root.current!.dispatchEvent(new Event("refresh"));
  }, [label, unit, value, forecast, time, empty, max, doubt, start, shade, night, paused]);

  return (
    <div
      ref={root}
      data-slot="sundial-number"
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: "100%",
        aspectRatio: "1",
        maxHeight: 620,
        overflow: "hidden",
        background: color,
        color: "#FFFFFF",
        ...style,
      }}
    >
      {children && <div data-foot="">{children}</div>}
    </div>
  );
}
