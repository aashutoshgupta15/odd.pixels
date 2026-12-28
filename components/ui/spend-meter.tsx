"use client";

// Spend meter from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type * as THREE from "three";

export interface SpendMeterOptions {
  /** The last total you know. It counts on by itself until you pass the next one. */
  spent: number;
  /** What is spent in an hour right now. */
  rate: number;
  /** The switch trips here. Without a limit, it never does. */
  limit?: number;
  /** What one turn of the disc costs. */
  turn?: number;
  currency?: string;
  /** The switch moved: by hand, or because the limit was reached. */
  onSwitch?: (on: boolean, why: "hand" | "limit") => void;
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
function loft(three: Three, rings: Ring[], { steps = 10, world = false } = {}) {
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
  const c = pos.length / 3;
  const first = (rings.length - 1) * n;
  pos.push(0, high, 0);
  uv.push(0.5, 1);
  for (let i = 0; i < n; i++) index.push(first + i, c, first + ((i + 1) % n));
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

const [EYE, LOOK, FOV]: [V3, V3, number] = [[-3.4, 9.2, 15.4], [0, 1.25, 0], 24];
/** How big the lamp is: tall things need a small one. */
const SPREAD = 0.6;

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
    light.position.set(8 + x * SPREAD, 13, -6 + z * SPREAD);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    const reach = { left: -8, right: 8, top: 8, bottom: -8, near: 2, far: 34 };
    Object.assign(light.shadow.camera, reach);
    light.shadow.radius = 5;
    light.shadow.bias = -0.0035;
    light.shadow.normalBias = 0.06;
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
      band.frequency.value = Math.min(20000, tone * 11);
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

// ---------------------------------------------------------------- hands

/** What a mouse or a finger can do with a scene. */
interface Handy extends Scene {
  move: (e: PointerEvent) => void;
  /** A click, or a tap. */
  tap: (e: MouseEvent) => void;
  /** The mouse has left the picture. */
  out: () => void;
}

/** Tells the scene what people do on the picture. `allow` is called for everything that may start a sound. */
function followHands<T extends Handy>(
  root: HTMLElement,
  stage: { readonly scene: T | undefined; readonly canvas: HTMLCanvasElement },
  paused: () => boolean | undefined,
  allow: () => void,
  signal: AbortSignal,
) {
  // the pretend hand of a demo points at the whole thing
  const onCanvas = ({ target, isTrusted }: Event) =>
    target === stage.canvas || (!isTrusted && target === root);
  const move = (e: PointerEvent) => {
    if (paused()) return;
    if (onCanvas(e)) stage.scene?.move(e);
    else stage.scene?.out();
  };
  const click = (e: MouseEvent) => {
    if (paused() || !onCanvas(e)) return;
    if (e.isTrusted) allow();
    stage.scene?.tap(e);
  };
  root.addEventListener("pointermove", move, { signal });
  root.addEventListener("pointerleave", () => stage.scene?.out(), { signal });
  root.addEventListener("click", click, { signal });
}

// ---------------------------------------------------------------- the meter

/** What the meter wants to know and to tell. */
interface World {
  face: string;
  currency: string;
  total: () => number;
  /** What is spent in an hour, or nothing if it is off. */
  rate: () => number;
  limit: () => number | undefined;
  turn: () => number;
  on: () => boolean;
  calm: () => boolean;
  held: () => boolean;
  wake: () => void;
  knock: (tone: number, loud: number, long: number) => void;
  /** Somebody pressed the switch. */
  press: () => void;
  /** Where the switch is on the canvas, and its size in pixels. */
  spot: (x: number, y: number, w: number, h: number) => void;
}

/** Four whole numbers and two decimals. */
const DRUMS = 6;
/** The foot: how high, how wide, how deep. */
const [FOOT, W, D] = [0.56, 5.5, 5.6];
/** The tower behind the disc, and where its front is. */
const [TW, TD, TH, FACE] = [4.86, 1.24, 3.5, -1.36];
/** The drums: how wide, one number on them, how big, how much one sees, and how high they are. */
const [CELL, ARC, R, SEEN, HIGH] = [0.6, 0.72, 0.8, 1.34, 2.62];
/** The disc and the glass over it. */
const [DR, DY, DZ, GR] = [1.56, 1.12, 0.06, 1.76];
/** The slit of light that shows how much of the limit is gone. */
const [GX, GW, GZ] = [-2.24, 3.1, 2.44];
/** The switch. */
const [KX, KZ] = [1.9, 1.94];

function buildMeter(three: Three, canvas: HTMLCanvasElement, world: World) {
  const { knock, wake, face, currency } = world;
  const studio = createStudio(three, canvas);
  const { scene, camera, black } = studio;
  const all = new three.Group();
  all.rotation.y = 0.12;
  scene.add(all);
  const solid = (shape: THREE.BufferGeometry, look: THREE.Material, into: THREE.Object3D = all) => {
    const mesh = new three.Mesh(shape, look);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
    return mesh;
  };
  const put = <T extends THREE.Object3D>(thing: T, x: number, y: number, z: number) => {
    thing.position.set(x, y, z);
    all.add(thing);
    return thing;
  };
  /** Light that lies on something. */
  const glow = (w: number, d: number, blur: number, r: number) => {
    const spot = softSpot(three, ORANGE, w, d, blur, r);
    spot.material.blending = three.AdditiveBlending;
    return spot;
  };
  const lit = (color: string) => new three.MeshBasicMaterial({ color, toneMapped: false });
  const points = (list: Pair[]) => list.map(([x, y]) => new three.Vector2(x, y));
  /** Words that are printed on something. */
  const label = (
    w: number,
    h: number,
    draw: (pen: CanvasRenderingContext2D, w: number, h: number) => void,
  ) => {
    const map = drawn(three, w * 200, h * 200, (pen) => draw(pen, w * 200, h * 200));
    const ink = { map, transparent: true, roughness: 0.7 };
    const over = { polygonOffset: true, polygonOffsetFactor: -2 };
    const look = new three.MeshStandardMaterial({ ...ink, ...over });
    return new three.Mesh(new three.PlaneGeometry(w, h), look);
  };

  // the body: a foot and a tower
  const footRings = [
    [0, 0.14, 0.62],
    [0.05, 0.02, 0.67],
    [0.15, 0, 0.68],
    [0.18, 0.06, 0.66],
    [0.185, 0.14, 0.62],
    [0.215, 0.14, 0.62],
    [0.235, 0.07, 0.65],
    [FOOT - 0.1, 0.09, 0.64],
    [FOOT - 0.03, 0.15, 0.61],
    [FOOT, 0.28, 0.55],
  ].map(([y, less, r]) => ({ y, w: W - less, d: D - less, r }));
  solid(loft(three, footRings, { steps: 16, world: true }), black);
  put(softSpot(three, "rgba(0,0,0,.85)", W - 0.3, D - 0.3, 0.6, 0.6), 0, 0.006, 0);
  all.add(
    studio.cable([
      [1.6, 0.35, -2.5],
      [1.9, 0.4, -3.4],
      [3.6, 0.3, -4.8],
      [8, 0.12, -5.2],
      [16, 0.11, -4],
    ]),
  );
  const towerRings = [
    [0, 0, 0.34],
    [TH - 0.2, 0, 0.34],
    [TH - 0.08, 0.05, 0.32],
    [TH - 0.02, 0.15, 0.28],
    [TH, 0.32, 0.2],
  ].map(([y, less, r]) => ({ y, w: TW - less, d: TD - less, r }));
  solid(loft(three, towerRings, { steps: 16, world: true }), black).position.z = FACE - TD / 2;

  // the number drums, seen through a window
  const strip = (ink: string, paper: string, smear: boolean) => {
    const map = drawn(three, 200, 2400, (pen) => {
      pen.fillStyle = paper;
      pen.fillRect(0, 0, 200, 2400);
      pen.fillStyle = ink;
      pen.font = `800 196px ${face}`;
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      const many = smear ? 40 : 1;
      pen.globalAlpha = smear ? 0.045 : 1;
      for (let k = 0; k < many; k++)
        for (let i = -1; i < 11; i++) {
          const y = i * 240 + 128 + (smear ? (k - many / 2) * 7 : 0);
          pen.fillText(String((i + 10) % 10), 100, y);
        }
    });
    map.wrapT = three.RepeatWrapping;
    return map;
  };
  const [white, orange] = [
    ["#141210", "#f7f3ec"],
    ["#1a0d04", "#ff7a2e"],
  ].map(([ink, paper]) => [strip(ink, paper, false), strip(ink, paper, true)]);
  const bent = new three.PlaneGeometry(CELL - 0.045, SEEN, 1, 28);
  const { position } = bent.attributes;
  const dark = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const a = position.getY(i) / R;
    position.setY(i, Math.sin(a) * R);
    position.setZ(i, Math.cos(a) * R - R);
    dark.fill(clamp(1.2 - (Math.abs(a) / 0.62) ** 2.2, 0.12, 1), i * 3, i * 3 + 3);
  }
  bent.setAttribute("color", new three.BufferAttribute(dark, 3));
  bent.computeVertexNormals();
  const left = -((DRUMS - 1) * CELL + 0.16) / 2 + 0.2;
  const drums = Array.from({ length: DRUMS }, (_, i) => {
    const maps = (i === DRUMS - 1 ? orange : white).map((one) => {
      const map = one.clone();
      map.repeat.y = SEEN / ARC / 10;
      return map;
    });
    const look = { map: maps[0], vertexColors: true, roughness: 0.55 };
    const skin = new three.MeshStandardMaterial(look);
    const cents = i >= DRUMS - 2 ? 0.16 : 0;
    const drum = put(new three.Mesh(bent, skin), left + i * CELL + cents, HIGH, FACE + 0.15);
    drum.receiveShadow = true;
    return { maps, skin, was: 0 };
  });
  const wide = DRUMS * CELL + 0.16;
  const rim = new three.Shape(points(roundRect(wide + 0.34, 1.16, 0.2, 14)));
  rim.holes.push(new three.Path(points(roundRect(wide + 0.02, 0.84, 0.07, 14)).reverse()));
  const frame = new three.ExtrudeGeometry(rim, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSize: 0.045,
    bevelThickness: 0.05,
    bevelSegments: 5,
  });
  solid(frame, black).position.set(left + ((DRUMS - 1) * CELL + 0.16) / 2, HIGH, FACE + 0.02);
  const dot = lit(ORANGE);
  solid(new three.CylinderGeometry(0.052, 0.052, 0.03, 24).rotateX(Math.PI / 2), dot).position.set(
    left + (DRUMS - 2.5) * CELL + 0.08,
    HIGH - 0.3,
    FACE + 0.17,
  );
  const sign = label(0.5, 0.8, (pen, w, h) => {
    pen.fillStyle = "#f2ede4";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    let px = 122;
    do pen.font = `700 ${(px -= 4)}px ${face}`;
    while (px > 20 && pen.measureText(currency).width > w - 6);
    pen.fillText(currency, w / 2, h / 2);
  });
  put(sign, -TW / 2 + 0.36, HIGH, FACE + 0.004);

  // the disc
  const steel = studio.metal("#d4d0c9", 0.27);
  steel.emissive.set("#ff4a08");
  const spin = put(new three.Group(), 0, DY, DZ);
  const plate = points([
    [0, -0.035],
    [DR - 0.03, -0.035],
    [DR, -0.02],
    [DR, 0.02],
    [DR - 0.03, 0.035],
    [0.3, 0.035],
    [0.27, 0.075],
    [0, 0.075],
  ]);
  solid(new three.LatheGeometry(plate, 128), steel, spin);
  const round = new three.CircleGeometry(DR, 96).rotateX(-Math.PI / 2);
  const ticks = drawn(three, 1024, 1024, (pen) => {
    pen.translate(512, 512);
    pen.strokeStyle = "#23201d";
    for (let i = 0; i < 100; i++) {
      pen.lineWidth = i % 10 ? 3 : 6;
      pen.beginPath();
      pen.moveTo(0, 498);
      pen.lineTo(0, i % 10 ? 478 : 462);
      pen.stroke();
      pen.rotate((Math.PI * 2) / 100);
    }
    pen.lineWidth = 1;
    pen.globalAlpha = 0.13;
    for (let r = 100; r < 456; r += 5) {
      pen.beginPath();
      pen.arc(0, 0, r, 0, 7);
      pen.stroke();
    }
  });
  const marks = new three.MeshBasicMaterial({ map: ticks, transparent: true, depthWrite: false });
  const scale = new three.Mesh(round, marks);
  scale.position.y = 0.038;
  spin.add(scale);
  /** The mark on the disc. The faster it goes, the longer the light that it draws. */
  const comet = new three.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { head: { value: 0 }, tail: { value: 0.01 }, heat: { value: 0 } },
    vertexShader: `
      varying vec2 p;
      void main() {
        p = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float head, tail, heat;
      void main() {
        float r = length(p), t = 6.2831853;
        float back = mod(head - atan(p.x, p.y), t);
        float px = fwidth(r) + .004, w = .13;
        float band = smoothstep(.98, .98 + px, r) * (1. - smoothstep(1.36 - px, 1.36, r));
        float turns = exp(-t / tail);
        float a = back < w ? 1. : exp(-(back - w) / tail) / (1. - turns * .55);
        a = max(a, smoothstep(t - px * 1.4, t, back));
        vec3 c = mix(vec3(1., .16, .012), vec3(1., .42, .07), heat * a);
        gl_FragColor = vec4(c, band * clamp(a, 0., 1.));
        #include <colorspace_fragment>
      }`,
  });
  put(new three.Mesh(round, comet), 0, DY + 0.041, DZ).renderOrder = 2;
  const axle = new three.CylinderGeometry(0.075, 0.075, 0.78, 24);
  solid(axle, studio.metal("#8d8880", 0.35)).position.set(0, FOOT + 0.52, DZ);
  const seat = new three.CylinderGeometry(0.26, 0.34, 0.2, 40);
  solid(seat, black).position.set(0, FOOT + 0.08, DZ);
  const under = put(glow(2.5, 2.5, 0.7, 1.25), 0, FOOT + 0.012, DZ).material;
  const wall = put(glow(3, 0.5, 0.7, 0.25), 0, DY + 0.16, FACE + 0.012);
  wall.rotation.x = Math.PI / 2;
  // a glass bowl over it: clear in the middle, bright at the edge, with the lamp in it
  const bowl = new three.SplineCurve(
    points([
      [GR, 0],
      [GR, 0.4],
      [GR, 0.72],
      [GR - 0.05, 0.86],
      [GR - 0.17, 0.95],
      [GR - 0.36, 0.985],
      [1, 1],
      [0.5, 1.004],
      [0.001, 1.005],
    ]),
  );
  const glass = new three.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 n, e;
      void main() {
        vec4 m = modelViewMatrix * vec4(position, 1.);
        n = normalMatrix * normal;
        e = -m.xyz;
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: `
      varying vec3 n, e;
      void main() {
        vec3 a = normalize(n), b = normalize(e), r = reflect(-b, a);
        float f = pow(1. - abs(dot(a, b)), 2.6);
        float lamp = smoothstep(.86, .93, dot(r, normalize(vec3(-.62, .62, .48)))) * .5;
        float strip = (1. - smoothstep(.02, .05, abs(a.x - .74))) * (1. - smoothstep(.3, .5, abs(a.y - .4))) * .4;
        gl_FragColor = vec4(vec3(1.), clamp(.035 + f * .5 + lamp + strip, 0., .75));
      }`,
  });
  put(
    new three.Mesh(new three.LatheGeometry(bowl.getPoints(60), 96), glass),
    0,
    FOOT,
    DZ,
  ).renderOrder = 3;
  const collar = new three.TorusGeometry(GR + 0.02, 0.06, 14, 96).rotateX(Math.PI / 2);
  solid(collar, black).position.set(0, FOOT + 0.015, DZ);

  // how much of the limit is gone: a slit of light
  const strap = (w: number, d: number) => new three.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const gauge = new three.Group();
  all.add(gauge);
  const trough = new three.Mesh(
    strap(GW + 0.06, 0.135),
    new three.MeshBasicMaterial({ color: "#050505" }),
  );
  trough.position.set(GX + GW / 2, FOOT + 0.006, GZ);
  const bar = new three.Mesh(strap(1, 0.075).translate(0.5, 0, 0), lit("#ff7a2e"));
  bar.position.set(GX, FOOT + 0.012, GZ);
  const leak = glow(1, 0.08, 0.16, 0.04);
  leak.position.set(0, FOOT + 0.009, GZ);
  leak.material.opacity = 0.75;
  gauge.add(trough, bar, leak);
  let numbers: ReturnType<typeof label> | null = null;
  let printed: number | undefined;
  /** Prints the limit next to the slit. */
  const print = () => {
    const limit = world.limit();
    gauge.visible = limit !== undefined;
    if (limit === printed) return;
    printed = limit;
    if (numbers) {
      numbers.removeFromParent();
      numbers.geometry.dispose();
      numbers.material.map?.dispose();
      numbers.material.dispose();
    }
    if (limit === undefined) return;
    numbers = label(GW + 0.3, 0.3, (pen, w, h) => {
      pen.fillStyle = "#f2ede4";
      pen.font = `700 44px ${face}`;
      pen.textBaseline = "middle";
      pen.fillText("0", 30, h / 2);
      pen.textAlign = "right";
      pen.fillText(`limit ${currency}${limit.toLocaleString("en")}`, w - 30, h / 2);
    });
    numbers.rotation.x = -Math.PI / 2;
    numbers.position.set(GX + GW / 2, FOOT + 0.008, GZ - 0.23);
    gauge.add(numbers);
  };
  print();

  // the switch
  const block = (low: Ring, high: Ring, edge: number, steps = 10) =>
    loft(three, softBlock(low, high, edge), { steps });
  const well = solid(
    block({ y: 0, w: 1.2, d: 1.3, r: 0.2 }, { y: 0.07, w: 1.14, d: 1.24, r: 0.18 }, 0.03),
    black,
  );
  well.position.set(KX, FOOT, KZ);
  const halo = put(glow(0.92, 1.02, 0.17, 0.14), KX, FOOT + 0.075, KZ).material;
  const rocker = put(new three.Group(), KX, FOOT + 0.1, KZ);
  const cap = solid(
    block({ y: -0.08, w: 0.9, d: 1, r: 0.14 }, { y: 0.26, w: 0.84, d: 0.94, r: 0.13 }, 0.05, 8),
    studio.plastic("#fffdfa"),
    rocker,
  );
  const word = label(0.74, 0.8, (pen, w, h) => {
    pen.fillStyle = "#141210";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `800 52px ${face}`;
    pen.fillText("ON", w / 2, h * 0.27);
    pen.fillText("OFF", w / 2, h * 0.76);
  });
  word.rotation.x = -Math.PI / 2;
  word.position.y = 0.264;
  word.receiveShadow = true;
  rocker.add(word);

  /* hands */

  let over = false;
  let focus = false;
  const ray = new three.Raycaster();
  const hit = (e: MouseEvent) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 2 - 1;
    ray.setFromCamera(new three.Vector2(x, 1 - ((e.clientY - top) / height) * 2), camera);
    return ray.intersectObjects([cap, well]).length > 0;
  };
  const point = (on: boolean) => {
    if (on === over) return;
    over = on;
    canvas.style.cursor = on ? "pointer" : "";
    wake();
  };

  /* the motion */

  const tilt = new Spring(world.on() ? -1 : 1, 620, 24);
  const jolt = new Spring(0, 480, 17);
  const cold = new three.Color("#d4d0c9");
  const hot = new three.Color("#ff9a55");
  const v = new three.Vector3();
  let shown = world.total();
  let cents = Math.floor(shown / 0.01);
  /** Turns in a second, and how far it has turned. */
  let [speed, angle] = [0, 0.6];
  let nap = 0;
  let size = 60;
  const tick = (dt: number) => {
    const held = world.held();
    const calm = held || world.calm();
    const real = world.total();
    const rate = world.rate() / 3600;
    // the drums follow the real total. A big jump rolls there
    const gap = real - shown;
    if (calm || Math.abs(gap) < 1e-6) shown = real;
    else if (gap > 0) shown = Math.min(real, shown + (rate + gap * 5) * dt);
    else shown = mix(shown, real, 1 - Math.exp(-dt * 9));
    const want = Math.min(24, rate / world.turn());
    if (!held) {
      speed = mix(speed, want, 1 - Math.exp(-dt * (want > speed ? 2.1 : 1.25)));
      if (want === 0 && speed < 0.012) speed = 0;
    }
    if (!calm) angle = (angle + speed * dt * Math.PI * 2) % (Math.PI * 2);
    const heat = clamp((speed - 2.6) / 13);
    let busy = false;
    for (const spring of [tilt, jolt])
      if (calm) spring.rest();
      else if (spring.step(dt)) busy = true;

    // from the last drum to the first: one moves on while the one after it goes from 9 to 0
    let carry = 0;
    for (let i = DRUMS - 1, unit = 0.01; i >= 0; i--, unit *= 10) {
      const drum = drums[i];
      const whole = Math.floor(shown / unit + 1e-7);
      const at = i === DRUMS - 1 ? (calm ? whole : shown / unit) : whole + carry;
      const digit = ((at % 10) + 10) % 10;
      carry = clamp(digit - 9);
      const map = drum.maps[+(!calm && Math.abs(at - drum.was) / dt > 11)];
      drum.was = at;
      drum.skin.map = map;
      map.offset.y = 1 - (digit + 0.5) / 10 - map.repeat.y / 2;
    }
    const now = Math.floor(shown / 0.01);
    if (now !== cents && speed < 5) knock(1500, 0.035, 0.018);
    cents = now;

    spin.rotation.y = angle;
    marks.opacity = clamp(1.25 - speed / 3, 0.1);
    comet.uniforms.head.value = angle + 0.065;
    comet.uniforms.tail.value = calm ? 0.02 : 0.012 + speed * 0.42;
    comet.uniforms.heat.value = heat;
    steel.color.copy(cold).lerp(hot, heat * 0.85);
    steel.emissiveIntensity = heat * 0.3;
    under.opacity = clamp(speed / 5) * 0.16 + heat * 0.75;
    wall.material.opacity = clamp(speed / 5) * 0.1 + heat * 0.55;
    const share = clamp(shown / Math.max(world.limit() ?? Infinity, 0.01), 0.004, 1);
    bar.scale.x = leak.scale.x = GW * share;
    leak.position.x = GX + (GW * share) / 2;
    halo.opacity = clamp(0.5 - tilt.x * 0.5) * 0.95;
    dot.color.set(ORANGE).multiplyScalar(world.on() ? 1 : 0.28);
    rocker.rotation.x = tilt.x * 0.1;
    rocker.position.y = FOOT + 0.1 + (over || focus ? 0.02 : 0);
    all.position.y = Math.max(0, jolt.x) * 0.5;
    all.rotation.z = jolt.x * 0.05;
    studio.render();
    // the switch for the keyboard and for screen readers lies on the switch
    rocker.localToWorld(v.set(0, 0.2, 0)).project(camera);
    world.spot(v.x * 0.5 + 0.5, 0.5 - v.y * 0.5, size * 1.15, size * 1.05);
    clearTimeout(nap);
    if (held) return false;
    if (calm) {
      // nothing turns, but the numbers still count
      if (rate) nap = window.setTimeout(wake, 1000);
      return false;
    }
    return busy || speed > 0 || rate > 0 || Math.abs(real - shown) > 1e-5;
  };
  return {
    studio,
    tick,
    resize() {
      const tall = canvas.clientWidth < canvas.clientHeight * 1.05;
      // the words at the bottom stay free
      size = studio.resize(tall ? 6.6 : 9.4, tall ? 7.4 : 6.9, 64);
    },
    leave: () => clearTimeout(nap),
    print,
    /** The switch has moved. */
    flip(tripped: boolean) {
      tilt.to = world.on() ? -1 : 1;
      if (tripped) {
        jolt.v = 3.4;
        knock(70, 0.9, 0.2);
      }
      knock(210, 0.6, 0.06);
      knock(1900, 0.12, 0.02);
      wake();
    },
    move: (e: PointerEvent) => point(e.pointerType !== "touch" && hit(e)),
    out: () => point(false),
    tap(e: MouseEvent) {
      if (hit(e)) world.press();
    },
    look(on: boolean) {
      focus = on;
      wake();
    },
  };
}

// ---------------------------------------------------------------- the component

const STYLE = `
[data-meter] { display: flex; flex-wrap: wrap; align-items: center; align-content: end; justify-content: space-between; gap: 10px 14px; padding: clamp(16px, 4%, 32px) clamp(18px, 4%, 40px); text-align: start; letter-spacing: normal }
[data-meter] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-meter] > [data-spots] { position: absolute; inset: 0; pointer-events: none }
[data-meter] > [data-spots] > * { position: absolute; box-sizing: border-box; margin: 0; padding: 0; border: 0; border-radius: 12px; background: none; transform: translate(-50%, -50%); font-size: 0; outline: 0 solid #141210 }
[data-meter] > [data-spots] > :focus-visible { outline-width: 3px }
[data-meter] > [data-says] { position: relative; flex: 1 1 7em; min-width: 0; margin: 0; font-size: clamp(16px, 11px + 1.3vw, 24px); font-weight: 600; line-height: 1.3; letter-spacing: -0.015em; overflow-wrap: anywhere; pointer-events: none }
[data-meter] > [data-more] { position: relative; display: flex; gap: 8px }
[data-meter] > [data-more]:empty { display: none }
[data-meter][data-plain] > canvas { display: none }
[data-meter][data-plain] > [data-spots] { display: flex; flex-wrap: wrap; align-content: start; gap: 8px; padding: 24px; pointer-events: auto }
[data-meter][data-plain] > [data-spots] > * { position: static; min-height: 44px; padding: 0 16px; background: #FFFFFF; color: inherit; transform: none; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer }
[data-meter] > [role=status] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
[data-meter] > [data-spots] > span { display: none }
[data-meter][data-plain] > [data-spots] > span { display: block; flex: 1 0 100%; padding: 0; background: none; font-size: clamp(40px, 9vw, 64px); font-weight: 800; font-variant-numeric: tabular-nums; cursor: auto }
[data-meter][data-plain] > [data-spots] > button { background: #FF6A1F }`;

/** A time that is easy to read: “12 minutes”. */
function span(seconds: number) {
  const steps: [number, number, string][] = [
    [90, 1, "second"],
    [5400, 60, "minute"],
    [172800, 3600, "hour"],
    [Infinity, 86400, "day"],
  ];
  const [, unit, name] = steps.find(([most]) => seconds < most) ?? steps[3];
  const n = Math.max(1, Math.round(seconds / unit));
  return `${n.toLocaleString("en")} ${name}${n === 1 ? "" : "s"}`;
}

/**
 * An old electricity meter for what your API costs. One turn of the disc is one cent, so it spins as fast as you
 * spend. At the limit the switch trips by itself.
 *
 * `root` can hold an element marked `data-more`, with a button in it for example. It stays at the bottom. After you
 * change the options, send `root` a "refresh" event. Returns a function that takes everything away again.
 */
export function mountSpendMeter(root: HTMLElement, options: SpendMeterOptions): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sounds = createSounds();
  const style = document.createElement("style");
  style.textContent = STYLE;
  const spots = document.createElement("div");
  spots.dataset.spots = "";
  const amount = document.createElement("span");
  const lever = document.createElement("button");
  lever.type = "button";
  lever.setAttribute("role", "switch");
  lever.ariaLabel = "Spending allowed";
  spots.append(amount, lever);
  const words = document.createElement("p");
  words.dataset.says = "";
  /** Only says what is new, because the words count all the time. */
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  root.dataset.meter = "";
  root.setAttribute("role", "group");
  root.ariaLabel = "Spending";
  root.prepend(style, spots, words, status);

  let on = true;
  let alive = true;
  let currency = "";
  /** The count: a total, when it was right, and how fast it has grown since then. */
  const count = { spent: NaN, base: 0, at: 0, rate: 0, paused: false };
  const allow = () => {
    if (options.sound ?? true) sounds.allow();
  };
  const total = () => {
    const { base, at, rate, paused } = count;
    const runs = on && !paused;
    const now = base + (runs ? (rate / 3_600_000) * (performance.now() - at) : 0);
    return Math.min(now, Math.max(base, options.limit ?? Infinity));
  };
  /** Goes on counting from here. */
  const hold = (base = total()) => {
    count.base = base;
    count.at = performance.now();
  };
  const money = (n: number) => {
    const digits = { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 };
    return currency + n.toLocaleString("en", digits);
  };
  const tell = () => {
    const { limit } = options;
    const now = total();
    const pace = `${money(count.rate)} an hour.`;
    let text = "Off. Nothing is being spent.";
    if (!on && limit !== undefined && now >= limit - 1e-9)
      text = "Limit reached. The meter cut it off.";
    else if (on && count.rate <= 0) text = "Nothing is being spent.";
    else if (on) {
      text = pace;
      if (limit !== undefined) text += ` Limit in ${span(((limit - now) / count.rate) * 3600)}.`;
    }
    const news = on ? `On. ${pace}` : text;
    if (words.textContent !== text) words.textContent = text;
    if (status.textContent !== news) status.textContent = news;
    const cents = Math.floor(now * 100 + 1e-7) / 100;
    amount.textContent = currency + cents.toFixed(2);
    lever.ariaChecked = String(on);
    lever.setAttribute("aria-description", `${money(cents)} spent`);
    lever.textContent = on ? "Cut it off" : "Turn it on";
  };
  const flip = (why: "hand" | "limit") => {
    hold();
    on = !on;
    const now = on;
    tell();
    stage.scene?.flip(why === "limit");
    queueMicrotask(() => alive && options.onSwitch?.(now, why));
  };

  const stage = createStage(
    root,
    (three, canvas, face) =>
      buildMeter(three, canvas, {
        face,
        currency,
        total,
        rate: () => (on ? count.rate : 0),
        limit: () => options.limit,
        turn: () => options.turn || 0.01,
        on: () => on,
        calm: () => reduced.matches,
        held: () => !!options.paused,
        wake: () => stage.wake(),
        knock: (...how) => {
          if (alive && (options.sound ?? true)) sounds.knock(...how);
        },
        press: () => flip("hand"),
        spot: (x, y, w, h) => {
          lever.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w}px;height:${h}px`;
        },
      }),
    (error) => {
      console.warn("Spend meter is a plain switch, because 3D isn’t available.", error);
      lever.style.cssText = "";
    },
  );
  followHands(root, stage, () => options.paused, allow, signal.signal);
  lever.addEventListener("click", () => {
    if (options.paused) return;
    allow();
    flip("hand");
  });
  lever.addEventListener("focus", () => {
    if (lever.matches(":focus-visible")) stage.scene?.look(true);
  });
  lever.addEventListener("blur", () => stage.scene?.look(false));
  reduced.addEventListener("change", () => stage.wake(), listen);
  // it also trips when nobody looks at it
  const watch = setInterval(() => {
    if (options.paused) return;
    if (on && total() >= (options.limit ?? Infinity)) flip("limit");
    else tell();
  }, 250);

  const read = () => {
    hold();
    if (options.spent !== count.spent) hold((count.spent = Math.max(0, options.spent)));
    count.rate = Math.max(0, options.rate);
    count.paused = !!options.paused;
    const other = options.currency ?? "$";
    if (other !== currency) {
      currency = other;
      stage.rebuild();
    }
    stage.scene?.print();
    tell();
    stage.wake();
  };
  root.addEventListener("refresh", read, listen);
  read();

  return () => {
    alive = false;
    signal.abort();
    clearInterval(watch);
    stage.close();
    sounds.close();
    for (const node of [style, spots, words, status]) node.remove();
    delete root.dataset.meter;
    for (const name of ["role", "aria-label"]) root.removeAttribute(name);
  };
}

/* React */

export interface SpendMeterProps extends SpendMeterOptions {
  /** Stays at the bottom, such as a button for the bill. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function SpendMeter({ children, className, style, ...options }: SpendMeterProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<SpendMeterOptions>(options);
  const { spent, rate, limit, turn, currency, onSwitch, sound, paused } = options;

  useEffect(() => mountSpendMeter(root.current!, live.current), []);
  useEffect(() => {
    Object.assign(live.current, { spent, rate, limit, turn, currency, onSwitch, sound, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  }, [spent, rate, limit, turn, currency, onSwitch, sound, paused]);

  return (
    <div
      ref={root}
      data-slot="spend-meter"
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
