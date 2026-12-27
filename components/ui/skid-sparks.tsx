"use client";

// Skid sparks from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties } from "react";

export interface SkidView {
  name: string;
  shape: "wheel" | "tank" | "engine" | "road";
  /** One value for each minute, and as many in every view. */
  values: number[];
  unit: string;
  /** The value of the smallest fire, and of the biggest. */
  min?: number;
  max?: number;
  /** For "road": the way, as an SVG path on a field of 480 by 330. */
  path?: string;
  /** What happened in a minute. */
  note?: (i: number) => string | undefined;
}
export interface SkidEvent {
  /** brake: back, and off the glowing disc. speed: long and flat. drift: out of the curve. hit: everywhere. */
  kind: "brake" | "speed" | "drift" | "hit";
  /** From 0 to 1. */
  force: number;
}
export interface SkidSparksOptions {
  views: SkidView[];
  /** The words for a minute. */
  time: (i: number) => string;
  /** What happened on the road in a minute. No event, no sparks. */
  events?: (i: number) => SkidEvent | undefined;
  /** How fast it went in each minute: the road runs under the tyre at this speed. */
  speed?: number[];
  /** The minute that is marked first. */
  start?: number;
  /** Holds everything still. */
  paused?: boolean;
}

/** One stream: from p to q, how thick, and how hot (0 red, 1 gold). */
type Fire = { px: number; py: number; qx: number; qy: number; w: number; heat: number };
type Spot = { x: number; y: number };
type Spark = Spot & {
  vx: number;
  vy: number;
  age: number;
  life: number;
  w: number;
  /** Falls, is slowed by the air, bounces at this height, and may burst at its end. */
  fall: number;
  drag: number;
  floor: number;
  burst: boolean;
};
type Way = { all: number; at: (s: number) => Spot & { tx: number; ty: number } };
type Chart = { fires: Fire[]; words: Spot[]; arcs: [number, number][] };

const [W, H] = [480, 330];
const [CX, CY, TOP, FLOOR] = [W / 2, H / 2 + 4, 26, 312];
/** The wheel: its middle, the road, and where the tread starts. */
const [HUB, GROUND, RIM] = [296, 280, 80];
/** Seconds for the light to swing over, and to draw the chart. */
const [FLY, DRAW, WAIT] = [0.55, 1.15, 0.0045];
const END = FLY + DRAW + 0.3;
const LIMIT = 14000;
const TAU = Math.PI * 2;
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const any = (a: number, b: number) => a + Math.random() * (b - a);
const blend = (a: Fire, b: Fire, t: number): Fire => ({
  px: mix(a.px, b.px, t),
  py: mix(a.py, b.py, t),
  qx: mix(a.qx, b.qx, t),
  qy: mix(a.qy, b.qy, t),
  w: mix(a.w, b.w, t),
  heat: mix(a.heat, b.heat, t),
});
const tiny = (f: Fire, k: number): Fire => ({
  ...f,
  qx: mix(f.px, f.qx, k),
  qy: mix(f.py, f.qy, k),
});
const WHITE = [1.15, 1.02, 0.86];
/** The color of hot steel while it cools: white, yellow, orange, red. */
const steel = (hot: number) => [
  0.35 + clamp(hot * 1.8),
  0.02 + clamp(hot) ** 1.35,
  0.005 + 0.78 * clamp(hot) ** 3.2,
];
const glow = (heat: number) => [
  mix(0.95, 1.15, heat),
  mix(0.09, 0.47, heat),
  mix(0.025, 0.11, heat),
];

const LINE_V = `#version 300 es
layout(location = 0) in vec4 ends;
layout(location = 1) in vec4 look;
layout(location = 2) in vec2 fade;
uniform vec2 size;
uniform vec3 place; // left, top, scale of the field
out vec2 p;
flat out vec4 e, c;
flat out vec2 f;
void main() {
  vec2 a = ends.xy * place.z + place.xy, b = ends.zw * place.z + place.xy;
  float w = max(look.a * place.z, .75), r = w * 2.6;
  vec2 d = b - a;
  float l = length(d);
  d = l > .001 ? d / l : vec2(1, 0);
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  p = mix(a - d * r, b + d * r, k.x) + vec2(-d.y, d.x) * r * (k.y * 2. - 1.);
  e = vec4(a, b);
  c = vec4(look.rgb, w);
  f = fade;
  gl_Position = vec4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., 0, 1);
}`;
const LINE_F = `#version 300 es
precision highp float;
in vec2 p;
flat in vec4 e, c;
flat in vec2 f;
out vec4 o;
void main() {
  vec2 d = e.zw - e.xy;
  float t = clamp(dot(p - e.xy, d) / max(dot(d, d), 1e-4), 0., 1.);
  float r = length(p - e.xy - d * t) / c.a;
  o = vec4(c.rgb * exp(-r * r * 1.6) * mix(f.x, f.y, t), 1);
}`;
const FULL = `#version 300 es
out vec2 u;
void main() { u = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(u * 2. - 1., 0, 1); }`;
const FADE = `#version 300 es
precision highp float;
in vec2 u;
uniform sampler2D t;
uniform float keep;
out vec4 o;
void main() {
  vec3 c = texture(t, u).rgb * keep;
  o = vec4(max(c - .0004, 0.) * vec3(1., mix(.94, 1., keep), mix(.9, 1., keep)), 1);
}`;
const PHOTO = `#version 300 es
precision highp float;
in vec2 u;
uniform sampler2D t;
uniform float grain;
out vec4 o;
// a smooth curve between the pixels of a small copy, so that the glow has no corners
vec3 soft(float l) {
  ivec2 all = textureSize(t, 0);
  l = min(l, floor(log2(float(max(all.x, all.y)))));
  vec2 z = vec2(max(all >> int(l), ivec2(1))), x = u * z - .5, i = floor(x), f = x - i;
  vec2 a = (1. - f) * (1. - f) * (1. - f) / 6., b = (4. - 6. * f * f + 3. * f * f * f) / 6.;
  vec2 d = f * f * f / 6., c = 1. - a - b - d;
  vec2 g = a + b, h = c + d, p = (i - .5 + b / g) / z, q = (i + 1.5 + d / h) / z;
  return textureLod(t, p, l).rgb * g.x * g.y + textureLod(t, vec2(q.x, p.y), l).rgb * h.x * g.y
    + textureLod(t, vec2(p.x, q.y), l).rgb * g.x * h.y + textureLod(t, q, l).rgb * h.x * h.y;
}
void main() {
  vec3 c = textureLod(t, u, 0.).rgb;
  c += soft(2.) * .34 + soft(3.) * .3 + soft(4.) * .26 + soft(5.) * .24 + soft(6.) * .2 + soft(7.) * .12;
  c = 1. - exp(-c * 1.5);
  float n = fract(sin(dot(gl_FragCoord.xy + grain, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  o = vec4(vec3(.026, .02, .024) + c * .985 + n * .014, 1);
}`;

function makeWay(path = "M46 250 C46 100 90 50 170 60 S300 150 430 250"): Way {
  const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
  line.setAttribute("d", path);
  const all = line.getTotalLength();
  const many = 480;
  const points = Array.from({ length: many + 1 }, (_, i) =>
    line.getPointAtLength((i / many) * all),
  );
  return {
    all,
    at: (s) => {
      const k = clamp(s / all) * many;
      const i = Math.min(many - 1, Math.floor(k));
      const [a, b] = [points[i], points[i + 1]];
      const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return {
        x: mix(a.x, b.x, k - i),
        y: mix(a.y, b.y, k - i),
        tx: (b.x - a.x) / long,
        ty: (b.y - a.y) / long,
      };
    },
  };
}

/** Every stream at rest, and where the words for it go. */
function layout(view: SkidView, way: Way): Chart {
  const { values, shape } = view;
  const n = values.length;
  const low = view.min ?? 0;
  const high = view.max ?? Math.max(...values);
  const part = (v: number) => clamp((v - low) / (high - low || 1));
  const arcs: [number, number][] = [];
  if (shape === "road") {
    const gap = 6; // standing still takes the room of a dot
    const unit = Math.max(0, way.all - gap * n) / (values.reduce((s, v) => s + v, 0) || 1);
    let s = 0;
    const fires = values.map((v) => {
      const a = s + gap / 2;
      const b = a + Math.max(0.2, v * unit);
      s = b + gap / 2;
      arcs.push([a, b]);
      const [p, q] = [way.at(a), way.at(b)];
      return { px: p.x, py: p.y, qx: q.x, qy: q.y, w: 2, heat: part(v) };
    });
    // the words go to the side of the road that has more room
    const words = arcs.map(([a, b]) => {
      const p = way.at((a + b) / 2);
      const far = 26 + Math.abs(p.ty) * 34;
      const [one, two] = [1, -1].map((k) => {
        const x = clamp(p.x - p.ty * far * k, 46, W - 46);
        const y = clamp(p.y + p.tx * far * k, 12, H - 10);
        const room = Math.min(...fires.map((o) => Math.hypot((o.px - x) / 1.8, o.py - y)));
        return { x, y, room };
      });
      return one.room >= two.room ? one : two;
    });
    return { fires, words, arcs };
  }
  if (shape === "wheel") {
    // only how long and how hot: where they stand depends on how far the wheel has rolled
    const fires = values.map((v) => {
      const heat = part(v);
      return { px: HUB, py: 0, qx: HUB, qy: 10 + heat * 30, w: 4.6, heat };
    });
    return { fires, words: [], arcs };
  }
  const step = (W - 64) / n;
  const fires = values.map((v, i) => {
    const x = 32 + step * (i + 0.5);
    const k = part(v);
    return shape === "tank"
      ? {
          px: x,
          py: FLOOR,
          qx: x,
          qy: FLOOR - 6 - k * (FLOOR - TOP - 50),
          w: 2.1,
          heat: 0.25 + 0.75 * k,
        }
      : { px: x, py: CY + 10, qx: x, qy: CY + 5 - k * 104, w: 1.8, heat: k };
  });
  return { fires, words: fires.map((f) => ({ x: f.qx, y: f.qy - 32 })), arcs };
}

const STYLE = `
[data-skid] { display: flex; flex-direction: column; container-type: inline-size; user-select: none; -webkit-user-select: none }
[data-skid] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none }
[data-skid] > [role="tabpanel"] { position: relative; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column }
[data-skid] [data-head] { flex: none; display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; padding: clamp(14px, 4.5cqw, 24px) clamp(18px, 5cqw, 28px) 0 }
[data-skid] [data-head] p { margin: 0 }
[data-skid] [data-value] { flex: none; white-space: nowrap; font-size: clamp(40px, 11cqw, 56px); font-weight: 800; line-height: 1; letter-spacing: -0.045em }
[data-skid] [data-value] span { margin-left: 6px; font-size: 18px; font-weight: 600; letter-spacing: 0; color: #D9CDBF }
[data-skid] [data-note] { max-width: 210px; padding-bottom: 4px; text-align: right; font-size: clamp(14px, 3.6cqw, 17px); font-weight: 600; line-height: 1.2 }
[data-skid] [role="slider"] { position: relative; flex: 1 1 auto; min-height: 0; width: 100%; margin-top: 8px; aspect-ratio: ${W} / ${H}; border-radius: 24px; cursor: pointer; touch-action: pan-y; outline: 0 solid #FFF6EA; outline-offset: -4px; -webkit-tap-highlight-color: transparent }
[data-skid] [role="slider"][data-wheel] { cursor: grab }
[data-skid] [role="slider"][data-wheel]:active { cursor: grabbing }
[data-skid] :is([role="slider"], [role="tab"]):focus-visible { outline-width: 3px }
[data-skid] [data-word] { position: absolute; top: 0; left: 0; white-space: nowrap; font-size: clamp(15px, 4cqw, 18px); font-weight: 700; line-height: 1.5; color: #FFF; opacity: 0; pointer-events: none; text-shadow: 0 0 10px #070506, 0 0 4px #070506 }
[data-skid] > [role="tablist"] { position: relative; flex: none; display: flex; gap: 4px; padding: 12px clamp(10px, 4cqw, 20px) clamp(12px, 4cqw, 20px) }
[data-skid] [role="tab"] { flex: 1; min-width: 0; height: 48px; margin: 0; padding: 0; border: 0; border-radius: 14px; background: none; color: #D9CDBF; font: inherit; font-size: clamp(14px, 3.8cqw, 17px); font-weight: 700; cursor: pointer; outline: 0 solid #FFF6EA; outline-offset: 2px; transition: background 0.3s, color 0.3s; -webkit-tap-highlight-color: transparent }
[data-skid] [role="tab"]:hover { color: #FFF }
[data-skid] [role="tab"][aria-selected="true"] { background: #FFF6EA; color: #070506 }`;

/** Every one on a page needs its own names, for screen readers. */
let boxes = 0;

/**
 * An hour of driving, as the sparks it threw. One line for each minute, in every tab. In "wheel", the marked minute is
 * the one that touches the road: drag, and the tyre rolls to another one. How hard the sparks fly is what the driver did
 * in that minute.
 *
 * After you change the options, send `root` a "refresh" event. Returns a function that takes everything away again.
 */
export function mountSkidSparks(root: HTMLElement, options: SkidSparksOptions): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const name = `skid-sparks-${++boxes}`;

  const add = (tag: string, parent: HTMLElement, mark?: string) => {
    const node = document.createElement(tag);
    if (mark) node.dataset[mark] = "";
    parent.append(node);
    return node;
  };
  const style = add("style", root);
  style.textContent = STYLE;
  const photo = add("canvas", root) as HTMLCanvasElement;
  photo.ariaHidden = "true";
  const panel = add("div", root);
  panel.role = "tabpanel";
  panel.id = `${name}-panel`;
  const head = add("div", panel, "head");
  const amount = add("p", head, "value");
  const note = add("p", head, "note");
  const field = add("div", panel);
  field.role = "slider";
  field.tabIndex = 0;
  field.ariaValueMin = "0";
  const word = add("span", field, "word");
  word.ariaHidden = "true";
  const list = add("div", root);
  list.role = "tablist";
  root.dataset.skid = "";

  let tabs: HTMLButtonElement[] = [];
  let tab = 0;
  let pick = Math.round(options.start ?? 0);
  let view = options.views[0];
  let shape = view.shape;
  let events: (SkidEvent | undefined)[] = [];
  let way = makeWay();
  /** The chart at rest, where every line is now, and where it came from. */
  let base: Fire[] = [];
  let to: Fire[] = [];
  let now: Fire[] = [];
  let from: Fire[] = [];
  let words: Spot[] = [];
  let arcs: [number, number][] = [];
  let sparks: Spark[] = [];
  let clock = 0;
  let beat = 0;
  /** How bright the mark is just after it moved. */
  let burst = 0;
  let roll = pick;
  let spin = 0;
  let force = 0;
  let shake = 0;
  let km = 0;
  let shown = 0;
  const spot = { x: CX, y: CY };
  let drag: { x: number; at: number; far: boolean } | null = null;
  let touched = false;

  const gl = photo.getContext("webgl2", { alpha: false, antialias: false });
  /** Without WebGL 2, the lines are drawn with a plain pen, and nothing moves. */
  const pen = gl ? null : photo.getContext("2d");
  let frame = 0;
  let last = 0;
  let hidden = true;
  let still = 0;
  /** While it is paused, it only draws after something has changed. */
  let dirty = true;

  // the lines of one picture: two ends, a color, a width, and how bright each end is
  const data = new Float32Array(LIMIT * 10);
  let count = 0;
  const line = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    color: number[],
    light: number,
    w: number,
    a = 1,
    b = 1,
  ) => {
    if (count >= LIMIT) return;
    const [red, green, blue] = color;
    data.set([ax, ay, bx, by, red * light, green * light, blue * light, w, a, b], count++ * 10);
  };

  type Program = { p: WebGLProgram; u: (name: string) => WebGLUniformLocation | null };
  let programs: { lines: Program; fade: Program; print: Program } | null = null;
  let deep = false;
  let vao: WebGLVertexArrayObject | null = null;
  let none: WebGLVertexArrayObject | null = null;
  /** Two sheets of film: the old light fades on one while the new light falls on the other. */
  let film: { t: WebGLTexture; f: WebGLFramebuffer }[] = [];
  let sheet = 0;
  let sharp = Math.min(devicePixelRatio || 1, 2);
  let slow = 0;
  const build = () => {
    if (!gl) return;
    const names = ["EXT_color_buffer_float", "EXT_color_buffer_half_float"];
    deep = names.map((one) => gl.getExtension(one)).some(Boolean);
    const make = (v: string, f: string): Program => {
      const p = gl.createProgram()!;
      for (const [type, code] of [
        [gl.VERTEX_SHADER, v],
        [gl.FRAGMENT_SHADER, f],
      ] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        gl.attachShader(p, shader);
      }
      gl.linkProgram(p);
      return { p, u: (one) => gl.getUniformLocation(p, one) };
    };
    programs = { lines: make(LINE_V, LINE_F), fade: make(FULL, FADE), print: make(FULL, PHOTO) };
    vao = gl.createVertexArray();
    none = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    [
      [4, 0],
      [4, 16],
      [2, 32],
    ].forEach(([size, at], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 40, at);
      gl.vertexAttribDivisor(i, 1);
    });
    film = [];
  };
  const load = () => {
    if (!gl) return;
    film.forEach((one) => (gl.deleteTexture(one.t), gl.deleteFramebuffer(one.f)));
    const { width, height } = photo;
    const levels = Math.floor(Math.log2(Math.max(width, height))) + 1;
    film = [0, 1].map(() => {
      const [t, f] = [gl.createTexture()!, gl.createFramebuffer()!];
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, levels, deep ? gl.RGBA16F : gl.RGBA8, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { t, f };
    });
  };

  /** Where the field of 480 by 330 is in its box. */
  const place = () => {
    const w = field.clientWidth;
    const h = field.clientHeight;
    const scale = Math.min(w / W, h / H) || 0.1;
    return { w, h, scale, x: (w - W * scale) / 2, y: (h - H * scale) / 2 };
  };
  const onWay = (s: number, off: number) => {
    const p = way.at(s);
    return { x: p.x - p.ty * off, y: p.y + p.tx * off };
  };
  /** The chart at a place between two minutes, so that a light can run along it. */
  const between = (k: number) => {
    const i = Math.min(to.length - 2, Math.floor(k));
    return blend(to[i], to[i + 1], k - i);
  };
  const pose = (i: number): { f: Fire; moving: boolean; since: number } => {
    const t = clock - i * WAIT;
    if (t < FLY) {
      // they swing over to the first minute of the new chart
      const p = ease(clamp(t / FLY));
      const [a, b] = [from[i % from.length], tiny(to[0], 0.12)];
      const f = blend(a, b, p);
      const bow = Math.sin(p * Math.PI) * 46;
      const long = Math.hypot(b.px - a.px, b.py - a.py) || 1;
      const ox = (-(b.py - a.py) / long) * bow;
      const oy = ((b.px - a.px) / long) * bow;
      const moved = { ...f, px: f.px + ox, py: f.py + oy, qx: f.qx + ox, qy: f.qy + oy };
      return { f: moved, moving: true, since: 0 };
    }
    // then the light draws the chart in one stroke, and each minute stays where it belongs
    const run = (DRAW * i) / (to.length - 1);
    const p = clamp((t - FLY) / Math.max(0.001, run));
    if (p < 1) return { f: tiny(between(p * i), 0.12), moving: true, since: 0 };
    const since = t - FLY - run;
    const k = 1 - 0.88 * Math.exp(-6 * since) * Math.cos(13 * since);
    return { f: since > 1.4 ? to[i] : tiny(to[i], k), moving: false, since };
  };

  const spark = (x: number, y: number, dir: number, v: number, more: Partial<Spark> = {}) => {
    // most are small and short, a few are heavy and stay hot
    const big = Math.random() < 0.06;
    sparks.push({
      x,
      y,
      vx: Math.cos(dir) * v,
      vy: Math.sin(dir) * v,
      age: 0,
      life: big ? any(0.7, 1.5) : any(0.18, 0.75),
      w: big ? any(1, 1.5) : any(0.45, 0.85),
      fall: 520,
      drag: big ? 0.8 : 2,
      floor: 999,
      burst: Math.random() < 0.1,
      ...more,
    });
  };

  /** What all the drawing below needs to know about this moment. */
  type Moment = {
    dt: number;
    /** Light for something that stands still. */
    lit: number;
    quiet: boolean;
    settled: boolean;
    pace: number;
    top: number;
    /** The box, in the units of the field. */
    left: number;
    right: number;
  };
  /** How many now, for so many in a second. */
  const many = (n: number, dt: number) => Math.floor(n * dt + Math.random());
  const angle = (i: number) => Math.PI / 2 - ((i - roll) * TAU) / to.length;

  const drawStreams = (all: ReturnType<typeof pose>[], { lit, quiet, top }: Moment) => {
    all.forEach(({ f, moving, since }, i) => {
      const on = i === pick;
      const color = on ? WHITE : glow(f.heat);
      const flash = moving ? 1 : 1 + 1.6 * Math.exp(-since * 5);
      const light =
        (moving ? 0.22 : lit) *
        (on ? 1.3 + burst : 0.5 + 0.6 * f.heat) *
        (quiet ? 1 : any(0.9, 1.1)) *
        flash;
      if (moving) return line(f.px, f.py, f.qx, f.qy, color, light, Math.min(2.4, f.w) * 1.1);
      if (shape === "wheel") {
        // rubber is dark. A soft tyre gets hot, and the sparks light the part that is near the road
        const near = clamp(1 - (GROUND - f.qy) / 95) ** 2 * force;
        const hot = clamp(1.15 - f.heat * 1.35);
        const body = [0.17 + near * 0.6, 0.16 + near * 0.3, 0.16 + near * 0.08];
        line(f.px, f.py, f.qx, f.qy, on ? WHITE : body, lit * (on ? 1.2 : 1) * flash, 2.9);
        if (hot > 0 && !on) {
          const much = lit * hot * 1.15 * flash;
          line(f.px, f.py, f.qx, f.qy, steel(0.2 + hot * 0.42), much, 2.7, 0.35, 1);
        }
        return;
      }
      if (shape === "road") {
        const [a, b] = arcs[i];
        const strip = (off: number, w: number, tone: number[], much: number, more = 3) => {
          const [p, q] = [onWay(a - more, off), onWay(b + more, off)];
          line(p.x, p.y, q.x, q.y, tone, lit * much, w);
        };
        strip(0, 13, [0.06, 0.055, 0.055], 0.42);
        strip(-14, 0.8, [0.5, 0.47, 0.42], 0.5);
        strip(14, 0.8, [0.5, 0.47, 0.42], 0.5);
        strip(0, on ? 2.4 : 1.5, on ? WHITE : [1, 0.72, 0.34], on ? 1.6 : 0.62, 0);
        // tyres leave marks where they slide, and the marks are still hot
        const event = events[i];
        if (event && event.force > 0.4)
          for (const off of [-6, 6])
            strip(off, 1.5, steel(0.25 + event.force * 0.2), event.force * 0.8);
        return;
      }
      const w = f.w * (on ? 1.6 : 1);
      if (shape === "engine") {
        const fast = clamp(view.values[i] / top);
        const wave = Math.sin(beat * (3 + fast * 15) - i * 0.5);
        const k = quiet ? 1 : 1 + 0.2 * wave * clamp(since - 0.4);
        const dy = (f.qy - f.py) * k;
        line(f.px, f.py, f.px, f.py + dy, color, light * 1.2, w, 1.6, 0.2);
        line(f.px, f.py, f.px, f.py - dy, color, light * 1.2, w, 1.6, 0.2);
        return;
      }
      const wave = 3.2 * Math.sin(beat * 2.3 + i * 0.33) + 1.8 * Math.sin(beat * 3.7 - i * 0.21);
      const y = f.qy + (quiet ? 0 : wave);
      line(f.px, f.py, f.qx, y, color, light, w, 0.16, 0.85);
      line(f.qx - 2.6, y, f.qx + 2.6, y, on ? WHITE : glow(1), light * 1.5, 1.7);
    });
  };

  const drawWheel = (axle: number, moment: Moment) => {
    const { dt, lit, quiet, settled, pace, left, right } = moment;
    const come = clamp((clock - FLY) / 0.7) * lit;
    const ring = (r: number, color: number[], much: number, w: number) => {
      for (let q = 0; q < 48; q++) {
        const [a, b] = [(q / 48) * TAU, ((q + 1) / 48) * TAU];
        const [ax, ay] = [HUB + Math.cos(a) * r, axle + Math.sin(a) * r];
        line(ax, ay, HUB + Math.cos(b) * r, axle + Math.sin(b) * r, color, much, w);
      }
    };
    // the rim, and the brake disc, which glows when the driver brakes
    const kind = events[pick]?.kind;
    const hot = force * (kind === "brake" ? 1 : kind === "hit" ? 0.5 : 0.25);
    ring(RIM - 5, [0.34, 0.33, 0.34], come * 0.8, 1.3);
    for (const r of [46, 52, 58, 64])
      if (hot > 0.04) ring(r, steel(0.12 + hot * 0.5), come * (0.25 + hot * 0.75), 2.7);
      else ring(r, [0.09, 0.09, 0.1], come, 2.7);
    for (let q = 0; q < 10; q++) {
      const a = angle((q * to.length) / 10) + 0.05;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const [ax, ay] = [HUB + cos * 41, axle + sin * 41];
      const [bx, by] = [HUB + cos * (RIM - 7), axle + sin * (RIM - 7)];
      line(ax, ay, bx, by, [0.3, 0.29, 0.3], come * 0.8, 1.7);
    }
    // the road runs under it
    km += (pace * 760 + spin * 12) * dt;
    line(left - 60, GROUND + 2, right + 60, GROUND + 2, [0.3, 0.27, 0.25], come * 0.35, 0.9);
    const long = right - left + 160;
    for (let q = 0; q < (long / 640) * 26; q++) {
      const far = (q * 0.618) % 1;
      const speed = 0.75 + (Math.abs(Math.sin(q * 12.9898) * 43.7585) % 0.7);
      const x = right + 60 - ((q * 97 + km * speed) % long);
      const y = GROUND + 6 + far * 30;
      const warm = force * clamp(1 - Math.abs(x - HUB + 50) / 190);
      const tone = [0.22 + warm * 0.9, 0.2 + warm * 0.4, 0.19 + warm * 0.1];
      line(x, y, x + 5 + pace * (22 + far * 40), y, tone, come * 0.55, 0.9);
    }
    if (quiet || !settled) return;

    const slide = Math.min(1, Math.abs(spin) / 45);
    const gust =
      0.7 + 0.45 * Math.sin(beat * 23) * Math.sin(beat * 9.1) + (Math.random() < 0.08 ? 0.8 : 0);
    const amount = (force ** 1.3 * 2300 * gust + slide * 700) * (1 + burst);
    for (let q = many(amount, dt); q > 0; q--) {
      // back from where the rubber meets the road: low and fast in the middle, high and slow at the edge
      const lift =
        Math.random() ** (kind === "speed" ? 3.4 : kind === "drift" ? 1.3 : 2.1) *
        (kind === "hit" ? 1.75 : kind === "drift" ? 1.35 : 0.95);
      const v =
        (170 + 900 * Math.random() ** 1.7) *
        (0.55 + 0.45 * force) *
        (1 - lift * 0.33) *
        (kind === "speed" ? 1.35 : 1);
      const front = Math.random() < (kind === "hit" ? 0.2 : 0.05);
      const [x, y] = [HUB + any(-13, 9), GROUND - any(0, 3)];
      const floor = GROUND + any(-1, 26) * Math.random();
      spark(x, y, front ? -lift * 0.8 : Math.PI + lift, front ? v * 0.55 : v, { floor });
    }
    // steel on steel: the pads throw sparks along the turn of the disc
    if (hot > 0.35)
      for (let q = many(hot * 420, dt); q > 0; q--) {
        const a = any(-0.5, 0.35) + Math.PI;
        const dir = a + Math.PI * 1.5 + any(-0.35, 0.35);
        spark(HUB + Math.cos(a) * 66, axle + Math.sin(a) * 66, dir, any(60, 330), {
          floor: GROUND + any(0, 14),
          life: any(0.2, 0.6),
        });
      }
    if (force <= 0.03) return;
    // white heat at the contact, and the light it throws on the smoke
    const f = force * any(0.75, 1.25);
    line(HUB - 15, GROUND - 1, HUB + 8, GROUND - 1, WHITE, lit * 3.4 * f, 3 + 2.4 * f, 0.7, 1);
    line(HUB - 95, GROUND, HUB, GROUND, steel(0.55), lit * 0.85 * f, 5, 0, 1);
    for (let q = 0; q < 9; q++) {
      const t = (beat * 0.55 + q / 9) % 1;
      const x = HUB - 14 - t * 250;
      const y = GROUND - 10 - t * (46 + 22 * Math.sin(q * 5)) + 8 * Math.sin(beat * 2 + q * 3);
      const much = lit * force * 0.62 * Math.sin(Math.PI * t) ** 1.2;
      line(x, y, x - 22, y - 3, [0.2, 0.125, 0.085], much, 11 + t * 30);
    }
  };

  /** The car drives the hour again and again, two lights with sparks behind them where it slides. */
  const driveRoad = ({ dt, lit }: Moment) => {
    const n = to.length;
    const minute = (beat * 5.2) % (n + 7);
    if (minute < n) {
      const [a, b] = arcs[Math.floor(minute)];
      for (const off of [-5.5, 5.5]) {
        const p = onWay(mix(a - 3, b + 3, minute % 1), off);
        line(p.x, p.y, p.x, p.y, [1.3, 0.16, 0.05], 0.9, 2.4);
      }
    }
    events.forEach((event, i) => {
      if (!event || event.force < 0.03 || !arcs[i]) return;
      const { kind } = event;
      const close = clamp(1 - Math.abs(minute - i - 0.5) / 1.6);
      const mark = i === pick;
      const [a, b] = arcs[i];
      const amount = event.force * (45 + close * 900 + (mark ? 620 + burst * 900 : 0));
      for (let q = many(amount, dt); q > 0; q--) {
        const s = any(a - 2, b + 2);
        const p = way.at(s);
        const off = (Math.random() < 0.5 ? -6 : 6) + any(-1, 1);
        const [t0, t1] = [way.at(s - 14), way.at(s + 14)];
        const out = t0.tx * t1.ty - t0.ty * t1.tx > 0 ? -1 : 1; // the outside of the curve
        const behind = Math.atan2(-p.ty, -p.tx);
        const wide = any(-1, 1) * Math.random();
        const dir =
          kind === "hit"
            ? any(0, TAU)
            : kind === "drift"
              ? behind - out * (0.85 + wide * 0.7)
              : behind + wide * (kind === "speed" ? 0.24 : 0.75);
        const v =
          (50 + 430 * Math.random() ** 1.8) *
          (0.5 + 0.5 * event.force) *
          (kind === "speed" ? 1.25 : 1);
        const more = { fall: 45, drag: 3.4, life: any(0.18, 0.7) };
        spark(p.x - p.ty * off, p.y + p.tx * off, dir, v, more);
      }
      if (!mark) return;
      const p = onWay((a + b) / 2, 0);
      line(p.x, p.y, p.x, p.y, WHITE, lit * 2.2 * event.force * any(0.7, 1.3), 5.5);
    });
  };
  const runEngine = ({ dt, top }: Moment) => {
    for (let q = many(620, dt); q > 0; q--) {
      const i = Math.random() < 0.12 ? pick : Math.floor(any(0, to.length));
      const fast = clamp(view.values[i] / top);
      const f = now[i];
      const wave = 0.5 + 0.5 * Math.sin(beat * (3 + fast * 15) - i * 0.5);
      if (Math.random() > fast * wave) continue;
      const up = Math.random() < 0.5 ? 1 : -1;
      const y = f.py + (f.qy - f.py) * up * any(0.7, 1);
      const dir = (-Math.PI / 2) * up + any(-0.5, 0.5);
      spark(f.px, y, dir, any(50, 330) * fast, { fall: 380, floor: FLOOR + 6 });
    }
  };
  /** Sparks pour in where the tank is filled, and hop on the top of what is in it. */
  const fillTank = ({ dt, top }: Moment) => {
    for (let i = 1; i < to.length; i++) {
      if (view.values[i] - view.values[i - 1] < top * 0.03) continue;
      const more = { life: 1.4, drag: 0, fall: 260, floor: now[i].qy, burst: false, w: 0.9 };
      for (let q = many(75, dt); q > 0; q--)
        spark(now[i].px + any(-4, 4), TOP - any(0, 60), Math.PI / 2, any(190, 330), more);
    }
    for (let q = many(90, dt); q > 0; q--) {
      const f = now[Math.floor(any(0, to.length))];
      const more = { fall: 230, floor: f.qy + 3, w: 0.7, burst: false };
      spark(f.qx, f.qy, -Math.PI / 2 + any(-0.5, 0.5), any(20, 120), more);
    }
  };

  const flySparks = (dt: number) => {
    if (sparks.length > 5200) sparks.splice(0, sparks.length - 5200);
    const born: Spark[] = [];
    sparks = sparks.filter((s) => {
      s.age += dt;
      const left = 1 - s.age / s.life;
      if (left <= 0) {
        // steel sparks burst at the end, into a little star
        for (let q = s.burst ? 5 : 0; q > 0; q--) {
          const [dir, v] = [any(0, TAU), any(40, 130)];
          const vx = s.vx * 0.35 + Math.cos(dir) * v;
          const vy = s.vy * 0.35 + Math.sin(dir) * v;
          born.push({ ...s, vx, vy, age: 0, life: any(0.08, 0.2), w: 0.55, burst: false });
        }
        return false;
      }
      const slower = Math.exp(-s.drag * dt);
      s.vx *= slower;
      s.vy = s.vy * slower + s.fall * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y > s.floor && s.vy > 0) {
        s.y = s.floor;
        s.vy *= -any(0.2, 0.55);
        s.vx *= any(0.55, 0.9);
        if (shape === "tank") s.life = Math.min(s.life, s.age + 0.16);
      }
      // a photo shows the way a spark made while the shutter was open
      const [tx, ty] = [s.x - s.vx * 0.021, s.y - s.vy * 0.021];
      const hot = clamp(left * 1.25) ** 0.8;
      const light = (0.25 + 1.15 * hot) * any(0.55, 1.15) * Math.min(1, dt * 60);
      line(tx, ty, s.x, s.y, steel(hot), light, s.w, 0.12, 1);
      // the road is a little wet
      if (shape === "wheel" && s.y > GROUND - 60 && s.floor < 900) {
        const y = 2 * GROUND + 6;
        const much = light * 0.13 * (1 - (GROUND - s.y) / 60);
        line(tx, y - ty, s.x, y - s.y, steel(hot * 0.7), much, s.w * 1.7, 0.2, 1);
      }
      return true;
    });
    sparks.push(...born);
  };

  /** Lights the film with all lines, and prints it. */
  const expose = (keep: number, quiet: boolean, x: number, y: number, scale: number) => {
    const { width: w, height: h } = photo;
    if (pen) {
      pen.globalCompositeOperation = "source-over";
      pen.fillStyle = "#070506";
      pen.fillRect(0, 0, w, h);
      pen.globalCompositeOperation = "lighter";
      pen.lineCap = "round";
      pen.setTransform(scale, 0, 0, scale, x, y);
      for (let i = 0; i < count; i++) {
        const [ax, ay, bx, by, red, green, blue, wide] = data.subarray(i * 10, i * 10 + 10);
        const [r, g, b] = [red, green, blue].map((one) => Math.round(one * 300));
        pen.strokeStyle = `rgb(${r} ${g} ${b})`;
        pen.lineWidth = wide * 1.3;
        pen.beginPath();
        pen.moveTo(ax, ay);
        pen.lineTo(bx, by + 0.01);
        pen.stroke();
      }
      pen.resetTransform();
      return;
    }
    if (!gl || !programs) return;
    const { lines, fade, print } = programs;
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, w, h);
    gl.bindVertexArray(none);
    const [old, next] = [film[sheet], film[1 - sheet]];
    sheet = 1 - sheet;
    gl.bindFramebuffer(gl.FRAMEBUFFER, next.f);
    gl.useProgram(fade.p);
    gl.bindTexture(gl.TEXTURE_2D, old.t);
    gl.uniform1f(fade.u("keep"), keep);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(lines.p);
    gl.uniform2f(lines.u("size"), w, h);
    gl.uniform3f(lines.u("place"), x, y, scale);
    gl.bindVertexArray(vao);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, count * 10));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(none);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, next.t);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(print.p);
    gl.uniform1f(print.u("grain"), quiet ? 0 : (beat * 60) % 97);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const tick = (time: number) => {
    frame = 0;
    const raw = last ? (time - last) / 1000 : 1 / 60;
    const dt = clamp(raw, 0.001, 0.05);
    last = time;
    const quiet = calm.matches || !!options.paused || !gl;
    clock += quiet ? 99 : dt;
    beat += dt;
    burst = quiet ? 0 : Math.max(0, burst - dt * 2.2);
    // on a slow machine, the photo gets less sharp instead of slower
    if (raw > 0.03 && raw < 0.2) slow++;
    else slow = Math.max(0, slow - 0.5);
    if (slow > 50 && sharp > 0.6 && !quiet) [sharp, slow] = [sharp > 1 ? 1 : sharp * 0.75, 0];
    const w = Math.max(1, Math.round(root.clientWidth * sharp));
    const h = Math.max(1, Math.round(root.clientHeight * sharp));
    if (photo.width !== w || photo.height !== h || (gl && !film.length)) {
      [photo.width, photo.height] = [w, h];
      load();
    }

    count = 0;
    const box = place();
    const open = clock < END; // while the light moves, the shutter stays open longer
    const keep = Math.exp(-dt / (quiet ? 0.02 : open ? 0.24 : 0.045));
    const moment: Moment = {
      dt,
      lit: pen ? 0.6 : 1 - keep,
      quiet,
      settled: clock > END - 0.25,
      pace: (options.speed?.[pick] ?? 60) / 70,
      top: view.max ?? Math.max(...view.values),
      left: -box.x / box.scale,
      right: W + box.x / box.scale,
    };

    // the wheel rolls until the marked minute is on the road
    if (quiet) [roll, spin] = [pick, 0];
    else {
      spin += ((pick - roll) * 90 - spin * 15) * dt;
      roll += spin * dt;
    }
    let axle = 0;
    if (shape === "wheel") {
      const at = clamp(roll, 0, base.length - 1);
      // a soft tyre is lower, so the car sinks
      axle = GROUND - RIM - 5 - mix(base[Math.floor(at)].qy, base[Math.ceil(at)].qy, at % 1);
      to = base.map((f, i) => {
        const [cos, sin] = [Math.cos(angle(i)), Math.sin(angle(i))];
        const far = RIM + f.qy;
        const [px, py] = [HUB + cos * RIM, axle + sin * RIM];
        return { ...f, px, py, qx: HUB + cos * far, qy: axle + sin * far };
      });
    }
    const all = to.map((_, i) => pose(i));
    now = all.map((one) => one.f);
    const goal = moment.settled ? (events[pick]?.force ?? 0) : 0;
    force += (goal - force) * (quiet ? 1 : 1 - Math.exp(-dt * 9));
    shake = quiet ? 0 : shake * Math.exp(-dt * 11);

    drawStreams(all, moment);
    if (shape === "wheel") drawWheel(axle, moment);
    if (quiet) sparks = [];
    else if (moment.settled) {
      if (shape === "road") driveRoad(moment);
      if (shape === "engine") runEngine(moment);
      if (shape === "tank") fillTank(moment);
    }
    if (open)
      for (let q = many(1100, dt); q > 0; q--) {
        const { f, moving } = all[Math.floor(any(0, to.length))];
        const more = { life: any(0.15, 0.55), floor: FLOOR + 6 };
        if (moving) spark(f.qx, f.qy, any(0, TAU), any(20, 190), more);
      }
    flySparks(dt);
    expose(
      keep,
      quiet,
      (panel.offsetLeft + field.offsetLeft + box.x + any(-7, 7) * shake) * sharp,
      (panel.offsetTop + field.offsetTop + box.y + any(-7, 7) * shake) * sharp,
      box.scale * sharp,
    );

    // the words wait until their minute is there
    const aim = shape === "wheel" ? { x: HUB, y: axle } : words[pick];
    const there = clock > END - 0.15;
    const k = shown < 0.02 || quiet ? 1 : 1 - Math.exp(-dt * 18);
    if (there) Object.assign(spot, { x: mix(spot.x, aim.x, k), y: mix(spot.y, aim.y, k) });
    shown = quiet ? 1 : clamp(shown + (there ? dt * 5 : -dt * 9));
    const side = word.offsetWidth / 2 + 12;
    const x = clamp(box.x + spot.x * box.scale, side, box.w - side);
    const y = Math.max(box.y + spot.y * box.scale, 14);
    word.style.opacity = shown.toFixed(3);
    word.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    // a still picture needs a few frames until all of its light is on the film
    still = quiet ? still + 1 : 0;
    if (still >= 14) dirty = false;
    if (!hidden && still < 14) frame = requestAnimationFrame(tick);
    else last = 0;
  };
  const wake = () => {
    if (options.paused && !dirty) return;
    still = 0;
    if (!frame && !hidden) frame = requestAnimationFrame(tick);
  };
  const change = () => {
    dirty = true;
    wake();
  };

  /** The words around the picture, and what a screen reader hears. */
  const say = () => {
    const value = Math.round(view.values[pick]);
    const text = view.note?.(pick) ?? "";
    const unit = document.createElement("span");
    unit.textContent = view.unit;
    amount.replaceChildren(String(value), unit);
    note.textContent = text;
    word.textContent = options.time(pick);
    field.ariaLabel = `${view.name}, minute`;
    field.ariaValueMax = String(view.values.length - 1);
    field.ariaValueNow = String(pick);
    field.ariaValueText = `${options.time(pick)}: ${value} ${view.unit}. ${text}`.trim();
    field.toggleAttribute("data-wheel", shape === "wheel");
    tabs.forEach((one, i) => {
      one.ariaSelected = String(i === tab);
      one.tabIndex = i === tab ? 0 : -1;
    });
    panel.setAttribute("aria-labelledby", tabs[tab].id);
  };
  const mark = (i: number) => {
    const goal = clamp(i, 0, view.values.length - 1);
    if (goal === pick || options.paused) return;
    pick = goal;
    burst = 1;
    shake = Math.max(0, (events[pick]?.force ?? 0) - 0.5) * 2;
    say();
    change();
  };
  /** Opens a view, and the light swings over to it. */
  const show = (i: number) => {
    tab = clamp(i, 0, options.views.length - 1);
    view = options.views[tab];
    ({ shape } = view);
    pick = clamp(pick, 0, view.values.length - 1);
    way = makeWay(view.path);
    const chart = layout(view, way);
    from = now.length
      ? now
      : chart.fires.map(() => ({ px: CX, py: CY, qx: CX, qy: CY, w: 1.6, heat: 1 }));
    base = to = chart.fires;
    ({ words, arcs } = chart);
    clock = 0;
    drag = null;
    say();
    change();
  };
  let known = "";
  const read = () => {
    const { views } = options;
    events = views[0].values.map((_, i) => options.events?.(i));
    const key = JSON.stringify(views);
    if (key === known) {
      view = options.views[tab];
      say();
      return change();
    }
    known = key;
    tabs = views.map((one, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.role = "tab";
      button.id = `${name}-tab-${i}`;
      button.textContent = one.name;
      button.setAttribute("aria-controls", panel.id);
      return button;
    });
    list.replaceChildren(...tabs);
    show(tab);
  };

  const here = (e: PointerEvent) => {
    const o = field.getBoundingClientRect();
    const zoom = o.width / field.offsetWidth || 1;
    const box = place();
    return {
      zoom,
      x: ((e.clientX - o.left) / zoom - box.x) / box.scale,
      y: ((e.clientY - o.top) / zoom - box.y) / box.scale,
      inside: e.clientY >= o.top && e.clientY <= o.bottom,
    };
  };
  /** Marks the minute that is the closest. */
  const choose = (e: PointerEvent) => {
    if (clock < 1.8) return;
    const { x, y } = here(e);
    const round = shape === "road" || shape === "wheel";
    let best = pick;
    let near = shape === "road" ? 45 : Infinity;
    to.forEach((f, i) => {
      const mx = (f.px + f.qx) / 2;
      const d = round ? Math.hypot(x - mx, y - (f.py + f.qy) / 2) : Math.abs(x - mx);
      if (d < near) [best, near] = [i, d];
    });
    mark(best);
  };
  const down = (e: PointerEvent) => {
    if (
      e.button ||
      options.paused ||
      (e.isTrusted ? !field.contains(e.target as Node) : !here(e).inside)
    )
      return;
    if (e.isTrusted) field.setPointerCapture(e.pointerId);
    if (shape === "wheel") drag = { x: e.clientX, at: pick, far: false };
    // a finger may only want to scroll the page, so it has to move or let go first
    else if (e.pointerType === "touch") touched = true;
    else choose(e);
  };
  const move = (e: PointerEvent) => {
    if (drag) {
      // the wheel rolls with the hand
      const far = (e.clientX - drag.x) / here(e).zoom;
      if (Math.abs(far) > 5) drag.far = true;
      if (drag.far) mark(Math.round(drag.at + far / 9));
      return;
    }
    if (shape === "wheel" || (e.isTrusted ? !field.contains(e.target as Node) : !here(e).inside))
      return;
    if (touched || e.pointerType !== "touch") choose(e);
  };
  const up = (e: PointerEvent) => {
    // a tap on a line rolls the wheel to it
    if (e.type === "pointerup" && (touched || (drag && !drag.far))) choose(e);
    drag = null;
    touched = false;
  };
  const type = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const at = tabs.indexOf(e.target as HTMLButtonElement);
    if (at >= 0) {
      const step = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key];
      if (!step || options.paused) return;
      e.preventDefault();
      const next = (at + step + tabs.length) % tabs.length;
      show(next);
      tabs[next].focus();
      return;
    }
    const steps: Record<string, number> = {
      ArrowRight: 1,
      ArrowUp: 1,
      ArrowLeft: -1,
      ArrowDown: -1,
      PageUp: 10,
      PageDown: -10,
      Home: -999,
      End: 999,
    };
    const step = steps[e.key];
    if (!step || e.target !== field) return;
    e.preventDefault();
    mark(pick + step);
  };
  root.addEventListener("pointerdown", down, listen);
  root.addEventListener("pointermove", move, listen);
  root.addEventListener("pointerup", up, listen);
  root.addEventListener("pointercancel", up, listen);
  root.addEventListener("keydown", type, listen);
  list.addEventListener("click", (e) => {
    const i = tabs.indexOf((e.target as Element).closest("button")!);
    if (i >= 0 && i !== tab && !options.paused) show(i);
  });
  root.addEventListener(
    "refresh",
    () => {
      // when it is paused in the middle of a picture, that picture stays
      if (options.paused && clock > END && !drag) dirty = false;
      if (options.paused && !dirty) {
        cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
        if (JSON.stringify(options.views) === known) return;
      }
      read();
    },
    listen,
  );
  calm.addEventListener("change", change, listen);
  photo.addEventListener("webglcontextlost", (e) => e.preventDefault(), listen);
  photo.addEventListener("webglcontextrestored", () => (build(), change()), listen);

  build();
  read();
  const sizes = new ResizeObserver(change);
  sizes.observe(root);
  const eyes = new IntersectionObserver(([entry]) => {
    hidden = !entry.isIntersecting;
    if (!hidden) wake();
  });
  eyes.observe(root);

  return () => {
    hidden = true;
    signal.abort();
    cancelAnimationFrame(frame);
    sizes.disconnect();
    eyes.disconnect();
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    for (const node of [style, photo, panel, list]) node.remove();
    delete root.dataset.skid;
  };
}

/* React */

export interface SkidSparksProps extends SkidSparksOptions {
  className?: string;
  style?: CSSProperties;
}

export function SkidSparks({ className, style, ...options }: SkidSparksProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<SkidSparksOptions>(options);
  const { views, time, events, speed, start, paused } = options;

  useEffect(() => mountSkidSparks(root.current!, live.current), []);
  useEffect(() => {
    Object.assign(live.current, { views, time, events, speed, start, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  }, [views, time, events, speed, start, paused]);

  return (
    <div
      ref={root}
      data-slot="skid-sparks"
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: "100%",
        overflow: "hidden",
        background: "#070506",
        color: "#FFF6EA",
        ...style,
      }}
    />
  );
}
