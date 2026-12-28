"use client";

// Date stamp from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties } from "react";
import type * as THREE from "three";

export interface DateStampOptions {
  /** What the date is for. It stands on the paper. */
  title?: string;
  /** The date on the bands at the start, as "2026-12-28". Without it, today. */
  defaultValue?: string;
  /** Gets the date when it is printed, as "2026-12-28". */
  onChange?: (iso: string) => void;
  /** The first and the last year on the band. Without them, from two years ago to nine years from now. */
  years?: [number, number];
  sound?: boolean;
  /** Holds everything still. */
  paused?: boolean;
}

type Three = typeof THREE;
type V3 = [number, number, number];
type Pair = [number, number];

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

/** A value on a spring. */
class Spring {
  v = 0;
  x: number;
  to: number;
  k: number;
  damp: number;
  constructor(x: number, k: number, damp: number) {
    this.x = this.to = x;
    this.k = k;
    this.damp = damp;
  }
  /** Goes there at once. */
  rest() {
    this.x = this.to;
    this.v = 0;
  }
  /** Moves on, and says if it is still moving. */
  step(dt: number) {
    const n = Math.max(1, Math.ceil(dt * 240));
    for (let i = 0; i < n; i++) {
      this.v += ((this.to - this.x) * this.k - this.v * this.damp) * (dt / n);
      this.x += this.v * (dt / n);
    }
    if (Math.abs(this.to - this.x) < 5e-4 && Math.abs(this.v) < 5e-3) this.rest();
    return this.v !== 0 || this.x !== this.to;
  }
}

// ---------------------------------------------------------------- shapes and pictures

/** Points around a rectangle with round corners, w by d, from its middle. */
function roundRect(w: number, d: number, r: number, steps = 10): Pair[] {
  const out: Pair[] = [];
  const [x, y] = [w / 2, d / 2];
  const c = Math.min(r, x, y);
  for (const [cx, cy, from] of [
    [x - c, y - c, 0],
    [-x + c, y - c, 1],
    [-x + c, -y + c, 2],
    [x - c, -y + c, 3],
  ])
    for (let i = 0; i <= steps; i++) {
      const a = ((from + i / steps) * Math.PI) / 2;
      out.push([cx + Math.cos(a) * c, cy + Math.sin(a) * c]);
    }
  return out;
}

type Ring = { y: number; w: number; d: number; r: number };
/** A body through rings that lie on top of each other, from low to high. */
function loft(three: Three, rings: Ring[], { top = true, steps = 10, world = false } = {}) {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const n = (steps + 1) * 4;
  const [low, high] = [rings[0].y, rings[rings.length - 1].y];
  for (const ring of rings) {
    let far = 0;
    let last: Pair | null = null;
    roundRect(ring.w, ring.d, ring.r, steps).forEach(([x, z], i) => {
      if (last) far += Math.hypot(x - last[0], z - last[1]);
      last = [x, z];
      pos.push(x, ring.y, z);
      // "world": the texture has the same size everywhere
      uv.push(...(world ? [far, ring.y] : [i / n, (ring.y - low) / (high - low || 1)]));
    });
  }
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const [a, b] = [j * n + i, j * n + ((i + 1) % n)];
      index.push(a, a + n, b, b, a + n, b + n);
    }
  if (top) {
    const c = pos.length / 3;
    const first = (rings.length - 1) * n;
    pos.push(0, high, 0);
    uv.push(0.5, 1);
    for (let i = 0; i < n; i++) index.push(first + i, c, first + ((i + 1) % n));
  }
  const body = new three.BufferGeometry();
  body.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
  body.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
  body.setIndex(index);
  body.computeVertexNormals();
  return body;
}
/** Rings for a block with soft edges: size at the bottom, size at the top. */
function softBlock(low: Ring, high: Ring, edge: number, turns = 6): Ring[] {
  const ring = (y: number, inset: number): Ring => {
    const t = (y - low.y) / (high.y - low.y);
    return {
      y,
      w: mix(low.w, high.w, t) - inset * 2,
      d: mix(low.d, high.d, t) - inset * 2,
      r: Math.max(0.01, mix(low.r, high.r, t) - inset * 0.6),
    };
  };
  const quarter = Array.from({ length: turns + 1 }, (_, i) => (i / turns) * (Math.PI / 2));
  return [
    // from the lowest point outwards, up, and in again
    ...quarter
      .map((a) => ring(low.y + edge * (1 - Math.sin(a)), edge * (1 - Math.cos(a))))
      .reverse(),
    ...quarter.map((a) => ring(high.y - edge * (1 - Math.sin(a)), edge * (1 - Math.cos(a)))),
  ];
}

/** A picture drawn with a pen. */
function drawn(
  three: Three,
  w: number,
  h: number,
  draw: (pen: CanvasRenderingContext2D) => void,
  color = true,
) {
  const sheet = document.createElement("canvas");
  [sheet.width, sheet.height] = [w, h];
  draw(sheet.getContext("2d")!);
  const picture = new three.CanvasTexture(sheet);
  if (color) picture.colorSpace = three.SRGBColorSpace;
  picture.anisotropy = 8;
  return picture;
}
/** Fine grain, for powder coat and paper. */
function grain(three: Three, size: number, low: number, high: number, speckle = 0) {
  const draw = (pen: CanvasRenderingContext2D) => {
    const image = pen.createImageData(size, size);
    for (let i = 0; i < image.data.length; i += 4) {
      const dot = Math.random() < speckle ? 60 : 0;
      const n = mix(low, high, Math.random() ** (speckle ? 3 : 1)) + dot;
      image.data.set([n, n, n, 255], i);
    }
    pen.putImageData(image, 0, 0);
  };
  const picture = drawn(three, size, size, draw, false);
  picture.wrapS = picture.wrapT = three.RepeatWrapping;
  return picture;
}
/** A picture that changes from top to bottom. */
const fade = (three: Three, stops: [number, string][], tall = 128) =>
  drawn(three, 4, tall, (pen) => {
    const g = pen.createLinearGradient(0, 0, 0, tall);
    for (const [at, color] of stops) g.addColorStop(at, color);
    pen.fillStyle = g;
    pen.fillRect(0, 0, 4, tall);
  });
/** A soft light or shadow that lies on something: strong inside, gone at the edge. */
function softSpot(three: Three, color: string, w: number, d: number, blur: number, r = 0.3) {
  const [wide, deep] = [w + blur * 2, d + blur * 2];
  const k = 256 / Math.max(wide, deep);
  const map = drawn(three, Math.ceil(wide * k), Math.ceil(deep * k), (pen) => {
    // only the soft shadow of a shape outside of the picture, because not every browser has a blur filter
    pen.shadowColor = color;
    pen.shadowBlur = blur * k * 0.84;
    pen.shadowOffsetX = 1000;
    pen.beginPath();
    pen.roundRect(blur * k - 1000, blur * k, w * k, d * k, r * k);
    pen.fill();
  });
  const look = { map, transparent: true, depthWrite: false, toneMapped: false };
  const material = new three.MeshBasicMaterial(look);
  const flat = new three.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2);
  const spot = new three.Mesh(flat, material);
  spot.renderOrder = 1;
  return spot;
}

// ---------------------------------------------------------------- the photo studio

const [EYE, LOOK, FOV]: [V3, V3, number] = [[-2.4, 11.4, 14.6], [0, 1.35, 0], 24];

/** Light, desk and materials. */
function createStudio(three: Three, canvas: HTMLCanvasElement) {
  const renderer = new three.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = three.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = three.PCFShadowMap;
  const scene = new three.Scene();
  const camera = new three.PerspectiveCamera(FOV, 1, 0.5, 120);

  // the room that everything mirrors: dark, with big soft lamps
  const room = new three.Scene();
  const walls = new three.MeshBasicMaterial({ color: "#6d6c6b", side: three.BackSide });
  room.add(new three.Mesh(new three.SphereGeometry(30, 24, 16), walls));
  const lamp = (x: number, y: number, z: number, w: number, h: number, power: number) => {
    const color = new three.Color("#ffffff").multiplyScalar(power);
    const light = new three.MeshBasicMaterial({ color, side: three.DoubleSide });
    const m = new three.Mesh(new three.PlaneGeometry(w, h), light);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  lamp(9, 15, -9, 15, 9, 8.5);
  lamp(-15, 9, -3, 6, 12, 2.6);
  lamp(-2, 7, 17, 20, 9, 3.1);
  lamp(16, 4, 8, 5, 9, 1.6);
  const maker = new three.PMREMGenerator(renderer);
  scene.environment = maker.fromScene(room, 0.03).texture;
  scene.environmentIntensity = 0.66;
  maker.dispose();

  // one lamp made of four, so that its shadow has a soft edge
  for (const [x, z] of [
    [0, 0],
    [2.1, 0.7],
    [0.8, -2.1],
    [-1.4, 1.2],
  ]) {
    const light = new three.DirectionalLight("#fffaf4", 0.72);
    light.position.set(8 + x, 13, -6 + z);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    const reach = { left: -8, right: 8, top: 8, bottom: -8, near: 2, far: 34 };
    Object.assign(light.shadow.camera, reach);
    light.shadow.radius = 5;
    light.shadow.bias = -0.0006;
    light.shadow.normalBias = 0.025;
    scene.add(light);
  }
  const fill = new three.DirectionalLight("#f3f6ff", 0.85);
  fill.position.set(-7, 7, 14);
  scene.add(fill);

  const paper = grain(three, 512, 105, 150);
  paper.repeat.set(16, 16);
  // the light falls off towards the front left
  const falloff = drawn(three, 1024, 1024, (pen) => {
    const g = pen.createRadialGradient(600, 415, 20, 570, 455, 330);
    g.addColorStop(0, "#d2d0cc");
    g.addColorStop(0.45, "#aeaca8");
    g.addColorStop(1, "#6f6d6a");
    pen.fillStyle = g;
    pen.fillRect(0, 0, 1024, 1024);
    // no steps in the grey
    const image = pen.getImageData(0, 0, 1024, 1024);
    for (let i = 0; i < image.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 9;
      for (let k = 0; k < 3; k++) image.data[i + k] += n;
    }
    pen.putImageData(image, 0, 0);
  });
  const desk = new three.Mesh(
    new three.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
    new three.MeshStandardMaterial({
      color: "#b5b3b0",
      map: falloff,
      roughness: 0.78,
      bumpMap: paper,
      bumpScale: 0.16,
      envMapIntensity: 0.7,
    }),
  );
  desk.receiveShadow = true;
  scene.add(desk);

  const powder = grain(three, 256, 60, 150, 0.05);
  powder.repeat.set(0.62, 0.62);
  const dust = drawn(three, 256, 256, (pen) => {
    pen.fillStyle = "#8c8a88";
    pen.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) {
      pen.fillStyle = `rgba(255,250,244,${0.15 + Math.random() ** 3 * 0.85})`;
      pen.fillRect(Math.random() * 256, Math.random() * 256, 1, 1);
    }
  });
  dust.wrapS = dust.wrapT = three.RepeatWrapping;
  dust.repeat.copy(powder.repeat);
  // plastic gets a little darker towards its foot
  const shade = fade(
    three,
    [
      [0, "#ffffff"],
      [0.45, "#f1efec"],
      [1, "#b3aeaa"],
    ],
    256,
  );
  /** The body: black, matte, with a fine powder in it. */
  const black = new three.MeshStandardMaterial({
    color: "#2b2927",
    map: dust,
    roughness: 0.6,
    bumpMap: powder,
    bumpScale: 0.45,
    envMapIntensity: 0.8,
  });
  /** Soft plastic, as on a key. */
  const plastic = (color: string) =>
    new three.MeshPhysicalMaterial({
      color,
      map: shade,
      roughness: 0.42,
      clearcoat: 0.22,
      clearcoatRoughness: 0.4,
      sheen: 0.25,
      sheenRoughness: 0.6,
      sheenColor: new three.Color("#ffffff"),
    });
  const metal = (color: string, roughness: number) =>
    new three.MeshStandardMaterial({ color, roughness, metalness: 1 });
  const target = new three.Vector3(...LOOK);
  let sharp = Math.min(devicePixelRatio || 1, 2);
  /**
   * Fits a field this wide and this high into the canvas, above the lowest `below` pixels. Returns how many pixels
   * there are to one step.
   */
  const resize = (wide: number, high: number, below: number) => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return 0;
    const free = Math.max(h - below, h * 0.3);
    renderer.setPixelRatio(sharp);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = Math.tan((FOV * Math.PI) / 360);
    const far = Math.max((high * h) / (2 * half * free), wide / (2 * half * camera.aspect));
    camera.position
      .set(...EYE)
      .sub(target)
      .setLength(far)
      .add(target);
    camera.lookAt(target);
    camera.setViewOffset(w, h, 0, (h - free) / 2, w, h);
    return h / (2 * half * far);
  };
  return {
    renderer,
    scene,
    camera,
    black,
    plastic,
    metal,
    resize,
    render: () => renderer.render(scene, camera),
    /** On a slow device, trades a little sharpness for smooth motion. Says if it did. */
    soften() {
      if (sharp <= 1) return false;
      sharp = sharp > 1.5 ? 1.5 : 1;
      return true;
    },
    dispose() {
      renderer.dispose();
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    },
  };
}

/** Small mechanical sounds, made on the spot. They only start after a click. */
function createSounds() {
  let audio: AudioContext | null = null;
  return {
    /** Browsers want a click before the first sound. */
    allow() {
      try {
        audio ??= new AudioContext();
        audio.resume().catch(() => {});
      } catch {
        // no sound is fine
      }
    },
    /** A knock: low is a thud, high is a tick. */
    knock(tone: number, loud: number, long: number) {
      if (audio?.state !== "running") return;
      const t = audio.currentTime;
      const out = audio.createGain();
      out.gain.setValueAtTime(loud, t);
      out.gain.exponentialRampToValueAtTime(0.0008, t + long);
      out.connect(audio.destination);
      const body = audio.createOscillator();
      body.type = "triangle";
      body.frequency.setValueAtTime(tone * 1.7, t);
      body.frequency.exponentialRampToValueAtTime(tone * 0.6, t + long);
      body.connect(out);
      body.start(t);
      body.stop(t + long);
      const noise = audio.createBuffer(1, 1200, audio.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4;
      const click = audio.createBufferSource();
      const band = audio.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = tone * 11;
      click.buffer = noise;
      click.connect(band).connect(out);
      click.start(t);
    },
    close: () => void audio?.close().catch(() => {}),
  };
}

// ---------------------------------------------------------------- the stage

/** A thing that stands on the desk. */
interface Scene {
  studio: ReturnType<typeof createStudio>;
  /** Fits it into the canvas. */
  resize: () => void;
  /** Moves everything on, draws it, and says if something still moves. */
  tick: (dt: number) => boolean;
  /** It is taken away. */
  leave?: () => void;
}

/**
 * Looks after a scene: loads three when it is first seen, draws only while something moves and people can see it, and
 * builds it again when the browser takes the graphics away. Without 3D, it calls `plain`.
 */
function createStage<T extends Scene>(
  root: HTMLElement,
  build: (three: Three, canvas: HTMLCanvasElement, face: string) => T,
  plain: (error: unknown) => void,
) {
  let canvas = document.createElement("canvas");
  canvas.ariaHidden = "true";
  root.prepend(canvas);
  let three: Three | undefined;
  let scene: T | undefined;
  let [seen, alive, loading, flat] = [false, true, false, false];
  let [frame, last, frames, slow, lost] = [0, 0, 0, 0, 0];

  const drop = () => {
    cancelAnimationFrame(frame);
    frame = last = 0;
    scene?.leave?.();
    scene?.studio.dispose();
    scene = undefined;
  };
  const give = (error: unknown) => {
    flat = true;
    drop();
    root.dataset.plain = "";
    root.dataset.ready = "";
    plain(error);
  };
  const tick = (time: number) => {
    frame = 0;
    if (!scene) return;
    const dt = last ? clamp((time - last) / 1000, 0.001, 0.1) : 1 / 60;
    // it is drawn again and again only while something moves, so this is how fast the device is
    if (last) {
      frames++;
      if (time - last > 26) slow++;
      if (frames === 40) {
        if (slow > 24 && scene.studio.soften()) scene.resize();
        frames = slow = 0;
      }
    }
    last = time;
    if (scene.tick(dt) && seen) frame ||= requestAnimationFrame(tick);
    else if (!frame) last = frames = slow = 0;
  };
  const wake = () => {
    if (!frame && scene && seen && canvas.clientWidth) frame = requestAnimationFrame(tick);
  };
  /** Draws at once, so that a new size does not flicker. */
  const resize = () => {
    if (!scene || !canvas.clientWidth) return;
    scene.resize();
    cancelAnimationFrame(frame);
    frame = 0;
    if (seen) tick(performance.now());
  };
  const rebuild = () => {
    if (!three || flat || !alive) return;
    drop();
    // a used canvas can't get a new context
    const fresh = canvas.cloneNode() as HTMLCanvasElement;
    canvas.replaceWith(fresh);
    canvas = fresh;
    canvas.addEventListener("webglcontextlost", (e) => {
      if (e.target !== canvas || !scene || !alive) return;
      if (++lost > 3) give("The graphics card gave up too often.");
      else rebuild();
    });
    try {
      scene = build(three, canvas, getComputedStyle(root).fontFamily);
      root.dataset.ready = "";
      resize();
    } catch (error) {
      give(error);
    }
  };
  const begin = async () => {
    if (scene) return wake();
    if (!seen || loading) return;
    loading = true;
    try {
      // the letters are drawn, so they have to be there. One font of the list can be missing
      const { fontFamily } = getComputedStyle(root);
      const fonts = fontFamily.split(",").map((one) => document.fonts.load(`800 88px ${one}`));
      const [found] = await Promise.all([import("three"), Promise.allSettled(fonts)]);
      if (!alive) return;
      three = found;
      rebuild();
    } catch (error) {
      if (alive) give(error);
    }
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(root);
  const eyes = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    begin();
  });
  eyes.observe(root);
  return {
    get scene() {
      return scene;
    },
    get canvas() {
      return canvas;
    },
    wake,
    rebuild,
    close() {
      alive = false;
      sizes.disconnect();
      eyes.disconnect();
      drop();
      canvas.remove();
      for (const name of ["plain", "ready"]) delete root.dataset[name];
    },
  };
}

/** Things to do later, on a clock that rests with the picture. */
function createPlans(wake: () => void) {
  let clock = 0;
  let plans: { at: number; run: () => void }[] = [];
  return {
    later(seconds: number, run: () => void) {
      plans.push({ at: clock + seconds, run });
      wake();
    },
    clear: () => void (plans = []),
    /** Moves the clock on, and says if there is still something to do. */
    pass(dt: number) {
      clock += dt;
      for (const plan of plans.filter((one) => one.at <= clock)) {
        // an earlier one can have cleared them
        if (!plans.includes(plan)) continue;
        plans = plans.filter((one) => one !== plan);
        plan.run();
      }
      return plans.length > 0;
    },
    now: () => clock,
  };
}

// ---------------------------------------------------------------- the calendar

/** The month counts from 0. */
interface Day {
  d: number;
  m: number;
  y: number;
}
const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const daysIn = (m: number, y: number) => new Date(y, m + 1, 0).getDate();
const words = ({ d, m, y }: Day) => `${WEEK[new Date(y, m, d).getDay()]}, ${d} ${MONTHS[m]} ${y}`;
const two = (n: number) => String(n).padStart(2, "0");
const isoOf = ({ d, m, y }: Day) => `${y}-${two(m + 1)}-${two(d)}`;
/** Reads "2026-12-28". Anything else is today. The day must be in the month, and the year on the band. */
function dayOf(iso: string | undefined, [from, to]: Pair): Day {
  const [, y, m, d] = (/^(\d{4})-(\d\d?)-(\d\d?)$/.exec(iso ?? "") ?? []).map(Number);
  const now = new Date();
  const day = d
    ? { y: clamp(y, from, to), m: clamp(m, 1, 12) - 1, d }
    : { y: clamp(now.getFullYear(), from, to), m: now.getMonth(), d: now.getDate() };
  return { ...day, d: clamp(day.d, 1, daysIn(day.m, day.y)) };
}

// ---------------------------------------------------------------- the stamp

/** What the stamp wants to know and to tell. */
interface World {
  face: string;
  title: string;
  years: Pair;
  /** The date on the bands. */
  day: Day;
  /** Goes to its place at once, because people want less motion. */
  calm: () => boolean;
  held: () => boolean;
  wake: () => void;
  knock: (tone: number, loud: number, long: number) => void;
  /** The bands show another date. */
  rolled: (day: Day) => void;
  printed: (day: Day) => void;
  /** Where a band is on the canvas, and its size in pixels. */
  spot: (band: number, x: number, y: number, w: number, h: number) => void;
}

const INK = [163, 42, 0];
const ROW = 0.74; // from one line on a band to the next
const [ROLL, LOW, HIGH] = [0.5, 0.52, 2.06]; // the rollers: how thick, and where
const MIDDLE = (LOW + HIGH) / 2;
const SIZES = [0.98, 1.42, 1.52];
const GAP = 0.07;
const INNER = SIZES.reduce((a, b) => a + b, 0) + GAP * 4;
const WIDE = INNER + 0.6;
/** The paper, and how far the box on it is below its middle. */
const [PW, PD, SPOT] = [5.5, 3.5, 0.29];

/** Soft hills between 0 and 1, this many pixels wide. */
function hills(w: number, h: number, cell: number) {
  const [gw, gh] = [Math.ceil(w / cell) + 2, Math.ceil(h / cell) + 2];
  const g = Float32Array.from({ length: gw * gh }, () => Math.random());
  return (x: number, y: number) => {
    const [a, b] = [x / cell, y / cell];
    const [i, j] = [Math.floor(a), Math.floor(b)];
    const [u, k] = [ease(a - i), j * gw + i];
    return mix(mix(g[k], g[k + 1], u), mix(g[k + gw], g[k + gw + 1], u), ease(b - j));
  };
}

/** A print of the date, as rubber leaves it: thin here, thick at the edges, and never twice the same. */
const print = (three: Three, text: string, face: string) =>
  drawn(three, 1024, 420, (pen) => {
    const [w, h] = [1024, 420];
    pen.lineWidth = 15;
    pen.beginPath();
    pen.roundRect(24, 24, 976, 372, 40);
    pen.stroke();
    let px = 203;
    do pen.font = `800 ${(px -= 3)}px ${face}`;
    while (px > 40 && pen.measureText(text).width > 850);
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(text, 512, 222);
    // the same picture, a little soft: where it is lighter than the middle of a line, there is an edge
    const soft = document.createElement("canvas");
    [soft.width, soft.height] = [w, h];
    const blur = soft.getContext("2d")!;
    // only the shadow of the picture, because not every browser has a blur filter
    blur.shadowColor = "#000";
    blur.shadowBlur = 14;
    blur.shadowOffsetX = w;
    blur.drawImage(pen.canvas, -w, 0);
    const near = blur.getImageData(0, 0, w, h).data;
    const image = pen.getImageData(0, 0, w, h);
    const [big, mid, fine] = [210, 38, 5].map((cell) => hills(w, h, cell));
    const lean = Math.random() * 6.28; // the side that was pressed harder
    const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const a = image.data[i + 3] / 255;
        if (!a) continue;
        const press = 0.86 + 0.44 * ((x / w - 0.5) * cos + (y / h - 0.5) * sin);
        const edge = 1 - near[i + 3] / 255;
        const uneven = (big(x, y) - 0.5) * 0.42 + (mid(x, y) - 0.5) * 0.4;
        let ink = press + uneven + edge * 0.45 + 0.1;
        const paper = fine(x, y) * 0.7 + Math.random() * 0.3;
        if (paper > ink * 0.62 + 0.3) ink *= 0.25; // the paper did not take it
        const dark = 1 - edge * 0.16;
        for (let k = 0; k < 3; k++) image.data[i + k] = INK[k] * dark;
        image.data[i + 3] = 255 * a * clamp(ink, 0, 0.97);
      }
    pen.putImageData(image, 0, 0);
  });

/** A band around both rollers. v counts lines: 0 is where one reads, up is plus. */
function belt(three: Three, wide: number) {
  const [around, across] = [180, [-1, -0.97, -0.92, 0.92, 0.97, 1]];
  const straight = HIGH - LOW;
  const long = 2 * straight + 2 * Math.PI * ROLL;
  /** From the middle of the front: up, over, down the back, and up again. Height, depth, and what is outside. */
  const at = (s: number) => {
    let t = ((s % long) + long) % long;
    if (t < straight / 2) return [MIDDLE + t, ROLL, 0, 1];
    t -= straight / 2;
    if (t < Math.PI * ROLL) {
      const [sin, cos] = [Math.sin(t / ROLL), Math.cos(t / ROLL)];
      return [HIGH + sin * ROLL, cos * ROLL, sin, cos];
    }
    t -= Math.PI * ROLL;
    if (t < straight) return [HIGH - t, -ROLL, 0, -1];
    t -= straight;
    if (t < Math.PI * ROLL) {
      const [sin, cos] = [Math.sin(t / ROLL), Math.cos(t / ROLL)];
      return [LOW - sin * ROLL, -cos * ROLL, -sin, -cos];
    }
    return [LOW + t - Math.PI * ROLL, ROLL, 0, 1];
  };
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  across.forEach((side, j) => {
    const inset = [0.05, 0.018, 0, 0, 0.018, 0.05][j];
    for (let i = 0; i <= around; i++) {
      const s = (i / around - 0.5) * long;
      const [y, z, ny, nz] = at(s);
      pos.push((side * wide) / 2, y - ny * inset, z - nz * inset);
      uv.push(side / 2 + 0.5, s / ROW);
    }
  });
  const n = around + 1;
  for (let j = 0; j < across.length - 1; j++)
    for (let i = 0; i < around; i++) {
      const a = j * n + i;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  const band = new three.BufferGeometry();
  band.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
  band.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
  band.setIndex(index);
  band.computeVertexNormals();
  return band;
}

type Leg = {
  to: () => THREE.Vector3;
  time: number;
  how: "both" | "in" | "out";
  turn?: () => number;
  then?: () => void;
};

function buildStamp(three: Three, canvas: HTMLCanvasElement, world: World) {
  const { knock, wake, face, title } = world;
  const [from, to] = world.years;
  const studio = createStudio(three, canvas);
  const { scene, camera, black } = studio;
  const solid = (shape: THREE.BufferGeometry, look: THREE.Material, into: THREE.Object3D) => {
    const mesh = new three.Mesh(shape, look);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
    return mesh;
  };
  const steel = studio.metal("#dedbd6", 0.24);
  const points = (p: Pair[]) => p.map(([x, y]) => new three.Vector2(x, y));

  // the ink pad it stands on
  const pad = new three.Group();
  scene.add(pad);
  const tray = [
    [0, 0],
    [0.03, 0.08],
    [0.24, 0.06],
    [0.33, 0.02],
    [0.36, -0.05],
    [0.36, -0.28],
    [0.24, -0.3],
  ].map(([y, more]) => ({ y, w: WIDE + 0.62 + more, d: 2.34 + more, r: 0.36 + more * 0.4 }));
  solid(loft(three, tray, { top: false, steps: 12, world: true }), black, pad);
  const felt = loft(three, [
    { y: 0.24, w: WIDE + 0.4, d: 2.1, r: 0.3 },
    { y: 0.3, w: WIDE + 0.36, d: 2.06, r: 0.28 },
  ]);
  const wet = new three.MeshStandardMaterial({ color: "#d8480c", roughness: 0.95 });
  solid(felt, wet, pad).castShadow = false;
  const ground = softSpot(three, "rgba(0,0,0,.8)", WIDE + 0.5, 2.2, 0.5, 0.4);
  ground.position.y = 0.006;
  pad.add(ground);

  // the stamp. Its foot is at zero
  const stamp = new three.Group();
  scene.add(stamp);
  const [plateFoot, plateHead] = [
    { y: 0.09, w: 0.3, d: 1.5, r: 0.13 },
    { y: 2.86, w: 0.3, d: 1.42, r: 0.13 },
  ];
  const plate = loft(three, softBlock(plateFoot, plateHead, 0.05), { world: true });
  const orange = new three.MeshStandardMaterial({ color: "#ff6a1f", roughness: 0.4 });
  for (const s of [-1, 1]) {
    const x = (s * (INNER + 0.3)) / 2;
    solid(plate, black, stamp).position.x = x;
    // where one reads
    const cone = new three.ConeGeometry(0.1, 0.17, 3).rotateZ((s * Math.PI) / 2);
    const mark = solid(cone, orange, stamp);
    mark.position.set(x, MIDDLE, 0.755);
    mark.scale.z = 0.5;
    const pin = new three.CylinderGeometry(0.13, 0.13, 0.05, 28).rotateZ(Math.PI / 2);
    for (const y of [LOW, HIGH])
      solid(pin, steel, stamp).position.set((s * (INNER + 0.62)) / 2, y, 0);
  }
  const [bridgeFoot, bridgeHead] = [
    { y: 2.72, w: WIDE + 0.02, d: 1.52, r: 0.2 },
    { y: 3.2, w: WIDE - 0.08, d: 1.4, r: 0.22 },
  ];
  const over = softBlock(bridgeFoot, bridgeHead, 0.1);
  const bridge = solid(loft(three, over, { steps: 12, world: true }), black, stamp);
  const dark = { color: "#0b0a0a", roughness: 0.85, envMapIntensity: 0.25 };
  const core = new three.BoxGeometry(INNER, 1.6, 0.72);
  solid(core, new three.MeshStandardMaterial(dark), stamp).position.y = MIDDLE;

  // the knob, on a rod with a spring around it
  const handle = new three.Group();
  stamp.add(handle);
  const rod = solid(new three.CylinderGeometry(0.15, 0.15, 1.3, 32), steel, handle);
  rod.position.y = 3.55;
  const grip = studio.plastic("#ff7a2e");
  grip.map = null;
  const outline = points([
    [0, 0],
    [0.4, 0],
    [0.5, 0.05],
    [0.53, 0.14],
    [0.47, 0.26],
    [0.45, 0.38],
    [0.56, 0.56],
    [0.7, 0.76],
    [0.76, 0.98],
    [0.7, 1.2],
    [0.52, 1.36],
    [0.28, 1.43],
    [0, 1.45],
  ]);
  const turned = new three.LatheGeometry(new three.SplineCurve(outline).getPoints(70), 72);
  const knob = solid(turned, grip, handle);
  knob.position.y = 4;
  const wire = Array.from({ length: 161 }, (_, i) => {
    const a = (i / 160) * Math.PI * 10;
    return new three.Vector3(Math.cos(a) * 0.27, (i / 160) * 0.74, Math.sin(a) * 0.27);
  });
  const spiral = new three.TubeGeometry(new three.CatmullRomCurve3(wire), 160, 0.036, 8);
  const coil = solid(spiral, steel, stamp);
  coil.position.y = 3.22;

  // the bands
  const lists = [
    Array.from({ length: 31 }, (_, i) => String(i + 1)),
    MONTHS.map((month) => month.slice(0, 3).toUpperCase()),
    Array.from({ length: to - from + 1 }, (_, i) => String(from + i)),
  ];
  let left = -INNER / 2 + GAP;
  const bands = lists.map((list, k) => {
    const wide = SIZES[k];
    const line = 128;
    const w = Math.round((line * wide) / ROW);
    const map = drawn(three, w, line * list.length, (pen) => {
      pen.fillStyle = "#fbf8f3";
      pen.fillRect(0, 0, w, line * list.length);
      pen.textAlign = "center";
      pen.fillStyle = "#141210";
      pen.font = `800 ${k === 0 ? 104 : 92}px ${face}`;
      list.forEach((text, i) =>
        pen.fillText(text, w / 2, line * (i + 0.5) + (k === 0 ? 37 : 33), w - 16),
      );
      for (let i = 0; i <= list.length; i++) {
        const g = pen.createLinearGradient(0, line * i - 9, 0, line * i + 9);
        g.addColorStop(0, "rgba(90,78,68,0)");
        g.addColorStop(0.5, "rgba(90,78,68,.42)");
        g.addColorStop(1, "rgba(90,78,68,0)");
        pen.fillStyle = g;
        pen.fillRect(0, line * i - 9, w, 18);
      }
    });
    map.wrapT = three.RepeatWrapping;
    map.repeat.y = 1 / list.length;
    const skin = new three.MeshStandardMaterial({ map, roughness: 0.62 });
    // the lines above and below fade
    skin.onBeforeCompile = (shader) => {
      shader.vertexShader = `varying float vLine;\n${shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvLine = uv.y;",
      )}`;
      shader.fragmentShader = `varying float vLine;\n${shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
float here = smoothstep(.72, .42, abs(vLine));
diffuseColor.rgb = mix(mix(vec3(.9,.885,.865), diffuseColor.rgb, .24), diffuseColor.rgb, here);`,
      )}`;
    };
    const mesh = solid(belt(three, wide), skin, stamp);
    const x = left + wide / 2;
    mesh.position.x = x;
    mesh.userData.band = k;
    left += wide + GAP;
    const start = [world.day.d - 1, world.day.m, world.day.y - from][k];
    return { mesh, map, x, count: list.length, a: new Spring(start, 150, 17), tick: start };
  });
  const wrap = (v: number, n: number) => ((Math.round(v) % n) + n) % n;

  // the paper
  const sheet = new three.Group();
  scene.add(sheet);
  const page = drawn(three, 1100, 700, (pen) => {
    const box = (x: number, y: number, w: number, h: number, r: number, color: string) => {
      pen.fillStyle = color;
      pen.beginPath();
      pen.roundRect(x, y, w, h, r);
      pen.fill();
    };
    pen.fillStyle = "#fbf9f5";
    pen.fillRect(0, 0, 1100, 700);
    pen.fillStyle = "#141210";
    pen.textAlign = "start";
    let px = 60;
    do pen.font = `800 ${(px -= 2)}px ${face}`;
    while (px > 30 && pen.measureText(title).width > 960);
    pen.fillText(title, 70, 122, 960);
    box(70, 176, 960, 420, 44, "#d9d3cb");
    box(76, 182, 948, 408, 38, "#fbf9f5");
  });
  const flat = new three.ShapeGeometry(new three.Shape(points(roundRect(PW, PD, 0.16, 8))));
  const [corners, onPage] = [flat.attributes.position, flat.attributes.uv];
  for (let i = 0; i < corners.count; i++)
    onPage.setXY(i, corners.getX(i) / PW + 0.5, corners.getY(i) / PD + 0.5);
  flat.rotateX(-Math.PI / 2);
  const look = new three.MeshStandardMaterial({ map: page, roughness: 0.9 });
  solid(flat, look, sheet).position.y = 0.02;
  const under = softSpot(three, "rgba(0,0,0,.42)", PW - 0.1, PD - 0.1, 0.18, 0.15);
  under.position.set(-0.03, 0.007, 0.04);
  const inkLook = new three.MeshStandardMaterial({
    transparent: true,
    roughness: 0.3,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const inkShape = new three.PlaneGeometry(4.45, 1.825).rotateX(-Math.PI / 2);
  const ink = new three.Mesh(inkShape, inkLook);
  ink.position.set(0, 0.024, SPOT);
  ink.visible = false;
  ink.renderOrder = 2;
  sheet.add(under, ink);

  // where things stand: next to each other, or in a tall box the paper in front
  const [home, spot, paper] = [new three.Vector3(), new three.Vector3(), new three.Vector3()];
  let [turnPad, turnPaper] = [0, 0];
  const settle = (tall: boolean) => {
    home.set(tall ? -0.05 : -2.95, 0.3, tall ? -1.85 : -0.1);
    paper.set(tall ? -0.05 : 2.75, 0, tall ? 1.8 : 0.55);
    [turnPad, turnPaper] = tall ? [0.09, -0.04] : [0.13, -0.07];
    pad.position.set(home.x, 0, home.z);
    pad.rotation.y = turnPad;
    sheet.rotation.y = turnPaper;
    spot.set(Math.sin(turnPaper) * SPOT, 0.03, Math.cos(turnPaper) * SPOT).add(paper);
    if (legs.length) return;
    stamp.position.copy(home);
    stamp.rotation.y = turnPad;
  };

  /* what it does */

  let legs: Leg[] = [];
  let legTime = 0;
  const legFrom = new three.Vector3();
  let turnFrom = 0;
  const push = new Spring(0, 420, 22); // how far the knob is pushed down
  const thump = new Spring(0, 520, 20);
  const lean = new Spring(0, 120, 13);
  const slip = new Spring(9, 85, 17); // the paper slides in from the right
  slip.to = 0;
  const plans = createPlans(wake);
  const { later } = plans;
  let dry = 0;
  /** It prints, or a new sheet is on its way. */
  let printing = false;
  const lifted = (v: THREE.Vector3, y: number) => v.clone().setY(y);
  const value = (): Day => ({
    d: wrap(bands[0].a.to, 31) + 1,
    m: wrap(bands[1].a.to, 12),
    y: from + wrap(bands[2].a.to, bands[2].count),
  });
  /** The day must be in the month. */
  const agree = () => {
    const day = value();
    const most = daysIn(day.m, day.y);
    if (day.d > most) {
      bands[0].a.to -= day.d - most;
      day.d = most;
    }
    world.rolled(day);
    wake();
  };
  const roll = (k: number, by: number) => {
    if (printing) return;
    const band = bands[k];
    if (k === 2) {
      // the years have an end
      const now = wrap(band.a.to, band.count);
      by = clamp(by, -now, band.count - 1 - now);
    }
    if (k === 0) {
      // after the last day comes the first
      const { d, m, y } = value();
      const most = daysIn(m, y);
      if (d + by > most) by = 32 - d;
      else if (d + by < 1) by = most - 31 - d;
    }
    band.a.to = Math.round(band.a.to) + by;
    agree();
  };
  const press = () => {
    if (printing) return;
    printing = true;
    const day = value();
    push.to = 0.12;
    later(0.16, () => (push.to = 0));
    const go = () => {
      const { d, m, y } = day;
      // drawn before it takes off, so that it lands without a pause
      const picture = print(three, `${d} ${MONTHS[m].slice(0, 3).toUpperCase()} ${y}`, face);
      legFrom.copy(stamp.position);
      turnFrom = stamp.rotation.y;
      legTime = 0;
      knock(230, 0.14, 0.05);
      const touch = () => {
        push.to = 0.42;
        thump.v -= 5;
        knock(74, 0.85, 0.17);
        later(0.05, () => knock(200, 0.3, 0.06));
        inkLook.map?.dispose();
        inkLook.map = picture;
        inkLook.needsUpdate = true;
        ink.rotation.y = (Math.random() - 0.5) * 0.05;
        ink.visible = true;
        dry = 1;
        world.printed(day);
      };
      const land = () => {
        printing = false;
        thump.v -= 1.4;
        knock(130, 0.4, 0.09);
      };
      legs = [
        { to: () => lifted(home, 0.85), time: 0.22, how: "out" },
        { to: () => lifted(spot, 0.8), time: 0.46, how: "both", turn: () => turnPaper },
        { to: () => spot, time: 0.15, how: "in", then: touch },
        { to: () => spot, time: 0.2, how: "both", then: () => (push.to = 0) },
        { to: () => lifted(spot, 0.75), time: 0.26, how: "out" },
        { to: () => lifted(home, 0.85), time: 0.46, how: "both", turn: () => turnPad },
        { to: () => home, time: 0.2, how: "in", then: land },
      ];
      wake();
    };
    if (!ink.visible) return go();
    // a new sheet first
    slip.to = 10;
    knock(700, 0.06, 0.12);
    later(0.3, () => {
      ink.visible = false;
      slip.x = 10;
      slip.v = slip.to = 0;
    });
    later(0.42, go);
  };

  /* hands */

  let hover: string | null = null;
  let focus: number | null = null;
  type Drag = { k: number; y: number; a: number; far: boolean; last: number; v: number };
  let drag: Drag | null = null;
  let size = 80;
  let sum = 0;
  const ray = new three.Raycaster();
  /** What is at the pointer, and for a band how many lines above the middle. */
  const hit = (e: MouseEvent) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 2 - 1;
    ray.setFromCamera(new three.Vector2(x, 1 - ((e.clientY - top) / height) * 2), camera);
    const parts = [...bands.map((band) => band.mesh), knob, bridge, rod];
    const [first] = ray.intersectObjects(parts, false);
    if (!first) return null;
    const up = (stamp.worldToLocal(first.point.clone()).y - MIDDLE) / ROW;
    return { band: (first.object.userData.band ?? null) as number | null, up };
  };
  /** Takes the band at the pointer. Returns which one. */
  const down = (e: PointerEvent) => {
    const band = printing ? null : (hit(e)?.band ?? null);
    if (band === null) return null;
    const { y, x } = { y: e.clientY, x: bands[band].a.x };
    drag = { k: band, y, a: x, far: false, last: y, v: 0 };
    return band;
  };
  const move = (e: PointerEvent) => {
    if (!drag) {
      const what = e.pointerType === "touch" ? null : hit(e);
      const name = what && (what.band === null ? "knob" : "band");
      if (name === hover) return;
      hover = name;
      canvas.style.cursor = name === "band" ? "ns-resize" : name ? "pointer" : "";
      return wake();
    }
    const d = e.clientY - drag.y;
    if (Math.abs(d) > 5) drag.far = true;
    if (!drag.far) return;
    const { a, count } = bands[drag.k];
    a.to = drag.a - d / (size * ROW);
    if (drag.k === 2) a.to = clamp(a.to, -0.3, count - 0.7);
    a.rest();
    drag.v = (drag.last - e.clientY) / (size * ROW);
    drag.last = e.clientY;
    wake();
  };
  /** Lets go. Says if a band was rolled. */
  const up = (cancelled = false) => {
    const d = drag;
    drag = null;
    if (!d?.far) return false;
    const { a, count } = bands[d.k];
    a.to = Math.round(a.x + (cancelled ? 0 : clamp(d.v * 5, -4, 4)));
    if (d.k === 2) a.to = clamp(a.to, 0, count - 1);
    agree();
    return true;
  };

  /* the motion */

  const v = new three.Vector3();
  /** Goes on to the next places. Says if it is still on its way. */
  const fly = (dt: number, calm: boolean) => {
    legTime += dt;
    while (legs.length && (calm || legTime >= legs[0].time)) {
      const leg = legs.shift()!;
      legTime -= leg.time;
      stamp.position.copy(legFrom.copy(leg.to()));
      if (leg.turn) stamp.rotation.y = leg.turn();
      turnFrom = stamp.rotation.y;
      leg.then?.();
    }
    const [leg] = legs;
    if (!leg) return false;
    const t = clamp(legTime / leg.time);
    const e = leg.how === "both" ? ease(t) : leg.how === "in" ? t ** 2.3 : 1 - (1 - t) ** 2.3;
    stamp.position.lerpVectors(legFrom, leg.to(), e);
    if (leg.turn) stamp.rotation.y = mix(turnFrom, leg.turn(), e);
    return true;
  };
  const tick = (dt: number) => {
    const held = world.held();
    const calm = held || world.calm();
    let busy = !held && plans.pass(dt);
    if (drag) busy = true;
    const { x, z } = stamp.position;
    if (legs.length && !held && fly(dt, calm)) busy = true;
    // it leans into its way
    const [vx, vz] = [(stamp.position.x - x) / dt, (stamp.position.z - z) / dt];
    const aside = Math.abs(vx) > Math.abs(vz);
    lean.to = calm ? 0 : clamp(-(aside ? vx : vz) / 95, -0.13, 0.13);
    const move = (one: Spring) => {
      if (calm) one.rest();
      else if (one.step(dt)) busy = true;
    };
    for (const one of [push, thump, lean, slip]) move(one);
    stamp.rotation.z = aside ? lean.x : 0;
    stamp.rotation.x = aside ? 0 : -lean.x;
    handle.position.y = -push.x + (hover === "knob" && !printing ? 0.035 : 0);
    coil.scale.y = 1 - push.x * 0.98;
    sheet.position.set(paper.x + slip.x, Math.max(0, thump.x * 0.12), paper.z);
    if (dry > 0 && !held) {
      // the ink is wet for a moment
      dry = Math.max(0, dry - dt / 2.4);
      inkLook.roughness = mix(0.85, 0.16, dry);
      inkLook.color.setScalar(mix(1, 0.72, dry));
      busy = true;
    }
    bands.forEach((band, k) => {
      if (drag?.k !== k) move(band.a);
      band.map.offset.y = 1 - (band.a.x + 0.5) / band.count;
      const f = Math.round(band.a.x);
      if (f !== band.tick) knock(620 + k * 90, 0.09, 0.025);
      band.tick = f;
      band.mesh.position.z = focus === k ? 0.045 : 0;
    });
    studio.render();
    bands.forEach((band, k) => {
      stamp.localToWorld(v.set(band.x, MIDDLE, ROLL)).project(camera);
      world.spot(k, v.x * 0.5 + 0.5, 0.5 - v.y * 0.5, size * SIZES[k], size * ROW * 0.95);
    });
    return busy && !held;
  };
  return {
    studio,
    tick,
    resize() {
      const tall = canvas.clientWidth < canvas.clientHeight * 1.05;
      settle(tall);
      size = tall ? studio.resize(7.1, 10.4, 56) : studio.resize(12.1, 9, 0);
    },
    press,
    roll,
    down,
    move,
    up,
    /** A click on a part. The line above or below comes to the middle. */
    tap(e: MouseEvent) {
      const what = hit(e);
      if (!what) return;
      if (what.band === null) press();
      else if (Math.abs(what.up) > 0.5) roll(what.band, what.up > 0 ? -1 : 1);
    },
    /** The wheel of a mouse. Says if it is over a band. */
    spin(e: WheelEvent) {
      const band = hit(e)?.band ?? null;
      if (band === null) return false;
      sum += e.deltaY * (e.deltaMode ? 30 : 1);
      if (Math.abs(sum) > 40) {
        roll(band, Math.sign(sum));
        sum = 0;
      }
      return true;
    },
    out() {
      hover = null;
      wake();
    },
    look(band: number | null) {
      focus = band;
      wake();
    },
  };
}

// ---------------------------------------------------------------- the component

const STYLE = `
[data-stamp] { display: flex; align-items: end; justify-content: space-between; gap: 14px; padding: clamp(16px, 4%, 32px) clamp(18px, 4%, 40px); text-align: start; letter-spacing: normal }
[data-stamp] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-stamp] > [role=spinbutton] { position: absolute; transform: translate(-50%, -50%); border-radius: 6px; pointer-events: none; outline: 0 solid #FF6A1F }
[data-stamp] > [role=spinbutton]:focus-visible { outline-width: 3px }
[data-stamp] > p { position: relative; margin: 0; align-self: end; font-size: clamp(16px, 11px + 1.3vw, 24px); font-weight: 600; line-height: 1.25; letter-spacing: -0.015em; pointer-events: none }
[data-stamp] > p[role=status] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
[data-stamp] > button { position: relative; flex: none; height: 48px; margin: 0; padding: 0 clamp(16px, 9px + 2vw, 24px); border: 0; border-radius: 24px; background: #141210; color: #FFFFFF; font-family: inherit; font-size: 17px; font-weight: 600; cursor: pointer; outline: 0 solid #141210; outline-offset: 2px }
[data-stamp] > button:focus-visible { outline-width: 3px }
[data-stamp] > input { position: absolute; left: 24px; top: 24px; box-sizing: border-box; height: 56px; margin: 0; padding: 0 20px; border: 0; border-radius: 12px; background: #FFFFFF; color: inherit; font-family: inherit; font-size: 22px; font-weight: 700 }
[data-stamp]:not([data-plain]) > input, [data-stamp][data-plain] > :is(canvas, button, [role=spinbutton]) { display: none }`;

/**
 * A date picker made from a rubber stamp. Roll the bands for day, month and year, press the knob, and it prints the
 * date on the paper, in ink that is never quite even. The bands know the calendar: there is no 31 February, the day
 * rolls back by itself.
 *
 * After you change the options, send `root` a "refresh" event. Returns a function that takes everything away again.
 */
export function mountDateStamp(root: HTMLElement, options: DateStampOptions = {}): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sounds = createSounds();
  const style = document.createElement("style");
  style.textContent = STYLE;
  const dials = ["Day", "Month", "Year"].map((name) => {
    const dial = document.createElement("div");
    dial.setAttribute("role", "spinbutton");
    dial.tabIndex = 0;
    dial.ariaLabel = name;
    return dial;
  });
  const text = document.createElement("p");
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const button = document.createElement("button");
  button.type = "button";
  /** Without 3D, a plain field for a date. */
  const field = document.createElement("input");
  field.type = "date";
  root.dataset.stamp = "";
  root.setAttribute("role", "group");
  root.append(style, field, ...dials, text, button, status);

  let years: Pair = [0, 0];
  let title = "";
  let day!: Day;
  let stamped = "";
  let alive = true;
  let taken: number | null = null;
  /** A band was rolled, so the click that comes after it means nothing. */
  let rolled = false;
  const allow = () => {
    if (options.sound ?? true) sounds.allow();
  };
  const show = (now: Day) => {
    day = now;
    const { d, m, y } = day;
    text.textContent = words(day);
    button.textContent = stamped === isoOf(day) ? "Stamp again" : "Stamp it";
    field.value = isoOf(day);
    [
      { now: d, min: 1, max: daysIn(m, y), says: String(d) },
      { now: m + 1, min: 1, max: 12, says: MONTHS[m] },
      { now: y, min: years[0], max: years[1], says: String(y) },
    ].forEach((one, k) => {
      dials[k].ariaValueNow = String(one.now);
      dials[k].ariaValueMin = String(one.min);
      dials[k].ariaValueMax = String(one.max);
      dials[k].ariaValueText = one.says;
    });
  };
  const printed = (now: Day) => {
    stamped = isoOf(now);
    status.textContent = `Stamped: ${words(now)}`;
    show(day);
    const iso = stamped;
    queueMicrotask(() => alive && options.onChange?.(iso));
  };

  const stage = createStage(
    root,
    (three, canvas, face) =>
      buildStamp(three, canvas, {
        face,
        title,
        years,
        day,
        calm: () => reduced.matches,
        held: () => !!options.paused,
        wake: () => stage.wake(),
        knock: (...how) => {
          if (alive && (options.sound ?? true)) sounds.knock(...how);
        },
        rolled: show,
        printed,
        spot: (k, x, y, w, h) => {
          dials[k].style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w}px;height:${h}px`;
        },
      }),
    (error) => console.warn("Date stamp is a plain field, because 3D isn’t available.", error),
  );

  field.addEventListener("change", () => {
    if (!field.value || options.paused) return;
    day = dayOf(field.value, years);
    printed(day);
  });
  button.addEventListener("click", () => {
    if (options.paused) return;
    allow();
    stage.scene?.press();
  });
  dials.forEach((dial, k) => {
    dial.addEventListener("keydown", (e) => {
      const stamp = stage.scene;
      if (!stamp || options.paused || e.ctrlKey || e.metaKey || e.altKey) return;
      const by = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
      allow();
      if (e.key === "Enter") stamp.press();
      else if (by) stamp.roll(k, by);
      else return;
      e.preventDefault();
    });
    dial.addEventListener("focus", () => {
      if (dial.matches(":focus-visible")) stage.scene?.look(k);
    });
    dial.addEventListener("blur", () => stage.scene?.look(null));
  });

  // the pretend hand of a demo has no target, so only the places count
  const onCanvas = (e: Event) => !e.isTrusted || e.target === stage.canvas;
  root.addEventListener(
    "pointerdown",
    (e) => {
      rolled = false;
      if (e.button || options.paused || taken !== null || !onCanvas(e)) return;
      const band = stage.scene?.down(e) ?? null;
      if (band === null) return;
      taken = e.pointerId;
      if (e.isTrusted) stage.canvas.setPointerCapture(e.pointerId);
    },
    listen,
  );
  // the band that was touched last is the one for the keyboard and for the wheel of the mouse
  root.addEventListener(
    "mousedown",
    (e) => {
      if (!e.isTrusted || !onCanvas(e) || options.paused) return;
      const { clientX, clientY } = e;
      const at = dials.findIndex((dial) => {
        const box = dial.getBoundingClientRect();
        const near = Math.abs(clientY - box.top - box.height / 2) < box.height * 2.5;
        return near && clientX >= box.left && clientX <= box.right;
      });
      if (at < 0) return;
      e.preventDefault();
      dials[at].focus({ preventScroll: true });
    },
    listen,
  );
  root.addEventListener(
    "pointermove",
    (e) => {
      if (options.paused || (taken !== null && taken !== e.pointerId)) return;
      if (taken !== null || onCanvas(e)) stage.scene?.move(e);
      else stage.scene?.out();
    },
    listen,
  );
  const release = (e: PointerEvent) => {
    if (taken !== e.pointerId) return;
    taken = null;
    if (e.isTrusted) allow();
    rolled = !!stage.scene?.up(e.type === "pointercancel");
  };
  root.addEventListener("pointerup", release, listen);
  root.addEventListener("pointercancel", release, listen);
  root.addEventListener("pointerleave", () => stage.scene?.out(), listen);
  root.addEventListener(
    "click",
    (e) => {
      if (options.paused || rolled || !onCanvas(e)) return;
      if (e.isTrusted) allow();
      stage.scene?.tap(e);
    },
    listen,
  );
  // a finger on a band rolls it, anywhere else it scrolls the page
  root.addEventListener(
    "touchmove",
    (e) => {
      if (taken !== null && e.cancelable) e.preventDefault();
    },
    { ...listen, passive: false },
  );
  // people who only scroll past should not change the date, so a band has to be clicked first
  root.addEventListener(
    "wheel",
    (e) => {
      if (options.paused || e.ctrlKey || !dials.some((dial) => dial === document.activeElement))
        return;
      if (stage.scene?.spin(e)) e.preventDefault();
    },
    { ...listen, passive: false },
  );
  reduced.addEventListener("change", () => stage.wake(), listen);

  const read = () => {
    const now = new Date().getFullYear();
    const [a, b] = options.years ?? [now - 2, now + 9];
    const [from, to] = [Math.min(a, b), Math.max(a, b)];
    const name = options.title ?? "Date";
    const other = from !== years[0] || to !== years[1] || name !== title;
    if (!other) return stage.wake();
    years = [from, to];
    title = name;
    root.ariaLabel = field.ariaLabel = title;
    [field.min, field.max] = [`${from}-01-01`, `${to}-12-31`];
    stamped = "";
    show(dayOf(day ? isoOf(day) : options.defaultValue, years));
    stage.rebuild();
  };
  root.addEventListener("refresh", read, listen);
  read();

  return () => {
    alive = false;
    signal.abort();
    stage.close();
    sounds.close();
    for (const node of [style, field, ...dials, text, button, status]) node.remove();
    delete root.dataset.stamp;
    root.removeAttribute("role");
    root.removeAttribute("aria-label");
  };
}

/* React */

export interface DateStampProps extends DateStampOptions {
  className?: string;
  style?: CSSProperties;
}

export function DateStamp({ className, style, ...options }: DateStampProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<DateStampOptions>(options);
  const { title, defaultValue, onChange, years, sound, paused } = options;

  useEffect(() => mountDateStamp(root.current!, live.current), []);
  useEffect(() => {
    Object.assign(live.current, { title, defaultValue, onChange, years, sound, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  }, [title, defaultValue, onChange, years, sound, paused]);

  return (
    <div
      ref={root}
      data-slot="date-stamp"
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: "100%",
        aspectRatio: "7 / 5",
        overflow: "hidden",
        background: "#B9B7B4",
        color: "#141210",
        ...style,
      }}
    />
  );
}
