"use client";

// Undo crank from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import type * as THREE from "three";

/** What an edit did. "+" came in, "-" went out. */
export interface UndoStep {
  label: string;
  kind?: "+" | "-";
}
export interface UndoCrankOptions {
  /** All edits, from the first one to the last. */
  steps: UndoStep[];
  /** The edit where you are now. */
  index: number;
  /** Gets the edit to go to. Pass it back as `index`. */
  onIndex?: (index: number) => void;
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

const [EYE, LOOK, FOV]: [V3, V3, number] = [[-2.6, 11.65, 14.2], [0, 1, -0.25], 24];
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
  /** Takes something. Says if there was something to take. */
  down?: (e: PointerEvent) => boolean;
  move: (e: PointerEvent) => void;
  /** Lets go. Says if the thing was moved, because the click that comes after that means nothing. */
  up?: (cancelled: boolean) => boolean;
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
  let taken: number | null = null;
  let moved = false;
  // the pretend hand of a demo points at the whole thing
  const onCanvas = ({ target, isTrusted }: Event) =>
    target === stage.canvas || (!isTrusted && target === root);
  const down = (e: PointerEvent) => {
    moved = false;
    if (e.button || paused() || taken !== null || !onCanvas(e)) return;
    if (!stage.scene?.down?.(e)) return;
    taken = e.pointerId;
    if (e.isTrusted) stage.canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (paused() || (taken !== null && taken !== e.pointerId)) return;
    if (taken !== null || onCanvas(e)) stage.scene?.move(e);
    else stage.scene?.out();
  };
  const release = (e: PointerEvent) => {
    if (taken !== e.pointerId) return;
    taken = null;
    if (e.isTrusted) allow();
    moved = !!stage.scene?.up?.(e.type === "pointercancel");
  };
  const click = (e: MouseEvent) => {
    if (paused() || moved || !onCanvas(e)) return;
    if (e.isTrusted) allow();
    stage.scene?.tap(e);
  };
  root.addEventListener("pointerdown", down, { signal });
  root.addEventListener("pointermove", move, { signal });
  root.addEventListener("pointerup", release, { signal });
  root.addEventListener("pointercancel", release, { signal });
  root.addEventListener("pointerleave", () => stage.scene?.out(), { signal });
  root.addEventListener("click", click, { signal });
  // a finger that holds something moves it, anywhere else it scrolls the page
  const touch = (e: TouchEvent) => {
    if (taken !== null && e.cancelable) e.preventDefault();
  };
  root.addEventListener("touchmove", touch, { signal, passive: false });
}

// ---------------------------------------------------------------- a text with a memory

/** What is different between two texts, as a label. */
function difference(a: string, b: string): UndoStep {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  // whole words read better
  const letter = (text = "") => /\S/.test(text);
  while (i > 0 && letter(a[i - 1]) && letter((b[i] ?? "") + (a[i] ?? ""))) i--;
  while (j > 0 && letter(a[a.length - j])) j--;
  const [out, come] = [a.slice(i, a.length - j).trim(), b.slice(i, b.length - j).trim()];
  return come ? { label: come, kind: "+" } : { label: out || "space", kind: "-" };
}

export interface UndoText {
  value: string;
  /** Pass these two to the crank. */
  steps: UndoStep[];
  index: number;
}
/**
 * Remembers what was typed. Letters that are typed one after another are one step, up to the next space. A list of
 * texts starts it with a history.
 */
export function createUndo(first: string | string[]) {
  let values = typeof first === "string" ? [first] : first.length ? [...first] : [""];
  let index = values.length - 1;
  let last = 0;
  const listeners = new Set<() => void>();
  const look = (): UndoText => ({
    value: values[index],
    index,
    steps: values.map((value, i) => (i ? difference(values[i - 1], value) : { label: "Start" })),
  });
  let now = look();
  const changed = () => {
    now = look();
    for (const listener of listeners) listener();
  };
  const go = (to: number) => {
    last = 0;
    index = clamp(to, 0, values.length - 1);
    changed();
  };
  return {
    /** The text, the steps and the index of this moment. */
    now: () => now,
    /** Somebody typed. */
    set(value: string) {
      const old = values[index];
      if (value === old) return;
      const time = Date.now();
      const quick = time - last < 900;
      last = time;
      let i = 0;
      while (i < old.length && value[i] === old[i]) i++;
      const typed = value.length === old.length + 1 && /\S/.test(value[i]);
      const erased = value.length === old.length - 1;
      const grew = index > 0 ? old.length - values[index - 1].length : 0;
      const goesOn = (typed && grew > 0) || (erased && grew < 0);
      const same = quick && index > 0 && index === values.length - 1 && goesOn;
      values = [...values.slice(0, same ? index : index + 1), value].slice(-200);
      index = values.length - 1;
      changed();
    },
    go,
    /** For the text field: Ctrl Z and Ctrl Shift Z wind the crank too. */
    onKeyDown(
      e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "preventDefault">,
    ) {
      const key = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || (key !== "z" && key !== "y")) return;
      e.preventDefault();
      go(index + (key === "y" || e.shiftKey ? 1 : -1));
    },
    /** Calls you after every change. Returns a function that stops it. */
    listen(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

// ---------------------------------------------------------------- the machine

/** What the machine wants to know and to tell. */
interface World {
  face: string;
  steps: () => UndoStep[];
  index: () => number;
  calm: () => boolean;
  held: () => boolean;
  wake: () => void;
  knock: (tone: number, loud: number, long: number) => void;
  /** Goes to this edit. */
  go: (index: number) => void;
  /** Where the knob of the crank is on the canvas, and its size in pixels. */
  spot: (x: number, y: number, w: number, h: number) => void;
}

/** The crank turns this far for one edit, and this much tape is one edit. */
const [CLICK, PIECE] = [Math.PI / 3, 1.42];
/** The lid of the box, the foot of the tape, and how high the tape is. */
const [LID, LOW, TALL] = [0.92, 1.2, 0.82];
const [WIDE, DEEP] = [6.7, 4.5];
/** The reels: where they are, and how big a full and an empty one are. */
const [RX, RZ, BIG, SMALL] = [1.78, -0.55, 1.36, 0.56];
/** The posts for the tape. */
const [PX, PZ, PR] = [2.62, 1.52, 0.15];
/** The arm of the crank: how long, and how high. */
const [LONG, TOP] = [1.2, LOW + TALL + 0.24];

function buildCrank(three: Three, canvas: HTMLCanvasElement, world: World) {
  const { knock, wake, face } = world;
  const studio = createStudio(three, canvas);
  const { scene, camera, black } = studio;
  const steel = studio.metal("#dedbd6", 0.26);
  const box = new three.Group();
  box.rotation.y = 0.12;
  scene.add(box);
  const solid = (
    shape: THREE.BufferGeometry,
    look: THREE.Material | THREE.Material[],
    into: THREE.Object3D = box,
  ) => {
    const mesh = new three.Mesh(shape, look);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
    return mesh;
  };
  const rod = (a: number, b: number, high: number, turns: number) =>
    new three.CylinderGeometry(a, b, high, turns);
  const points = (list: Pair[]) => list.map(([x, y]) => new three.Vector2(x, y));
  const rings = [
    [0, 0.42],
    [0.05, 0.52],
    [0.15, 0.54],
    [0.18, 0.5],
    [0.185, 0.42],
    [0.215, 0.42],
    [0.23, 0.47],
    [0.5, 0.33],
    [LID - 0.13, 0.15],
    [LID - 0.06, 0.1],
    [LID - 0.016, 0.02],
    [LID, -0.07],
  ].map(([y, more]) => ({ y, w: WIDE + more, d: DEEP + more, r: 0.66 + more * 0.45 }));
  solid(loft(three, rings, { steps: 16, world: true }), black);
  const ground = softSpot(three, "rgba(0,0,0,.85)", WIDE + 0.3, DEEP + 0.3, 0.6, 0.7);
  ground.position.y = 0.006;
  box.add(
    ground,
    studio.cable([
      [-1.4, 0.4, -2.2],
      [-1.7, 0.48, -3.1],
      [-3.4, 0.4, -4.6],
      [-7, 0.12, -4.6],
      [-15, 0.11, -3.6],
    ]),
  );

  // two reels, with the tape on them
  const paper = new three.MeshStandardMaterial({
    color: "#f8f5ef",
    roughness: 0.85,
    side: three.DoubleSide,
  });
  const wound = drawn(three, 512, 512, (pen) => {
    pen.fillStyle = "#efebe4";
    pen.fillRect(0, 0, 512, 512);
    for (let r = 40; r < 256; r += 2.6) {
      pen.strokeStyle = `rgba(80,68,58,${0.12 + Math.random() * 0.26})`;
      pen.lineWidth = 0.6 + Math.random();
      pen.beginPath();
      pen.arc(256, 256, r, 0, 7);
      pen.stroke();
    }
  });
  const rolled = new three.MeshStandardMaterial({ map: wound, roughness: 0.85 });
  const wheel = new three.Shape().absarc(0, 0, BIG + 0.07, 0, Math.PI * 2);
  for (let i = 0; i < 3; i++) {
    const [a, b] = [(i / 3) * Math.PI * 2 + 0.24, ((i + 1) / 3) * Math.PI * 2 - 0.24];
    const hole = new three.Path();
    hole.absarc(0, 0, BIG - 0.12, a, b, false);
    hole.absarc(0, 0, 0.5, b - 0.12, a + 0.12, true);
    hole.closePath();
    wheel.holes.push(hole);
  }
  const flange = new three.ExtrudeGeometry(wheel, {
    depth: 0.03,
    bevelEnabled: true,
    bevelSize: 0.014,
    bevelThickness: 0.014,
    bevelSegments: 2,
    curveSegments: 56,
  }).rotateX(-Math.PI / 2);
  const reels = [-1, 1].map((side) => {
    const group = new three.Group();
    group.position.set(side * RX, 0, RZ);
    box.add(group);
    const at = (
      shape: THREE.BufferGeometry,
      look: THREE.Material | THREE.Material[],
      y: number,
    ) => {
      const mesh = solid(shape, look, group);
      mesh.position.y = y;
      return mesh;
    };
    at(rod(0.3, 0.34, LOW - LID + 0.02, 36), black, (LOW + LID) / 2 - 0.03);
    at(rod(BIG + 0.08, BIG + 0.08, 0.05, 72), steel, LOW - 0.05);
    const pack = at(rod(1, 1, TALL, 72), [paper, rolled, rolled], LOW + TALL / 2);
    at(flange, steel, LOW + TALL + 0.03);
    at(rod(0.27, 0.3, 0.16, 40), black, LOW + TALL + 0.13);
    return { group, pack, r: new Spring(SMALL, 90, 17) };
  });

  // the crank on the right reel
  const crank = new three.Group();
  crank.position.set(RX, TOP, RZ);
  box.add(crank);
  // wherever the knob goes, the pointer is still on the machine
  const sweep = new three.Mesh(rod(LONG + 0.4, LONG + 0.4, 1.3, 24), black);
  sweep.position.set(RX, TOP + 0.6, RZ);
  sweep.visible = false;
  box.add(sweep);
  const arm = new three.Shape();
  arm.absarc(0, 0, 0.23, Math.PI / 2, -Math.PI / 2, false);
  arm.absarc(LONG, 0, 0.17, -Math.PI / 2, Math.PI / 2, false);
  const bar = new three.ExtrudeGeometry(arm, {
    depth: 0.07,
    bevelEnabled: true,
    bevelSize: 0.025,
    bevelThickness: 0.025,
    bevelSegments: 3,
    curveSegments: 28,
  });
  solid(bar.rotateX(-Math.PI / 2), steel, crank);
  solid(rod(0.1, 0.1, 0.07, 6), studio.metal("#8d8b88", 0.4), crank).position.y = 0.12;
  const grip = studio.plastic("#ff7a2e");
  grip.map = null;
  const outline = new three.SplineCurve(
    points([
      [0, 0],
      [0.18, 0],
      [0.24, 0.05],
      [0.25, 0.14],
      [0.22, 0.3],
      [0.235, 0.55],
      [0.3, 0.78],
      [0.3, 0.95],
      [0.22, 1.06],
      [0.1, 1.1],
      [0, 1.105],
    ]),
  );
  const knob = new three.LatheGeometry(outline.getPoints(60), 48);
  solid(knob, grip, crank).position.set(LONG, 0.09, 0);

  // the way of the tape: reel, post, along the front, post, reel
  for (const side of [-1, 1]) {
    const high = TALL + 0.34;
    solid(rod(PR - 0.012, PR - 0.012, high, 32), steel).position.set(side * PX, LID + high / 2, PZ);
    solid(rod(0.2, 0.2, 0.05, 32), steel).position.set(side * PX, LOW + TALL + 0.07, PZ);
  }
  const N = 18;
  const bridges = [-1, 1].map((side) => {
    const shape = new three.BufferGeometry();
    for (const name of ["position", "normal"])
      shape.setAttribute(name, new three.BufferAttribute(new Float32Array(N * 6), 3));
    const index: number[] = [];
    for (let i = 0; i < N - 1; i++)
      index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    shape.setIndex(index);
    solid(shape, paper).frustumCulled = false;
    return { side, shape };
  });
  /** The tape between a reel and its post, on the outside of both. */
  const lay = ({ side, shape }: (typeof bridges)[number], r: number) => {
    const [ax, az, ra, bx, bz, rb] = side < 0 ? [-RX, RZ, r, -PX, PZ, PR] : [PX, PZ, PR, RX, RZ, r];
    const d = Math.hypot(bx - ax, bz - az);
    const [ex, ez] = [(bx - ax) / d, (bz - az) / d];
    const k = (ra - rb) / d;
    const q = Math.sqrt(1 - k * k);
    const [nx, nz] = [k * ex - q * ez, k * ez + q * ex];
    const line = Math.atan2(nz, nx);
    let turn = Math.PI / 2 - line;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    const { position, normal } = shape.attributes;
    for (let i = 0; i < N; i++) {
      // the first one is on the reel, the others go around the post
      const a = line + (turn * (i - 1)) / (N - 2);
      const [u, w] = i ? [Math.cos(a), Math.sin(a)] : [nx, nz];
      const x = i ? side * PX + u * PR : side * RX + nx * r;
      const z = i ? PZ + w * PR : RZ + nz * r;
      position.setXYZ(i * 2, x, LOW, z);
      position.setXYZ(i * 2 + 1, x, LOW + TALL, z);
      normal.setXYZ(i * 2, u, 0, w);
      normal.setXYZ(i * 2 + 1, u, 0, w);
    }
    position.needsUpdate = normal.needsUpdate = true;
  };

  // the part one reads
  const RUN = PX * 2;
  const sheetWide = 1536;
  const sheetHigh = Math.round((sheetWide * TALL) / RUN);
  const piece = (PIECE * sheetWide) / RUN;
  const map = drawn(three, sheetWide, sheetHigh, () => {});
  const pen = (map.image as HTMLCanvasElement).getContext("2d")!;
  const shine = drawn(three, 512, 64, (pen) => {
    const g = pen.createLinearGradient(0, 0, 512, 0);
    const w = PIECE / RUN / 2;
    for (const [at, color] of [
      [-1.25, "#000"],
      [-0.86, "#8a8a8a"],
      [0, "#ffffff"],
      [0.86, "#8a8a8a"],
      [1.25, "#000"],
    ] as const)
      g.addColorStop(0.5 + w * at, color);
    pen.fillStyle = g;
    pen.fillRect(0, 0, 512, 64);
  });
  const front = new three.MeshStandardMaterial({
    map,
    roughness: 0.85,
    emissiveMap: shine,
    emissive: new three.Color("#ffb765"),
    emissiveIntensity: 0.3,
  });
  // the light shines through the paper, not through the ink
  front.onBeforeCompile = (shader) => {
    const part = "#include <emissivemap_fragment>";
    shader.fragmentShader = shader.fragmentShader.replace(
      part,
      `${part}\ntotalEmissiveRadiance *= diffuseColor.rgb * diffuseColor.rgb;`,
    );
  };
  const tape = solid(new three.PlaneGeometry(RUN, TALL), front);
  tape.position.set(0, LOW + TALL / 2, PZ + PR);
  /** Writes one edit on the tape, with its middle at x. */
  const writeStep = ({ label, kind }: UndoStep, x: number) => {
    const sign = kind ? 44 : 0;
    const room = piece - 104 - sign;
    let px = 76;
    do pen.font = `800 ${(px -= 2)}px ${face}`;
    while (px > 46 && pen.measureText(label).width > room);
    let text = label;
    if (pen.measureText(text).width > room) {
      while (text.length > 1 && pen.measureText(`${text}…`).width > room) text = text.slice(0, -1);
      text = `${text.trimEnd()}…`;
    }
    const wide = pen.measureText(text).width;
    const left = x - (wide + sign) / 2;
    const y = sheetHigh / 2 + 3;
    pen.fillStyle = kind === "-" ? "#c23a08" : "#141210";
    if (kind) pen.fillRect(left, y - 5, 28, 9);
    if (kind === "+") pen.fillRect(left + 9.5, y - 14.5, 9, 28);
    pen.fillText(text, left + sign, y);
    // what went out is crossed out
    if (kind === "-") pen.fillRect(left + sign - 4, y - 3, wide + 8, 7);
  };
  /** Writes the tape as it is at this edit. In between, it is between two. */
  const write = (at: number) => {
    const middle = sheetWide / 2;
    pen.fillStyle = "#f8f5ef";
    pen.fillRect(0, 0, sheetWide, sheetHigh);
    // the lamp behind the window
    const half = piece / 2;
    const y = sheetHigh / 2;
    const warm = pen.createRadialGradient(middle, y, 20, middle, y, half * 1.15);
    warm.addColorStop(0, "#ffe3ad");
    warm.addColorStop(0.7, "#ffc67c");
    warm.addColorStop(1, "#ffb05c");
    pen.fillStyle = warm;
    pen.fillRect(middle - half * 1.05, 0, half * 2.1, sheetHigh);
    pen.textBaseline = "middle";
    const steps = world.steps();
    for (let i = Math.floor(at - 2.6); i <= at + 2.6; i++) {
      const x = middle + (i - at) * piece;
      // little holes along the edges, so that one sees it run
      pen.fillStyle = "#2a2724";
      pen.beginPath();
      for (let q = 0; q < 6; q++)
        for (const top of [15, sheetHigh - 25])
          pen.roundRect(x - half + (q + 0.5) * (piece / 6) - 7, top, 14, 10, 3);
      pen.fill();
      if (!steps[i]) continue;
      pen.fillStyle = "#cfc7bc";
      for (const edge of [x - half, x + half]) pen.fillRect(edge - 2, 42, 4, sheetHigh - 84);
      // what is not done any more is pale
      pen.globalAlpha = i > Math.round(at) ? 0.36 : 1;
      writeStep(steps[i], x);
      pen.globalAlpha = 1;
    }
    map.needsUpdate = true;
  };
  // a window for the edit that is now
  const [FW, FH] = [PIECE + 0.34, TALL + 0.34];
  const frame = new three.Shape(points(roundRect(FW, FH, 0.14)));
  frame.holes.push(new three.Path(points(roundRect(PIECE - 0.02, TALL - 0.06, 0.07)).reverse()));
  const gate = new three.ExtrudeGeometry(frame, {
    depth: 0.09,
    bevelEnabled: true,
    bevelSize: 0.022,
    bevelThickness: 0.022,
    bevelSegments: 3,
  });
  solid(gate, black).position.set(0, LOW + TALL / 2, PZ + PR + 0.05);
  const foot = new three.BoxGeometry(FW - 0.1, LOW - 0.12 - LID, 0.14);
  solid(foot, black).position.set(0, (LOW - 0.14 + LID) / 2, PZ + PR + 0.1);
  const spill = softSpot(three, ORANGE, 1.4, 0.16, 0.6, 0.08);
  spill.material.blending = three.AdditiveBlending;
  spill.position.set(0, LID + 0.012, PZ + PR + 0.34);
  const led = new three.Mesh(
    new three.SphereGeometry(0.062, 20, 14),
    new three.MeshBasicMaterial({ color: ORANGE, toneMapped: false }),
  );
  led.scale.y = 0.5;
  led.position.set(-WIDE / 2 + 0.42, LID + 0.004, -DEEP / 2 + 0.42);
  box.add(spill, led);

  /* what it does */

  const pos = new Spring(world.index(), 130, 20);
  const thump = new Spring(0, 520, 20);
  const flash = new Spring(0, 60, 13);
  /** At the end of the tape, the crank gives a little. */
  const bend = new Spring(0, 420, 22);
  let clicked = world.index();
  let written = NaN;
  let drag: { a: number; at: number; far: boolean; x: number; y: number } | null = null;
  const last = () => Math.max(0, world.steps().length - 1);
  const sync = () => {
    const most = Math.max(10, last());
    const size = (n: number) => Math.sqrt(SMALL ** 2 + (BIG ** 2 - SMALL ** 2) * clamp(n / most));
    const index = clamp(world.index(), 0, last());
    reels[0].r.to = size(index);
    reels[1].r.to = size(last() - index);
    if (!drag) pos.to = index;
    written = NaN;
    wake();
  };
  /** The hand has wound the crank to here. */
  const wind = (at: number) => {
    const free = clamp(at, 0, last());
    // it stops, and pushes back
    const more = at - free;
    if (Math.abs(more) > 0.12 && Math.abs(bend.to) < 0.04) {
      knock(120, 0.4, 0.07);
      thump.v -= 0.8;
    }
    bend.to = Math.sign(more) * (1 - Math.exp(-Math.abs(more) * 1.6)) * 0.34;
    // it falls into every click, like a wheel with notches
    const i = Math.round(free);
    const off = free - i;
    pos.to = i + Math.sign(off) * (Math.abs(off) * 2) ** 2.1 * 0.5;
    if (i !== world.index()) world.go(i);
    wake();
  };

  /* hands */

  let over: "crank" | "tape" | null = null;
  let focus = false;
  const ray = new three.Raycaster();
  const plane = new three.Plane(new three.Vector3(0, 1, 0), -(TOP + 0.4));
  const aim = (e: MouseEvent) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 2 - 1;
    ray.setFromCamera(new three.Vector2(x, 1 - ((e.clientY - top) / height) * 2), camera);
  };
  /** The angle of the pointer around the reel, seen from above, against the clock. */
  const angle = (e: MouseEvent) => {
    aim(e);
    const p = ray.ray.intersectPlane(plane, new three.Vector3());
    if (!p) return 0;
    box.worldToLocal(p);
    return Math.atan2(-(p.z - RZ), p.x - RX);
  };
  const hit = (e: MouseEvent) => {
    aim(e);
    const [first] = ray.intersectObjects([crank, reels[1].group, tape], true);
    if (!first) return null;
    if (first.object !== tape) return { what: "crank" as const, x: 0 };
    return { what: "tape" as const, x: box.worldToLocal(first.point.clone()).x };
  };
  const point = (what: typeof over) => {
    if (what === over) return;
    over = what;
    canvas.style.cursor = what === "crank" ? "grab" : what ? "pointer" : "";
    wake();
  };
  const down = (e: PointerEvent) => {
    if (hit(e)?.what !== "crank") return false;
    drag = { a: angle(e), at: world.index(), far: false, x: e.clientX, y: e.clientY };
    return true;
  };
  const move = (e: PointerEvent) => {
    if (!drag) return point(e.pointerType === "touch" ? null : (hit(e)?.what ?? null));
    if (!drag.far && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    drag.far = true;
    canvas.style.cursor = "grabbing";
    const a = angle(e);
    let d = a - drag.a;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    drag.a = a;
    drag.at = clamp(drag.at - d / CLICK, -1.2, last() + 1.2);
    wind(drag.at);
  };
  const up = () => {
    const was = drag;
    drag = null;
    canvas.style.cursor = "";
    over = null;
    bend.to = 0;
    pos.to = clamp(world.index(), 0, last());
    wake();
    return !!was?.far;
  };

  /* the motion */

  const v = new three.Vector3();
  let size = 60;
  const tick = (dt: number) => {
    const held = world.held();
    const calm = held || world.calm();
    [pos.k, pos.damp] = drag ? [700, 46] : [130, 20];
    let busy = !!drag;
    for (const spring of [pos, thump, flash, bend, reels[0].r, reels[1].r])
      if (calm) spring.rest();
      else if (spring.step(dt)) busy = true;
    // one click for each edit that goes by
    const i = Math.round(pos.x);
    if (i !== clicked) {
      knock(i < clicked ? 330 : 430, 0.32, 0.045);
      clicked = i;
      if (!calm) {
        flash.x = 1;
        flash.v = 0;
        thump.v -= 0.5;
        busy = true;
      }
    }
    const turn = -(pos.x + bend.x) * CLICK;
    crank.rotation.y = turn - 0.5;
    reels[1].group.rotation.y = turn;
    reels[0].group.rotation.y = turn * 0.94 + 0.6;
    crank.position.y = TOP + (over === "crank" || focus ? 0.03 : 0);
    reels.forEach(({ pack, r }, k) => {
      pack.scale.set(r.x, 1, r.x);
      lay(bridges[k], r.x);
    });
    if (!(Math.abs(pos.x - written) < 0.0008)) write((written = pos.x));
    front.emissiveIntensity = 0.26 + flash.x * 0.6;
    spill.material.opacity = clamp(0.2 + flash.x * 0.4);
    led.material.color.set(ORANGE).multiplyScalar(0.8 + flash.x);
    box.position.y = clamp(thump.x * 0.4, -0.02, 0.05);
    studio.render();
    // the slider for the keyboard and for screen readers lies on the knob
    crank.localToWorld(v.set(LONG, 0.6, 0)).project(camera);
    world.spot(v.x * 0.5 + 0.5, 0.5 - v.y * 0.5, size * 0.9, size * 1.5);
    return busy && !held;
  };
  sync();
  for (const reel of reels) reel.r.rest();
  return {
    studio,
    tick,
    resize() {
      const tall = canvas.clientWidth < canvas.clientHeight * 1.05;
      // the text at the bottom stays free
      size = studio.resize(tall ? 8.2 : 9.8, 7.3, 84);
    },
    sync,
    down,
    move,
    up,
    out: () => point(null),
    /** A click on the crank is one undo, a click on the tape goes there. */
    tap(e: MouseEvent) {
      const what = hit(e);
      if (!what) return;
      const to = what.what === "tape" ? Math.round(pos.x + what.x / PIECE) : world.index() - 1;
      if (world.steps()[to]) world.go(to);
    },
    /** The mouse is over the crank or the tape. */
    near(e: MouseEvent) {
      aim(e);
      return ray.intersectObject(box, true).length > 0;
    },
    look(on: boolean) {
      focus = on;
      wake();
    },
  };
}

// ---------------------------------------------------------------- the component

const STYLE = `
[data-crank] { display: flex; flex-wrap: wrap; align-items: center; align-content: end; justify-content: space-between; gap: 10px 14px; padding: clamp(16px, 4%, 32px) clamp(18px, 4%, 40px); text-align: start; letter-spacing: normal }
[data-crank] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-crank] > [data-spots] { position: absolute; inset: 0; pointer-events: none }
[data-crank] > [data-spots] > * { position: absolute; box-sizing: border-box; margin: 0; padding: 0; border: 0; border-radius: 12px; background: none; transform: translate(-50%, -50%); font-size: 0; outline: 0 solid #141210 }
[data-crank] > [data-spots] > :focus-visible { outline-width: 3px }
[data-crank] > [role=status] { position: relative; flex: 1 1 7em; min-width: 0; margin: 0; font-size: clamp(16px, 11px + 1.3vw, 24px); font-weight: 600; line-height: 1.3; letter-spacing: -0.015em; overflow-wrap: anywhere; pointer-events: none }
[data-crank] > [data-more] { position: relative; display: flex; gap: 8px }
[data-crank] > [data-more]:empty { display: none }
[data-crank][data-plain] > canvas { display: none }
[data-crank][data-plain] > [data-spots] { display: flex; flex-wrap: wrap; align-content: start; gap: 8px; padding: 24px; pointer-events: auto }
[data-crank][data-plain] > [data-spots] > * { position: static; min-height: 44px; padding: 0 16px; background: #FFFFFF; color: inherit; transform: none; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer }
[data-crank] > [data-more] { flex: 1 1 100%; min-width: 0 }
[data-crank] > [data-spots] > [role=slider] { border-radius: 16px }
[data-crank]:not([data-plain]) > [data-spots] > button, [data-crank][data-plain] > [data-spots] > [role=slider] { display: none }
[data-crank][data-plain] > [data-spots] > button:disabled { opacity: 0.4; cursor: auto }`;

/**
 * Undo and redo as a tape machine. Every edit is a piece of tape. Wind the crank backwards and your edits rewind, one
 * click for each. Wind it forwards and they come back. The left reel is what you can undo, the right one what you can
 * redo, and the lit piece in the middle is now.
 *
 * `root` can hold an element marked `data-more`, with the text field in it for example. It stays at the bottom. After
 * you change the options, send `root` a "refresh" event. Returns a function that takes everything away again.
 */
export function mountUndoCrank(root: HTMLElement, options: UndoCrankOptions): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sounds = createSounds();
  const style = document.createElement("style");
  style.textContent = STYLE;
  const spots = document.createElement("div");
  spots.dataset.spots = "";
  const dial = document.createElement("div");
  dial.setAttribute("role", "slider");
  dial.tabIndex = 0;
  dial.ariaLabel = "Crank: back to undo, forward to redo";
  dial.ariaValueMin = "0";
  spots.append(dial);
  root.dataset.crank = "";
  root.setAttribute("role", "group");
  root.ariaLabel = "Undo and redo";
  root.prepend(style, spots);

  let alive = true;
  const allow = () => {
    if (options.sound ?? true) sounds.allow();
  };
  const last = () => Math.max(0, options.steps.length - 1);
  const go = (to: number) => {
    const index = clamp(to, 0, last());
    if (index !== options.index) queueMicrotask(() => alive && options.onIndex?.(index));
  };
  /** Without 3D, two plain buttons. */
  const [undo, redo] = [-1, 1].map((by) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = by < 0 ? "Undo" : "Redo";
    button.addEventListener("click", () => {
      if (!options.paused) go(options.index + by);
    });
    spots.append(button);
    return button;
  });

  const stage = createStage(
    root,
    (three, canvas, face) =>
      buildCrank(three, canvas, {
        face,
        steps: () => options.steps,
        index: () => options.index,
        calm: () => reduced.matches,
        held: () => !!options.paused,
        wake: () => stage.wake(),
        knock: (...how) => {
          if (alive && (options.sound ?? true)) sounds.knock(...how);
        },
        go,
        spot: (x, y, w, h) => {
          dial.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w}px;height:${h}px`;
        },
      }),
    (error) => console.warn("Undo crank is two buttons, because 3D isn’t available.", error),
  );
  followHands(root, stage, () => options.paused, allow, signal.signal);
  dial.addEventListener("focus", () => {
    if (dial.matches(":focus-visible")) stage.scene?.look(true);
  });
  dial.addEventListener("blur", () => stage.scene?.look(false));
  dial.addEventListener("keydown", (e) => {
    if (options.paused || e.ctrlKey || e.metaKey || e.altKey) return;
    const { index } = options;
    const to = {
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      Home: 0,
      End: last(),
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    allow();
    go(to);
  });
  // who clicked the machine can go on with the keyboard, or with the wheel of the mouse
  root.addEventListener(
    "mousedown",
    (e) => {
      if (options.paused || e.target !== stage.canvas || !stage.scene?.near(e)) return;
      e.preventDefault();
      dial.focus({ preventScroll: true });
    },
    listen,
  );
  // people who only scroll past should not undo anything, so it has to be clicked first
  let rolled = 0;
  root.addEventListener(
    "wheel",
    (e) => {
      if (options.paused || e.ctrlKey || document.activeElement !== dial) return;
      if (e.target !== stage.canvas || !stage.scene?.near(e)) return;
      e.preventDefault();
      rolled += e.deltaY;
      if (Math.abs(rolled) < 46) return;
      go(options.index + Math.sign(rolled));
      rolled = 0;
    },
    { ...listen, passive: false },
  );
  reduced.addEventListener("change", () => stage.wake(), listen);

  const read = () => {
    const { steps, index } = options;
    const step = steps[index];
    const did = step?.kind ? { "+": "added ", "-": "removed " }[step.kind] : "";
    dial.ariaValueMax = String(last());
    dial.ariaValueNow = String(index);
    dial.ariaValueText = `Edit ${index} of ${last()}: ${did}${step?.label ?? ""}`;
    undo.disabled = index <= 0;
    redo.disabled = index >= last();
    stage.scene?.sync();
    stage.wake();
  };
  root.addEventListener("refresh", read, listen);
  read();

  return () => {
    alive = false;
    signal.abort();
    stage.close();
    sounds.close();
    for (const node of [style, spots]) node.remove();
    delete root.dataset.crank;
    for (const name of ["role", "aria-label"]) root.removeAttribute(name);
  };
}

/* React */

/** A text with a memory, for the crank and for a text field. */
export function useUndo(first: string | string[]) {
  const [memory] = useState(() => createUndo(first));
  const now = useSyncExternalStore(memory.listen, memory.now, memory.now);
  return { ...now, set: memory.set, go: memory.go, onKeyDown: memory.onKeyDown };
}

export interface UndoCrankProps extends UndoCrankOptions {
  /** Stays at the bottom, such as the text field. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function UndoCrank({ children, className, style, ...options }: UndoCrankProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<UndoCrankOptions>(options);
  const { steps, index, onIndex, sound, paused } = options;

  useEffect(() => mountUndoCrank(root.current!, live.current), []);
  useEffect(() => {
    Object.assign(live.current, { steps, index, onIndex, sound, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  }, [steps, index, onIndex, sound, paused]);

  return (
    <div
      ref={root}
      data-slot="undo-crank"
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
