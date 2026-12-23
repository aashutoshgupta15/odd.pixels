"use client";

// Lost map 404 from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";
import type * as THREE from "three";

interface LostMap404Options {
  /** What the plane pulls across the sky. Letters, numbers and . ! ? ' - only. */
  banner?: string;
  /** How long the drive home takes, in seconds. */
  duration?: number;
  /** Holds everything still. */
  paused?: boolean;
  /** The main button and the glow of the evening. The map keeps its own colours. */
  color?: string;
}

type Spot = [x: number, y: number];

// ---------------------------------------------------------------- small helpers

// The map is planned on a sheet of 720 by 440. One 3D unit is 100 of those.
const W = 720;
const H = 440;
const TAU = Math.PI * 2;

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const part = (n: number, from: number, to: number) => clamp((n - from) / (to - from));
const smooth = (n: number) => n * n * (3 - 2 * n);
/** Softer still: it starts and stops with no jolt at all. */
const glide = (n: number) => n * n * n * (n * (n * 6 - 15) + 10);
/** Springs a little past 1 and settles. */
const spring = (t: number) =>
  t >= 1 ? 1 : t <= 0 ? 0 : 1 - Math.exp(-6 * t) * Math.cos(8.5 * t) * (1 - t * t);
/** A steady "random" number from 0 to 1, so the town is the same every time. */
const noise = (i: number) => {
  const n = Math.sin(i * 127.1 + 3.7) * 43758.5453;
  return n - Math.floor(n);
};
const px = (x: number) => (x - W / 2) / 100;
const pz = (y: number) => (y - H / 2) / 100;

// ---------------------------------------------------------------- the plan

/** The two fours, as straight strokes: from x, y to x, y. */
const STROKES = [80, 438].flatMap((x) => [
  [x + 105, 82, x + 8, 270],
  [x + 8, 270, x + 170, 270],
  [x + 118, 178, x + 118, 356],
]);
const ZERO = { x: 360, y: 220, rx: 72, ry: 130 };
/** From the pin, round the 404, to the front door. */
const ROUTE =
  "M185 82L94 257Q88 270 102 270H284Q296 270 293 260A72 130 0 1 1 427 260Q424 270 436 270H544Q556 270 556 282V342Q556 354 568 354H648";
const START: Spot = [185, 82];
const HOME: Spot = [668, 322];
const WHEEL: Spot = [362, 62];

const LANES = [
  "M-10 128H150M210 128H300M420 128H510M580 128H730",
  "M-10 392H730",
  "M44 -10V450M268 -10V160M268 330V450M452 -10V170M452 310V450M676 -10V310M676 380V450",
  "M-10 40L730 22",
  "M250 270L268 330M296 270L268 160",
];
const STREETS = [
  ...STROKES,
  [250, 270, 450, 270],
  [556, 354, 676, 354],
  [-10, 128, 730, 128],
  [-10, 392, 730, 392],
  [44, -10, 44, 450],
  [268, -10, 268, 450],
  [452, -10, 452, 450],
  [676, -10, 676, 450],
  [-10, 40, 730, 22],
];
const SHORE: Spot[] = [
  [-10, 190],
  [58, 250],
  [110, 335],
  [225, 360],
  [345, 450],
];
const PARKS = [
  { x: 286, y: 296, w: 148, h: 86 },
  { x: 470, y: 288, w: 70, h: 92 },
  { x: 290, y: 38, w: 146, h: 46 },
];

const inPark = (x: number, y: number) =>
  PARKS.some((p) => x > p.x && x < p.x + p.w && y > p.y && y < p.y + p.h);
/** Whether there is `room` to build here: away from the edge, the roads, the garden and the sea. */
const isFree = (x: number, y: number, room: number) => {
  if (x < 26 || y < 26 || x > W - 28 || y > H - 28) return false;
  if (Math.hypot((x - ZERO.x) / (ZERO.rx + room), (y - ZERO.y) / (ZERO.ry + room)) < 1)
    return false;
  if (x > 590 && y > 276 && y < 384) return false;
  for (let i = 1; i < SHORE.length; i++) {
    const [x0, y0] = SHORE[i - 1];
    const [x1, y1] = SHORE[i];
    if (y >= y0 && y <= y1 && x < mix(x0, x1, (y - y0) / (y1 - y0)) + 16) return false;
  }
  return STREETS.every(([ax, ay, bx, by]) => {
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long);
    return Math.hypot(x - mix(ax, bx, t), y - mix(ay, by, t)) > room;
  });
};
/** Buildings and trees near the pin come up first. */
const delay = (x: number, y: number) => Math.hypot(x - START[0], y - START[1]) / 620;

const BLOCKS = Array.from({ length: 520 }, (_, i) => ({
  x: Math.round((i % 26) * 28 + 12 + noise(i) * 8),
  y: Math.round(Math.floor(i / 26) * 22 + 10 + noise(i + 600) * 6),
  w: 12 + Math.round(noise(i + 1200) * 9),
  h: 10 + Math.round(noise(i + 1800) * 6),
  tower: i % 5 === 0,
})).filter(({ x, y, w, h }) => isFree(x + w / 2, y + h / 2, 21) && !inPark(x + w / 2, y + h / 2));

const TREES = Array.from({ length: 420 }, (_, i) => ({
  x: Math.round(noise(i + 3000) * W),
  y: Math.round(noise(i + 4000) * H),
  size: 0.9 + noise(i + 5000) * 0.35,
})).filter((t) => inPark(t.x, t.y) && isFree(t.x, t.y, 20));

// ---------------------------------------------------------------- the printed map

const PAPER = "#ffffff";
const RED = "#e5262d";
const INK = "#2a2d34";
const ROAD = "#ffbc2e";
const KERB = "#e08a1e";
const CREAM = "#fff6e6";
const TEAL = "#2e9aa6";
const LAND = {
  land: "#edf1e4",
  sea: "#8ed1ee",
  ripple: "#d5f0fb",
  sand: "#f6e3b4",
  park: "#bfe3a2",
  lane: "#ffffff",
  block: "#dcdfd6",
};

/** Prints the flat map that the town stands on, in big square pixels. */
function printMap(canvas: HTMLCanvasElement) {
  const k = 0.5;
  canvas.width = W * k;
  canvas.height = H * k;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  const rect = (x: number, y: number, w: number, h: number, fill: string) => {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  };
  const line = (path: string, stroke: string, size: number) => {
    c.strokeStyle = stroke;
    c.lineWidth = size;
    c.stroke(new Path2D(path));
  };
  const oval = (rx: number, ry: number, fill: string) => {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(ZERO.x, ZERO.y, rx, ry, 0, 0, TAU);
    c.fill();
  };
  c.scale(k, k);
  c.lineCap = "round";
  rect(0, 0, W, H, PAPER);
  c.save();
  c.beginPath();
  c.rect(12, 12, W - 24, H - 24);
  c.clip();
  rect(0, 0, W, H, LAND.land);
  c.fillStyle = LAND.sea;
  c.fill(new Path2D("M-10 210C40 190 60 330 130 340S250 452 330 450H-10Z"));
  line("M-10 196C46 178 70 318 136 328S262 438 350 446", LAND.sand, 9);
  c.fillStyle = LAND.park;
  c.fill(new Path2D("M640 -10C600 60 660 110 740 122V-10Z"));
  PARKS.forEach((p) => rect(p.x, p.y, p.w, p.h, LAND.park));
  rect(604, 290, 98, 82, LAND.park);
  LANES.forEach((path) => line(path, LAND.lane, 7));
  line("M250 270H296M424 270H448M556 354H664", LAND.lane, 14);
  BLOCKS.forEach((b) => rect(b.x - 1, b.y - 1, b.w + 2, b.h + 2, LAND.block));
  oval(50, 108, LAND.sand);
  oval(45, 103, LAND.sea);
  for (const [x, y] of [
    [340, 172],
    [356, 268],
    [338, 236],
    [60, 372],
    [120, 398],
    [40, 330],
  ])
    line(`M${x} ${y}h8v-4h8v4h8`, LAND.ripple, 2);
  // The 404 is printed on the paper before it rises out of it.
  for (const [size, value] of [
    [31, KERB],
    [25, ROAD],
  ] as const) {
    STROKES.forEach(([x0, y0, x1, y1]) => line(`M${x0} ${y0}L${x1} ${y1}`, value, size));
    c.beginPath();
    c.ellipse(ZERO.x, ZERO.y, ZERO.rx, ZERO.ry, 0, 0, TAU);
    c.stroke();
  }
  // A compass.
  c.translate(64, 370);
  rect(-3, -20, 6, 20, RED);
  rect(-3, 0, 6, 20, INK);
  rect(-14, -3, 28, 6, INK);
  c.restore();

  // Every soft edge goes to the nearest colour, which leaves clean pixels.
  const colors = [PAPER, RED, INK, ROAD, KERB, ...Object.values(LAND)].map((value) => {
    c.fillStyle = value;
    c.fillRect(0, 0, 2, 2);
    return [...c.getImageData(0, 0, 1, 1).data];
  });
  rect(0, 0, 4, 4, PAPER);
  const image = c.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    let best = colors[0];
    let least = Infinity;
    for (const at of colors) {
      const far = (at[0] - data[i]) ** 2 + (at[1] - data[i + 1]) ** 2 + (at[2] - data[i + 2]) ** 2;
      if (far < least) [best, least] = [at, far];
    }
    data.set(best, i);
  }
  c.putImageData(image, 0, 0);
}

// ---------------------------------------------------------------- the banner

/** Pixel letters, five wide and seven tall. Each character is one row, read as five bits. */
const LETTERS: Record<string, string> = Object.fromEntries(
  (
    "A erhvhhh,B ujhuhju,C fogggof,D ujhhhju,E vgguggv,F vgguggg,G fogjhpf,H hhhvhhh,I e44444e," +
    "J 7111hre,K hjmsmjh,L ggggggv,M hrvlhhh,N hptnjhh,O erhhhre,P ujhuggg,Q erhhlrf,R ujhukih," +
    "S foge13u,T v444444,U hhhhhre,V hhhrae4,W hhhlvrh,X hre4erh,Y hre4444,Z v364cov," +
    "0 erjlpre,1 4c4444e,2 u31eogv,3 u31e13u,4 iiiv222,5 vgu313u,6 foguhre,7 v136444," +
    "8 ehhehhe,9 erhf13u,. 0000004,! 4444404,? u316404,' 4400000,- 000e000"
  )
    .split(",")
    .map((letter) => letter.split(" ")),
);

/** Writes the words on the cloth and returns how many pixels wide it became. */
function printBanner(canvas: HTMLCanvasElement, words: string) {
  const text = [...words.toUpperCase().slice(0, 24)];
  canvas.width = text.length * 6 + 7;
  canvas.height = 13;
  const c = canvas.getContext("2d")!;
  c.fillStyle = PAPER;
  c.fillRect(0, 0, canvas.width, 13);
  c.fillStyle = RED;
  text.forEach((char, i) => {
    [...(LETTERS[char] ?? "")].forEach((row, y) => {
      for (let x = 0; x < 5; x++)
        if ((parseInt(row, 32) >> (4 - x)) & 1) c.fillRect(4 + i * 6 + x, 3 + y, 1, 1);
    });
  });
  return canvas.width;
}

// ---------------------------------------------------------------- the paper

const COLS = 46;
const ROWS = 28;
const BALL = 0.92;

/** Bumps that run in long straight folds, the way real paper creases. From -0.5 to 0.5. */
const folds = (u: number, v: number, across: number, seed: number) => {
  const x = u * across + v * 1.7;
  const y = v * across * 0.62 - u * 1.3;
  const i = Math.floor(x);
  const j = Math.floor(y);
  const at = (a: number, b: number) => noise(a * 31 + b * 57 + seed) - 0.5;
  return mix(mix(at(i, j), at(i + 1, j), x - i), mix(at(i, j + 1), at(i + 1, j + 1), x - i), y - j);
};

/** A sheet of uneven facets that can be crumpled into a ball and opened again. */
function makeSheet(three: typeof THREE) {
  const spots: { u: number; v: number; n: number[] }[] = [];
  for (let r = 0; r <= ROWS; r++) {
    for (let q = 0; q <= COLS; q++) {
      const id = r * (COLS + 1) + q;
      const nudge = (seed: number, edge: boolean) => (edge ? 0 : (noise(id + seed) - 0.5) * 0.7);
      const u = (q + nudge(0, q === 0 || q === COLS)) / COLS;
      const v = (r + nudge(3000, r === 0 || r === ROWS)) / ROWS;
      const n = [100, 200, 300, 400].map(
        (seed) =>
          folds(u, v, 8, seed) +
          folds(u, v, 17, seed + 50) * 0.5 +
          (noise(id + seed * 90) - 0.5) * 0.14,
      );
      spots.push({ u, v, n });
    }
  }
  const index: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let q = 0; q < COLS; q++) {
      const a = r * (COLS + 1) + q;
      const d = a + COLS + 1;
      if (noise(a + 500) > 0.5) index.push(a, d, a + 1, a + 1, d, d + 1);
      else index.push(a, d, d + 1, a, d + 1, a + 1);
    }
  }
  const at = new Float32Array(spots.length * 3);
  const position = new three.BufferAttribute(at, 3).setUsage(three.DynamicDrawUsage);
  const uv = new Float32Array(spots.flatMap((s) => [s.u, 1 - s.v]));
  const geometry = new three.BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("uv", new three.BufferAttribute(uv, 2));
  geometry.setIndex(index);

  /** `fold` runs from flat (0) to a tight ball (1). The map is on the inside of the ball. */
  const shape = (fold: number) => {
    const f = Math.max(fold, 0.0001);
    const wide = mix(W / 200, Math.PI * BALL, fold) / (Math.PI * f);
    const deep = mix(H / 200, (Math.PI / 2) * BALL, fold) / ((Math.PI / 2) * f);
    const loose = smooth(clamp(fold * 2.6)) * mix(0.95, 0.34, fold);
    spots.forEach(({ u, v, n }, i) => {
      const a = (u * 2 - 1) * Math.PI * f;
      const b = (v * 2 - 1) * (Math.PI / 2) * 0.97 * f;
      const slim = mix(1, Math.cos(b), fold);
      const y = wide * (1 - Math.cos(a) * slim) * mix(0.75, 1, fold);
      // Big folds first, then the small sharp creases on top, which never quite leave the paper.
      const dent = 1 + n[0] * 0.55 * fold;
      at[i * 3] = wide * Math.sin(a) * slim * dent + n[1] * loose * 0.5;
      at[i * 3 + 1] =
        mix(y, BALL + (y - BALL) * dent, fold) + n[3] * (loose * 0.85 + 0.075 * (1 - fold));
      at[i * 3 + 2] = deep * Math.sin(b) * dent + n[2] * loose * 0.5;
    });
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
  };
  return { geometry, shape };
}

// ---------------------------------------------------------------- the scene

/** Pixel pictures: # is red, o is white. */
const PIN = [" ### ", "#####", "##o##", "#####", " ### ", "  #  ", "  #  "];
const CLOUDS = [
  ["    oooo     ", "  oooooooo   ", " ooooooooooo ", "ooooooooooooo"],
  ["   ooo    ", " oooooo oo", "oooooooooo"],
];
const BOAT = ["    o   ", "   oo   ", "  ooo o ", " oooo oo", "    o   ", "########", " ###### "];

interface Moment {
  /** 1 is a ball, 0 is flat. */
  fold: number;
  /** 1 is a standing town. */
  up: number;
  /** How far the car has got. */
  t: number;
  /** 1 is the end of the evening. */
  dusk: number;
  /** How high the ball is. */
  fall: number;
  /** 0 looks from straight above, 1 from the side. */
  view: number;
}

function buildScene(
  three: typeof THREE,
  page: HTMLElement,
  holder: HTMLElement,
  options: LostMap404Options,
) {
  const { color = "#fc4c01" } = options;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  const evening = document.createElement("div");
  evening.style.cssText = `position:absolute;inset:0;opacity:0;background:linear-gradient(to top,${color},transparent 62%)`;

  const renderer = new three.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = three.PCFShadowMap;
  const scene = new three.Scene();
  const camera = new three.PerspectiveCamera(26, 1, 1, 80);
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(thing: T) => {
    trash.push(thing);
    return thing;
  };

  const matte = (value: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
    keep(new three.MeshStandardMaterial({ color: value, roughness: 0.85, ...extra }));
  const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) =>
    new three.BoxGeometry(w, h, d).translate(x, y, z);
  const solid = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    parent: THREE.Object3D,
  ) => {
    const mesh = new three.Mesh(keep(geometry), material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const many = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    count: number,
    parent: THREE.Object3D,
  ) => {
    const mesh = keep(new three.InstancedMesh(keep(geometry), material, count));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };
  const dummy = new three.Object3D();
  const place = (
    mesh: THREE.InstancedMesh,
    i: number,
    [x, y, z]: number[],
    [w, h, d]: number[] = [1, 1, 1],
    turn = 0,
  ) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, turn, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  };
  const tint = (mesh: THREE.InstancedMesh, i: number, value: string) =>
    mesh.setColorAt(i, new three.Color(value));

  const white = matte("#ffffff");
  const cream = matte(CREAM);
  const red = matte(RED, { roughness: 0.55 });
  const gold = matte("#ffc23c", { roughness: 0.5 });
  const dark = matte("#22262e", { roughness: 0.35 });
  const steel = matte("#4a5b70", { roughness: 0.5 });

  /** Builds something from small cubes: where each one goes, and its colour. */
  const cubes = (
    list: [x: number, y: number, z: number, color: string][],
    size: number,
    parent: THREE.Object3D,
  ) => {
    const mesh = many(box(size, size, size), white, list.length, parent);
    list.forEach(([x, y, z, value], i) => {
      place(mesh, i, [x * size, y * size, z * size]);
      tint(mesh, i, value);
    });
    return mesh;
  };
  const picture = (rows: string[], size: number, parent: THREE.Object3D) =>
    cubes(
      rows.flatMap((row, y) =>
        [...row].flatMap((cell, x) =>
          cell === " "
            ? []
            : [
                [
                  x - (row.length - 1) / 2,
                  rows.length - y - 0.5,
                  0,
                  cell === "#" ? RED : PAPER,
                ] as [number, number, number, string],
              ],
        ),
      ),
      size,
      parent,
    );

  // One sun with shadows, and a little light from everywhere else.
  const sky = new three.HemisphereLight("#ffffff", "#f2d9a8", 1.3);
  const sun = new three.DirectionalLight("#ffffff", 2.15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, {
    left: -5.4,
    right: 5.4,
    top: 4.6,
    bottom: -4.6,
    near: 1,
    far: 26,
  });
  scene.add(sky, sun);

  // ---- paper
  const print = document.createElement("canvas");
  printMap(print);
  const map = keep(new three.CanvasTexture(print));
  map.colorSpace = three.SRGBColorSpace;
  map.magFilter = three.NearestFilter;
  map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const sheet = makeSheet(three);
  const paper = new three.Group();
  scene.add(paper);
  solid(sheet.geometry, matte("#ffffff", { map, flatShading: true, roughness: 0.95 }), paper);
  solid(sheet.geometry, matte(PAPER, { flatShading: true, side: three.BackSide }), paper);

  // ---- the raised road
  const DECK = 0.15;
  const town = new three.Group();
  const roads = new three.Group();
  scene.add(town);
  town.add(roads);
  const slab = (shape: THREE.Shape, height: number, material: THREE.Material) =>
    solid(
      new three.ExtrudeGeometry(shape, {
        depth: height,
        bevelEnabled: false,
        curveSegments: 48,
      }).rotateX(-Math.PI / 2),
      material,
      roads,
    );
  const strip = ([x0, y0, x1, y1]: number[], r: number) => {
    const [ax, ay, bx, by] = [px(x0), -pz(y0), px(x1), -pz(y1)];
    const turn = Math.atan2(by - ay, bx - ax);
    const s = new three.Shape();
    s.absarc(bx, by, r, turn - Math.PI / 2, turn + Math.PI / 2, false);
    s.absarc(ax, ay, r, turn + Math.PI / 2, turn + Math.PI * 1.5, false);
    s.closePath();
    return s;
  };
  const ring = (r: number) => {
    const [x, y, rx, ry] = [px(ZERO.x), -pz(ZERO.y), ZERO.rx / 100, ZERO.ry / 100];
    const s = new three.Shape();
    s.absellipse(x, y, rx + r, ry + r, 0, TAU, false, 0);
    const hole = new three.Path();
    hole.absellipse(x, y, rx - r, ry - r, 0, TAU, true, 0);
    s.holes.push(hole);
    return s;
  };
  const kerbSide = matte(KERB);
  const tar = matte(ROAD, { emissive: "#ff8a00", emissiveIntensity: 0 });
  for (const [r, height, material] of [
    [0.155, DECK - 0.022, kerbSide],
    [0.125, DECK, tar],
  ] as const)
    [...STROKES.map((s) => strip(s, r)), ring(r)].forEach((s) => slab(s, height, material));

  const dashes: [x: number, z: number, turn: number][] = STROKES.flatMap(([x0, y0, x1, y1]) => {
    const count = Math.round(Math.hypot(x1 - x0, y1 - y0) / 19);
    const turn = -Math.atan2(y1 - y0, x1 - x0);
    return Array.from({ length: count + 1 }, (_, i): [number, number, number] => [
      px(mix(x0, x1, i / count)),
      pz(mix(y0, y1, i / count)),
      turn,
    ]);
  });
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * TAU;
    dashes.push([
      px(ZERO.x + Math.cos(a) * ZERO.rx),
      pz(ZERO.y + Math.sin(a) * ZERO.ry),
      -Math.atan2(Math.cos(a) * ZERO.ry, -Math.sin(a) * ZERO.rx),
    ]);
  }
  const dashMesh = many(box(0.09, 0.008, 0.018), matte("#fff6dc"), dashes.length, roads);
  dashMesh.castShadow = false;
  dashes.forEach(([x, z, turn], i) => place(dashMesh, i, [x, DECK + 0.004, z], undefined, turn));

  // ---- buildings, all sharing one box so they are cheap to draw
  const WALLS = ["#fff3dc", "#f9cda9", "#f6eedf", "#cfe1ec", "#fadb86", "#ffffff", "#f7b7a3"];
  const ROOFS = ["#ef5b4c", "#d9513f", "#5f86a6", "#f09a3e", "#4fa096"];
  const homes = BLOCKS.map((b, i) => ({
    x: px(b.x + b.w / 2),
    z: pz(b.y + b.h / 2),
    w: b.w / 100,
    d: b.h / 100,
    tall: b.tower ? 0.32 + noise(i + 70) * 0.42 : 0.13 + noise(i + 70) * 0.1,
    tower: b.tower,
    wait: delay(b.x, b.y),
  }));
  const brick = box(1, 1, 1, 0, 0.5, 0);
  const wallMesh = many(brick, white, homes.length, town);
  const roofMesh = many(brick, white, homes.length, town);
  const stepMesh = many(brick, white, homes.length, town);
  homes.forEach((h, i) => {
    const roof = ROOFS[Math.floor(noise(i + 90) * ROOFS.length)];
    tint(wallMesh, i, WALLS[Math.floor(noise(i + 80) * WALLS.length)]);
    tint(roofMesh, i, roof);
    tint(stepMesh, i, roof);
  });

  const panes = homes.flatMap((home, k) => {
    const floors = home.tower ? Math.floor((home.tall - 0.05) / 0.095) : 1;
    return Array.from({ length: floors }, (_, f) =>
      [0, 1, -1].flatMap((side) =>
        [-0.22, 0.22].map((across) => ({
          home,
          side,
          across,
          up: home.tower ? 0.075 + f * 0.095 : 0.07,
          on: noise(k * 31 + f * 7 + side * 3 + across) > 0.45,
        })),
      ),
    ).flat();
  });
  const glow = { emissive: "#ffc24a", emissiveIntensity: 0, roughness: 0.3 };
  const glass = matte("#a9cbdb", glow);
  const lit = panes.filter((p) => p.on);
  const unlit = panes.filter((p) => !p.on);
  const litMesh = many(brick, glass, lit.length, town);
  const unlitMesh = many(brick, matte("#8fb2c6", { roughness: 0.3 }), unlit.length, town);
  litMesh.castShadow = unlitMesh.castShadow = false;

  // ---- trees: a trunk and two blocks of leaves
  const trees = TREES.map((t) => ({ ...t, x: px(t.x), z: pz(t.y), wait: delay(t.x, t.y) }));
  const GREENS = ["#63b561", "#83cb79", "#459a5f"];
  const treeMesh = many(brick, white, trees.length * 3, town);
  trees.forEach((_, i) => {
    tint(treeMesh, i * 3, "#8a5e3c");
    tint(treeMesh, i * 3 + 1, GREENS[i % 3]);
    tint(treeMesh, i * 3 + 2, GREENS[(i + 1) % 3]);
  });

  // ---- things that stand somewhere on the map
  const rises: { group: THREE.Object3D; wait: number }[] = [];
  const stand = ([x, y]: Spot) => {
    const group = new three.Group();
    group.position.set(px(x), 0, pz(y));
    town.add(group);
    rises.push({ group, wait: delay(x, y) });
    return group;
  };

  // ---- home
  const house = stand(HOME);
  solid(box(0.52, 0.3, 0.36, 0, 0.15), cream, house);
  [0.46, 0.34, 0.22, 0.1].forEach((d, i) =>
    solid(box(0.62, 0.062, d, 0, 0.33 + i * 0.062), red, house),
  );
  solid(box(0.075, 0.26, 0.075, 0.16, 0.48, -0.08), matte("#c99572"), house);
  solid(box(0.1, 0.18, 0.02, 0, 0.09, 0.182), matte("#8a5232"), house);
  for (const x of [-0.16, 0.16]) solid(box(0.09, 0.09, 0.02, x, 0.17, 0.182), glass, house);
  const porch = new three.PointLight("#ffc66b", 0, 2.2, 1.6);
  porch.position.set(0, 0.3, 0.42);
  house.add(porch);
  const smoke = Array.from({ length: 5 }, () => solid(box(0.08, 0.08, 0.08), white, house));

  // ---- giant wheel
  const fair = stand(WHEEL);
  for (const z of [-0.07, 0.07])
    for (const x of [-0.24, 0.24]) {
      const pole = solid(box(0.026, Math.hypot(x, 0.62), 0.026), steel, fair);
      pole.position.set(x / 2, 0.31, z);
      pole.rotation.z = Math.atan2(x, 0.62);
    }
  const wheel = new three.Group();
  wheel.position.y = 0.62;
  fair.add(wheel);
  const rim = many(box(0.062, 0.03, 0.12), red, 48, wheel);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    dummy.position.set(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0);
    dummy.rotation.set(0, 0, a + Math.PI / 2);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    rim.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < 6; i++)
    solid(box(0.012, 0.92, 0.05), cream, wheel).rotation.z = (i / 6) * Math.PI;
  solid(box(0.08, 0.08, 0.17), steel, wheel);
  const cabins = Array.from({ length: 12 }, (_, i) => {
    const cabin = solid(box(0.09, 0.08, 0.14, 0, -0.055), matte(ROOFS[i % ROOFS.length]), wheel);
    cabin.position.set(Math.cos((i / 12) * TAU) * 0.46, Math.sin((i / 12) * TAU) * 0.46, 0);
    return cabin;
  });

  // ---- pin, boat, clouds and balloons, all made of cubes
  const pin = stand(START);
  picture(PIN, 0.066, pin);
  const boat = stand([ZERO.x, ZERO.y]);
  picture(BOAT, 0.045, boat);
  const floating = (spot: Spot, tall: number, build: (body: THREE.Group) => void) => {
    const body = new three.Group();
    stand(spot).add(body);
    build(body);
    return { body, tall, seed: spot[0] };
  };
  const clouds = [
    floating([110, 24], 0.86, (body) => picture(CLOUDS[0], 0.06, body)),
    floating([540, 22], 0.84, (body) => picture(CLOUDS[1], 0.06, body)),
  ];
  const balloon = (stripe: string) => (body: THREE.Group) => {
    const list: [number, number, number, string][] = [];
    [1.5, 2.5, 3.5, 4, 4, 4, 3.5, 2.5].forEach((r, y) => {
      for (let x = -3; x <= 3; x++)
        for (let z = -3; z <= 3; z++) {
          const far = Math.hypot(x, z);
          if (far <= r && (far > r - 1.6 || y === 7))
            list.push([x, y + 3, z, Math.abs(x) % 2 ? stripe : "#fff3dc"]);
        }
    });
    for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) list.push([x, -0.6, z, "#a46b3e"]);
    cubes(list, 0.066, body);
    for (const x of [-0.06, 0.06])
      for (const z of [-0.06, 0.06]) solid(box(0.008, 0.2, 0.008, x, 0.08, z), steel, body);
  };
  const balloons = [
    floating([30, 402], 0.75, balloon(RED)),
    floating([622, 176], 0.95, balloon(TEAL)),
  ];

  // ---- the way home, measured once
  const road = document.createElementNS("http://www.w3.org/2000/svg", "path");
  road.setAttribute("d", ROUTE);
  const long = road.getTotalLength();
  const walk = Array.from({ length: 601 }, (_, i) => {
    const p = road.getPointAtLength((long * i) / 600);
    return [px(p.x), pz(p.y)];
  });
  const along = (t: number) => {
    const n = clamp(t) * 600;
    const i = Math.min(Math.floor(n), 599);
    return [mix(walk[i][0], walk[i + 1][0], n - i), mix(walk[i][1], walk[i + 1][1], n - i)];
  };

  // ---- lamps
  const bulb = matte("#fff6dc", { emissive: "#ffc24a", emissiveIntensity: 0 });
  for (let i = 0; i < 12; i++) {
    const t = (i + 0.5) / 12;
    const [ax, az] = along(t - 0.004);
    const [bx, bz] = along(t + 0.004);
    const aside = (i % 2 ? 0.2 : -0.2) / (Math.hypot(bx - ax, bz - az) || 1);
    const lamp = stand([
      (ax - (bz - az) * aside) * 100 + W / 2,
      (az + (bx - ax) * aside) * 100 + H / 2,
    ]);
    solid(box(0.016, 0.3, 0.016, 0, 0.15), steel, lamp);
    solid(box(0.045, 0.045, 0.045, 0, 0.31), bulb, lamp);
  }

  // ---- car
  const car = new three.Group();
  const shell = new three.Group();
  town.add(car);
  car.add(shell);
  const front = matte("#fff6d0", { emissive: "#ffe08a", emissiveIntensity: 0.2 });
  const rear = matte("#8a1218", { emissive: "#ff2a2a", emissiveIntensity: 0.2 });
  solid(box(0.36, 0.075, 0.18, 0, 0.078), red, shell);
  solid(box(0.2, 0.07, 0.155, -0.02, 0.148), dark, shell);
  solid(box(0.17, 0.022, 0.16, -0.02, 0.19), red, shell);
  for (const z of [-0.062, 0.062]) {
    solid(box(0.012, 0.03, 0.036, 0.181, 0.085, z), front, shell);
    solid(box(0.012, 0.026, 0.04, -0.181, 0.088, z), rear, shell);
  }
  const wheels = [0.11, -0.11].flatMap((x) =>
    [0.085, -0.085].map((z) => {
      const axle = new three.Group();
      axle.position.set(x, 0.042, z);
      car.add(axle);
      const tyre = new three.CylinderGeometry(0.044, 0.044, 0.036, 8).rotateX(Math.PI / 2);
      return { axle, tyre: solid(tyre, dark, axle) };
    }),
  );
  const beam = new three.SpotLight("#ffe3a0", 0, 2.6, 0.5, 0.7, 1.2);
  beam.position.set(0.15, 0.12, 0);
  beam.target.position.set(1.4, -0.12, 0);
  car.add(beam, beam.target);

  // ---- the trail of pixels it leaves
  const trail = many(box(0.05, 0.012, 0.05), red, Math.floor((long - 14) / 13) + 1, town);
  const trailLength = trail.count;
  trail.castShadow = false;
  for (let i = 0; i < trailLength; i++) {
    const [x, z] = along((i * 13) / long);
    place(trail, i, [x, DECK + 0.012, z]);
  }

  // ---- plane with its banner
  const plane = new three.Group();
  town.add(plane);
  solid(box(0.5, 0.14, 0.14), red, plane);
  solid(box(0.12, 0.09, 0.09, -0.3), red, plane);
  for (const y of [-0.06, 0.14]) solid(box(0.15, 0.02, 0.8, 0.08, y), gold, plane);
  for (const z of [-0.27, 0.27]) solid(box(0.016, 0.2, 0.016, 0.08, 0.04, z), steel, plane);
  solid(box(0.1, 0.016, 0.28, -0.32, 0.03), gold, plane);
  solid(box(0.1, 0.15, 0.016, -0.32, 0.1), gold, plane);
  solid(box(0.09, 0.07, 0.09, -0.06, 0.09), dark, plane);
  const prop = solid(box(0.014, 0.32, 0.035), cream, plane);
  prop.position.x = 0.26;
  const words = document.createElement("canvas");
  let cloth: THREE.PlaneGeometry | undefined;
  let clothRest: ArrayLike<number> = [];
  let clothWide = 0;
  let written = "";
  let wordMap: THREE.CanvasTexture | undefined;
  const banner = new three.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(
    undefined,
    matte("#ffffff", { side: three.DoubleSide }),
  );
  banner.castShadow = true;
  town.add(banner);
  const rope = solid(box(0.46, 0.008, 0.008), steel, town);
  const write = (text: string) => {
    written = text;
    clothWide = printBanner(words, text) * 0.029;
    cloth?.dispose();
    wordMap?.dispose();
    cloth = new three.PlaneGeometry(clothWide, 13 * 0.029, 60, 4);
    clothRest = cloth.attributes.position.array.slice();
    wordMap = new three.CanvasTexture(words);
    wordMap.colorSpace = three.SRGBColorSpace;
    wordMap.magFilter = three.NearestFilter;
    wordMap.anisotropy = 8;
    banner.geometry = cloth;
    banner.material.map = wordMap;
    banner.material.needsUpdate = true;
  };

  // ---- scraps of paper, thrown when the car gets home or when somebody clicks
  const SCRAPS = 480;
  const scrapMesh = many(
    new three.PlaneGeometry(0.06, 0.06),
    matte("#ffffff", { side: three.DoubleSide }),
    SCRAPS,
    scene,
  );
  scrapMesh.receiveShadow = false;
  const scraps: ({ born: number; from: number[]; push: number[]; seed: number } | null)[] =
    Array(SCRAPS).fill(null);
  for (let i = 0; i < SCRAPS; i++) {
    tint(scrapMesh, i, [RED, PAPER, TEAL, "#ff8a3c", "#ffe27a", "#f7a8b8"][i % 6]);
    place(scrapMesh, i, [0, -50, 0], [0, 0, 0]);
  }
  let nextScrap = 0;
  const toss = (from: number[], count: number, power: number, born: number) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const out = Math.sqrt(Math.random()) * power * 0.75;
      const push = [Math.cos(a) * out, power * (0.9 + Math.random() * 0.9), Math.sin(a) * out];
      scraps[nextScrap] = { born, from, push, seed: Math.random() * 1000 };
      nextScrap = (nextScrap + 1) % SCRAPS;
    }
  };

  // ---------------------------------------------------------------- moving it

  let wide = 1;
  let high = 1;
  let room = 0.7;
  let sharp = 2;
  const resize = () => {
    wide = Math.max(page.clientWidth, 1);
    high = Math.max(page.clientHeight, 1);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, sharp));
    renderer.setSize(wide, high, false);
    camera.aspect = wide / high;
    // The town sits between the words above it and the buttons below it.
    const words = holder.nextElementSibling as HTMLElement | null;
    const buttons = page.lastElementChild as HTMLElement;
    const top = words ? words.offsetTop + words.offsetHeight : 0;
    const bottom = buttons !== words && buttons.offsetHeight ? buttons.offsetTop : high;
    room = clamp((bottom - top - 24) / high, 0.4, 0.86);
    camera.setViewOffset(wide, high, 0, high / 2 - (top + bottom) / 2, wide, high);
  };

  const look = { x: 0, y: 0, aimX: 0, aimY: 0, spin: 0, spinTo: 0 };
  const day = new three.Color("#ffffff");
  const dim = new three.Color("#ffb377");
  let built = -1;
  let creased = -1;

  const raise = (up: number) => {
    const grow = (wait: number) => Math.max(spring(clamp(up * 2.1 - wait)), 0.001);
    homes.forEach((h, i) => {
      const g = grow(h.wait);
      const top = h.tall * g;
      place(wallMesh, i, [h.x, -0.03, h.z], [h.w, top + 0.03, h.d]);
      // Houses get a stepped roof. Towers get a flat one with a small box on it.
      const [low, step] = h.tower ? [0.02, 0.05] : [0.04, 0.045];
      const [w, d] = h.tower ? [0.4, 0.4] : [1.1, 0.5];
      place(roofMesh, i, [h.x, top, h.z], [h.w * 1.1, low * g, h.d * 1.1]);
      place(stepMesh, i, [h.x, top + low * g, h.z], [h.w * w, step * g, h.d * d]);
    });
    for (const [mesh, list] of [
      [litMesh, lit],
      [unlitMesh, unlit],
    ] as const)
      list.forEach(({ home: h, side, across, up: y }, i) => {
        const g = grow(h.wait);
        const at = side
          ? [h.x + (side * h.w) / 2, y * g, h.z + across * h.d]
          : [h.x + across * h.w, y * g, h.z + h.d / 2];
        const size = side ? [0.008, 0.042 * g, h.d * 0.24] : [h.w * 0.24, 0.042 * g, 0.008];
        place(mesh, i, at, size);
      });
    trees.forEach((t, i) => {
      const g = grow(t.wait) * t.size;
      place(treeMesh, i * 3, [t.x, 0, t.z], [0.025 * g, 0.08 * g, 0.025 * g]);
      place(treeMesh, i * 3 + 1, [t.x, 0.07 * g, t.z], [0.12 * g, 0.09 * g, 0.12 * g]);
      place(treeMesh, i * 3 + 2, [t.x, 0.16 * g, t.z], [0.07 * g, 0.06 * g, 0.07 * g]);
    });
    for (const mesh of [wallMesh, roofMesh, stepMesh, litMesh, unlitMesh, treeMesh])
      mesh.instanceMatrix.needsUpdate = true;
    rises.forEach(({ group, wait }) => group.scale.setScalar(grow(wait)));
    roads.scale.y = Math.max(spring(clamp(up * 1.5)), 0.001);
  };

  const drive = (t: number, up: number, time: number) => {
    // It looks a little way ahead, so it leans smoothly into bends.
    const [x, z] = along(t);
    const [ax, az] = along(t + 0.016);
    const [bx, bz] = along(t - 0.016);
    const [fx, fz] = along(t + 0.05);
    const heading = -Math.atan2(az - bz, ax - bx);
    const turn = -Math.atan2(fz - z, fx - x) - heading;
    const bend = t < 0.95 ? Math.atan2(Math.sin(turn), Math.cos(turn)) : 0;
    const deck = mix(DECK * roads.scale.y, 0.02, smooth(part(t, 0.9, 0.95)));
    car.position.set(x, deck + 0.004, z);
    car.rotation.y = heading;
    car.scale.setScalar(Math.max(spring(clamp(up * 2 - 0.2)), 0.001));
    shell.rotation.x = clamp(bend, -0.6, 0.6) * 0.16;
    shell.position.y = t > 0 && t < 1 ? Math.sin(time * 21) * 0.0016 : 0;
    wheels.forEach(({ axle, tyre }, i) => {
      axle.rotation.y = i < 2 ? clamp(bend, -0.5, 0.5) : 0;
      tyre.rotation.z = -(t * long) / 100 / 0.044;
    });
    trail.count = clamp(Math.ceil((t * long - 16) / 13), 0, trailLength);
    trail.visible = trail.count > 0;
    return [x, z];
  };

  const fly = (flight: number, time: number) => {
    plane.visible = banner.visible = rope.visible = flight > 0 && flight < 1;
    if (!plane.visible || !cloth) return;
    const x = mix(-6.5, 7.8 + clothWide, flight);
    const z = -2.45;
    const sway = (back: number) => 0.72 + Math.sin(time * 1.1 - back * 0.7) * 0.07;
    plane.position.set(x, sway(0), z);
    plane.rotation.set(Math.sin(time * 0.9) * 0.14, 0, Math.cos(time * 1.1) * 0.05);
    prop.rotation.x = time * 38;
    const at = cloth.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const back = clothWide / 2 - clothRest[i * 3];
      const loose = 0.35 + back * 0.4;
      const wave = Math.sin(time * 6 - back * 4) * 0.018 * loose;
      at.setY(i, clothRest[i * 3 + 1] + sway(0.75 + back) - sway(0.75) + wave);
      at.setZ(i, Math.sin(time * 5.2 - back * 3.4) * 0.075 * loose);
    }
    at.needsUpdate = true;
    cloth.computeVertexNormals();
    banner.position.set(x - 0.75 - clothWide / 2, sway(0.75), z);
    rope.position.set(x - 0.53, (sway(0.3) + sway(0.75)) / 2, z);
  };

  const flutter = (time: number) => {
    let flying = false;
    scraps.forEach((s, i) => {
      if (!s) return;
      flying = true;
      const age = time - s.born;
      if (age > 5) {
        scraps[i] = null;
        place(scrapMesh, i, [0, -50, 0], [0, 0, 0]);
        return;
      }
      const drag = (1 - Math.exp(-2.4 * age)) / 2.4;
      const { from, push, seed } = s;
      dummy.position.set(
        from[0] + push[0] * drag + Math.sin(age * 3 + seed) * 0.1 * age,
        from[1] + push[1] * drag - 0.62 * (age - drag),
        from[2] + push[2] * drag + Math.cos(age * 2.6 + seed) * 0.08 * age,
      );
      dummy.rotation.set(age * (3 + (seed % 3)), age * 2 + seed, age * (2 + (seed % 2)));
      dummy.scale.setScalar(clamp(age * 12) * (1 - part(age, 4.2, 5)));
      dummy.updateMatrix();
      scrapMesh.setMatrixAt(i, dummy.matrix);
    });
    scrapMesh.visible = flying;
    if (flying) scrapMesh.instanceMatrix.needsUpdate = true;
  };

  /** Puts everything where it belongs at this moment, and draws it. */
  const draw = ({ fold, up, t, dusk, fall, view }: Moment, time: number, dt: number) => {
    const { banner: text = "Page not found" } = options;
    if (text !== written) write(text);
    if (Math.abs(fold - creased) > 0.00001) sheet.shape((creased = fold));
    paper.position.y = fall;
    paper.rotation.set(fall * 0.5, fold * 0.9 + fall * 0.4, 0);

    town.visible = up > 0.001;
    if (town.visible && up !== built) raise((built = up));
    const [x, z] = drive(t, up, time);
    fly(part(t, 0.03, 0.7), time);
    flutter(time);

    wheel.rotation.z = time * 0.32;
    cabins.forEach((cabin) => (cabin.rotation.z = -time * 0.32));
    boat.position.x = px(ZERO.x) + Math.sin(time * 0.45) * 0.1;
    boat.rotation.z = Math.sin(time * 1.4) * 0.05;
    pin.position.y =
      DECK * roads.scale.y + Math.abs(Math.sin(time * 2.6)) * 0.07 * (1 - part(t, 0, 0.04));
    pin.rotation.y = Math.sin(time * 0.8) * 0.5;
    balloons.forEach(({ body, tall, seed }) => {
      const bob = Math.sin(time * 0.7 + seed) * 0.06;
      body.position.set(Math.sin(time * 0.35 + seed) * 0.08, tall + bob, 0);
      body.rotation.y = time * 0.15 + seed;
    });
    clouds.forEach(({ body, tall, seed }) =>
      body.position.set(Math.sin(time * 0.12 + seed) * 0.4, tall, 0),
    );
    smoke.forEach((puff, i) => {
      const age = (time * 0.32 + i / 5) % 1;
      puff.position.set(0.16 + age * 0.18, 0.62 + age * 0.62, -0.08);
      puff.scale.setScalar(Math.max(Math.sin(age * Math.PI) * part(t, 0.93, 1), 0.001));
    });

    // The light goes from noon to a low, warm evening.
    const on = smooth(part(dusk, 0.35, 0.95));
    sun.color.copy(day).lerp(dim, dusk);
    sun.intensity = mix(2.15, 2.5, dusk);
    sun.position.set(mix(-4, -8.5, dusk), mix(9, 5, dusk), mix(3.4, 5, dusk));
    sky.intensity = mix(1.3, 1, dusk);
    glass.emissiveIntensity = on * 1.3;
    bulb.emissiveIntensity = on * 1.6;
    tar.emissiveIntensity = on * 0.28;
    front.emissiveIntensity = 0.2 + on;
    rear.emissiveIntensity = 0.2 + on * 1.4;
    beam.intensity = on * 2.4 * (t < 1 ? 1 : 0.4);
    porch.intensity = on * 0.7 * smooth(part(t, 0.88, 1));
    evening.style.opacity = String(dusk * 0.34);

    // The camera glides from straight above to a low three-quarter view, then follows the car.
    const ease = 1 - Math.exp(-dt * 5);
    look.x += (look.aimX - look.x) * ease;
    look.y += (look.aimY - look.y) * ease;
    look.spin += (look.spinTo - look.spin) * ease;
    const chase = Math.sin(glide(t) * Math.PI) * view;
    const pitch = mix(1.45, 0.74, view) - chase * 0.05 + look.y * 0.12 * view;
    const yaw = view * (mix(-0.34, 0.3, glide(t)) + look.x * 0.3 + look.spin);
    const lens = Math.tan((camera.fov * Math.PI) / 360);
    const far =
      Math.max(
        mix(3.85, 4.45, view) / (lens * camera.aspect),
        mix(2.4, 2.25, view) / (lens * room),
      ) *
        (1 - chase * 0.07) +
      0.4;
    const at = [
      x * chase * 0.42,
      mix(fold * BALL, 0.2, view),
      z * chase * 0.3 + mix(0, -0.12, view),
    ];
    camera.position.set(
      at[0] + Math.sin(yaw) * Math.cos(pitch) * far,
      at[1] + Math.sin(pitch) * far,
      at[2] + Math.cos(yaw) * Math.cos(pitch) * far,
    );
    camera.lookAt(at[0], at[1], at[2]);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };

  holder.replaceChildren(evening, canvas);
  resize();

  return {
    look,
    draw,
    resize,
    /** Throws paper from a place on the screen, given as fractions of the scene. */
    tossAt(x: number, y: number, time: number) {
      const ray = new three.Raycaster();
      ray.setFromCamera(new three.Vector2(x * 2 - 1, 1 - y * 2), camera);
      const spot = ray.ray.at(camera.position.length() * 0.93, new three.Vector3());
      toss(spot.toArray(), 60, 1.7, time);
    },
    /** Throws paper over the house, the wheel and the first four. */
    cheer(time: number) {
      toss([px(HOME[0]), 0.5, pz(HOME[1])], 180, 3.4, time);
      toss([px(WHEEL[0]), 0.6, pz(WHEEL[1])], 100, 3, time);
      toss([px(120), 0.3, pz(200)], 80, 3, time);
    },
    /** On a slow machine, trades a little sharpness for smooth motion. */
    soften() {
      if (sharp <= 1) return;
      sharp = sharp > 1.5 ? 1.5 : 1;
      resize();
    },
    dispose() {
      trash.forEach((thing) => thing.dispose());
      cloth?.dispose();
      wordMap?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

// ---------------------------------------------------------------- the timeline

/** When each thing happens, in seconds. */
const OPEN = 0.75;
const RISE = 2.95;
const LEAVE = 4.7;

/** The ball drops in and bounces, opens in three soft tugs, and the town comes up. */
function momentAt(s: number, driven: number): Moment {
  const d = s / 0.7;
  const hop = (d - 0.62) / 0.38;
  const o = clamp((s - OPEN) / 2.1);
  const t = glide(driven) * 0.55 + driven * 0.45;
  return {
    fold: 1 - glide(o - (Math.sin(o * TAU * 3) / (TAU * 3)) * 0.55),
    fall: d >= 1 ? 0 : d < 0.62 ? 5.5 * (1 - (d / 0.62) ** 2) : 2 * hop * (1 - hop),
    up: part(s, RISE, RISE + 2.2),
    t,
    dusk: smooth(part(t, 0.12, 0.92)),
    view: glide(part(s, RISE - 0.35, RISE + 2.2)),
  };
}
/** The town sinks, and the map is scrunched back into a ball. */
function packingAt(s: number, t: number): Moment {
  return {
    fold: glide(part(s, 0.55, 1.75)),
    fall: 0,
    up: 1 - smooth(part(s, 0, 0.7)),
    t,
    dusk: smooth(part(t, 0.12, 0.92)) * (1 - part(s, 0.3, 1.5)),
    view: 1 - glide(part(s, 0.2, 1.7)),
  };
}

/**
 * Brings the map to life. `page` holds an empty element marked `data-scene`, and a <button> that
 * plays it again. Options are read as it goes. Returns a function that removes everything.
 */
function mountLostMap404(page: HTMLElement, options: LostMap404Options = {}): () => void {
  const holder = page.querySelector<HTMLElement>("[data-scene]")!;
  const again = page.querySelector("button");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let scene: ReturnType<typeof buildScene> | undefined;
  let started = false;
  let gone = false;
  let frame = 0;
  let last = 0;
  // Time only passes while the scene is on the screen and not paused.
  let time = 0;
  let began = 0;
  let driven = 0;
  let packing = -1;
  let t = 0;
  let cheered = false;
  let frames = 0;
  let slow = 0;

  /** The printed map on its own: before the scene starts, or where there is no 3D. */
  function showFlat() {
    const flat = document.createElement("canvas");
    printMap(flat);
    flat.style.cssText =
      "position:absolute;left:50%;top:50%;width:min(80%,640px);max-height:52%;object-fit:contain;transform:translate(-50%,-50%);image-rendering:pixelated";
    holder.replaceChildren(flat);
  }

  /** One picture of the end, for people who asked for less motion. */
  function still() {
    scene?.draw({ fold: 0, fall: 0, up: 1, t: 1, dusk: 1, view: 1 }, 2, 1);
  }

  async function load() {
    if (started) return;
    started = true;
    try {
      const three = await import("three");
      if (gone) return;
      scene = buildScene(three, page, holder, options);
      if (calm) still();
    } catch (error) {
      if (gone) return;
      console.warn("Lost map 404 is showing the flat map, because 3D isn’t available.", error);
      page.dataset.phase = "flat";
      if (again) again.hidden = true;
      showFlat();
    }
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (options.paused) {
      last = 0;
      if (!holder.firstChild) showFlat();
      return;
    }
    load();
    if (!scene) return;

    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    time += dt;
    if (packing >= 0) {
      const s = time - packing;
      scene.draw(packingAt(s, t), time, dt);
      if (s > 1.85) {
        packing = -1;
        began = time - OPEN;
        driven = 0;
        cheered = false;
      }
    } else {
      if (time - began > LEAVE) driven = clamp(driven + dt / Math.max(options.duration ?? 10, 1));
      const moment = momentAt(time - began, driven);
      t = moment.t;
      if (t >= 1 && !cheered) {
        cheered = true;
        scene.cheer(time);
      }
      scene.draw(moment, time, dt);
    }
    page.dataset.phase =
      packing >= 0 ? "packing" : driven >= 1 ? "home" : driven > 0 ? "driving" : "opening";

    if (dt > 0.024) slow++;
    if (++frames === 50) {
      if (slow > 28) scene.soften();
      frames = slow = 0;
    }
  }

  function replay() {
    if (!scene || packing >= 0) return;
    scene.look.spinTo = 0;
    // Before the town is up, there is nothing to pack away.
    if (time - began < RISE) began = time;
    else packing = time;
  }

  // Move to look around, drag to turn the town, click to throw paper.
  let grab: { x: number; y: number; spin: number; moved: boolean } | null = null;
  const where = (e: PointerEvent) => {
    const { left, top, width, height } = page.getBoundingClientRect();
    return { x: (e.clientX - left) / width, y: (e.clientY - top) / height };
  };
  function down(e: PointerEvent) {
    if (!scene || (e.target as Element).closest("a, button")) return;
    grab = { x: e.clientX, y: e.clientY, spin: scene.look.spinTo, moved: false };
  }
  function move(e: PointerEvent) {
    if (!scene) return;
    const { look } = scene;
    if (e.pointerType !== "touch") {
      const at = where(e);
      look.aimX = at.x - 0.5;
      look.aimY = at.y - 0.5;
    }
    if (!grab) return;
    if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) > 6) grab.moved = true;
    if (grab.moved) look.spinTo = clamp(grab.spin - (e.clientX - grab.x) * 0.005, -0.6, 0.6);
  }
  function up(e: PointerEvent) {
    if (scene && grab && !grab.moved) {
      const at = where(e);
      scene.tossAt(at.x, at.y, time);
    }
    grab = null;
  }
  function leave() {
    grab = null;
    if (scene) scene.look.aimX = scene.look.aimY = 0;
  }

  const sizes = new ResizeObserver(() => {
    scene?.resize();
    if (calm) still();
  });
  const sight = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    last = 0;
    if (!entry.isIntersecting) return;
    if (calm) load();
    else frame = requestAnimationFrame(tick);
  });
  sizes.observe(page);
  sight.observe(page);
  if (calm && again) again.hidden = true;
  if (!calm) {
    again?.addEventListener("click", replay);
    page.addEventListener("pointerdown", down);
    page.addEventListener("pointermove", move);
    page.addEventListener("pointerup", up);
    page.addEventListener("pointercancel", leave);
    page.addEventListener("pointerleave", leave);
  }

  return () => {
    gone = true;
    cancelAnimationFrame(frame);
    sizes.disconnect();
    sight.disconnect();
    again?.removeEventListener("click", replay);
    page.removeEventListener("pointerdown", down);
    page.removeEventListener("pointermove", move);
    page.removeEventListener("pointerup", up);
    page.removeEventListener("pointercancel", leave);
    page.removeEventListener("pointerleave", leave);
    scene?.dispose();
    holder.replaceChildren();
    if (again) again.hidden = false;
    delete page.dataset.phase;
  };
}

/* React */

export function LostMap404({
  title = "This page isn’t on the map",
  message = "Error 404. Don’t worry, we know the way home.",
  homeHref = "/",
  homeLabel = "Take me home",
  replayLabel = "Drive again",
  className,
  style,
  banner,
  duration,
  paused,
  color,
}: LostMap404Options & {
  title?: string;
  message?: string;
  homeHref?: string;
  homeLabel?: string;
  replayLabel?: string;
  className?: string;
  /** It fills the window unless you set another `minHeight` or `height`. */
  style?: CSSProperties;
}) {
  const page = useRef<HTMLElement>(null);
  // The scene reads this as it goes, so new settings don't start it again.
  const live = useRef<LostMap404Options>({});
  useEffect(() => {
    Object.assign(live.current, { banner, duration, paused, color });
  });
  useEffect(() => mountLostMap404(page.current!, live.current), [color]);
  return (
    <section
      ref={page}
      data-slot="lost-map-404"
      className={className}
      style={{
        position: "relative",
        isolation: "isolate",
        containerType: "inline-size",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        boxSizing: "border-box",
        minHeight: "100dvh",
        padding: "28px 20px",
        overflow: "hidden",
        background: "#000",
        color: "#eee",
        textAlign: "center",
        touchAction: "pan-y",
        userSelect: "none",
        WebkitUserSelect: "none",
        ...style,
      }}
    >
      <div
        data-scene=""
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, zIndex: -1 }}
      />
      <header style={{ pointerEvents: "none" }}>
        <h1
          style={{
            margin: 0,
            padding: 0,
            font: "inherit",
            fontWeight: 500,
            fontSize: "clamp(24px, 5cqi, 52px)",
            lineHeight: 1.05,
            letterSpacing: "-0.025em",
            textWrap: "balance",
          }}
        >
          {title}
        </h1>
        <p
          style={{
            margin: "10px 0 0",
            fontSize: 16,
            fontWeight: 400,
            lineHeight: 1.4,
            letterSpacing: 0,
            color: "inherit",
            opacity: 0.75,
            textWrap: "balance",
          }}
        >
          {message}
        </p>
      </header>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: 8,
          fontSize: 16,
          fontWeight: 500,
          lineHeight: "48px",
          letterSpacing: 0,
        }}
      >
        <a
          href={homeHref}
          style={{
            padding: "0 24px",
            background: color ?? "#fc4c01",
            color: "#000",
            textDecoration: "none",
          }}
        >
          {homeLabel}
        </a>
        <button
          type="button"
          style={{
            padding: "0 16px",
            border: 0,
            background: "none",
            color: "inherit",
            font: "inherit",
            letterSpacing: "inherit",
            textDecoration: "underline",
            textDecorationThickness: 1,
            textUnderlineOffset: 5,
            cursor: "pointer",
          }}
        >
          {replayLabel}
        </button>
      </div>
    </section>
  );
}
