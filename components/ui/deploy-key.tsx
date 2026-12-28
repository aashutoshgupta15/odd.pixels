"use client";

// Deploy key from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type * as THREE from "three";

export interface DeployCheck {
  name: string;
  state: "waiting" | "running" | "passed" | "failed";
}
export interface DeployKeyOptions {
  /** One to eight checks, in the order of their teeth. Pass a new list when something changes. */
  checks: DeployCheck[];
  /** The key has turned. */
  onDeploy?: () => void;
  /** Somebody pressed a failed check. */
  onRetry?: (name: string) => void;
  /** What it says when the key has turned. */
  done?: string;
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

// ---------------------------------------------------------------- the photo studio

const [EYE, LOOK, FOV]: [V3, V3, number] = [[-4.4, 9.6, 15], [0, 1, 0.1], 24];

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
    renderer,
    scene,
    camera,
    black,
    plastic,
    metal,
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

// ---------------------------------------------------------------- the key and its machine

/** What stays when the picture has to be built again. */
interface State {
  /** How far each tooth is cut, from 0 to 1. */
  teeth: Float32Array;
  open: boolean;
}
/** What the machine wants to know and to tell. */
interface World {
  face: string;
  names: string[];
  state: State;
  checks: () => DeployCheck[];
  /** Goes to its place at once, because people want less motion. */
  calm: () => boolean;
  held: () => boolean;
  wake: () => void;
  knock: (tone: number, loud: number, long: number) => void;
  /** It is open, or closed again. */
  changed: () => void;
  /** One more tooth is there. */
  cut: () => void;
  /** It would not turn. */
  stuck: () => void;
  deploy: () => void;
  retry: (name: string) => void;
  /** Where a part is on the canvas, and its size in pixels. */
  spot: (what: number | "key", x: number, y: number, size: number) => void;
}

const MOST = 8;
const STEP = 1.2;
/** The blade of the key: half of its height, and how thick it is. */
const [HALF, THICK] = [0.36, 0.13];
const DEPTHS = [0.36, 0.22, 0.42, 0.28, 0.38, 0.24, 0.4, 0.3];
const [HEAD, LID, DEEP] = [1.75, 0.98, 3.3];
/** How high and how far back the key is. */
const [KY, KZ] = [1.96, -0.52];
/** The keys for the checks: how far to the front, and the holes for them. */
const FRONT = 0.86;
const HOLE = { w: 1.09, d: 1.13, r: 0.16 };
const SPARKS = 220;

function buildMachine(three: Three, canvas: HTMLCanvasElement, world: World) {
  const { state, names, knock, wake, face } = world;
  const { teeth } = state;
  const n = names.length;
  const studio = createStudio(three, canvas);
  const { scene, camera, black } = studio;

  // where everything is, from the head of the key to the back of the lock
  const all = HEAD + 0.75 + (n - 1) * STEP + 1.1 + 2.15;
  const SHOULDER = -all / 2 + HEAD;
  const at = (i: number) => SHOULDER + 0.75 + i * STEP;
  const FACE = at(n - 1) + 1.1; // the front of the lock
  const LONG = FACE - SHOULDER - 0.22; // the blade
  const IN = LONG - 0.12;
  const [LEFT, RIGHT] = [at(0) - 1, FACE + 1.95];
  const wide = RIGHT - LEFT;
  const MID = (LEFT + RIGHT) / 2;

  const dock = new three.Group();
  dock.rotation.y = 0.13;
  scene.add(dock);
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
  const put = <T extends THREE.Object3D>(thing: T, x: number, y: number, z: number) => {
    thing.position.set(x, y, z);
    dock.add(thing);
    return thing;
  };
  /** Light that lies on something. */
  const shine = (color: string, w: number, d: number, blur: number, r?: number) => {
    const spot = softSpot(three, color, w, d, blur, r);
    spot.material.blending = three.AdditiveBlending;
    return spot;
  };
  const lit = (look: THREE.MeshBasicMaterialParameters = {}) =>
    new three.MeshBasicMaterial({ color: "#000", toneMapped: false, ...look });
  const points = (p: Pair[], dx = 0, dy = 0) =>
    p.map(([x, y]) => new three.Vector2(x + dx, y + dy));
  /** A block with soft edges, between two heights. */
  const post = (low: Ring, high: Ring, edge: number, turns = 6, steps = 10) =>
    loft(three, softBlock(low, high, edge, turns), { steps, world: true });
  const [warm, red] = [new three.Color(ORANGE), new three.Color("#ff1d0c")];

  // the machine, from its foot to the lid: how high, and how much wider than the lid
  const rings = [
    [0, 0.5],
    [0.06, 0.56],
    [0.16, 0.56],
    [0.185, 0.52],
    [0.19, 0.44],
    [0.215, 0.44],
    [0.23, 0.49],
    [0.5, 0.33],
    [LID - 0.13, 0.15],
    [LID - 0.06, 0.1],
    [LID - 0.016, 0.03],
    [LID, -0.06],
  ].map(([y, more]) => ({ y, w: wide + more, d: DEEP + more, r: 0.58 + more * 0.45 }));
  solid(loft(three, rings, { top: false, steps: 14, world: true }), black).position.x = MID;
  const lid = new three.Shape(points(roundRect(wide - 0.06, DEEP - 0.06, 0.55, 14)));
  for (let i = 0; i < n; i++)
    lid.holes.push(new three.Path(points(roundRect(HOLE.w, HOLE.d, HOLE.r), at(i) - MID, -FRONT)));
  solid(new three.ShapeGeometry(lid).rotateX(-Math.PI / 2).translate(MID, LID, 0), black);
  put(softSpot(three, "rgba(0,0,0,.8)", wide + 0.35, DEEP + 0.35, 0.55, 0.8), MID, 0.006, 0);
  scene.add(
    studio.cable([
      [3.2, 0.42, -2.2],
      [2.8, 0.5, -3.1],
      [1, 0.62, -4.6],
      [-3, 0.4, -5.2],
      [-8, 0.12, -4],
      [-17, 0.11, -3.2],
    ]),
  );

  // one key for each check
  const wall = loft(
    three,
    [
      { y: LID - 0.6, ...HOLE },
      { y: LID, ...HOLE },
    ],
    { top: false },
  );
  const depth = fade(
    three,
    [
      [0, "#c8c8c8"],
      [0.5, "#8a8a8a"],
      [1, "#ffffff"],
    ],
    64,
  );
  const bleed = fade(
    three,
    [
      [0.2, "#000"],
      [0.6, "#2c2c2c"],
      [1, "#d8d8d8"],
    ],
    64,
  );
  const block = loft(
    three,
    [
      { y: 0, w: 0.99, d: 1.03, r: 0.13 },
      { y: 0.03, w: 1, d: 1.04, r: 0.14 },
      { y: 0.44, w: 0.87, d: 0.9, r: 0.16 },
      { y: 0.53, w: 0.83, d: 0.86, r: 0.16 },
      { y: 0.57, w: 0.79, d: 0.82, r: 0.15 },
      { y: 0.592, w: 0.73, d: 0.76, r: 0.13 },
      { y: 0.6, w: 0.64, d: 0.67, r: 0.1 },
    ],
    { steps: 8 },
  );
  const floor = new three.PlaneGeometry(HOLE.w, HOLE.d).rotateX(-Math.PI / 2);
  const top = new three.PlaneGeometry(0.76, 0.76).rotateX(-Math.PI / 2);
  const keys = names.map((name, i) => {
    const well = put(
      new three.Mesh(wall, lit({ map: depth, side: three.BackSide })),
      at(i),
      0,
      FRONT,
    );
    const bed = put(new three.Mesh(floor, lit()), at(i), LID - 0.59, FRONT);
    const spill = put(shine("#ffffff", HOLE.w, HOLE.d, 0.42, 0.16), at(i), LID + 0.01, FRONT);
    const group = put(new three.Group(), at(i), LID, FRONT);
    group.rotation.x = 0.17; // it looks at you
    const skin = studio.plastic("#fffdfa");
    skin.emissiveMap = bleed;
    const cap = solid(block, skin, group);
    cap.userData.key = i;
    const map = drawn(three, 256, 256, (pen) => {
      pen.fillStyle = "#141210";
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      let px = 90;
      do pen.font = `800 ${(px -= 2)}px ${face}`;
      while (px > 20 && pen.measureText(name).width > 206);
      pen.setTransform(1, 0, 0, 1.28, 0, 0);
      pen.fillText(name, 128, 106, 236);
    });
    const ink = { map, transparent: true, roughness: 0.6 };
    const over = { polygonOffset: true, polygonOffsetFactor: -2 };
    const print = new three.Mesh(top, new three.MeshStandardMaterial({ ...ink, ...over }));
    print.position.y = 0.602;
    print.receiveShadow = true;
    group.add(print);
    return {
      group,
      cap,
      skin,
      well: well.material,
      bed: bed.material,
      spill: spill.material,
      y: new Spring(0, 420, 24),
      light: new Spring(0, 90, 17),
      red: new Spring(0, 120, 20),
      press: 0,
    };
  });

  // the lock
  const [lockFoot, lockHead] = [
    { y: LID - 0.02, w: 1.86, d: 2.5, r: 0.36 },
    { y: 3.16, w: 1.72, d: 2.3, r: 0.36 },
  ];
  solid(post(lockFoot, lockHead, 0.11, 6, 12), black).position.set(FACE + 0.92, 0, KZ + 0.12);
  const steel = studio.metal("#d2d0cd", 0.3);
  const dull = studio.metal("#8d8b88", 0.42);
  const tube = (r: number, long: number, look: THREE.Material, x: number, into: THREE.Object3D) => {
    const rod = new three.CylinderGeometry(r, r, long, 56).rotateZ(Math.PI / 2);
    const mesh = solid(rod, look, into);
    mesh.position.x = x;
    return mesh;
  };
  const barrel = put(new three.Group(), FACE, KY, KZ);
  tube(0.79, 0.2, dull, 0.02, barrel);
  const ring = new three.Mesh(
    new three.TorusGeometry(0.665, 0.032, 10, 72).rotateY(Math.PI / 2),
    lit(),
  );
  ring.position.x = -0.085;
  const plug = new three.Group();
  barrel.add(ring, plug);
  tube(0.6, 0.2, steel, -0.03, plug);
  const hole = new three.Mesh(
    new three.BoxGeometry(0.02, HALF * 2 + 0.1, THICK + 0.1),
    new three.MeshBasicMaterial({ color: "#050404" }),
  );
  hole.position.x = -0.126;
  plug.add(hole);
  const halo = put(shine(ORANGE, 0.9, 1.6, 0.9, 0.4), FACE - 0.62, LID + 0.012, KZ).material;
  const onDesk = put(shine(ORANGE, 2.4, 0.7, 1.8), FACE + 0.4, 0.012, DEEP / 2 + 1.35).material;
  const lamp = put(new three.PointLight(ORANGE, 0, 5, 1.6), FACE - 0.6, KY + 0.1, KZ + 0.75);
  const ball = new three.Mesh(new three.SphereGeometry(0.062, 20, 14), lit());
  ball.scale.y = 0.5;
  const led = put(ball, LEFT + 0.36, LID + 0.004, DEEP / 2 - 0.36).material;

  // two little forks that carry the key
  const fork = post(
    { y: LID - 0.02, w: 0.2, d: 0.62, r: 0.06 },
    { y: KY - HALF - 0.012, w: 0.16, d: 0.46, r: 0.06 },
    0.03,
    3,
  );
  for (const x of [at(0) - 0.55, FACE - 0.42]) solid(fork, black).position.set(x, 0, KZ);

  // the key itself
  const key = new three.Group();
  dock.add(key);
  // inside the lock one does not see it
  const cut = new three.Plane(new three.Vector3(-1, 0, 0), 0);
  studio.renderer.localClippingEnabled = true;
  // brushed steel, with a few soft lights along it
  const brushed = drawn(three, 1024, 64, (pen) => {
    const g = pen.createLinearGradient(0, 0, 1024, 90);
    for (const [where, tone] of [
      [0, 150],
      [0.12, 235],
      [0.24, 165],
      [0.42, 200],
      [0.55, 255],
      [0.63, 175],
      [0.8, 225],
      [1, 150],
    ])
      g.addColorStop(where, `rgb(${tone},${tone - 2},${tone - 6})`);
    pen.fillStyle = g;
    pen.fillRect(0, 0, 1024, 64);
    for (let i = 0; i < 900; i++) {
      const tone = Math.random() < 0.5 ? "255,255,255" : "0,0,0";
      pen.fillStyle = `rgba(${tone},${Math.random() * 0.13})`;
      pen.fillRect(Math.random() * 1024 - 100, Math.random() * 64, 80 + Math.random() * 260, 1);
    }
  });
  brushed.wrapS = brushed.wrapT = three.RepeatWrapping;
  brushed.repeat.set(1 / LONG, 1);
  const blank = studio.metal("#ffffff", 0.3);
  blank.map = brushed;
  blank.metalness = 0.62;
  blank.envMapIntensity = 2.3;
  blank.clippingPlanes = [cut];
  blank.clipShadows = true;
  blank.side = three.DoubleSide;
  const shapeBlade = () => {
    const s = new three.Shape();
    s.moveTo(-0.5, -HALF);
    s.lineTo(LONG - 0.3, -HALF);
    s.lineTo(LONG, -HALF + 0.24);
    s.lineTo(LONG, HALF - 0.34);
    s.lineTo(LONG - 0.3, HALF);
    for (let i = n - 1; i >= 0; i--) {
      const x = at(i) - SHOULDER;
      const deep = DEPTHS[i] * teeth[i];
      if (deep < 0.004) continue;
      const slope = deep * 0.95;
      s.lineTo(x + 0.13 + slope, HALF);
      s.lineTo(x + 0.13, HALF - deep);
      s.lineTo(x - 0.13, HALF - deep);
      s.lineTo(x - 0.13 - slope, HALF);
    }
    s.lineTo(-0.5, HALF);
    return new three.ExtrudeGeometry(s, {
      depth: THICK - 0.05,
      bevelEnabled: true,
      bevelSize: 0.022,
      bevelThickness: 0.025,
      bevelSegments: 2,
    }).translate(0, 0, -THICK / 2 + 0.025);
  };
  const blade = solid(shapeBlade(), blank, key);
  const reshape = () => {
    blade.geometry.dispose();
    blade.geometry = shapeBlade();
  };
  const groove = studio.metal("#6f6d6a", 0.5);
  groove.clippingPlanes = [cut];
  for (const z of [1, -1]) {
    const line = new three.Mesh(new three.PlaneGeometry(LONG - 0.35, 0.1), groove);
    line.position.set((LONG - 0.35) / 2, -0.17, z * (THICK / 2 + 0.004));
    if (z < 0) line.rotation.y = Math.PI;
    key.add(line);
  }
  const outline = new three.Shape(points(roundRect(HEAD - 0.1, 1.62, 0.62, 14)));
  outline.holes.push(new three.Path(points(roundRect(0.36, 0.62, 0.18), -0.42).reverse()));
  const grip = studio.plastic("#ff7a2e");
  grip.map = null;
  const headShape = new three.ExtrudeGeometry(outline, {
    depth: 0.2,
    bevelEnabled: true,
    bevelSize: 0.075,
    bevelThickness: 0.1,
    bevelSegments: 7,
    curveSegments: 20,
  }).translate(-HEAD / 2 + 0.1, 0, -0.1);
  const head = solid(headShape, grip, key);
  solid(new three.BoxGeometry(0.16, 0.98, 0.3), dull, key).position.x = 0.09;

  // the grinder: it runs on a rod and tips down like a saw
  const ROD = { y: 2.72, z: -1.42 };
  const rod = tube(0.075, FACE - LEFT + 0.2, steel, (FACE + LEFT) / 2 + 0.15, dock);
  rod.position.set(rod.position.x, ROD.y, ROD.z);
  const [standFoot, standHead] = [
    { y: LID - 0.02, w: 0.42, d: 0.5, r: 0.12 },
    { y: ROD.y + 0.2, w: 0.34, d: 0.4, r: 0.12 },
  ];
  solid(post(standFoot, standHead, 0.05, 4), black).position.set(LEFT + 0.3, 0, ROD.z);
  const saw = put(new three.Group(), at(0), ROD.y, ROD.z);
  const [REACH, R] = [Math.abs(ROD.z - KZ), 0.5];
  const arm = new three.Group();
  saw.add(arm);
  tube(0.2, 0.62, black, 0, saw);
  const [beamFoot, beamHead] = [
    { y: -0.12, w: 0.2, d: REACH + 0.22, r: 0.09 },
    { y: 0.16, w: 0.18, d: REACH + 0.16, r: 0.08 },
  ];
  solid(post(beamFoot, beamHead, 0.04, 4), black, arm).position.set(0.27, 0, REACH / 2);
  tube(0.27, 0.46, black, 0.42, arm).position.z = REACH;
  const nose = new three.MeshStandardMaterial({ color: "#ff7a2e", roughness: 0.45 });
  tube(0.17, 0.03, nose, 0.66, arm).position.z = REACH;
  const wheel = new three.Group();
  wheel.position.z = REACH;
  arm.add(wheel);
  const disc = drawn(three, 256, 256, (pen) => {
    pen.fillStyle = "#8f8d8a";
    pen.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) {
      const [a, r] = [Math.random() * 7, 40 + Math.random() * 88];
      pen.strokeStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},.13)`;
      pen.beginPath();
      pen.arc(128, 128, r, a, a + 0.3);
      pen.stroke();
    }
    pen.strokeStyle = "#2a2826";
    pen.lineWidth = 9;
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047;
      pen.beginPath();
      pen.moveTo(128 + Math.cos(a) * 52, 128 + Math.sin(a) * 52);
      pen.lineTo(128 + Math.cos(a + 0.25) * 92, 128 + Math.sin(a + 0.25) * 92);
      pen.stroke();
    }
  });
  // thin at its rim, as it has to cut a notch
  const profile: Pair[] = [
    [0, -0.09],
    [0.36, -0.09],
    [R, -0.055],
    [R, 0.055],
    [0.36, 0.09],
    [0, 0.09],
  ];
  const stone = new three.Mesh(
    new three.LatheGeometry(points(profile), 64).rotateZ(Math.PI / 2),
    new three.MeshStandardMaterial({ color: "#b9b6b2", metalness: 0.85, roughness: 0.45 }),
  );
  stone.castShadow = true;
  const front = new three.Mesh(
    new three.CircleGeometry(0.4, 48).rotateY(-Math.PI / 2),
    new three.MeshStandardMaterial({ map: disc, metalness: 0.7, roughness: 0.4 }),
  );
  front.position.x = -0.095;
  wheel.add(stone, front);
  tube(0.1, 0.1, black, -0.12, wheel);
  /** How far the arm tips down so that the wheel touches the key this deep. */
  const tip = (deep: number) => Math.asin(clamp((KY + HALF - deep + R - ROD.y) / REACH, -0.9, 0.9));
  const RAISED = tip(0) + 0.62;

  // sparks
  const heat = new three.InstancedMesh(
    new three.BoxGeometry(1, 0.013, 0.013),
    new three.MeshBasicMaterial({
      toneMapped: false,
      transparent: true,
      blending: three.AdditiveBlending,
      depthWrite: false,
    }),
    SPARKS,
  );
  heat.frustumCulled = false;
  const bits = Array.from({ length: SPARKS }, () => ({
    p: new three.Vector3(),
    v: new three.Vector3(),
    age: 1,
    life: 1,
  }));
  let nextBit = 0;
  dock.add(heat);
  const flame = put(new three.PointLight("#ffb060", 0, 4.5, 1.7), 0, 0, 0);
  const spray = (x: number, y: number, many: number) => {
    for (let i = 0; i < many; i++) {
      const b = bits[nextBit++ % SPARKS];
      b.p.set(x + (Math.random() - 0.5) * 0.16, y, KZ + 0.1);
      b.v
        .set((Math.random() - 0.5) * 2.6, 0.2 + Math.random() * 1.9, 1)
        .normalize()
        .multiplyScalar(2.4 + Math.random() ** 2 * 6.5);
      b.age = 0;
      b.life = 0.16 + Math.random() * 0.5;
    }
  };

  /* what it does */

  const slide = new Spring(state.open ? IN : -9, 110, 19);
  if (!state.open) slide.to = 0;
  const turn = new Spring(state.open ? Math.PI / 2 : 0, 210, 17);
  const lift = new Spring(0, 300, 24);
  const run = new Spring(at(0), 90, 18);
  const tilt = new Spring(RAISED, 190, 24);
  const spin = new Spring(0, 26, 9);
  const thump = new Spring(0, 520, 20);
  const glow = new Spring(state.open ? 1 : 0.12, 80, 15);
  const flash = new Spring(0, 40, 10);
  const plans = createPlans(wake);
  const { later } = plans;
  let mode: "home" | "busy" | "open" | "drag" = state.open ? "open" : "busy";
  /** The tooth that is cut now, and since when. */
  let job: { i: number; t: number } | null = null;
  let seen: DeployCheck["state"][] = [];
  /** Somebody wants to turn the key, as soon as the last tooth is there. */
  let wanted = false;
  let renewing = false;
  const states = () => world.checks().map((check) => check.state);
  /** The first check that passed and has no tooth yet. */
  const uncut = () => {
    const list = states();
    return teeth.findIndex((tooth, i) => tooth < 1 && list[i] === "passed");
  };
  const ready = () =>
    n > 0 && states().every((one) => one === "passed") && teeth.every((tooth) => tooth === 1);
  const setOpen = (open: boolean) => {
    if (state.open === open) return;
    state.open = open;
    world.changed();
  };

  /** In it goes, and then it turns, or not. */
  const insert = () => {
    if (mode === "open" || mode === "busy") return;
    // first the teeth, then the lock
    if (job || uncut() >= 0) {
      wanted = true;
      return wake();
    }
    wanted = false;
    mode = "busy";
    slide.to = IN;
    later(0.52, () => {
      thump.v -= 1.6;
      knock(150, 0.45, 0.08);
    });
    later(0.72, () => {
      if (ready()) {
        turn.to = Math.PI / 2;
        return later(0.2, () => {
          mode = "open";
          thump.v -= 4.4;
          flash.x = 1;
          flash.v = 0;
          glow.to = 1;
          knock(76, 0.8, 0.18);
          keys.forEach((k, i) =>
            later(0.05 * i, () => {
              k.press = 1;
              knock(300 + i * 60, 0.12, 0.04);
            }),
          );
          setOpen(true);
          world.deploy();
        });
      }
      // it will not
      world.stuck();
      [0, 0.24, 0.42].forEach((t, i) =>
        later(t, () => {
          turn.v += [5.4, -4.6, 4.2][i];
          thump.v -= 0.8;
          knock(190, 0.35, 0.05);
        }),
      );
      later(0.95, () => (turn.to = slide.to = 0));
      later(1.5, () => {
        mode = "home";
        sync();
      });
    });
  };
  /** Away with the old key, here comes a blank one. */
  const renew = () => {
    const wait = mode === "open" ? 0.3 : 0;
    mode = "busy";
    renewing = true;
    wanted = false;
    job = null;
    plans.clear();
    setOpen(false);
    glow.to = 0.12;
    turn.to = 0;
    later(wait, () => (slide.to = -9.5));
    later(wait + 0.75, () => {
      teeth.fill(0);
      reshape();
      slide.x = -9.5;
      slide.v = slide.to = 0;
    });
    later(wait + 1.45, () => {
      mode = "home";
      renewing = false;
      knock(240, 0.2, 0.06);
      sync();
    });
  };
  /** The machine follows the checks. */
  const sync = () => {
    const now = states();
    now.slice(0, n).forEach((one, i) => {
      const k = keys[i];
      // down when it is done, up when it needs you
      k.y.to = one === "passed" ? -0.2 : one === "failed" ? 0.2 : 0;
      k.light.to = { waiting: 0.05, running: 1, passed: 0.34, failed: 1 }[one];
      k.red.to = one === "failed" ? 1 : 0;
      if (one !== "failed" || !seen[i] || seen[i] === "failed") return;
      thump.v -= 2;
      k.y.v += 3.5;
      knock(110, 0.5, 0.12);
    });
    seen = now;
    const again = teeth.some((tooth, i) => tooth > 0 && now[i] !== "passed");
    if (again && !renewing) return renew();
    wake();
  };
  /** Presses the key of a check. */
  const press = (i: number) => {
    const check = world.checks()[i];
    if (!check) return;
    keys[i].press = 1;
    knock(260, 0.25, 0.05);
    if (check.state === "failed") world.retry(check.name);
    wake();
  };

  /* hands */

  type Part = number | "key" | null;
  let over: Part = null;
  let focus: Part = null;
  let drag: { x: number; from: number; far: boolean } | null = null;
  let size = 80;
  const ray = new three.Raycaster();
  const hit = (e: MouseEvent): Part => {
    const { left, top: above, width, height } = canvas.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 2 - 1;
    ray.setFromCamera(new three.Vector2(x, 1 - ((e.clientY - above) / height) * 2), camera);
    const parts = [...keys.map((k) => k.cap), head, blade];
    const [first] = ray.intersectObjects(parts, false);
    return first ? (first.object.userData.key ?? "key") : null;
  };
  /** Takes the key. Says if it is there to be taken. */
  const down = (e: PointerEvent) => {
    if (mode !== "home" || job || hit(e) !== "key") return false;
    drag = { x: e.clientX, from: slide.x, far: false };
    return true;
  };
  const move = (e: PointerEvent) => {
    if (!drag) {
      const what = e.pointerType === "touch" ? null : hit(e);
      if (what === over) return;
      over = what;
      canvas.style.cursor = what === "key" ? "grab" : what === null ? "" : "pointer";
      return wake();
    }
    const d = (e.clientX - drag.x) / size;
    if (Math.abs(d) > 0.08) drag.far = true;
    if (!drag.far) return;
    mode = "drag";
    slide.to = clamp(drag.from + d, -0.6, IN);
    wake();
  };
  /** Lets go. Says if the key was moved. */
  const up = (cancelled = false) => {
    const d = drag;
    drag = null;
    if (!d?.far) return false;
    mode = "home";
    if (!cancelled && slide.to > IN * 0.55) insert();
    else slide.to = 0;
    wake();
    return true;
  };

  /* the motion */

  const v = new three.Vector3();
  const one = new three.Vector3();
  const [matrix, quat] = [new three.Matrix4(), new three.Quaternion()];
  const axis = new three.Vector3(1, 0, 0);
  const tint = new three.Color();
  /** The grinder looks for work, and does it. Says if it has any. */
  const grind = (dt: number, calm: boolean) => {
    const list = states();
    const next = uncut();
    if (calm) {
      // the teeth are there at once
      if (next >= 0 && !renewing) {
        list.forEach((check, i) => i < n && check === "passed" && (teeth[i] = 1));
        reshape();
        world.cut();
      }
      job = null;
    } else if (!job && mode === "home" && Math.abs(slide.x) < 0.05 && !drag && next >= 0)
      job = { i: next, t: 0 };
    if (!job) {
      flame.intensity *= Math.exp(-dt * 22);
      if (flame.intensity < 0.02) flame.intensity = 0;
      tilt.to = RAISED;
      // it waits over the next one
      const running = list.slice(0, n).indexOf("running");
      if (running >= 0) run.to = at(running);
      else if (mode === "open" || mode === "busy") run.to = at(0);
      spin.to = running >= 0 && mode === "home" ? 0.35 : 0;
      if (wanted && uncut() < 0 && mode === "home") insert();
      return flame.intensity > 0;
    }
    const { i } = job;
    const deep = DEPTHS[i];
    run.to = at(i);
    spin.to = 1;
    if (Math.abs(run.x - at(i)) > 0.012) return true;
    if (job.t === 0) tilt.to = tip(0) + 0.03;
    job.t += dt;
    const t = clamp((job.t - 0.2) / 0.62);
    if (t === 0) return true;
    const before = teeth[i];
    teeth[i] = Math.max(before, ease(t));
    tilt.to = tip(deep * teeth[i]);
    if (teeth[i] !== before) {
      reshape();
      const y = KY + HALF - deep * teeth[i];
      spray(at(i), y + 0.03, Math.ceil(dt * 420));
      flame.position.set(at(i), y + 0.12, KZ + 0.35);
      flame.intensity = 3 + Math.random() * 5;
      thump.v += (Math.random() - 0.5) * 0.5;
      if (Math.random() < dt * 26) knock(900 + Math.random() * 500, 0.05, 0.05);
    }
    if (t < 1) return true;
    world.cut();
    job = null;
    tilt.to = RAISED;
    knock(420, 0.25, 0.07);
    return true;
  };
  /** Moves the sparks. Says if one still glows. */
  const fly = (dt: number) => {
    let glowing = 0;
    bits.forEach((b, i) => {
      if (b.age >= b.life) return heat.setMatrixAt(i, matrix.makeScale(0, 0, 0));
      glowing++;
      b.age += dt;
      b.v.y -= 13 * dt;
      b.v.multiplyScalar(1 - dt * 1.3);
      b.p.addScaledVector(b.v, dt);
      const inside = Math.abs(b.p.x - MID) < wide / 2 && b.p.z < DEEP / 2;
      const ground = inside ? LID + 0.02 : 0.02;
      if (b.p.y < ground && b.v.y < 0) {
        b.p.y = ground;
        b.v.y *= -0.4;
        b.v.x *= 0.7;
        b.v.z *= 0.7;
      }
      const speed = b.v.length();
      quat.setFromUnitVectors(axis, one.copy(b.v).divideScalar(speed || 1));
      heat.setMatrixAt(i, matrix.compose(b.p, quat, v.set(Math.min(0.95, speed * 0.085), 1, 1)));
      const left = clamp(1 - b.age / b.life);
      heat.setColorAt(i, tint.setRGB(2.4 * left + 0.5, 1.5 * left ** 1.6, 0.75 * left ** 3));
    });
    heat.visible = glowing > 0;
    heat.instanceMatrix.needsUpdate = true;
    if (heat.instanceColor) heat.instanceColor.needsUpdate = true;
    return heat.visible;
  };
  const tick = (dt: number) => {
    const held = world.held();
    const calm = held || world.calm();
    let busy = !held && plans.pass(dt);
    if (drag) busy = true;
    if (grind(dt, calm)) busy = true;
    const settle = (spring: Spring) => {
      if (calm) spring.rest();
      else if (spring.step(dt)) busy = true;
    };
    const what = focus ?? over;
    lift.to = what === "key" && mode === "home" && !job ? 0.12 : 0;
    for (const spring of [slide, turn, lift, run, tilt, spin, thump, glow, flash]) settle(spring);
    if (spin.x > 0.01 && !calm) busy = true;
    if (!calm) wheel.rotation.x += spin.x * dt * 34;
    saw.position.x = run.x;
    arm.rotation.x = -tilt.x;
    key.position.set(SHOULDER + slide.x, KY + lift.x, KZ);
    key.rotation.x = -turn.x;
    plug.rotation.x = slide.x > IN * 0.4 ? -turn.x : 0;
    dock.position.y = clamp(thump.x * 0.5, -0.05, 0.08);

    // the plane that hides the blade moves with the machine
    dock.updateMatrixWorld();
    dock.localToWorld(v.set(FACE - 0.1, KY, KZ));
    cut.setFromNormalAndCoplanarPoint(one.set(-1, 0, 0).applyQuaternion(dock.quaternion), v);

    const list = states();
    keys.forEach((k, i) => {
      k.press = calm ? 0 : Math.max(0, k.press - dt * 5);
      if (k.press) busy = true;
      for (const spring of [k.y, k.light, k.red]) settle(spring);
      const up = what === i ? 0.03 : 0;
      k.group.position.y = LID - 0.16 + k.y.x + up - Math.sin(k.press * Math.PI) * 0.15;
      let beat = 1;
      if (!calm && list[i] === "running") beat = 0.72 + 0.28 * Math.sin(plans.now() * 6);
      if (!calm && list[i] === "failed") beat = 0.8 + 0.2 * Math.sin(plans.now() * 4);
      if (beat !== 1) busy = true;
      const power = k.light.x * beat + k.press * 0.8 * (mode === "open" ? 1 : 0.3);
      tint.copy(warm).lerp(red, clamp(k.red.x));
      k.well.color.copy(tint).multiplyScalar(0.03 + power * 1.5);
      k.bed.color.copy(tint).multiplyScalar(power * 1.4);
      k.spill.color.copy(tint);
      k.spill.opacity = clamp(power * 0.42);
      k.skin.emissive.copy(tint);
      k.skin.emissiveIntensity = power * 0.62;
    });
    const g = Math.max(0, glow.x) + flash.x * 0.8;
    ring.material.color.copy(warm).multiplyScalar(0.12 + g * 1.7);
    halo.opacity = clamp(g * 0.5);
    onDesk.opacity = clamp(g * 0.22 - 0.03);
    lamp.intensity = Math.max(0, g - 0.12) * 5;
    led.color.copy(warm).multiplyScalar(0.8 + flash.x);
    if (fly(held ? 0 : dt)) busy = true;
    studio.render();

    // the buttons for the keyboard and for screen readers lie on their parts
    const lay = (part: number | "key", thing: THREE.Object3D, x: number, y: number, w: number) => {
      thing.localToWorld(v.set(x, y, 0)).project(camera);
      world.spot(part, v.x * 0.5 + 0.5, 0.5 - v.y * 0.5, w * size);
    };
    keys.forEach((k, i) => lay(i, k.group, 0, 0.45, 1));
    lay("key", key, -HEAD / 2 + 0.1, 0, HEAD);
    return busy && !held;
  };
  // the first blank comes in
  if (!state.open)
    later(0.75, () => {
      mode = "home";
      knock(240, 0.2, 0.06);
    });
  sync();
  return {
    studio,
    tick,
    resize() {
      // the words at the bottom stay free
      size = studio.resize(all + 1.5, 6.7, 72);
    },
    insert,
    sync,
    press,
    down,
    move,
    up,
    /** A click on a part. */
    tap(e: MouseEvent) {
      const what = hit(e);
      if (typeof what === "number") press(what);
      else if (what) insert();
    },
    out() {
      over = null;
      wake();
    },
    look(what: Part) {
      focus = what;
      wake();
    },
  };
}

// ---------------------------------------------------------------- the component

const STYLE = `
[data-deploy] { display: flex; flex-wrap: wrap; align-items: center; align-content: end; justify-content: space-between; gap: 10px 14px; padding: clamp(16px, 4%, 32px) clamp(18px, 4%, 40px); text-align: start; letter-spacing: normal }
[data-deploy] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-deploy] > [data-spots] { position: absolute; inset: 0; pointer-events: none }
[data-deploy] > [data-spots] button { position: absolute; margin: 0; padding: 0; border: 0; border-radius: 12px; background: none; transform: translate(-50%, -50%); font-size: 0; outline: 0 solid #FF6A1F }
[data-deploy] > [data-spots] button:last-child { border-radius: 50%; outline-color: #141210 }
[data-deploy] > [data-spots] button:focus-visible { outline-width: 3px }
[data-deploy] > [role=status] { position: relative; flex: 1 1 7em; margin: 0; font-size: clamp(16px, 11px + 1.3vw, 24px); font-weight: 600; line-height: 1.3; letter-spacing: -0.015em; pointer-events: none }
[data-deploy] > [data-more] { position: relative }
[data-deploy] > [data-more]:empty { display: none }
[data-deploy][data-plain] > canvas { display: none }
[data-deploy][data-plain] > [data-spots] { display: flex; flex-wrap: wrap; align-content: start; gap: 8px; padding: 24px; pointer-events: auto }
[data-deploy][data-plain] > [data-spots] button { position: static; min-height: 44px; padding: 0 16px; background: #FFFFFF; color: inherit; transform: none; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer }
[data-deploy][data-plain] > [data-spots] button:last-child { border-radius: 12px; background: #FF6A1F }`;

/**
 * A blank key that gets one tooth for every check that passes. With all its teeth, it turns the lock and you are live.
 * Before that, it goes in but it will not turn. Every check is a key on the machine: down when it passed, glowing while
 * it runs, up and red when it failed. Press a failed one to run it again. When checks start over, the machine takes a
 * new blank.
 *
 * `root` can hold an element marked `data-more`, with a button in it for example. It stays at the bottom. After you
 * change the options, send `root` a "refresh" event. Returns a function that takes everything away again.
 */
export function mountDeployKey(root: HTMLElement, options: DeployKeyOptions): () => void {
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
  root.dataset.deploy = "";
  root.prepend(style, spots, status);

  let names: string[] = [];
  let given = "";
  let state: State = { teeth: new Float32Array(), open: false };
  let caps: HTMLButtonElement[] = [];
  let alive = true;
  let stuck = 0;
  let taken: number | null = null;
  /** The key was moved, so the click that comes after it means nothing. */
  let moved = false;
  const flat = () => root.dataset.plain === "";
  const allow = () => {
    if (options.sound ?? true) sounds.allow();
  };
  const passed = () => options.checks.filter((check) => check.state === "passed").length;
  const tell = () => {
    const { checks } = options;
    const failed = checks.find((check) => check.state === "failed");
    const running = checks.find((check) => check.state === "running");
    const missing = checks.length - passed();
    let text = `${passed()} of ${checks.length} checks passed`;
    if (running) text += `, ${running.name} is running`;
    // without 3D, there are no teeth to wait for
    const cut = flat() || state.teeth.every((tooth) => tooth === 1);
    if (!missing) text = cut ? "The key is ready. Turn it." : "All checks passed. Cutting the key.";
    if (failed) text = `${failed.name} failed. Press it to run it again.`;
    if (stuck)
      text = `It won’t turn. ${missing === 1 ? "One tooth is" : `${missing} teeth are`} missing.`;
    if (state.open) text = options.done ?? "You are live.";
    if (!checks.length) text = "No checks yet.";
    if (status.textContent !== text) status.textContent = text;
  };
  const calmDown = () => {
    clearTimeout(stuck);
    stuck = 0;
  };
  const refuse = () => {
    calmDown();
    stuck = window.setTimeout(() => {
      stuck = 0;
      tell();
    }, 3600);
    tell();
  };
  const deploy = () => queueMicrotask(() => alive && options.onDeploy?.());
  const retry = (name: string) => queueMicrotask(() => alive && options.onRetry?.(name));

  const button = (words: string, act: () => void, look: number | "key") => {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = words;
    el.addEventListener("click", () => {
      if (options.paused) return;
      allow();
      act();
    });
    el.addEventListener("focus", () => {
      if (el.matches(":focus-visible")) stage.scene?.look(look);
    });
    el.addEventListener("blur", () => stage.scene?.look(null));
    return el;
  };
  const handle = button(
    "Deploy",
    () => {
      if (stage.scene) return stage.scene.insert();
      if (!flat() || state.open) return;
      if (passed() < options.checks.length || !options.checks.length) return refuse();
      state.open = true;
      tell();
      deploy();
    },
    "key",
  );
  spots.append(handle);
  handle.ariaLabel = "Deploy: put the key in the lock and turn it";

  const stage = createStage(
    root,
    (three, canvas, face) =>
      buildMachine(three, canvas, {
        face,
        names,
        state,
        checks: () => options.checks,
        calm: () => reduced.matches,
        held: () => !!options.paused,
        wake: () => stage.wake(),
        knock: (...how) => {
          if (alive && (options.sound ?? true)) sounds.knock(...how);
        },
        changed: () => {
          calmDown();
          tell();
        },
        cut: tell,
        stuck: refuse,
        deploy,
        retry,
        spot: (part, x, y, size) => {
          const el = part === "key" ? handle : caps[part];
          if (el)
            el.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${size}px;height:${size}px`;
        },
      }),
    (error) => {
      console.warn("Deploy key is plain buttons, because 3D isn’t available.", error);
      for (const el of [...caps, handle]) el.style.cssText = "";
    },
  );

  // the pretend hand of a demo has no target, so only the places count
  const onCanvas = (e: Event) => !e.isTrusted || e.target === stage.canvas;
  root.addEventListener(
    "pointerdown",
    (e) => {
      moved = false;
      if (e.button || options.paused || taken !== null || !onCanvas(e)) return;
      if (!stage.scene?.down(e)) return;
      taken = e.pointerId;
      if (e.isTrusted) stage.canvas.setPointerCapture(e.pointerId);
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
    moved = !!stage.scene?.up(e.type === "pointercancel");
  };
  root.addEventListener("pointerup", release, listen);
  root.addEventListener("pointercancel", release, listen);
  root.addEventListener("pointerleave", () => stage.scene?.out(), listen);
  root.addEventListener(
    "click",
    (e) => {
      if (options.paused || moved || !onCanvas(e)) return;
      if (e.isTrusted) allow();
      stage.scene?.tap(e);
    },
    listen,
  );
  reduced.addEventListener("change", () => stage.wake(), listen);

  const read = () => {
    const { checks } = options;
    const now = JSON.stringify(checks);
    const other = checks.slice(0, MOST).map((check) => check.name);
    if (JSON.stringify(other) !== JSON.stringify(names)) {
      // other checks, another machine
      names = other;
      state = { teeth: new Float32Array(names.length), open: false };
      caps = names.map((_, i) =>
        button(
          "",
          () => {
            if (stage.scene) stage.scene.press(i);
            else if (flat() && options.checks[i].state === "failed") retry(names[i]);
          },
          i,
        ),
      );
      spots.replaceChildren(...caps, handle);
      stage.rebuild();
    }
    if (now !== given) {
      given = now;
      calmDown();
      caps.forEach((cap, i) => {
        const { name, state: how } = checks[i];
        cap.textContent = `${name}: ${how}${how === "failed" ? ". Run it again" : ""}`;
      });
      // without 3D, nothing else takes the key out again
      if (flat() && passed() < checks.length) state.open = false;
      stage.scene?.sync();
    }
    tell();
    stage.wake();
  };
  root.addEventListener("refresh", read, listen);
  read();

  return () => {
    alive = false;
    signal.abort();
    calmDown();
    stage.close();
    sounds.close();
    for (const node of [style, spots, status]) node.remove();
    delete root.dataset.deploy;
  };
}

/* React */

export interface DeployKeyProps extends DeployKeyOptions {
  /** Stays at the bottom, such as a button for a new run. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function DeployKey({ children, className, style, ...options }: DeployKeyProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<DeployKeyOptions>(options);
  const { checks, onDeploy, onRetry, done, sound, paused } = options;

  useEffect(() => mountDeployKey(root.current!, live.current), []);
  useEffect(() => {
    Object.assign(live.current, { checks, onDeploy, onRetry, done, sound, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  }, [checks, onDeploy, onRetry, done, sound, paused]);

  return (
    <div
      ref={root}
      data-slot="deploy-key"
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
      <div data-more="">{children}</div>
    </div>
  );
}
