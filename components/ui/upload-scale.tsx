"use client";

// Upload scale from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type * as THREE from "three";

export interface UploadScaleOptions {
  /** The most it carries, in MB. */
  limit?: number;
  /** What is on it at first. */
  defaultFiles?: File[];
  /** Gets the files that are on the tray, after every change. */
  onChange?: (files: File[]) => void;
  /** This one was too much, or not of the right kind. */
  onReject?: (file: File) => void;
  /** The kinds it takes, as for a file input: "image/*,.pdf". */
  accept?: string;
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
function loft(three: Three, rings: Ring[], { bottom = false, steps = 10, world = false } = {}) {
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
  const close = (ring: number, up: boolean) => {
    const c = pos.length / 3;
    pos.push(0, rings[ring].y, 0);
    uv.push(0.5, up ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const [a, b] = [ring * n + i, ring * n + ((i + 1) % n)];
      index.push(...(up ? [a, c, b] : [b, c, a]));
    }
  };
  close(rings.length - 1, true);
  if (bottom) close(0, false);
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

const [EYE, LOOK, FOV]: [V3, V3, number] = [[-3.2, 11, 15], [0, 1.85, 0.2], 24];
/** How big the lamp is: tall things need a small one. */
const SPREAD = 0.45;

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

// ---------------------------------------------------------------- the scale

interface Item {
  id: number;
  file: File;
}
const MB = 1e6;
const megabytes = (bytes: number) => {
  const n = bytes / MB;
  return `${n < 9.95 ? Math.max(0.1, Math.round(n * 10) / 10) : Math.round(n)} MB`;
};
/** What is written on a block: “JPG”. */
const kindOf = ({ name }: File) =>
  (name.includes(".") ? name.split(".").pop()! : "file").slice(0, 4).toUpperCase();

/** What the scale wants to know and to tell. */
interface World {
  face: string;
  limit: number;
  /** What is on the tray already. */
  items: Item[];
  /** The one that falls next. It stays there until it is kept or refused. */
  next: () => Item | undefined;
  calm: () => boolean;
  held: () => boolean;
  wake: () => void;
  knock: (tone: number, loud: number, long: number) => void;
  /** The next one is on the tray now. */
  keep: () => void;
  /** The next one is too much. First it slides, and then it is gone. */
  slide: () => void;
  refuse: () => void;
  /** Somebody pressed this one. */
  take: (id: number) => void;
  /** Somebody points at this one, or at none. */
  point: (id: number | null) => void;
  /** Where a block is on the canvas, and its size in pixels. */
  spot: (id: number, x: number, y: number, size: number) => void;
}

/** The dial: how big, where it starts, how far it goes, and how much more than the limit it shows. */
const [DR, FROM, SWEEP, MOST] = [1.17, -2.3, 4.6, 1.2];
/** The tray: how wide, how deep, how high, and its floor. */
const [TW, TD, TY, FLOOR] = [5.5, 2.75, 3.16, 0.1];

function buildScale(three: Three, canvas: HTMLCanvasElement, world: World) {
  const { limit, knock, wake, face } = world;
  const max = limit * MB;
  const studio = createStudio(three, canvas);
  const { scene, camera, black } = studio;
  const steel = studio.metal("#dedbd6", 0.26);
  const scale = new three.Group();
  scale.rotation.y = 0.16;
  scene.add(scale);
  const solid = (
    shape: THREE.BufferGeometry,
    look: THREE.Material,
    into: THREE.Object3D = scale,
  ) => {
    const mesh = new three.Mesh(shape, look);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
    return mesh;
  };

  // the body, narrower at the top, so that the dial looks up at you
  const bodyRings = [
    { y: 0, w: 4.7, d: 3.5, r: 0.6 },
    { y: 0.05, w: 4.82, d: 3.62, r: 0.64 },
    { y: 0.15, w: 4.84, d: 3.64, r: 0.65 },
    { y: 0.18, w: 4.78, d: 3.58, r: 0.63 },
    { y: 0.185, w: 4.7, d: 3.5, r: 0.6 },
    { y: 0.22, w: 4.7, d: 3.5, r: 0.6 },
    { y: 0.235, w: 4.76, d: 3.56, r: 0.62 },
    { y: 1.5, w: 4.36, d: 2.84, r: 0.62 },
    { y: 2.62, w: 4, d: 2.26, r: 0.62 },
    { y: 2.72, w: 3.94, d: 2.19, r: 0.6 },
    { y: 2.785, w: 3.82, d: 2.07, r: 0.54 },
    { y: 2.81, w: 3.66, d: 1.91, r: 0.46 },
  ];
  solid(loft(three, bodyRings, { steps: 16, world: true }), black);
  const ground = softSpot(three, "rgba(0,0,0,.85)", 4.6, 3.4, 0.6, 0.6);
  ground.position.y = 0.006;
  scale.add(
    ground,
    studio.cable([
      [1.2, 0.4, -1.7],
      [1, 0.45, -2.7],
      [-0.6, 0.5, -4.4],
      [-4, 0.3, -5],
      [-8.5, 0.11, -3.8],
      [-16, 0.11, -3.4],
    ]),
  );

  // the dial
  const dial = new three.Group();
  dial.position.set(0, 1.44, 1.46);
  dial.rotation.x = -Math.atan2((3.56 - 2.26) / 2, 2.62 - 0.235);
  scale.add(dial);
  const picture = drawn(three, 1024, 1024, (pen) => {
    pen.fillStyle = "#fbf9f5";
    pen.fillRect(0, 0, 1024, 1024);
    pen.translate(512, 512);
    const angle = (part: number) => FROM + (part / MOST) * SWEEP;
    const spot = (part: number, r: number): Pair => [
      Math.sin(angle(part)) * r,
      -Math.cos(angle(part)) * r,
    ];
    // too much is red
    pen.strokeStyle = "#e0301e";
    pen.lineWidth = 46;
    pen.beginPath();
    pen.arc(0, 0, 437, angle(1.006) - Math.PI / 2, angle(MOST) - Math.PI / 2);
    pen.stroke();
    const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
    const step = steps.find((one) => limit / one <= 6) ?? limit / 5;
    pen.strokeStyle = pen.fillStyle = "#141210";
    pen.lineCap = "round";
    for (let i = 0; i <= limit / (step / 5) + 0.01; i++) {
      const part = (i * step) / 5 / limit;
      const long = i % 5 === 0;
      pen.lineWidth = long ? 13 : 6;
      pen.beginPath();
      pen.moveTo(...spot(part, long ? 396 : 422));
      pen.lineTo(...spot(part, 456));
      pen.stroke();
    }
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `800 92px ${face}`;
    for (let i = 0; i * step <= limit + 0.01; i++)
      pen.fillText(String(+(i * step).toFixed(2)), ...spot((i * step) / limit, 318), 170);
    pen.font = `800 74px ${face}`;
    pen.fillText("MB", 0, 250);
  });
  const round = new three.CircleGeometry(DR, 72);
  const plate = new three.Mesh(
    round,
    new three.MeshStandardMaterial({ map: picture, roughness: 0.7 }),
  );
  plate.receiveShadow = true;
  plate.position.z = 0.03;
  dial.add(plate);
  solid(new three.TorusGeometry(DR + 0.045, 0.085, 18, 96), steel, dial).position.z = 0.05;
  const needle = new three.Group();
  needle.position.z = 0.085;
  const hand: Pair[] = [
    [-0.042, -0.26],
    [0.042, -0.26],
    [0.034, 0.5],
    [0.012, 0.93],
    [-0.012, 0.93],
    [-0.034, 0.5],
  ];
  const pointer = new three.ExtrudeGeometry(
    new three.Shape(hand.map(([x, y]) => new three.Vector2(x, y))),
    {
      depth: 0.016,
      bevelEnabled: true,
      bevelSize: 0.008,
      bevelThickness: 0.006,
      bevelSegments: 2,
    },
  );
  solid(pointer, new three.MeshStandardMaterial({ color: "#ff5a12", roughness: 0.4 }), needle);
  const hub = new three.CylinderGeometry(0.115, 0.13, 0.07, 36).rotateX(Math.PI / 2);
  solid(hub, black, needle).position.z = 0.02;
  const glass = new three.Mesh(
    round,
    new three.MeshPhysicalMaterial({
      transparent: true,
      opacity: 0.1,
      roughness: 0.04,
      clearcoat: 1,
    }),
  );
  glass.position.z = 0.135;
  const led = new three.Mesh(
    new three.SphereGeometry(0.062, 20, 14),
    new three.MeshBasicMaterial({ color: ORANGE, toneMapped: false }),
  );
  led.position.set(-1.62, -0.95, 0.02);
  led.scale.z = 0.5;
  dial.add(needle, glass, led);

  // the tray
  const tray = new three.Group();
  tray.position.y = TY;
  scale.add(tray);
  const neck = solid(new three.CylinderGeometry(0.42, 0.52, 0.6, 40), black);
  const dish = [
    [0, -0.8, 0.34],
    [0.02, -0.5, 0.42],
    [0.09, -0.2, 0.5],
    [0.24, -0.03, 0.56],
    [0.275, 0.03, 0.58],
    [0.285, 0, 0.57],
    [0.27, -0.06, 0.55],
    [0.15, -0.2, 0.5],
    [FLOOR, -0.42, 0.42],
  ].map(([y, more, r]) => ({ y, w: TW + more, d: TD + more, r }));
  solid(loft(three, dish, { steps: 14, bottom: true }), steel, tray);
  const soft = (n: number) => Math.sign(n) * Math.abs(n) ** 0.3;
  const edge = Array.from({ length: 80 }, (_, i) => {
    const a = (i / 80) * Math.PI * 2;
    return new three.Vector3((soft(Math.cos(a)) * TW) / 2, 0.283, (soft(Math.sin(a)) * TD) / 2);
  });
  const halo = new three.Mesh(
    new three.TubeGeometry(new three.CatmullRomCurve3(edge, true), 200, 0.022, 8, true),
    new three.MeshBasicMaterial({
      color: ORANGE,
      toneMapped: false,
      transparent: true,
      opacity: 0,
    }),
  );
  tray.add(halo);

  // a file is a block
  const [plastic, fresh] = [new three.Color("#fffdfa"), new three.Color("#ff8a45")];
  const shape = loft(
    three,
    softBlock({ y: 0, w: 1, d: 0.86, r: 0.13 }, { y: 0.86, w: 0.88, d: 0.74, r: 0.13 }, 0.05),
    { steps: 8, bottom: true },
  );
  const paper = new three.PlaneGeometry(0.8, 0.8);
  const makeBlock = (item: Item) => {
    const group = new three.Group();
    const skin = studio.plastic("#fffdfa");
    const body = solid(shape, skin, group);
    body.userData.id = item.id;
    const kind = kindOf(item.file);
    const map = drawn(three, 256, 256, (pen) => {
      pen.fillStyle = "#141210";
      pen.textAlign = "center";
      let px = 107;
      do pen.font = `800 ${(px -= 3)}px ${face}`;
      while (px > 30 && pen.measureText(kind).width > 236);
      pen.fillText(kind, 128, 128);
      pen.font = `800 46px ${face}`;
      pen.fillText(megabytes(item.file.size), 128, 196, 240);
    });
    const ink = { map, transparent: true, roughness: 0.6 };
    const over = { polygonOffset: true, polygonOffsetFactor: -2 };
    const print = new three.Mesh(paper, new three.MeshStandardMaterial({ ...ink, ...over }));
    print.position.set(0, 0.43, 0.403);
    print.rotation.x = -0.07;
    print.receiveShadow = true;
    group.add(print);
    tray.add(group);
    return {
      item,
      group,
      body,
      skin,
      print,
      /** As big as it is heavy. */
      size: mix(0.72, 1.5, clamp(Math.cbrt(item.file.size / max))),
      x: new Spring(0, 120, 17),
      z: new Spring(0, 120, 17),
      grow: new Spring(1, 120, 17),
      lift: new Spring(0, 300, 24),
      tint: new Spring(1, 30, 11),
      y: 0,
      vy: 0,
      state: "on" as "fall" | "on" | "slide" | "fly" | "lie" | "gone",
      v: new three.Vector3(),
      w: new three.Vector3(),
      age: 0,
    };
  };
  type Block = ReturnType<typeof makeBlock>;
  const blocks: Block[] = [];
  const addBlock = (item: Item) => {
    const b = makeBlock(item);
    blocks.push(b);
    return b;
  };
  const lying = () => blocks.filter((b) => b.state === "on");
  /** Finds a place for each block: one row, or two, and smaller if there are many. */
  const arrange = (jump?: Block) => {
    const list = blocks.filter((b) => b.state === "on" || b.state === "fall");
    const rows: Block[][] = [];
    let k = 1;
    const width = (row: Block[]) => row.reduce((sum, b) => sum + b.size * k + 0.1, -0.1);
    const depth = (row: Block[]) => Math.max(...row.map((b) => b.size * k * 0.86));
    const all = () => rows.reduce((sum, row) => sum + depth(row) + 0.08, -0.08);
    for (; k > 0.25; k *= 0.94) {
      rows.length = 0;
      for (const b of list) {
        const row = rows.at(-1);
        if (!row || width([...row, b]) > TW - 0.62) rows.push([b]);
        else row.push(b);
      }
      if (all() < TD - 0.5) break;
    }
    // the newest is at the right end of the front row
    let z = -all() / 2;
    for (const row of rows) {
      const deep = depth(row);
      let x = -width(row) / 2;
      for (const b of row) {
        b.x.to = x + (b.size * k) / 2;
        b.z.to = z + deep / 2;
        b.grow.to = k;
        if (b === jump) for (const spring of [b.x, b.z, b.grow]) spring.rest();
        x += b.size * k + 0.1;
      }
      z += deep + 0.08;
    }
  };

  /* what it does */

  const sink = new Spring(0, 210, 9);
  const tip = new Spring(0, 90, 12);
  const angle = new Spring(0, 46, 4.4);
  const thump = new Spring(0, 520, 20);
  const call = new Spring(0, 120, 18);
  const alarm = new Spring(0, 90, 16);
  const plans = createPlans(wake);
  const { later } = plans;
  const calm = () => world.held() || world.calm();
  /** The one that falls, or slides off. */
  let current: Block | null = null;
  const sum = () => lying().reduce((all, b) => all + b.item.file.size, 0);
  const weigh = () => {
    const part = sum() / max;
    angle.to = Math.min(part, MOST * 0.985);
    sink.to = -Math.min(part, 1.3) * 0.13;
  };
  const away = (b: Block) => {
    b.group.removeFromParent();
    b.skin.dispose();
    b.print.material.map?.dispose();
    b.print.material.dispose();
    blocks.splice(blocks.indexOf(b), 1);
    wake();
  };
  /** One after another, so that one sees which one was too much. */
  const work = () => {
    const item = current ? undefined : world.next();
    if (!item) return;
    current = addBlock(item);
    current.state = "fall";
    current.y = 4.6;
    current.vy = -4;
    arrange(current);
    if (calm()) land(current);
    wake();
  };
  const goOn = () => {
    current = null;
    work();
  };
  const land = (b: Block) => {
    b.state = "on";
    b.y = 0;
    b.group.rotation.set(0, 0, 0);
    const heavy = clamp(b.item.file.size / max, 0.04, 1);
    sink.v -= 1.2 + heavy * 4;
    thump.v -= heavy * 2.4;
    knock(mix(210, 85, heavy), mix(0.35, 0.85, heavy), 0.11);
    for (const other of blocks) other.tint.to = +(other === b);
    weigh();
    if (sum() <= max) {
      world.keep();
      return later(0.2, goOn);
    }
    // too much
    world.slide();
    later(0.5, () => {
      alarm.to = 1;
      knock(120, 0.4, 0.1);
      if (!calm()) tip.to = -0.34;
    });
    later(0.66, () => {
      if (calm()) return;
      b.state = "slide";
      b.v.set(0.6, 0, 0);
    });
    later(1.75, () => (tip.to = alarm.to = 0));
    later(2.1, () => {
      if (b.state === "on") away(b);
      world.refuse();
      arrange();
      weigh();
      goOn();
    });
  };
  /** Takes a block off again. Says if it was there. */
  const off = (id: number) => {
    const b = lying().find((one) => one.item.id === id);
    if (!b || (b === current && sum() > max)) return false;
    b.state = "gone";
    b.age = 0;
    knock(330, 0.2, 0.06);
    sink.v += 1.6;
    weigh();
    arrange();
    if (calm()) away(b);
    wake();
    return true;
  };

  /* hands */

  let over: number | null = null;
  let focus: number | null = null;
  const ray = new three.Raycaster();
  const hit = (e: MouseEvent): number | null => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 2 - 1;
    ray.setFromCamera(new three.Vector2(x, 1 - ((e.clientY - top) / height) * 2), camera);
    const parts = lying().map((b) => b.body);
    return ray.intersectObjects(parts, false)[0]?.object.userData.id ?? null;
  };
  const point = (id: number | null) => {
    if (id === over) return;
    over = id;
    canvas.style.cursor = id === null ? "" : "pointer";
    world.point(id ?? focus);
    wake();
  };

  /* the motion */

  const v = new three.Vector3();
  let pegged = false;
  let size = 60;
  /** How far its lowest corner is above the desk. */
  const above = ({ group }: Block) => {
    group.updateMatrixWorld();
    const heights = Array.from({ length: 8 }, (_, i) => {
      v.set(i & 1 ? 0.47 : -0.47, i & 2 ? 0.84 : 0, i & 4 ? 0.4 : -0.4);
      return group.localToWorld(v).y;
    });
    return Math.min(...heights);
  };
  /** One small step of a block that is on its way. */
  const fly = (b: Block, dt: number) => {
    const { position, rotation } = b.group;
    const s = b.size * b.grow.x;
    if (b.state === "fall") {
      b.vy -= 30 * dt;
      b.y += b.vy * dt;
      rotation.set(b.y * 0.06, b.y * 0.12, b.y * -0.05);
      if (b.y <= 0) land(b);
    } else if (b.state === "slide") {
      b.v.x += Math.sin(-tip.x) * 36 * dt;
      position.x += b.v.x * dt;
      // over the edge of the dish
      position.y = FLOOR + 0.005 + clamp((position.x - TW / 2 + 0.34 + s / 2) / 0.4) * 0.2;
      if (position.x < TW / 2 - 0.05) return;
      scene.attach(b.group);
      b.state = "fly";
      b.v.set(3.1, 0.7, 0.75);
      b.w.set(0.8, 0.5, -4.2);
      weigh();
      arrange();
    } else if (b.state === "fly") {
      b.v.y -= 24 * dt;
      position.addScaledVector(b.v, dt);
      rotation.x += b.w.x * dt;
      rotation.y += b.w.y * dt;
      rotation.z += b.w.z * dt;
      const low = above(b);
      if (low > 0.012 || b.v.y > 0) return;
      position.y += 0.012 - low;
      knock(mix(170, 80, clamp(Math.abs(b.v.y) / 9)), 0.6, 0.1);
      if (b.v.y > -3.2) {
        b.state = "lie";
        b.age = 0;
      }
      b.v.set(b.v.x * 0.5, b.v.y * -0.32, b.v.z * 0.5);
      b.w.multiplyScalar(0.3);
    } else if (b.state === "lie") {
      b.age += dt;
      // it comes to rest on its foot, and leaves after a while
      const k = 1 - Math.exp(-dt * 13);
      const whole = Math.PI * 2;
      rotation.x += (Math.round(rotation.x / whole) * whole - rotation.x) * k;
      rotation.z += (Math.round(rotation.z / whole) * whole - rotation.z) * k;
      position.y += (0.012 - above(b)) * Math.max(k, 0.5);
      b.v.multiplyScalar(1 - k);
      position.x += b.v.x * dt;
      if (b.age > 2) position.x += (b.age - 2) ** 2 * 60 * dt;
      if (position.x > 14) away(b);
    } else if (b.state === "gone") {
      b.age += dt;
      position.y += (3 + b.age * 26) * dt;
      position.x -= b.age * 22 * dt;
      rotation.z += b.age * 4 * dt;
      if (b.age > 0.75) away(b);
    }
  };
  const tick = (dt: number) => {
    const held = world.held();
    const still = calm();
    let busy = !held && plans.pass(dt);
    const settle = (spring: Spring) => {
      if (still) spring.rest();
      else if (spring.step(dt)) busy = true;
    };
    for (const spring of [sink, tip, angle, thump, call, alarm]) settle(spring);
    // the needle hits a pin at both ends
    const end = MOST * 0.985;
    if (angle.x > end) {
      if (!pegged && angle.v > 0.4) knock(1500, 0.12, 0.04);
      pegged = true;
      [angle.x, angle.v] = [end, -Math.abs(angle.v) * 0.35];
    } else if (angle.x < MOST * 0.95) pegged = false;
    if (angle.x < 0 && angle.v < 0) [angle.x, angle.v] = [0, -angle.v * 0.3];
    needle.rotation.z = -(FROM + (angle.x / MOST) * SWEEP);
    tray.position.set(-tip.x * 0.3, TY + sink.x, 0);
    tray.rotation.z = tip.x;
    neck.position.y = 2.95 + sink.x;
    scale.position.y = clamp(thump.x * 0.3, -0.02, 0.05);

    for (const b of [...blocks]) {
      const { id } = b.item;
      const up = b !== current && (over === id || focus === id);
      b.lift.to = b.state === "on" && up ? 0.16 : 0;
      for (const spring of [b.x, b.z, b.grow, b.lift, b.tint]) settle(spring);
      b.skin.color.copy(plastic).lerp(fresh, clamp(b.tint.x));
      b.group.scale.setScalar(b.size * b.grow.x);
      if (b.state !== "on" && !held) {
        busy = true;
        const steps = Math.ceil(dt / 0.02);
        for (let i = 0; i < steps && blocks.includes(b); i++) fly(b, dt / steps);
      }
      if (b.state === "fall" || b.state === "on")
        b.group.position.set(b.x.x, FLOOR + 0.005 + Math.max(0, b.y) + b.lift.x, b.z.x);
    }
    halo.material.opacity = clamp(call.x);
    led.material.color.set(alarm.x > 0.4 ? "#ff1d0c" : ORANGE).multiplyScalar(1 + alarm.x * 0.8);
    studio.render();
    // the buttons for the keyboard and for screen readers lie on their blocks
    for (const b of lying()) {
      b.group.localToWorld(v.set(0, 0.45, 0.4)).project(camera);
      world.spot(b.item.id, v.x * 0.5 + 0.5, 0.5 - v.y * 0.5, size * b.size * b.grow.x);
    }
    return busy && !held;
  };
  // what was there before is there again
  for (const item of world.items) addBlock(item).tint.x = 0;
  for (const b of blocks) b.tint.to = 0;
  arrange();
  weigh();
  for (const b of blocks) for (const spring of [b.x, b.z, b.grow]) spring.rest();
  later(0.35, work);
  return {
    studio,
    tick,
    resize() {
      const tall = canvas.clientWidth < canvas.clientHeight * 1.05;
      // the words and the buttons at the bottom stay free
      size = studio.resize(tall ? 6.4 : 10, tall ? 7.2 : 7, canvas.clientWidth < 600 ? 104 : 64);
    },
    work,
    off,
    move: (e: PointerEvent) => point(e.pointerType === "touch" ? null : hit(e)),
    out: () => point(null),
    tap(e: MouseEvent) {
      const id = hit(e);
      if (id !== null) world.take(id);
    },
    /** Somebody holds files over it. */
    ready(on: boolean) {
      call.to = +on;
      if (on) sink.v -= 0.6;
      wake();
    },
    look(id: number | null) {
      focus = id;
      world.point(id ?? over);
      wake();
    },
  };
}

// ---------------------------------------------------------------- the component

const STYLE = `
[data-scale] { display: flex; flex-wrap: wrap; align-items: center; align-content: end; justify-content: space-between; gap: 10px 14px; padding: clamp(16px, 4%, 32px) clamp(18px, 4%, 40px); text-align: start; letter-spacing: normal }
[data-scale] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-scale] > [data-spots] { position: absolute; inset: 0; pointer-events: none }
[data-scale] > [data-spots] > * { position: absolute; box-sizing: border-box; margin: 0; padding: 0; border: 0; border-radius: 12px; background: none; transform: translate(-50%, -50%); font-size: 0; outline: 0 solid #141210 }
[data-scale] > [data-spots] > :focus-visible { outline-width: 3px }
[data-scale] > [role=status] { position: relative; flex: 1 1 7em; min-width: 0; margin: 0; font-size: clamp(16px, 11px + 1.3vw, 24px); font-weight: 600; line-height: 1.3; letter-spacing: -0.015em; overflow-wrap: anywhere; pointer-events: none }
[data-scale] > [data-more] { position: relative; display: flex; gap: 8px }
[data-scale] > [data-more]:empty { display: none }
[data-scale][data-plain] > canvas { display: none }
[data-scale][data-plain] > [data-spots] { display: flex; flex-wrap: wrap; align-content: start; gap: 8px; padding: 24px; pointer-events: auto }
[data-scale][data-plain] > [data-spots] > * { position: static; min-height: 44px; padding: 0 16px; background: #FFFFFF; color: inherit; transform: none; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer }
[data-scale]:not([data-plain]) > [data-spots] > * { outline-color: #FF6A1F }
[data-scale] > [role=status] { flex-basis: clamp(5em, (552px - 100%) * 999, 100%) }
[data-scale] > button { position: relative; flex: none; height: 48px; margin: 0; padding: 0 clamp(16px, 9px + 2vw, 24px); border: 0; border-radius: 24px; background: #141210; color: #FFFFFF; font-family: inherit; font-size: 17px; font-weight: 600; cursor: pointer; outline: 0 solid #141210; outline-offset: 2px }
[data-scale] > button:focus-visible { outline-width: 3px }
[data-scale] > input { display: none }`;

/** If a file is one of the kinds that a file input with this `accept` takes. */
function isKind({ name, type }: File, accept = "") {
  const kinds = accept.toLowerCase().match(/[^\s,]+/g);
  const fits = (kind: string) => {
    if (kind.startsWith(".")) return name.toLowerCase().endsWith(kind);
    return kind.endsWith("/*") ? type.startsWith(kind.slice(0, -1)) : type === kind;
  };
  return !kinds || kinds.some(fits);
}

/**
 * A drop zone that weighs. Every file becomes a block on the tray, as big as it is heavy, and the needle swings to the
 * total. Over the limit the tray tips, and the last file slides off. Click a block to take it off again.
 *
 * `root` can hold an element marked `data-more`, with the button that sends the files for example. It stays at the
 * bottom. After you change the options, send `root` a "refresh" event. Returns a function that takes everything away
 * again.
 */
export function mountUploadScale(root: HTMLElement, options: UploadScaleOptions = {}): () => void {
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
  const pick = document.createElement("button");
  pick.type = "button";
  pick.textContent = "Choose files";
  const field = document.createElement("input");
  field.type = "file";
  field.multiple = true;
  root.dataset.scale = "";
  root.setAttribute("role", "group");
  root.prepend(style, spots, status, pick, field);

  let limit = 0;
  let items: Item[] = [];
  let queue: Item[] = [];
  let made = 0;
  let says = "";
  let hint = "";
  let over = false;
  let alive = true;
  let news = 0;
  const buttons = new Map<number, HTMLButtonElement>();
  const allow = () => {
    if (options.sound ?? true) sounds.allow();
  };
  const sum = () => items.reduce((all, item) => all + item.file.size, 0);
  const total = () =>
    items.length ? `${megabytes(sum())} of ${limit} MB` : "Drop your files on the scale.";
  const tell = () => {
    const text = over ? "Let go." : hint || says || total();
    if (status.textContent !== text) status.textContent = text;
  };
  /** Says something for a few seconds. */
  const say = (text: string) => {
    says = text;
    clearTimeout(news);
    if (text) news = window.setTimeout(() => say(""), 4400);
    tell();
  };
  const changed = () => {
    const files = items.map((item) => item.file);
    queueMicrotask(() => alive && options.onChange?.(files));
  };
  const reject = (file: File) => queueMicrotask(() => alive && options.onReject?.(file));

  const keep = () => {
    const item = queue.shift();
    if (!item) return;
    items = [...items, item];
    const { id, file } = item;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = file.name;
    button.ariaLabel = `Take off ${file.name}, ${megabytes(file.size)}`;
    button.addEventListener("click", () => {
      if (options.paused) return;
      allow();
      take(id);
    });
    button.addEventListener("focus", () => {
      if (button.matches(":focus-visible")) stage.scene?.look(id);
    });
    button.addEventListener("blur", () => stage.scene?.look(null));
    buttons.set(id, button);
    spots.append(button);
    say("");
    changed();
  };
  const slide = () => {
    const { file } = queue[0];
    say(`${file.name} is ${megabytes(sum() + file.size - limit * MB)} too much.`);
  };
  const refuse = () => {
    const item = queue.shift();
    if (item) reject(item.file);
  };
  const forget = (id: number) => {
    const button = buttons.get(id);
    const focused = button === document.activeElement;
    items = items.filter((item) => item.id !== id);
    buttons.delete(id);
    button?.remove();
    if (hint) hint = "";
    // the keyboard goes on with the next one
    if (focused) ([...buttons.values()].at(-1) ?? pick).focus();
  };
  const take = (id: number) => {
    if (stage.scene && !stage.scene.off(id)) return;
    forget(id);
    say("");
    changed();
  };
  /** Without 3D: the same rules, at once. */
  const workPlain = () => {
    while (queue.length)
      if (sum() + queue[0].file.size <= limit * MB) keep();
      else {
        slide();
        refuse();
      }
  };
  const work = () => {
    if (stage.scene) stage.scene.work();
    else if (root.dataset.plain === "") workPlain();
  };
  const add = (files: Iterable<File>) => {
    for (const file of files)
      if (isKind(file, options.accept)) queue.push({ id: ++made, file });
      else {
        say(`${file.name} is not a kind of file it takes.`);
        reject(file);
      }
    work();
  };

  const stage = createStage(
    root,
    (three, canvas, face) =>
      buildScale(three, canvas, {
        face,
        limit,
        items,
        next: () => queue[0],
        calm: () => reduced.matches,
        held: () => !!options.paused,
        wake: () => stage.wake(),
        knock: (...how) => {
          if (alive && (options.sound ?? true)) sounds.knock(...how);
        },
        keep,
        slide,
        refuse,
        take,
        point: (id) => {
          const item = items.find((one) => one.id === id);
          hint = item ? `${item.file.name}, ${megabytes(item.file.size)}` : "";
          tell();
        },
        spot: (id, x, y, size) => {
          const button = buttons.get(id);
          if (button)
            button.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${size}px;height:${size}px`;
        },
      }),
    (error) => {
      console.warn("Upload scale is a plain list, because 3D isn’t available.", error);
      for (const button of buttons.values()) button.style.cssText = "";
      workPlain();
    },
  );
  followHands(root, stage, () => options.paused, allow, signal.signal);
  pick.addEventListener("click", () => {
    if (options.paused) return;
    allow();
    field.click();
  });
  field.addEventListener("change", () => {
    add([...(field.files ?? [])]);
    // so that the same file can be chosen again
    field.value = "";
  });

  // files from outside
  let inside = 0;
  const ready = (on: boolean) => {
    if (on === over) return;
    over = on;
    stage.scene?.ready(on);
    tell();
  };
  const withFiles = (act: (e: DragEvent) => void) => (e: DragEvent) => {
    if (!e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    if (!options.paused) act(e);
  };
  const enter = () => {
    inside++;
    ready(true);
  };
  const leave = () => {
    inside = Math.max(0, inside - 1);
    if (!inside) ready(false);
  };
  const drop = (e: DragEvent) => {
    inside = 0;
    ready(false);
    add([...e.dataTransfer!.files]);
  };
  root.addEventListener("dragenter", withFiles(enter), listen);
  root.addEventListener(
    "dragover",
    withFiles(() => {}),
    listen,
  );
  root.addEventListener("dragleave", withFiles(leave), listen);
  root.addEventListener("drop", withFiles(drop), listen);
  reduced.addEventListener("change", () => stage.wake(), listen);

  const read = () => {
    const now = Math.max(0.1, options.limit ?? 25);
    field.accept = options.accept ?? "";
    if (now !== limit) {
      // another dial. What it can't carry any more has to go
      limit = now;
      root.ariaLabel = `Upload files, up to ${limit} MB`;
      const over: Item[] = [];
      while (items.length && sum() > limit * MB) {
        const item = items.at(-1)!;
        over.unshift(item);
        forget(item.id);
      }
      queue = [...over, ...queue];
      stage.rebuild();
      if (over.length) changed();
      work();
    }
    tell();
    stage.wake();
  };
  root.addEventListener("refresh", read, listen);
  queue = (options.defaultFiles ?? []).map((file) => ({ id: ++made, file }));
  read();

  return () => {
    alive = false;
    signal.abort();
    clearTimeout(news);
    stage.close();
    sounds.close();
    for (const node of [style, spots, status, pick, field]) node.remove();
    delete root.dataset.scale;
    for (const name of ["role", "aria-label"]) root.removeAttribute(name);
  };
}

/* React */

export interface UploadScaleProps extends UploadScaleOptions {
  /** Stays at the bottom, such as the button that sends the files. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function UploadScale({ children, className, style, ...options }: UploadScaleProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<UploadScaleOptions>(options);
  const { limit, defaultFiles, onChange, onReject, accept, sound, paused } = options;

  useEffect(() => mountUploadScale(root.current!, live.current), []);
  useEffect(() => {
    const now = { limit, defaultFiles, onChange, onReject, accept, sound, paused };
    Object.assign(live.current, now);
    root.current!.dispatchEvent(new Event("refresh"));
  }, [limit, defaultFiles, onChange, onReject, accept, sound, paused]);

  return (
    <div
      ref={root}
      data-slot="upload-scale"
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
