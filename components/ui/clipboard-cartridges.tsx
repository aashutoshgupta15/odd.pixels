"use client";

// Clipboard cartridges from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type * as THREE from "three";

export interface ClipboardCartridgesOptions {
  /** What is in the rack, the newest first. A new list replaces the one that is there. */
  clips?: string[];
  /** How many cartridges there is room for, up to 6. A narrow box has room for 3. */
  keep?: number;
  /** Gets the text of a cartridge that was pushed in. Without it, the text goes to where people were writing. */
  onPaste?: (text: string) => void;
  /** Hears every copy on the page, or only the ones inside. */
  everywhere?: boolean;
  sound?: boolean;
  /** Holds everything still. */
  paused?: boolean;
}

type Three = typeof THREE;
type V3 = [number, number, number];
type Pair = [number, number];

const ORANGE = "#FF6A1F";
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

const isColor = (text: string) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(text);
const isLink = (text: string) => /^(https?:\/\/|www\.)\S+$/i.test(text);
/** Words in rows that are not wider than this. A long word is cut. */
function wrap(pen: CanvasRenderingContext2D, words: string, wide: number) {
  const fits = (text: string) => pen.measureText(text.trimEnd()).width <= wide;
  const rows = [""];
  for (let word of words.split(/(?<=[ /\-.@])/)) {
    while (!fits(word)) {
      let i = word.length;
      while (i > 1 && !fits(word.slice(0, i))) i--;
      if (rows[rows.length - 1]) rows.push("");
      rows[rows.length - 1] = word.slice(0, i);
      rows.push("");
      word = word.slice(i);
    }
    if (!fits(rows[rows.length - 1] + word)) rows.push("");
    rows[rows.length - 1] += word;
  }
  return rows;
}
/** The label of a cartridge: what kind of thing it is, and its first words. */
const label = (three: Three, clip: string, face: string) =>
  drawn(three, 512, 640, (pen) => {
    const ink = "#141210";
    const text = clip.slice(0, 200).trim().replace(/\s+/g, " ");
    pen.lineCap = pen.lineJoin = "round";
    pen.lineWidth = 19;
    pen.strokeStyle = ink;
    if (isColor(text)) {
      pen.fillStyle = text;
      pen.beginPath();
      pen.roundRect(46, 50, 420, 300, 44);
      pen.fill();
      pen.fillStyle = ink;
      pen.font = `800 92px ${face}`;
      pen.fillText(text.toUpperCase(), 40, 490, 432);
      return;
    }
    pen.fillStyle = ink;
    if (isLink(text))
      for (const [x, y] of [
        [84, 106],
        [140, 72],
      ]) {
        pen.save();
        pen.translate(x, y);
        pen.rotate(-0.55);
        pen.beginPath();
        pen.roundRect(-42, -22, 84, 44, 22);
        pen.stroke();
        pen.restore();
      }
    else {
      pen.beginPath();
      for (const [y, w] of [
        [60, 128],
        [96, 128],
        [132, 76],
      ]) {
        pen.moveTo(52, y);
        pen.lineTo(52 + w, y);
      }
      pen.stroke();
    }
    pen.font = `800 88px ${face}`;
    pen.letterSpacing = "-2.5px";
    const words = isLink(text) ? text.replace(/^(https?:\/\/)?(www\.)?/i, "") : text;
    const rows = wrap(pen, words, 436);
    if (rows.length > 4) rows[3] = `${rows[3].trimEnd().slice(0, -1)}…`;
    rows.slice(0, 4).forEach((row, i) => pen.fillText(row.trimEnd(), 40, 262 + i * 98));
  });

// ---------------------------------------------------------------- the photo studio

const [EYE, LOOK, FOV]: [V3, V3, number] = [[-2.6, 10.6, 15.5], [-0.05, 0.62, 0.35], 24];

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
  const plastic = () =>
    new three.MeshPhysicalMaterial({
      color: "#f1eeea",
      map: shade,
      roughness: 0.42,
      clearcoat: 0.22,
      clearcoatRoughness: 0.4,
      sheen: 0.25,
      sheenRoughness: 0.6,
      sheenColor: new three.Color("#ffffff"),
    });
  /** A braided cable through these points. */
  const cable = (points: V3[]) => {
    const curve = new three.CatmullRomCurve3(points.map((p) => new three.Vector3(...p)));
    const braid = drawn(three, 64, 64, (pen) => {
      pen.fillStyle = "#4a4948";
      pen.fillRect(0, 0, 64, 64);
      for (const [x, y] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        pen.save();
        pen.translate(16 + x * 32, 16 + y * 32);
        pen.rotate((x + y) % 2 ? 0.75 : -0.75);
        pen.fillStyle = "#8b8a88";
        pen.fillRect(-19, -8, 38, 6.4);
        pen.fillStyle = "#787775";
        pen.fillRect(-19, 1, 38, 6.4);
        pen.restore();
      }
    });
    braid.wrapS = braid.wrapT = three.RepeatWrapping;
    braid.repeat.set(Math.round(curve.getLength() * 7), 5);
    const look = { map: braid, bumpMap: braid, bumpScale: 2, roughness: 0.7, color: "#d8d6d2" };
    const tube = new three.TubeGeometry(curve, 160, 0.105, 14);
    const m = new three.Mesh(tube, new three.MeshStandardMaterial(look));
    m.castShadow = m.receiveShadow = true;
    return m;
  };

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
    scene,
    camera,
    black,
    plastic,
    cable,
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

// ---------------------------------------------------------------- the dock and its cartridges

type Clip = { id: number; text: string };
type Leg = {
  to: THREE.Vector3;
  time: number;
  how: "out" | "in" | "both";
  /** How far it comes to the front on its way. */
  bow?: number;
};
type Cart = {
  clip: Clip;
  root: THREE.Group;
  skin: THREE.MeshPhysicalMaterial;
  /** The way it goes, how long it is on the first leg, and where that began. */
  legs: Leg[];
  t: number;
  from: THREE.Vector3;
  after?: () => void;
  roll: Spring;
  lift: Spring;
  hot: Spring;
  fresh: Spring;
  gone?: boolean;
};
type Drag = {
  id: number;
  x: number;
  y: number;
  far: boolean;
  to: THREE.Vector3;
  grab: THREE.Vector3;
};
/** What the dock wants to know and to tell. */
interface World {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  room: number;
  face: string;
  list: () => Clip[];
  /** The cartridge in the slot at the beginning. */
  loaded: number | null;
  still: () => boolean;
  seen: () => boolean;
  below: () => number;
  knock: (tone: number, loud: number, long: number) => void;
  /** The cartridge in the slot has changed. */
  hold: (id: number | null) => void;
  /** A cartridge has clunked in. */
  paste: (clip: Clip) => void;
  /** Where a cartridge is on the canvas, and its size in pixels. */
  spot: (id: number, x: number, y: number, w: number, h: number) => void;
}

/** The size of a cartridge, and from one to the next. */
const [CW, CH, CD, STEP] = [1.52, 2.55, 0.46, 1.86];
const LEAN = -0.2;
/** The most cartridges that a dock can have. */
const MOST = 6;
/** How high a cartridge stands: in the rack, in the slot, in the air. */
const [REST, IN, UP] = [0.46, 0.12, 1.32];
/** The lid of the dock, and the holes in it. */
const [HIGH, DEEP, HZ] = [0.98, 3, 0.12];
const HOLE = { w: CW + 0.17, d: CD + 0.3, r: 0.17 };

function buildDock(three: Three, world: World) {
  const { root, canvas, room: n, still, knock, list } = world;
  const studio = createStudio(three, canvas);
  const { scene, camera, black } = studio;
  const dock = new three.Group();
  dock.rotation.y = 0.17;
  scene.add(dock);
  const wide = (n + 1) * STEP + 0.95;
  const places = Array.from({ length: n }, (_, i) => (i - n / 2) * STEP - 0.17);
  const slot = (n / 2) * STEP + 0.17;
  const solid = (
    shape: THREE.BufferGeometry,
    look: THREE.Material,
    into: THREE.Object3D = dock,
  ) => {
    const mesh = new three.Mesh(shape, look);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
    return mesh;
  };
  // from the foot to the lid: how high, how much wider than the lid, and how round
  const rings = [
    [0, 0.5, 0.82],
    [0.06, 0.56, 0.84],
    [0.16, 0.56, 0.84],
    [0.185, 0.52, 0.82],
    [0.19, 0.44, 0.8],
    [0.215, 0.44, 0.8],
    [0.23, 0.49, 0.81],
    [0.5, 0.33, 0.76],
    [HIGH - 0.13, 0.15, 0.69],
    [HIGH - 0.06, 0.1, 0.67],
    [HIGH - 0.016, 0.03, 0.64],
    [HIGH, -0.06, 0.6],
  ].map(([y, more, r]) => ({ y, w: wide + more, d: DEEP + more, r }));
  solid(loft(three, rings, { top: false, steps: 14, world: true }), black);
  const points = (p: Pair[], dx = 0, dy = 0) =>
    p.map(([x, y]) => new three.Vector2(x + dx, y + dy));
  const lid = new three.Shape(points(roundRect(wide - 0.06, DEEP - 0.06, 0.6, 14)));
  for (const x of [...places, slot])
    lid.holes.push(new three.Path(points(roundRect(HOLE.w, HOLE.d, HOLE.r), x, -HZ)));
  solid(new three.ShapeGeometry(lid).rotateX(-Math.PI / 2).translate(0, HIGH, 0), black);

  // the holes, and the slot with its light
  const warm = new three.Color(ORANGE);
  const lit = (look: THREE.MeshBasicMaterialParameters = {}) =>
    new three.MeshBasicMaterial({ color: "#000", toneMapped: false, ...look });
  const wall = loft(
    three,
    [
      { y: HIGH - 0.85, ...HOLE },
      { y: HIGH, ...HOLE },
    ],
    { top: false },
  );
  const floor = new three.PlaneGeometry(HOLE.w, HOLE.d).rotateX(-Math.PI / 2);
  const dark = new three.MeshStandardMaterial({
    color: "#0b0a0a",
    roughness: 0.85,
    envMapIntensity: 0.25,
    side: three.BackSide,
  });
  const night = new three.MeshBasicMaterial({ color: "#050404" });
  const put = <T extends THREE.Object3D>(thing: T, x: number, y: number, z: number) => {
    thing.position.set(x, y, z);
    dock.add(thing);
    return thing;
  };
  for (const x of places) {
    solid(wall, dark).position.set(x, 0, HZ);
    put(new three.Mesh(floor, night), x, HIGH - 0.84, HZ);
  }
  const shine = fade(three, [
    [0, "#ff7a2a"],
    [0.35, "#ff4a10"],
    [1, "#ffd9a0"],
  ]);
  const well = put(
    new three.Mesh(wall, lit({ map: shine, side: three.BackSide })),
    slot,
    0,
    HZ,
  ).material;
  const bed = put(new three.Mesh(floor, lit()), slot, HIGH - 0.84, HZ).material;
  // a thin line of light around the slot
  const around = roundRect(HOLE.w, HOLE.d, HOLE.r, 6).map(([x, z]) => new three.Vector3(x, 0, z));
  const loop = new three.CatmullRomCurve3(around, true);
  const tube = new three.TubeGeometry(loop, 160, 0.022, 8, true);
  const rim = put(new three.Mesh(tube, lit()), slot, HIGH + 0.004, HZ).material;
  // light on the lid, on the desk, and inside
  const spill = put(softSpot(three, ORANGE, HOLE.w, HOLE.d, 0.75), slot, HIGH + 0.012, HZ).material;
  const front = put(
    softSpot(three, ORANGE, 1.7, 0.7, 1.7),
    slot - 0.1,
    0.012,
    DEEP / 2 + 1.25,
  ).material;
  const bulb = put(new three.PointLight(ORANGE, 0, 5, 1.6), slot, HIGH - 0.12, HZ + 0.36);
  // the small lamp
  const ball = new three.Mesh(new three.SphereGeometry(0.062, 20, 14), lit());
  ball.scale.y = 0.5;
  const [lx, lz] = [-wide / 2 + 0.42, -DEEP / 2 + 0.42];
  const led = put(ball, lx, HIGH + 0.004, lz).material;
  const halo = put(softSpot(three, ORANGE, 0.09, 0.09, 0.26, 0.045), lx, HIGH + 0.01, lz).material;
  for (const light of [spill, front, halo]) light.blending = three.AdditiveBlending;
  // where it touches the desk, it is dark
  put(softSpot(three, "rgba(0,0,0,.8)", wide + 0.35, DEEP + 0.35, 0.55, 0.8), 0, 0.006, 0);
  scene.add(
    studio.cable([
      [1.4, 0.42, -1.6],
      [0.9, 0.5, -2.6],
      [-0.9, 0.62, -4.4],
      [-4.2, 0.4, -5.2],
      [-8.5, 0.12, -4],
      [-16, 0.11, -3.2],
    ]),
  );

  // what all cartridges share
  const [foot, head] = [
    { y: 0, w: CW, d: CD, r: 0.15 },
    { y: CH, w: CW - 0.1, d: CD - 0.08, r: 0.14 },
  ];
  const body = loft(three, softBlock(foot, head, 0.075));
  const [gripFoot, gripHead] = [
    { y: 0, w: CW - 0.42, d: 0.035, r: 0.017 },
    { y: 0.045, w: CW - 0.42, d: 0.03, r: 0.015 },
  ];
  const grip = loft(three, softBlock(gripFoot, gripHead, 0.012, 3));
  const print = new three.PlaneGeometry(1.2, 1.5);
  // the light of the slot that shines through the plastic
  const bleed = fade(three, [
    [0.3, "#000"],
    [0.62, "#3a1404"],
    [0.8, "#c04c12"],
    [1, "#ffb060"],
  ]);
  const [white, orange] = [new three.Color("#fffdfa"), new three.Color("#ff8b43")];

  const carts = new Map<number, Cart>();
  let { loaded } = world;
  const hold = (id: number | null) => world.hold((loaded = id));
  const inSlot = new three.Vector3(slot, IN, HZ);
  const homeOf = (id: number) => {
    const i = list().findIndex((clip) => clip.id === id);
    return new three.Vector3(places[Math.max(0, i)], REST, HZ);
  };
  const thump = new Spring(0, 520, 20);
  const nod = new Spring(0, 420, 17);
  const flash = new Spring(0, 46, 11);
  const glow = new Spring(loaded === null ? 0.34 : 1, 70, 15);

  const build = (clip: Clip): Cart => {
    const group = new three.Group();
    group.rotation.x = LEAN;
    const skin = studio.plastic();
    skin.emissive = new three.Color("#ffffff");
    skin.emissiveMap = bleed;
    skin.emissiveIntensity = 0;
    solid(body, skin, group).userData.id = clip.id;
    for (const y of [0.15, 0.24, 0.33]) {
      const line = solid(grip, skin, group);
      line.castShadow = false;
      line.rotation.x = Math.PI / 2;
      line.position.set(0, CH - y, CD / 2 - 0.035);
    }
    const words = new three.MeshStandardMaterial({
      map: label(three, clip.text, world.face),
      transparent: true,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const front = new three.Mesh(print, words);
    front.position.set(0, 1.3, CD / 2 - 0.019);
    front.rotation.x = -0.018;
    front.receiveShadow = true;
    group.add(front);
    dock.add(group);
    return {
      clip,
      root: group,
      skin,
      legs: [],
      t: 0,
      from: new three.Vector3(),
      roll: new Spring(0, 130, 13),
      lift: new Spring(0, 320, 24),
      hot: new Spring(0, 60, 13),
      fresh: new Spring(0, 40, 13),
    };
  };
  const go = (c: Cart, legs: Leg[], after?: () => void) => {
    c.from.copy(c.root.position);
    Object.assign(c, { legs, t: 0, after });
    wake();
  };
  /** Up and out of its hole, over, and down into the next one. */
  const travel = (c: Cart, to: THREE.Vector3, bow: number, fast: number, after?: () => void) => {
    const at = c.root.position;
    const high = Math.max(at.y, UP);
    const far = Math.abs(to.x - at.x);
    if (far < 0.02 && at.y < UP - 0.2) return go(c, [{ to, time: 0.24, how: "both" }], after);
    const rise = (0.19 * (high - at.y)) / (UP - REST) / fast + 0.001;
    const over = (0.3 + far * 0.04) / fast;
    const legs: Leg[] = [
      { to: at.clone().setY(high), time: rise, how: "both" },
      { to: to.clone().setY(high), time: over, how: "both", bow },
      { to, time: 0.21 / fast, how: "in" },
    ];
    go(c, legs, after);
  };
  const landed = (hard: number) => {
    thump.v -= 1.5 * hard;
    knock(210, 0.16 * hard, 0.05);
  };
  const clunk = (c: Cart) => {
    thump.v -= 4.4;
    nod.v += 0.55;
    flash.x = 1;
    flash.v = 0;
    glow.to = c.hot.to = 1;
    knock(82, 0.75, 0.16);
    setTimeout(() => knock(320, 0.2, 0.04), 45);
    world.paste(c.clip);
    wake();
  };
  const push = (id: number) => {
    const c = carts.get(id);
    if (!c || c.gone) return;
    if (loaded === id) {
      // it is in already: press it again
      if (c.legs.length) return;
      c.hot.to = 0.2;
      const out = inSlot.clone().setY(IN + 0.55);
      const legs: Leg[] = [
        { to: out, time: 0.13, how: "out" },
        { to: inSlot, time: 0.12, how: "in" },
      ];
      return go(c, legs, () => clunk(c));
    }
    const old = loaded === null ? undefined : carts.get(loaded);
    hold(id);
    glow.to = 0.5;
    if (old) {
      old.hot.to = 0;
      knock(260, 0.18, 0.05);
      travel(old, homeOf(old.clip.id), 0.85, 0.95, () => landed(1));
    }
    travel(c, inSlot, old ? 1.75 : 1.05, 1, () => clunk(c));
  };
  /** The rack follows the list. */
  let started = false;
  const sync = () => {
    const now = list();
    now.forEach((clip, i) => {
      const home = new three.Vector3(places[i], REST, HZ);
      let c = carts.get(clip.id);
      if (!c) {
        c = build(clip);
        carts.set(clip.id, c);
        if (loaded === clip.id) {
          c.root.position.copy(inSlot);
          c.hot.to = 1;
        } else if (still()) c.root.position.copy(home);
        else {
          const from = c.root.position.copy(home).setY(started ? 7.5 : 7 + i * 1.2);
          const legs: Leg[] = [
            { to: from.clone(), time: started ? 0.16 : 0.15 + i * 0.09, how: "both" },
            { to: home, time: 0.36, how: "in" },
          ];
          go(c, legs, () => landed(1.4));
        }
      } else if (
        clip.id !== loaded &&
        drag?.id !== clip.id &&
        (c.legs.length || c.root.position.distanceTo(home) > 0.02)
      )
        travel(c, home, 0.9 + i * 0.12, 1.1, () => landed(0.6));
      c.fresh.to = i === 0 ? 1 : 0;
    });
    for (const [id, c] of carts) {
      if (c.gone || now.some((clip) => clip.id === id)) continue;
      // no room any more
      if (loaded === id) hold(null);
      if (drag?.id === id) drag = null;
      c.gone = true;
      c.hot.to = 0;
      const { x, z } = c.root.position;
      const legs: Leg[] = [
        { to: new three.Vector3(x, UP + 0.2, z), time: 0.2, how: "out" },
        { to: new three.Vector3(x + 8, 5.5, z - 3), time: 0.46, how: "in" },
      ];
      go(c, legs, () => {
        dock.remove(c.root);
        carts.delete(id);
      });
    }
    if (loaded === null) glow.to = 0.34;
    started = true;
    wake();
  };

  /* the pointer */

  let over: number | null = null;
  let focus: number | null = null;
  let drag: Drag | null = null;
  const ray = new three.Raycaster();
  const aim = (e: MouseEvent) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 2 - 1;
    ray.setFromCamera(new three.Vector2(x, 1 - ((e.clientY - top) / height) * 2), camera);
  };
  const hit = (e: MouseEvent): number | null => {
    aim(e);
    const bodies = [...carts.values()].filter((c) => !c.gone).map((c) => c.root.children[0]);
    return ray.intersectObjects(bodies, false)[0]?.object.userData.id ?? null;
  };
  /** Where the pointer is, on a wall through the slots. */
  const onWall = (e: MouseEvent) => {
    aim(e);
    const front = new three.Vector3(0, 0, 1).applyQuaternion(dock.quaternion);
    const through = dock.localToWorld(new three.Vector3(0, 0, HZ + 0.5));
    const plane = new three.Plane().setFromNormalAndCoplanarPoint(front, through);
    const p = ray.ray.intersectPlane(plane, new three.Vector3());
    return p && dock.worldToLocal(p);
  };
  /** Takes the cartridge at the pointer. Says if there is one. */
  const down = (e: PointerEvent) => {
    const id = hit(e);
    const c = id === null ? undefined : carts.get(id);
    const p = onWall(e);
    if (id === null || !c || c.legs.length || !p) return false;
    const to = c.root.position.clone();
    drag = { id, x: e.clientX, y: e.clientY, far: false, to, grab: p.sub(to) };
    return true;
  };
  const move = (e: PointerEvent) => {
    if (!drag) {
      const id = e.pointerType === "touch" ? null : hit(e);
      if (id === over) return;
      over = id;
      canvas.style.cursor = id === null ? "" : "grab";
      return wake();
    }
    if (!drag.far) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
      drag.far = true;
      canvas.style.cursor = "grabbing";
      if (loaded === drag.id) {
        hold(null);
        glow.to = 0.34;
        carts.get(drag.id)!.hot.to = 0;
        knock(260, 0.18, 0.05);
      }
    }
    const p = onWall(e)?.sub(drag.grab);
    // it cannot go through the lid
    if (p) drag.to.set(clamp(p.x, places[0] - 1, slot + 1), clamp(p.y, REST, 4.2), HZ + 0.95);
    wake();
  };
  const up = (cancelled = false) => {
    const d = drag;
    drag = null;
    if (!d) return;
    canvas.style.cursor = over === null ? "" : "grab";
    if (!d.far) return cancelled ? undefined : push(d.id);
    const c = carts.get(d.id)!;
    if (!cancelled && Math.abs(c.root.position.x - slot) < 1.15) push(d.id);
    else travel(c, homeOf(d.id), 0.9, 1.05, () => landed(1));
  };

  /* the motion */

  let frame = 0;
  let last = 0;
  let size = 0;
  let frames = 0;
  let slow = 0;
  const v = new three.Vector3();
  const follow = (c: Cart, to: THREE.Vector3, dt: number) => {
    // over the rack it stays above the others
    const p = c.root.position;
    const near = Math.abs(to.x - c.from.x) < 0.3 && !c.legs.length;
    const y = near ? to.y : Math.max(to.y, UP * 0.98);
    const k = 1 - Math.exp(-dt * 17);
    const side = p.y > UP * 0.84 ? k : 0;
    p.set(mix(p.x, to.x, side), mix(p.y, y, k), mix(p.z, to.z, side));
  };
  const fly = (c: Cart, dt: number) => {
    c.t += dt;
    while (c.legs.length && c.t >= c.legs[0].time) {
      c.t -= c.legs[0].time;
      c.from.copy(c.legs.shift()!.to);
    }
    const [leg] = c.legs;
    if (!leg) {
      c.root.position.copy(c.from);
      const { after } = c;
      c.after = undefined;
      return after?.();
    }
    const t = c.t / leg.time;
    const e = leg.how === "both" ? ease(t) : leg.how === "in" ? t ** 2.2 : 1 - (1 - t) ** 2.4;
    c.root.position.lerpVectors(c.from, leg.to, e);
    if (leg.bow) c.root.position.z += Math.sin(Math.PI * Math.sqrt(e)) * leg.bow;
  };
  const tick = (time: number) => {
    frame = 0;
    const dt = last ? clamp((time - last) / 1000, 0.001, 0.04) : 1 / 60;
    // it is drawn again and again only while something moves, so this is how fast the device is
    if (last) {
      frames++;
      if (time - last > 26) slow++;
      if (frames === 40) {
        if (slow > 24 && studio.soften()) resize();
        frames = slow = 0;
      }
    }
    last = time;
    const calm = still();
    let busy = !!drag;
    const move = (one: Spring) => {
      if (calm) one.rest();
      else if (one.step(dt)) busy = true;
    };
    for (const c of carts.values()) {
      const { x } = c.root.position;
      const { id } = c.clip;
      if (drag?.far && drag.id === id) follow(c, drag.to, dt);
      else if (c.legs.length) {
        busy = true;
        fly(c, calm ? 9 : dt);
      }
      // it leans into the way it flies
      c.roll.to = clamp((x - c.root.position.x) / dt / 26, -0.34, 0.34);
      if (calm) c.roll.to = 0;
      const lifted = !drag && !c.legs.length && (over === id || focus === id);
      c.lift.to = !lifted ? 0 : loaded === id ? 0.1 : 0.2;
      for (const one of [c.roll, c.lift, c.hot, c.fresh]) move(one);
      c.root.rotation.z = c.roll.x;
      for (const part of c.root.children)
        part.position.y = (part.userData.y ??= part.position.y) + c.lift.x;
      c.skin.color.copy(white).lerp(orange, clamp(c.fresh.x));
      c.skin.emissiveIntensity = c.hot.x * (0.95 + flash.x * 1.5);
    }
    for (const one of [thump, nod, flash, glow]) move(one);
    dock.position.y = clamp(thump.x * 0.55, -0.05, 0.08);
    dock.rotation.z = nod.x * -0.012;
    dock.rotation.x = nod.x * 0.008;
    const g = Math.max(0, glow.x) + flash.x * 0.85;
    well.color.setScalar(0.42 + g * 1.05);
    bed.color.set("#ffc58a").multiplyScalar(0.35 + g * 0.9);
    rim.color.copy(warm).multiplyScalar(0.5 + g * 1.35);
    spill.opacity = clamp(0.1 + g * 0.42);
    front.opacity = clamp(g * 0.2 - 0.03);
    bulb.intensity = g * 2.4;
    led.color.copy(warm).multiplyScalar(0.8 + flash.x * 1.6);
    halo.opacity = clamp(0.55 + flash.x);
    studio.render();
    // the buttons for the keyboard and for screen readers lie on their cartridges
    for (const [id, c] of carts) {
      c.root.localToWorld(v.set(0, CH / 2 + c.lift.x, CD / 2)).project(camera);
      world.spot(id, v.x * 0.5 + 0.5, 0.5 - v.y * 0.5, CW * size, CH * size);
    }
    if (busy && world.seen()) frame = requestAnimationFrame(tick);
    else last = frames = slow = 0;
  };
  const wake = () => {
    if (!frame && size && world.seen()) frame = requestAnimationFrame(tick);
  };
  const resize = () => {
    size = studio.resize(wide + 1.5, 6.6, world.below());
  };
  root.dataset.ready = "";
  return {
    push,
    sync,
    down,
    move,
    up,
    wake,
    leave() {
      over = null;
      wake();
    },
    look(id: number | null) {
      focus = id;
      wake();
    },
    /** Draws at once, so that a new size does not flicker. */
    resize() {
      resize();
      cancelAnimationFrame(frame);
      frame = 0;
      if (size && world.seen()) tick(performance.now());
    },
    dispose() {
      cancelAnimationFrame(frame);
      studio.dispose();
      delete root.dataset.ready;
    },
  };
}

// ---------------------------------------------------------------- the component

type Field = HTMLTextAreaElement | HTMLInputElement;
const isField = (node: unknown): node is Field =>
  node instanceof HTMLTextAreaElement || node instanceof HTMLInputElement;
/** Passwords, codes and cards never get a label. Neither does anything inside an element marked `data-private`. */
const isSecret = (node: unknown) =>
  node instanceof Element &&
  (!!node.closest("[data-private]") ||
    (node instanceof HTMLInputElement &&
      (node.type === "password" || /password|one-time-code|\bcc-/.test(node.autocomplete))));
/** A field for words that people can write in. */
const isOpen = (node: unknown): node is Field =>
  isField(node) &&
  node.isConnected &&
  node.selectionStart !== null &&
  !node.readOnly &&
  !node.disabled &&
  !isSecret(node);

const STYLE = `
[data-cartridges] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-cartridges] > [data-spots] { position: absolute; inset: 0; pointer-events: none }
[data-cartridges] > [data-spots] button { position: absolute; margin: 0; padding: 0; border: 0; border-radius: 12px; background: none; transform: translate(-50%, -50%); font-size: 0; outline: 0 solid; outline-offset: 4px }
[data-cartridges] > [data-spots] button:focus-visible { outline-width: 3px }
[data-cartridges] > [data-below] { position: absolute; inset: auto 0 0 }
[data-cartridges] > [role=status] { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
[data-cartridges][data-plain] > canvas { display: none }
[data-cartridges][data-plain] > [data-spots] { display: flex; flex-wrap: wrap; align-content: start; gap: 8px; padding: 24px; pointer-events: auto }
[data-cartridges][data-plain] > [data-spots] button { position: static; max-width: 12em; min-height: 44px; padding: 0 16px; overflow: hidden; background: #FFFFFF; color: inherit; transform: none; font: 700 15px/1.2 inherit; font-size: 15px; text-overflow: ellipsis; white-space: nowrap; cursor: pointer }`;

/**
 * Everything you copy becomes a cartridge with its first words on the label. Push one into the slot: it clunks in,
 * glows, and pastes where you were writing. The newest cartridge is orange.
 *
 * `root` can hold an element marked `data-below`, with a field in it for example. It stays at the bottom, and the dock
 * stands above it. After you change the options, send `root` a "refresh" event. Returns a function that takes
 * everything away again.
 */
export function mountClipboardCartridges(
  root: HTMLElement,
  options: ClipboardCartridgesOptions = {},
): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sounds = createSounds();
  const style = document.createElement("style");
  style.textContent = STYLE;
  const spots = document.createElement("div");
  spots.dataset.spots = "";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const below = root.querySelector<HTMLElement>(":scope > [data-below]");
  let canvas = document.createElement("canvas");
  canvas.ariaHidden = "true";
  root.dataset.cartridges = "";
  root.prepend(style, canvas, spots);
  root.append(status);

  const idOf = (button: Element) => Number((button as HTMLElement).dataset.clip);
  const room = () => clamp(Math.round(options.keep ?? 4), 1, root.clientWidth < 440 ? 3 : MOST);
  let ids = 0;
  let given = "";
  /** What is remembered, and the part of it that there is room for. */
  let all: Clip[] = [];
  let list: Clip[] = [];
  let loaded: number | null = null;
  let three: Three | undefined;
  let dock: ReturnType<typeof buildDock> | undefined;
  let built = 0;
  let seen = false;
  let alive = true;
  let lost = 0;
  /** The field that had the cursor last, and if a finger or a pretend hand pushed the cartridge. */
  let field: Field | null = null;
  let quiet = false;
  let taken: number | null = null;

  /** Puts these texts in the rack, the newest first. One that is there already keeps its cartridge. */
  const fill = (texts: string[]) => {
    const old = new Map(all.map((clip) => [clip.text, clip]));
    const clean = [...new Set(texts.map((text) => text.trim()).filter(Boolean))];
    all = clean.slice(0, MOST).map((text) => old.get(text) ?? { id: ++ids, text });
    list = all.slice(0, room());
    if (!list.some((clip) => clip.id === loaded)) loaded = null;
    const buttons = new Map([...spots.children].map((one) => [idOf(one), one]));
    // the ones that stay are not touched, so that they keep the focus
    for (const [id, button] of buttons) if (!list.some((clip) => clip.id === id)) button.remove();
    list.forEach((clip, i) => {
      let button = buttons.get(clip.id) as HTMLButtonElement | undefined;
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.dataset.clip = String(clip.id);
        button.textContent = clip.text.slice(0, 80);
        button.ariaLabel = `Paste: ${clip.text.slice(0, 200)}`;
        button.addEventListener("click", () => {
          if (options.paused) return;
          quiet = false;
          if (options.sound ?? true) sounds.allow();
          if (dock) dock.push(clip.id);
          else paste(clip);
        });
      }
      if (spots.children[i] !== button) spots.insertBefore(button, spots.children[i] ?? null);
    });
    press();
    dock?.sync();
  };
  const press = () => {
    for (const button of spots.querySelectorAll("button"))
      button.ariaPressed = String(idOf(button) === loaded);
  };
  const add = (text: string) => {
    if (!text.trim()) return;
    fill([text, ...all.map((clip) => clip.text)]);
    status.textContent = `Copied: ${text.trim().slice(0, 60)}`;
  };
  const paste = ({ text }: Clip) => {
    status.textContent = `Pasted: ${text.slice(0, 60)}`;
    if (options.onPaste) return options.onPaste(text);
    const own = [...root.querySelectorAll<Field>("textarea, input")].find(isOpen);
    const el = isOpen(field) ? field : own;
    if (!el) return;
    // nobody wrote there yet: it goes to the end
    const end = el.value.length;
    const [at, to] = el === field ? [el.selectionStart!, el.selectionEnd!] : [end, end];
    const glue = at && !/\s$/.test(el.value.slice(0, at)) ? " " : "";
    const after = /^[\p{L}\p{N}]/u.test(el.value.slice(to)) ? " " : "";
    // on a phone, the keyboard would jump up
    if (!quiet) el.focus({ preventScroll: true });
    el.setRangeText(glue + text + after, at, to, "end");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    const [a, b] = [at + glue.length, at + glue.length + text.length];
    if (quiet) {
      el.scrollTop = el.scrollHeight;
      return;
    }
    // for a moment one sees what is new
    el.setSelectionRange(a, b);
    setTimeout(() => {
      if (el.selectionStart === a && el.selectionEnd === b) el.setSelectionRange(b, b);
    }, 900);
  };

  // everything that is copied
  const copied = (e: ClipboardEvent) => {
    if (options.paused) return;
    if (!(options.everywhere ?? true) && !root.contains(e.target as Node)) return;
    const el = isField(e.target) ? e.target : document.activeElement;
    if (isSecret(e.target) || isSecret(el)) return;
    // a page can put its own words on the clipboard
    const own = e.clipboardData?.getData("text/plain");
    const typed = isField(el) && el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0);
    add(own || typed || String(getSelection()));
  };
  document.addEventListener("copy", copied, listen);
  document.addEventListener("cut", copied, listen);
  document.addEventListener(
    "paste",
    (e) => {
      // something from another app: outside of a field, it becomes a cartridge
      const at = e.target as Element;
      if (options.paused || !(options.everywhere ?? true) || isSecret(at)) return;
      if (at.closest?.("textarea, input, [contenteditable]:not([contenteditable=false])")) return;
      add(e.clipboardData?.getData("text/plain") ?? "");
    },
    listen,
  );
  const wrote = () => {
    if (isOpen(document.activeElement)) field = document.activeElement;
  };
  document.addEventListener("focusin", wrote, listen);

  /* the dock */

  const plain = (error: unknown) => {
    console.warn("Clipboard cartridges are plain buttons, because 3D isn’t available.", error);
    dock = undefined;
    root.dataset.plain = "";
    root.dataset.ready = "";
  };
  const build = () => {
    if (!three) return;
    dock?.dispose();
    dock = undefined;
    // a used canvas can't get a new context
    const fresh = canvas.cloneNode() as HTMLCanvasElement;
    canvas.replaceWith(fresh);
    canvas = fresh;
    canvas.addEventListener("webglcontextlost", (e) => {
      if (e.target !== canvas || !dock || !alive) return;
      if (++lost > 3) return plain("The graphics card gave up too often.");
      // the browser can take it away at any time, so it is built again
      built = 0;
      begin();
    });
    // the field below keeps its cursor
    canvas.addEventListener("mousedown", (e) => e.preventDefault());
    built = room();
    try {
      dock = buildDock(three, {
        root,
        canvas,
        room: built,
        face: getComputedStyle(root).fontFamily,
        list: () => list,
        loaded,
        still: () => reduced.matches || !!options.paused,
        seen: () => seen,
        below: () => below?.offsetHeight ?? 0,
        knock: (...how) => {
          if (alive && (options.sound ?? true)) sounds.knock(...how);
        },
        hold: (id) => {
          loaded = id;
          press();
        },
        paste,
        spot: (id, x, y, w, h) => {
          const button = spots.querySelector<HTMLElement>(`[data-clip="${id}"]`);
          if (!button) return;
          button.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w}px;height:${h}px`;
        },
      });
      dock.sync();
      dock.resize();
    } catch (error) {
      plain(error);
    }
  };
  let loading = false;
  const begin = async () => {
    if (!seen || !alive || root.dataset.plain === "") return;
    if (three) {
      if (!built) build();
      return dock?.wake();
    }
    if (loading) return;
    loading = true;
    try {
      // the letters are drawn, so they have to be there. One font of the list can be missing
      const { fontFamily } = getComputedStyle(root);
      const fonts = fontFamily.split(",").map((one) => document.fonts.load(`800 88px ${one}`));
      const [found] = await Promise.all([import("three"), Promise.allSettled(fonts)]);
      if (!alive) return;
      three = found;
      build();
    } catch (error) {
      if (alive) plain(error);
    }
  };

  // the pretend hand of a demo has no target, so only the places count
  root.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button || options.paused || taken !== null || !dock) return;
      if (e.isTrusted && e.target !== canvas) return;
      if (!dock.down(e)) return;
      quiet = !e.isTrusted || e.pointerType === "touch";
      taken = e.pointerId;
      if (!e.isTrusted) return;
      canvas.setPointerCapture(e.pointerId);
      if (options.sound ?? true) sounds.allow();
    },
    listen,
  );
  root.addEventListener(
    "pointermove",
    (e) => {
      if (options.paused || (taken !== null && taken !== e.pointerId)) return;
      if (taken === null && e.isTrusted && e.target !== canvas) return dock?.leave();
      dock?.move(e);
    },
    listen,
  );
  const release = (e: PointerEvent) => {
    if (taken !== e.pointerId) return;
    taken = null;
    // browsers allow sound for a finger only when it is lifted
    if (e.isTrusted && (options.sound ?? true)) sounds.allow();
    dock?.up(e.type === "pointercancel");
  };
  root.addEventListener("pointerup", release, listen);
  root.addEventListener("pointercancel", release, listen);
  root.addEventListener("pointerleave", () => dock?.leave(), listen);
  spots.addEventListener("focusin", (e) => {
    const button = e.target as HTMLElement;
    if (button.matches(":focus-visible")) dock?.look(idOf(button));
  });
  spots.addEventListener("focusout", () => dock?.look(null));
  reduced.addEventListener("change", () => dock?.wake(), listen);

  const read = () => {
    const now = JSON.stringify(options.clips ?? []);
    if (now !== given) fill(options.clips ?? []);
    given = now;
  };
  const measure = () => {
    if (list.length !== Math.min(all.length, room())) fill(all.map((clip) => clip.text));
    if (built && built !== room()) build();
    else dock?.resize();
  };
  root.addEventListener("refresh", () => (read(), measure(), dock?.wake()), listen);
  read();
  const sizes = new ResizeObserver(measure);
  sizes.observe(root);
  if (below) sizes.observe(below);
  const eyes = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    begin();
  });
  eyes.observe(root);

  return () => {
    alive = false;
    signal.abort();
    sizes.disconnect();
    eyes.disconnect();
    dock?.dispose();
    sounds.close();
    for (const node of [style, canvas, spots, status]) node.remove();
    for (const name of ["cartridges", "plain", "ready"]) delete root.dataset[name];
  };
}

/* React */

export interface ClipboardCartridgesProps extends ClipboardCartridgesOptions {
  /** Goes below the dock, such as a field to paste into. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function ClipboardCartridges({
  children,
  className,
  style,
  ...options
}: ClipboardCartridgesProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<ClipboardCartridgesOptions>(options);
  const { clips, keep, onPaste, everywhere, sound, paused } = options;

  useEffect(() => mountClipboardCartridges(root.current!, live.current), []);
  useEffect(() => {
    Object.assign(live.current, { clips, keep, onPaste, everywhere, sound, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  }, [clips, keep, onPaste, everywhere, sound, paused]);

  return (
    <div
      ref={root}
      data-slot="clipboard-cartridges"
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
    >
      <div data-below="">{children}</div>
    </div>
  );
}
