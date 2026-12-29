"use client";

// Weak from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties } from "react";
import type * as THREE from "three";

export interface Rating {
  /** How strong it is: each bit more doubles the guesses that it takes. */
  bits: number;
  /** What would help most, or nothing. */
  hint: string;
}
export interface WeakOptions {
  /** The password. */
  value: string;
  onChange?: (password: string) => void;
  /** Says how strong a password is. The one that comes with it, rateIt, is a simple estimate. */
  rate?: (password: string) => Rating;
  /** How many guesses a second it should hold up against. */
  speed?: number;
  label?: string;
  /** The name of the field in a form. */
  name?: string;
  /** Holds everything still. */
  paused?: boolean;
}

type Three = typeof THREE;

const LIME = "#c5ee3c";
const DARK = "#10190a";
const WORDS = ["WEAK", "OKAY", "STRONG"];
/** The bits it takes to be okay, and to be strong. */
const OKAY = 42;
const STRONG = 60;

const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const soft = (a: number, b: number, n: number) => {
  const t = clamp((n - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------- how strong

const COMMON =
  "password passwort qwerty azerty letmein welcome monkey dragon football cricket iloveyou admin login master sunshine princess shadow superman batman hello freedom whatever trustno1 starwars india summer winter love pass test user guest secret".split(
    " ",
  );
const ROWS = ["abcdefghijklmnopqrstuvwxyz", "01234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];

/** A simple estimate. Common words, rows like 1234 and repeats count for little, the rest by its kind. */
export function rateIt(password: string): Rating {
  if (!password) return { bits: 0, hint: "" };
  let rest = password.toLowerCase().replaceAll("$", "s");
  if (/[a-z]/i.test(password)) rest = rest.replace(/[@4]/g, "a").replaceAll("0", "o");
  let [bits, run, longest] = [0, 0, 0];
  let word = "";
  let same = false;
  for (const w of COMMON)
    if (rest.includes(w)) {
      rest = rest.replace(w, " ".repeat(w.length));
      bits += 9;
      word ||= w;
    }
  const kinds = [
    [/[a-z]/, 26],
    [/[A-Z]/, 26],
    [/\d/, 10],
    [/[^a-zA-Z\d]/, 33],
  ] as const;
  const many = kinds.reduce((sum, [kind, n]) => sum + (kind.test(password) ? n : 0), 0);
  const each = Math.log2(many) * (many === 26 ? 0.82 : 0.94);
  for (let i = 0; i < password.length; i++) {
    if (rest[i] === " " && password[i] !== " ") continue;
    const a = password[i - 1]?.toLowerCase();
    const b = password[i].toLowerCase();
    if (a === b) {
      bits += 1;
      same = true;
    } else if (a && ROWS.some((row) => row.includes(a + b) || row.includes(b + a))) {
      bits += 1.4;
      longest = Math.max(longest, ++run);
      continue;
    } else bits += each;
    run = 0;
  }
  const year = /(19|20)\d\d/.test(password);
  bits = Math.max(1, bits - (year ? 8 : 0));
  const more = Math.ceil((STRONG - bits) / Math.max(4, each));
  let hint = `About ${more} more character${more === 1 ? "" : "s"} would do it.`;
  if (bits >= STRONG) hint = "";
  else if (word) hint = `“${word}” is one of the first guesses.`;
  else if (longest > 1 && bits < OKAY) hint = "Rows like 1234 are guessed first.";
  else if (same && bits < OKAY) hint = "Repeating a letter hardly helps.";
  else if (year) hint = "A year is easy to guess.";
  else if (more > 9) hint = "Keep going, longer is stronger.";
  return { bits, hint };
}

/** How long it takes to guess it, in words. */
function spell(bits: number, speed: number) {
  let n = 2 ** (bits - 1) / speed;
  if (n < 1) return "instantly";
  for (const [size, unit] of [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [365, "day"],
    [1000, "year"],
  ] as const) {
    if (n < size) {
      const whole = Math.max(1, Math.round(n));
      return `in ${whole} ${unit}${whole === 1 ? "" : "s"}`;
    }
    n /= size;
  }
  return n < 1000 ? `in ${Math.max(1, Math.round(n))} thousand years` : "in millions of years";
}

// ---------------------------------------------------------------- the stage

/** A picture that moves. */
interface Scene {
  /** Fits it into the canvas. */
  resize: () => void;
  /** Moves everything on, draws it, and says if something still moves. */
  tick: (dt: number) => boolean;
  /** Draws fewer pixels. Says if that was possible. */
  soften: () => boolean;
  dispose: () => void;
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
    scene?.dispose();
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
        if (slow > 24 && scene.soften()) scene.resize();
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
  const eyes = new IntersectionObserver((entries) => {
    seen = entries.at(-1)!.isIntersecting;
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

// ---------------------------------------------------------------- the letters

type P = [number, number];

/** The strokes of each letter, two units tall: how wide it is, and how thick its strokes are. */
function drawLetters(three: Three): Record<string, { w: number; ink: number; lines: P[][] }> {
  const ring = (from: number, to: number) =>
    Array.from({ length: 33 }, (_, i): P => {
      const a = mix(from, to, i / 32) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      return [
        0.86 + 0.61 * Math.sign(c) * Math.abs(c) ** 0.8,
        1 + 0.755 * Math.sign(s) * Math.abs(s) ** 0.8,
      ];
    });
  const bent = (...points: P[]) =>
    new three.CatmullRomCurve3(points.map(([x, y]) => new three.Vector3(x, y, 0)))
      .getPoints(30)
      .map((v): P => [v.x, v.y]);
  // prettier-ignore
  return {
    W: { w: 2.4, ink: 0.215, lines: [[[0.17, 2.3], [0.7, 0], [1.2, 1.72], [1.7, 0], [2.23, 2.3]]] },
    E: { w: 1.28, ink: 0.24, lines: [[[0.24, -1], [0.24, 3]], [[0.24, 0.24], [3, 0.24]], [[0.24, 1], [1.02, 1]], [[0.24, 1.76], [3, 1.76]]] },
    A: { w: 2, ink: 0.225, lines: [[[0.14, -0.3], [1, 2.18], [1.86, -0.3]], [[0.5, 0.52], [1.5, 0.52]]] },
    K: { w: 1.7, ink: 0.24, lines: [[[0.24, -1], [0.24, 3]], [[0.42, 0.78], [1.56, 2.3]], [[0.72, 1.1], [1.6, -0.3]]] },
    O: { w: 1.72, ink: 0.24, lines: [ring(0, 1)] },
    Y: { w: 1.84, ink: 0.235, lines: [[[0.08, 2.3], [0.92, 0.9], [1.76, 2.3]], [[0.92, 0.95], [0.92, -1]]] },
    S: { w: 1.5, ink: 0.235, lines: [bent([1.24, 1.46], [1.08, 1.7], [0.74, 1.77], [0.38, 1.68], [0.25, 1.4], [0.42, 1.13], [0.76, 1], [1.1, 0.86], [1.26, 0.58], [1.12, 0.3], [0.75, 0.23], [0.38, 0.31], [0.23, 0.56])] },
    T: { w: 1.5, ink: 0.24, lines: [[[-1, 1.76], [3, 1.76]], [[0.75, 1.76], [0.75, -1]]] },
    R: { w: 1.62, ink: 0.24, lines: [[[0.24, -1], [0.24, 3]], bent([0.24, 1.76], [0.6, 1.76], [0.95, 1.75], [1.24, 1.6], [1.32, 1.33], [1.22, 1.06], [0.95, 0.92], [0.6, 0.9], [0.24, 0.9]), [[0.86, 0.9], [1.44, -0.3]]] },
    N: { w: 1.68, ink: 0.235, lines: [[[0.235, -1], [0.235, 3]], [[1.445, -1], [1.445, 3]], [[0.2, 2.02], [1.48, -0.02]]] },
    G: { w: 1.72, ink: 0.24, lines: [ring(0.13, 0.97), [[0.98, 0.9], [1.48, 0.9], [1.48, 0.5]]] },
  };
}

/** Half of how deep a letter is, how fine its net is, and how much its faces swell out. */
const DEEP = 0.46;
const CELL = 0.056;
const PUFF = 0.2;

interface Mould {
  w: number;
  pos: Float32Array;
  nor: Float32Array;
  ids: Uint32Array;
}
const moulds = new Map<string, Mould>();

/** A solid letter with soft edges. Its points are spread evenly, so that it can bend anywhere. */
function mould(three: Three, letter: string): Mould {
  const old = moulds.get(letter);
  if (old) return old;
  const { w, ink, lines } = drawLetters(three)[letter];
  /** How far a place is from the edge of a box with round corners. */
  const box = (a: number, b: number, r: number) => {
    const [p, q] = [a + r, b + r];
    return Math.min(Math.max(p, q), 0) + Math.hypot(Math.max(p, 0), Math.max(q, 0)) - r;
  };
  /** How far a place is from the edge of the flat letter. Less than 0 is inside. */
  const flat = (x: number, y: number) => {
    let d = 9;
    // strokes run into each other softly, like in a casting
    const join = (n: number) => {
      const h = Math.max(0.13 - Math.abs(d - n), 0) / 0.13;
      d = Math.min(d, n) - (h * h * 0.13) / 4;
    };
    for (const line of lines) {
      let own = 9;
      for (let i = 1; i < line.length; i++) {
        const [ax, ay] = line[i - 1];
        const [bx, by] = [line[i][0] - ax, line[i][1] - ay];
        const t = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1));
        const n = Math.hypot(x - ax - bx * t, y - ay - by * t);
        // a round stroke is one line, a bent one is many
        if (line.length > 6) own = Math.min(own, n);
        else join(n);
      }
      if (own < 9) join(own);
    }
    return box(box(d - ink, Math.abs(x - w / 2) - w / 2, 0.06), Math.abs(y - 1) - 1, 0.07);
  };
  const nx = Math.ceil(w / CELL) + 5;
  const ny = Math.ceil(2 / CELL) + 5;
  const nz = Math.ceil((2 * (DEEP + PUFF)) / CELL) + 5;
  const X = (i: number) => (i - 2) * CELL;
  const Z = (k: number) => (k - 2) * CELL - DEEP - PUFF;
  const id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const field = new Float32Array(nx * ny * nz);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const d = flat(X(i), X(j));
      const deep = DEEP + PUFF * (1 - (1 - clamp(-d / 0.27)) ** 2);
      for (let k = 0; k < nz; k++) field[id(i, j, k)] = box(d, Math.abs(Z(k)) - deep, 0.13);
    }

  // one point in every cell that the surface runs through
  const spot = new Int32Array(field.length).fill(-1);
  const pos: number[] = [];
  const nor: number[] = [];
  const ids: number[] = [];
  const c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        for (let a = 0; a < 8; a++) c[a] = field[id(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))];
        let [sx, sy, sz, n] = [0, 0, 0, 0];
        for (let a = 0; a < 8; a++)
          for (let bit = 1; bit < 8; bit *= 2) {
            const b = a | bit;
            if (a & bit || c[a] < 0 === c[b] < 0) continue;
            const t = c[a] / (c[a] - c[b]);
            sx += (a & 1) + (bit === 1 ? t : 0);
            sy += ((a >> 1) & 1) + (bit === 2 ? t : 0);
            sz += (a >> 2) + (bit === 4 ? t : 0);
            n++;
          }
        if (!n) continue;
        spot[id(i, j, k)] = pos.length / 3;
        pos.push(
          X(i) + (sx / n) * CELL - w / 2,
          Math.max(0, X(j) + (sy / n) * CELL),
          Z(k) + (sz / n) * CELL,
        );
        const g = [0, 0, 0];
        for (let a = 0; a < 8; a++)
          for (let axis = 0; axis < 3; axis++) g[axis] += (a >> axis) & 1 ? c[a] : -c[a];
        const long = Math.hypot(...g) || 1;
        nor.push(...g.map((one) => one / long));
      }
  const quad = (a: number, b: number, c: number, d: number, turn: boolean) =>
    ids.push(...(turn ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const at = (x: number, y: number, z: number) => spot[id(i - x, j - y, k - z)];
        const s = field[id(i, j, k)] < 0;
        if (s !== field[id(i + 1, j, k)] < 0)
          quad(at(0, 1, 1), at(0, 0, 1), at(0, 0, 0), at(0, 1, 0), !s);
        if (s !== field[id(i, j + 1, k)] < 0)
          quad(at(1, 0, 1), at(1, 0, 0), at(0, 0, 0), at(0, 0, 1), !s);
        if (s !== field[id(i, j, k + 1)] < 0)
          quad(at(1, 1, 0), at(0, 1, 0), at(0, 0, 0), at(1, 0, 0), !s);
      }
  // even out which way the points face, so that reflections run smoothly
  for (let pass = 0; pass < 2; pass++) {
    const sum = nor.slice();
    for (let t = 0; t < ids.length; t += 3)
      for (let a = 0; a < 3; a++)
        for (let axis = 0; axis < 3; axis++)
          sum[ids[t + a] * 3 + axis] +=
            0.4 * (nor[ids[t + ((a + 1) % 3)] * 3 + axis] + nor[ids[t + ((a + 2) % 3)] * 3 + axis]);
    for (let i = 0; i < nor.length; i += 3) {
      const long = Math.hypot(sum[i], sum[i + 1], sum[i + 2]) || 1;
      for (let axis = 0; axis < 3; axis++) nor[i + axis] = sum[i + axis] / long;
    }
  }
  const made = {
    w,
    pos: new Float32Array(pos),
    nor: new Float32Array(nor),
    ids: new Uint32Array(ids),
  };
  moulds.set(letter, made);
  return made;
}

// ---------------------------------------------------------------- the word and the ball

/** What the picture wants to know. */
interface World {
  bits: () => number;
  /** 0 is weak, 1 is okay, 2 is strong. */
  level: () => number;
  calm: () => boolean;
  held: () => boolean;
  /** The pixels at the bottom that the field needs. */
  foot: () => number;
}
interface Letter {
  m: Mould;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  /** Fades out when it is no longer jelly. */
  glow: { value: number };
  x: number;
  /** How tall it stands, from 0 to 1. */
  q: number;
  qv: number;
  /** How far its top leans to the side, and to the front. */
  lx: number;
  lv: number;
  lz: number;
  zv: number;
  /** How much it bends in the middle. */
  b: number;
  bv: number;
  /** 0 is jelly, 1 is steel. */
  hard: number;
  /** Which way it leans while it is weak. */
  odd: number;
}

/** The size of the ball. */
const BIG = 0.86;

/** The word that says how strong it is, made of what it says, and a heavy ball on it. */
function buildWord(three: Three, view: HTMLCanvasElement, world: World) {
  const renderer = new three.WebGLRenderer({ canvas: view, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = three.PCFShadowMap;
  renderer.transmissionResolutionScale = 0.6;
  const scene = new three.Scene();
  scene.background = new three.Color(LIME);
  const camera = new three.PerspectiveCamera(24, 1, 1, 90);

  // what jelly and steel reflect: a lime room with big lamps, and dark gaps between them
  const studio = (steely: boolean) => {
    const room = new three.Scene();
    room.background = new three.Color(steely ? "#2b3426" : "#a9d42a");
    const lamps: [number, number, number, number, number, string, number][] = [
      [-5, 8, 8, 7, 3, "#ffffff", 9],
      [7, 6, 7, 1.6, 8, "#ffffff", 6],
      [-11, 1, 5, 2.4, 9, "#ffffff", 3],
      [0, 4.6, 12, 40, 0.8, "#16240a", 1],
      [0, 1.5, 13, 40, 2.1, "#ffffff", 1.9],
      [0, -2.6, 13, 60, 4.6, "#0d1607", 1],
      [0, -5.9, 12, 60, 1.6, "#ffffff", 1.2],
      [11, 0, 3, 3, 14, "#0b1206", 1],
      [0, 12, -2, 22, 5, "#ffffff", 2.2],
      [0, -9, 3, 30, 12, steely ? "#7f9f26" : "#b4de2e", 1],
    ];
    if (steely)
      lamps.push(
        [0, 10, 2, 30, 8, "#eef6ff", 1.5],
        [12, 1.5, -1, 2, 12, "#ffffff", 1.6],
        [-12, 1.5, -2, 3, 12, "#dfe9f5", 1],
      );
    for (const [x, y, z, w, h, tone, much] of lamps) {
      const color = new three.Color(tone).multiplyScalar(much);
      const m = new three.Mesh(
        new three.PlaneGeometry(w, h),
        new three.MeshBasicMaterial({ color, side: three.DoubleSide }),
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      room.add(m);
    }
    const maker = new three.PMREMGenerator(renderer);
    const { texture } = maker.fromScene(room, 0.012);
    maker.dispose();
    return texture;
  };
  scene.environment = studio(false);
  const mirror = studio(true);
  const sun = new three.DirectionalLight("#fffbe8", 2.2);
  sun.position.set(-4.5, 12, 7.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -7, near: 1, far: 34 });
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, new three.HemisphereLight("#ffffff", LIME, 0.6));
  const shade = new three.ShadowMaterial({ color: "#2c6a00", opacity: 0.3 });
  const floor = new three.Mesh(new three.PlaneGeometry(200, 120), shade);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const ball = new three.Mesh(
    new three.SphereGeometry(BIG, 64, 48),
    new three.MeshPhysicalMaterial({
      color: "#14180f",
      roughness: 0.42,
      metalness: 0.55,
      clearcoat: 0.5,
      clearcoatRoughness: 0.25,
    }),
  );
  ball.castShadow = ball.receiveShadow = true;
  scene.add(floor, ball);

  // ---- the word

  const jelly = new three.Color("#4df08c");
  const rubber = new three.Color("#0c9a4c");
  const steel = new three.Color("#eef3ea");
  let letters: Letter[] = [];
  /** The word that stands there, how big it is, and how long it still melts for the next one. */
  let word = world.level();
  let size = 1;
  let melt = 0;
  const makeLetter = (m: Mould) => {
    const g = new three.BufferGeometry();
    for (const [name, from] of [
      ["position", m.pos],
      ["normal", m.nor],
    ] as const)
      g.setAttribute(
        name,
        new three.BufferAttribute(from.slice(), 3).setUsage(three.DynamicDrawUsage),
      );
    g.setIndex(new three.BufferAttribute(m.ids, 1));
    const look = new three.MeshPhysicalMaterial({
      color: jelly,
      roughness: 0.12,
      transmission: 0.9,
      thickness: 1.1,
      ior: 1.36,
      attenuationColor: new three.Color("#12c464"),
      attenuationDistance: 1.9,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    });
    const glow = { value: 1 };
    // light that gets into jelly comes out again at its edges and near the floor
    look.onBeforeCompile = (shader) => {
      shader.uniforms.glow = glow;
      const add = (code: string, after: string, more: string) =>
        code.replace(`#include <${after}>`, `#include <${after}>\n${more}`);
      shader.vertexShader = add(
        add(shader.vertexShader, "common", "varying vec3 vAt;"),
        "begin_vertex",
        "vAt = position;",
      );
      shader.fragmentShader = add(
        add(shader.fragmentShader, "common", "uniform float glow; varying vec3 vAt;"),
        "emissivemap_fragment",
        `float rim = 1. - abs(dot(normalize(normal), normalize(vViewPosition)));
         totalEmissiveRadiance += glow * (vec3(.2, .95, .3) * (.1 + .75 * rim * rim)
           + vec3(.35, 1., .12) * .3 * exp(-vAt.y * 1.5));`,
      );
    };
    const mesh = new three.Mesh(g, look);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, glow };
  };
  /** Puts up the next word, this tall. */
  const spellOut = (n: number, q: number) => {
    const hard = letters[0]?.hard ?? 0;
    for (const { mesh } of letters) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    letters = [...WORDS[n]].map((letter, i) => {
      const m = mould(three, letter);
      const still = { qv: 0, lx: 0, lv: 0, lz: 0, zv: 0, b: 0, bv: 0 };
      const odd = [0.9, -0.7, 0.6, -1, 0.8, -0.6][i];
      return { m, ...makeLetter(m), ...still, x: 0, q, hard, odd };
    });
    word = n;
    const total = letters.reduce((sum, l) => sum + l.m.w, 0) + 0.13 * (letters.length - 1);
    size = Math.min(1.2, 9.2 / total);
  };
  spellOut(word, 0.5);
  /** The letters of the other words. They are made one at a time, while nobody waits for them. */
  const later = [...new Set(WORDS.join(""))];

  // ---- how it moves

  const b = { x: 0.1, y: 7.5, vx: 0, vy: 0, roll: 0 };
  /** What people hold, and where their hand is and was. */
  const hold = { ball: false, letter: null as Letter | null, x: 0, y: 0, sx: 0, sy: 0 };
  let [clock, since, force, quiet] = [0, -9, 0, 0];
  let [look, lookNow] = [0, 0];
  /** How hard the word should be, from 0 to 1. */
  const goal = () => {
    const n = world.bits();
    if (n >= STRONG) return 1;
    return n >= OKAY ? mix(0.4, 0.58, (n - OKAY) / (STRONG - OKAY)) : mix(0, 0.26, clamp(n / OKAY));
  };
  const curve = (jellied: number, steeled: number, hard: number) =>
    jellied * (steeled / jellied) ** hard;
  /** How much of the ball lies on this letter. */
  const share = (l: Letter) => Math.exp(-(((l.x - b.x) / (0.55 * l.m.w * size + 0.32)) ** 2));

  const sim = (dt: number) => {
    clock += dt;
    melt = Math.max(0, melt - dt);
    const h = goal();
    let [sum, top, hard] = [0, 0, 0];
    letters.forEach((l, i) => {
      if (clock - since > i * 0.055) l.hard += (h - l.hard) * (1 - Math.exp(-7 * dt));
      const w = share(l);
      sum += w;
      top += w * l.q * 2 * size;
      hard += w * l.hard;
    });
    const none = sum < 0.02;
    top = none ? 0 : top / sum;
    hard = none ? 1 : hard / sum;
    // the ball
    force = 0;
    if (hold.ball) {
      b.vx += ((hold.x - b.x) * 420 - b.vx * 34) * dt;
      b.vy += ((hold.y - b.y) * 420 - b.vy * 34) * dt;
    } else {
      b.vy -= 27 * dt;
      b.vx *= Math.exp(-1.5 * dt);
      const edge = letters.at(-1)!.x + 0.2;
      if (Math.abs(b.x) > edge) b.vx -= (b.x - Math.sign(b.x) * edge) * 60 * dt;
    }
    const deep = top + BIG - b.y;
    if (deep > 0) {
      force = Math.max(0, curve(66, 7000, hard) * deep - curve(3.4, 34, hard) * b.vy);
      b.vy += force * dt;
      b.vx *= Math.exp(-7 * dt);
    }
    if (!hold.ball) b.vy = Math.min(b.vy, 7.5);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y < BIG + 0.08) {
      b.y = BIG + 0.08;
      b.vy = Math.abs(b.vy) * 0.2;
    }
    b.roll -= (b.vx * dt) / BIG;
    // the letters
    for (const l of letters) {
      const s = l.hard;
      const w = share(l) / (sum || 1);
      const firm = soft(0, 0.42, s);
      const melting = melt > 0;
      const rest = melting ? 0.05 : mix(0.6, 1, soft(0, 0.4, s));
      const k = melting ? 500 : curve(85, 9000, s);
      const damp = melting ? 30 : curve(4.6, 70, s);
      const give = hold.letter === l ? mix(1, 0.02, soft(0.1, 0.9, s)) : 0;
      const up = clamp((hold.y - hold.sy) * 0.42, -0.5, 0.75) * give;
      l.qv += (k * (rest + up - l.q) - damp * l.qv - force * w * 1.9) * dt;
      l.q = clamp(l.q + l.qv * dt, 0.045, 1.9);
      const side = curve(62, 5200, s);
      const slow = curve(2.6, 46, s);
      const tilt =
        l.odd * 0.34 * (1 - firm) +
        (l.x - b.x) * Math.min(force, 160) * w * 0.012 * (1 - s) +
        clamp(hold.x - hold.sx, -1.8, 1.8) * 1.25 * give;
      l.lv += ((tilt - l.lx) * side - slow * l.lv) * dt;
      l.lx += l.lv * dt;
      l.zv += (((1 - firm) * l.odd * 0.14 - l.lz) * side - slow * l.zv) * dt;
      l.lz += l.zv * dt;
      l.bv += (-l.b * side * 3.2 - slow * 1.3 * l.bv + l.lv * side * 0.05 * (1 - s)) * dt;
      l.b += l.bv * dt;
    }
    // letters push each other apart as they spread
    const wide = letters.map((l) => l.m.w * size * (1 + 0.46 * clamp(1 - l.q, -0.4, 0.6)));
    const gap = 0.13 * size;
    let x = -(wide.reduce((all, w) => all + w, 0) + gap * (letters.length - 1)) / 2;
    letters.forEach((l, i) => {
      l.x = x + wide[i] / 2;
      x += wide[i] + gap;
    });
    // how long nothing has moved
    const speed = letters.reduce(
      (most, l) => Math.max(most, Math.abs(l.qv), Math.abs(l.lv), Math.abs(l.zv), Math.abs(l.bv)),
      Math.max(Math.abs(b.vx), Math.abs(b.vy)),
    );
    const moves = melt > 0 || speed > 0.012 || letters.some((l) => Math.abs(h - l.hard) > 0.002);
    quiet = moves ? 0 : quiet + dt;
  };
  /** Goes straight to where everything comes to rest. */
  const settle = () => {
    if (word !== world.level()) spellOut(world.level(), 0.95);
    melt = quiet = 0;
    for (let i = 0; i < 2400 && quiet < 0.1; i++) {
      sim(1 / 640);
      b.vy *= 0.97;
      for (const l of letters) {
        l.qv *= 0.9;
        l.lv *= 0.9;
        l.zv *= 0.9;
        l.bv *= 0.9;
      }
    }
  };

  /** Bends every letter, and makes it of the right stuff. */
  const shape = () => {
    for (const l of letters) {
      const { position, normal } = l.mesh.geometry.attributes;
      const p = position.array;
      const n = normal.array;
      const [from, facing] = [l.m.pos, l.m.nor];
      const { q, lx, lz, b: bow } = l;
      const e = 0.5 * Math.min(0.6, 1 - q);
      const goo = 0.2 * (1 - soft(0, 0.35, l.hard)) * clamp(1.2 - q);
      const near = Math.abs(l.x - b.x) < BIG + l.m.w * size;
      for (let i = 0; i < from.length; i += 3) {
        const [X, Y, Z] = [from[i], from[i + 1], from[i + 2]];
        const u = Y / 2;
        const melting = goo * Math.exp(-5 * Y);
        const s = 1 + e * (1.3 - 0.6 * u) + melting;
        const ds = -0.3 * e - 5 * melting;
        const x = (X * s + lx * u * u + bow * Math.sin(u * Math.PI)) * size + l.x;
        const z = (Z * s + lz * u * u) * size;
        let y = Y * q * size;
        const dx = X * ds + lx * u + bow * Math.cos(u * Math.PI) * 1.57;
        const dz = Z * ds + lz * u;
        let nx = facing[i] / s;
        let nz = facing[i + 2] / s;
        let ny = (facing[i + 1] - dx * nx - dz * nz) / q;
        // where the ball lies, the letter takes its shape
        if (near) {
          const ax = x - b.x;
          const r2 = ax * ax + z * z;
          const under = r2 < BIG * BIG * 0.98 ? b.y - Math.sqrt(BIG * BIG - r2) - 0.012 : Infinity;
          if (y > under) {
            const t = clamp((y - under) * 9);
            y = Math.max(0.03, under);
            nx = mix(nx, -ax, t);
            ny = mix(ny, b.y - y, t);
            nz = mix(nz, -z, t);
          }
        }
        const long = Math.hypot(nx, ny, nz) || 1;
        p[i] = x;
        p[i + 1] = y;
        p[i + 2] = z;
        n[i] = nx / long;
        n[i + 1] = ny / long;
        n[i + 2] = nz / long;
      }
      position.needsUpdate = normal.needsUpdate = true;
      // jelly, then hard rubber, then steel
      const look = l.mesh.material;
      const a = soft(0.16, 0.42, l.hard);
      const z = soft(0.62, 0.95, l.hard);
      l.glow.value = 0.62 * (1 - a) + 0.1 * a * (1 - z);
      look.transmission = Math.max(0.001, 0.92 * (1 - a));
      look.color.copy(jelly).lerp(rubber, a).lerp(steel, z);
      look.roughness = mix(mix(0.1, 0.3, a), 0.09, z);
      look.metalness = z;
      look.clearcoat = 1 - z;
      // steel sees a darker room, so that it stands out from the lime
      look.envMap = z > 0 ? mirror : null;
      look.envMapRotation.y = scene.environmentRotation.y;
    }
    ball.position.set(b.x, b.y, 0);
    ball.rotation.z = b.roll;
    shade.opacity = mix(0.24, 0.42, letters[0].hard);
  };

  // ---- where people point

  const ray = new three.Raycaster();
  const wall = new three.Plane(new three.Vector3(0, 0, 1), 0);
  const hit = new three.Vector3();
  const place = (x: number, y: number) => {
    look = x;
    ray.setFromCamera(new three.Vector2(x, y), camera);
    ray.ray.intersectPlane(wall, hit);
  };
  const onBall = () => Math.hypot(hit.x - b.x, hit.y - b.y) < BIG * 1.12;
  const onLetter = () =>
    letters.find(
      (l) =>
        Math.abs(hit.x - l.x) < (l.m.w * size) / 2 + 0.1 &&
        hit.y > -0.2 &&
        hit.y < l.q * 2 * size + 0.15,
    ) ?? null;
  const grab = { x: 0, y: 0 };

  let ratio = Math.min(2, devicePixelRatio);
  let stale = true;
  return {
    resize() {
      const { clientWidth: w, clientHeight: h } = view;
      const foot = Math.min(world.foot(), h * 0.6);
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const see = Math.max(5.9 * (h / (h - foot)), (w < 560 ? 11.2 : 11.6) / camera.aspect);
      const away = see / 2 / Math.tan((camera.fov * Math.PI) / 360);
      camera.position.set(0, 1.9 + away * 0.17, away);
      camera.lookAt(0, 1.9, 0);
      camera.setViewOffset(w, h, 0, Math.round(foot / 2), w, h);
      camera.updateMatrixWorld();
    },
    tick(time: number) {
      const still = world.held();
      const calm = world.calm();
      if (calm || still) {
        if (stale || (calm && !still)) settle();
        if (calm) lookNow = 0;
      } else {
        const dt = Math.min(0.04, time);
        const n = Math.max(1, Math.ceil(dt * 640));
        for (let i = 0; i < n; i++) sim(dt / n);
        if (word !== world.level() && melt <= 0) {
          spellOut(world.level(), 0.06);
          since = clock;
          for (const l of letters) l.qv = 5;
        }
        lookNow += (look - lookNow) * (1 - Math.exp(-4 * dt));
      }
      stale = false;
      scene.environmentRotation.y = lookNow * 0.55;
      shape();
      renderer.render(scene, camera);
      if (still) return false;
      const next = later.pop();
      if (next) mould(three, next);
      return !!next || (!calm && (quiet < 0.3 || Math.abs(look - lookNow) > 0.004));
    },
    /** The password has changed: for the better, or for the worse. */
    typed(better: number) {
      stale = true;
      since = clock;
      quiet = 0;
      if (world.calm() || world.held()) return;
      if (word !== world.level()) {
        if (!melt) melt = 0.26;
        return;
      }
      letters.forEach((l, i) => {
        const kick = mix(1.5, 0.05, l.hard);
        l.qv += better * kick;
        l.lv += i % 2 ? kick : -kick;
      });
      if (!hold.ball && force > 0 && better > 0) b.vy += 1.7;
    },
    /** Takes hold of what is at this place on the picture, from -1 to 1. Says if there is something. */
    grab(x: number, y: number) {
      place(x, y);
      quiet = 0;
      hold.ball = onBall();
      hold.letter = hold.ball ? null : onLetter();
      Object.assign(grab, { x: hit.x - b.x, y: hit.y - b.y });
      Object.assign(hold, hold.ball ? { x: b.x, y: b.y } : { x: hit.x, y: hit.y });
      Object.assign(hold, { sx: hold.x, sy: hold.y });
      return hold.ball || !!hold.letter;
    },
    /** Moves the hand here. Says if there is something to take hold of. */
    reach(x: number, y: number) {
      place(x, y);
      quiet = 0;
      if (hold.ball) {
        hold.x = clamp(hit.x - grab.x, -5.4, 5.4);
        hold.y = clamp(hit.y - grab.y, BIG, 5.4);
      } else if (hold.letter) Object.assign(hold, { x: hit.x, y: hit.y });
      return onBall() || !!onLetter();
    },
    letGo: () => void Object.assign(hold, { ball: false, letter: null }),
    soften() {
      if (ratio <= 1) return false;
      ratio = Math.max(1, ratio * 0.7);
      return true;
    },
    dispose() {
      renderer.dispose();
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    },
  };
}

// ---------------------------------------------------------------- the component

const STYLE = `
[data-weak] { user-select: none; -webkit-user-select: none; text-align: center; letter-spacing: normal }
[data-weak][data-over] { cursor: grab }
[data-weak][data-held] { cursor: grabbing }
[data-weak] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-weak][data-plain] > canvas { display: none }
[data-weak] > strong { display: none; position: absolute; inset: 0 0 45%; place-items: center; font-size: clamp(56px, 16vw, 128px); font-weight: 900; line-height: 1; letter-spacing: -0.04em }
[data-weak][data-plain] > strong { display: grid }
[data-weak] > [data-panel] { position: absolute; inset: 0; container-type: size; pointer-events: none; cursor: auto }
[data-weak] [data-foot] { position: absolute; left: 20px; right: 20px; bottom: 0; max-width: 520px; margin: 0 auto; padding-bottom: 28px }
[data-weak] [data-field] { display: flex; align-items: center; padding: 0 10px 0 24px; border-radius: 22px; background: ${DARK}; pointer-events: auto }
[data-weak] [data-field]:has(input:focus-visible) { outline: 3px solid ${DARK}; outline-offset: 3px }
[data-weak] input { flex: 1; box-sizing: border-box; min-width: 0; height: 68px; margin: 0; padding: 0; border: 0; border-radius: 0; background: none; color: #f3ffd0; caret-color: ${LIME}; font-family: inherit; font-size: 22px; font-weight: 600; line-height: 1.2; letter-spacing: 0.02em; text-align: start; outline: 0; appearance: none; user-select: text; -webkit-user-select: text }
[data-weak] input::placeholder { color: rgb(243 255 208 / 0.6); letter-spacing: normal; opacity: 1 }
[data-weak] button { flex: none; min-width: 72px; height: 48px; margin: 0; padding: 0 16px; border: 0; border-radius: 14px; background: none; color: ${LIME}; font-family: inherit; font-size: 16px; font-weight: 700; line-height: 1; letter-spacing: normal; cursor: pointer; transition: background-color 0.15s }
[data-weak] button:hover { background: rgb(255 255 255 / 0.1) }
[data-weak] button:focus-visible { outline: 3px solid ${LIME}; outline-offset: -3px }
[data-weak] p { min-height: 2.6em; margin: 16px 0 0; font-size: 17px; font-weight: 600; line-height: 1.3; text-wrap: balance }
[data-weak] p b { font-weight: 800 }
[data-weak] p i { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
@container (max-width: 340px) {
  [data-weak] [data-field] { padding: 0 6px 0 18px }
  [data-weak] input { font-size: 19px }
}
@container (max-height: 440px) {
  [data-weak] [data-foot] { padding-bottom: 12px }
  [data-weak] [data-field] { padding-left: 18px; padding-right: 6px; border-radius: 18px }
  [data-weak] input { height: 54px; font-size: 19px }
  [data-weak] button { height: 44px }
  [data-weak] p { margin-top: 10px; font-size: 16px }
}
`;

let fields = 0;

/** Puts the password field into `root`. Send it a "refresh" event after you change `options`. */
export function mountWeak(root: HTMLElement, options: WeakOptions): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const style = document.createElement("style");
  style.textContent = STYLE;
  const plainWord = document.createElement("strong");
  plainWord.ariaHidden = "true";
  const panel = document.createElement("div");
  panel.dataset.panel = "";
  const line = `weak-${++fields}`;
  panel.innerHTML = `
    <div data-foot>
      <div data-field>
        <input type="password" autocomplete="new-password" autocapitalize="none" spellcheck="false" aria-describedby="${line}">
        <button type="button"></button>
      </div>
      <p id="${line}" role="status"><i></i><b></b> <span></span></p>
    </div>`;
  root.dataset.weak = "";
  root.prepend(style, plainWord, panel);
  const foot = panel.querySelector<HTMLElement>("[data-foot]")!;
  const input = panel.querySelector("input")!;
  const button = panel.querySelector("button")!;
  const [word, time, hint] = panel.querySelector("p")!.children;

  let rating: Rating = { bits: 0, hint: "" };
  let known: { value: string; rate: WeakOptions["rate"] } | undefined;
  const level = () => (rating.bits >= STRONG ? 2 : rating.bits >= OKAY ? 1 : 0);

  const stage = createStage(
    root,
    (three, canvas) =>
      buildWord(three, canvas, {
        bits: () => rating.bits,
        level,
        calm: () => reduced.matches,
        held: () => !!options.paused,
        foot: () => foot.offsetHeight,
      }),
    (error) => console.warn("Weak shows a plain word, because 3D isn’t available.", error),
  );
  reduced.addEventListener("change", () => stage.wake(), listen);

  /* hands */

  let pointer = -1;
  // the pretend hand of a demo points at the whole thing
  const onWord = ({ target, isTrusted }: Event) =>
    target === stage.canvas || (!isTrusted && target === root);
  const place = (e: PointerEvent): [number, number] => {
    const box = root.getBoundingClientRect();
    return [
      ((e.clientX - box.left) / box.width) * 2 - 1,
      1 - ((e.clientY - box.top) / box.height) * 2,
    ];
  };
  const letGo = () => {
    pointer = -1;
    delete root.dataset.held;
    stage.scene?.letGo();
    stage.wake();
  };
  root.addEventListener(
    "pointerdown",
    (e) => {
      if (options.paused || pointer >= 0 || e.button || !onWord(e)) return;
      if (!stage.scene?.grab(...place(e))) return;
      try {
        stage.canvas.setPointerCapture(e.pointerId);
      } catch {
        // the pretend hand has no pointer to hold on to
      }
      pointer = e.pointerId;
      root.dataset.held = "";
      stage.wake();
    },
    listen,
  );
  root.addEventListener(
    "pointermove",
    (e) => {
      if (options.paused || !stage.scene || (pointer >= 0 ? e.pointerId !== pointer : !onWord(e)))
        return;
      if (stage.scene.reach(...place(e))) root.dataset.over = "";
      else delete root.dataset.over;
      stage.wake();
    },
    listen,
  );
  for (const end of ["pointerup", "pointercancel"] as const)
    root.addEventListener(end, (e) => pointer >= 0 && e.pointerId === pointer && letGo(), listen);
  root.addEventListener(
    "touchmove",
    (e) => {
      // a finger that holds nothing scrolls the page
      if (pointer >= 0 && e.cancelable) e.preventDefault();
    },
    { ...listen, passive: false },
  );

  /* the field */

  const show = (open: boolean) => {
    input.type = open ? "text" : "password";
    button.textContent = open ? "Hide" : "Show";
    button.ariaLabel = open ? "Hide password" : "Show password";
  };
  show(false);
  button.addEventListener("click", () => show(input.type === "password"), listen);
  input.addEventListener("input", () => options.onChange?.(input.value), listen);

  const read = () => {
    const { value, rate = rateIt, label = "Password", name = "password" } = options;
    if (input.value !== value) input.value = value;
    input.placeholder = input.ariaLabel = label;
    input.name = name;
    if (known?.value !== value || known.rate !== rate) {
      const was = rating.bits;
      const typed = known && known.value !== value;
      rating = rate(value);
      known = { value, rate };
      if (typed || was !== rating.bits) stage.scene?.typed(Math.sign(rating.bits - was));
      plainWord.textContent = WORDS[level()];
      word.textContent = value ? `${WORDS[level()].toLowerCase()}. ` : "";
    }
    time.textContent = value ? `Guessed ${spell(rating.bits, options.speed ?? 1e5)}.` : "";
    hint.textContent = value ? rating.hint : "Type a password to hold up the ball.";
    if (options.paused && pointer >= 0) letGo();
    stage.wake();
  };
  root.addEventListener("refresh", read, listen);
  read();

  return () => {
    signal.abort();
    stage.close();
    for (const node of [style, plainWord, panel]) node.remove();
    for (const name of ["weak", "held", "over"]) delete root.dataset[name];
  };
}

/* React */

export interface WeakProps extends WeakOptions {
  className?: string;
  style?: CSSProperties;
}

export function Weak({ className, style, ...options }: WeakProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<WeakOptions>(options);

  useEffect(() => mountWeak(root.current!, live.current), []);
  useEffect(() => {
    const { value, onChange, rate, speed, label, name, paused } = options;
    Object.assign(live.current, { value, onChange, rate, speed, label, name, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  });

  return (
    <div
      ref={root}
      data-slot="weak"
      className={className}
      style={{
        position: "relative",
        isolation: "isolate",
        boxSizing: "border-box",
        width: "100%",
        aspectRatio: "7 / 5",
        overflow: "hidden",
        background: "#C5EE3C",
        color: "#10190A",
        ...style,
      }}
    />
  );
}
