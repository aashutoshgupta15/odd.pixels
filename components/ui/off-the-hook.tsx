"use client";

// Off the hook from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type * as THREE from "three";

export interface HookNotice {
  id: string | number;
  /** One of the channels. */
  channel: string;
  text: string;
}
export interface OffTheHookOptions {
  /** Up to six, one for each key. */
  channels: string[];
  /** All notifications so far. Add new ones to the end. */
  items: HookNotice[];
  /** Starts with the receiver off the hook. */
  defaultMuted?: boolean;
  onMute?: (muted: boolean) => void;
  /** Gets the notifications that are shown now. */
  onDeliver?: (items: HookNotice[]) => void;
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

const [EYE, LOOK, FOV]: [V3, V3, number] = [[-2.2, 11, 14.8], [0, 0.9, 0], 24];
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

// ---------------------------------------------------------------- the telephone

/** What the telephone wants to know and to tell. */
interface World {
  face: string;
  names: string[];
  muted: () => boolean;
  /** How many notifications wait on a key. */
  waiting: (name: string) => number;
  calm: () => boolean;
  held: () => boolean;
  wake: () => void;
  knock: (tone: number, loud: number, long: number) => void;
  mute: (on: boolean) => void;
  /** Shows what waits on this key. */
  open: (name: string) => void;
  /** Where a part is on the canvas, and its size in pixels. */
  spot: (what: number | "grip", x: number, y: number, w: number, h: number) => void;
}

const MOST = 6;
/** The base: how high, and how far its top is pushed back. */
const [TOP, SHEAR] = [2.02, 0.42];
const TZ = -(TOP - 0.24) * SHEAR;
/** How far each end of the receiver is from its middle. */
const EAR = 1.62;
const [KW, KD] = [1.42, 0.86];
const COILS = 30;

function buildPhone(three: Three, canvas: HTMLCanvasElement, world: World) {
  const { names, knock, wake, face } = world;
  const studio = createStudio(three, canvas);
  const { scene, camera, black } = studio;
  const solid = (shape: THREE.BufferGeometry, look: THREE.Material, into: THREE.Object3D) => {
    const mesh = new three.Mesh(shape, look);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
    return mesh;
  };
  const points = (list: Pair[]) => list.map(([x, y]) => new three.Vector2(x, y));

  // the base: a wedge that looks up at you
  const base = new three.Group();
  scene.add(base);
  const wedge = loft(
    three,
    [
      { y: 0, w: 5.5, d: 4.4, r: 0.6 },
      { y: 0.05, w: 5.62, d: 4.52, r: 0.64 },
      { y: 0.15, w: 5.64, d: 4.54, r: 0.65 },
      { y: 0.18, w: 5.58, d: 4.48, r: 0.63 },
      { y: 0.185, w: 5.5, d: 4.4, r: 0.6 },
      { y: 0.22, w: 5.5, d: 4.4, r: 0.6 },
      { y: 0.24, w: 5.56, d: 4.46, r: 0.62 },
      { y: 1.86, w: 5.2, d: 2.36, r: 0.56 },
      { y: 1.94, w: 5.14, d: 2.22, r: 0.55 },
      { y: 1.995, w: 5.02, d: 2.06, r: 0.5 },
      { y: TOP, w: 4.84, d: 1.86, r: 0.42 },
    ],
    { steps: 16, world: true },
  );
  const { position } = wedge.attributes;
  for (let i = 0; i < position.count; i++)
    position.setZ(i, position.getZ(i) - Math.max(0, position.getY(i) - 0.24) * SHEAR);
  wedge.computeVertexNormals();
  solid(wedge, black, base);
  const ground = softSpot(three, "rgba(0,0,0,.85)", 5.3, 4.2, 0.6, 0.6);
  ground.position.y = 0.006;
  base.add(
    ground,
    studio.cable([
      [1.8, 0.4, -2.1],
      [2.1, 0.45, -3],
      [3.8, 0.35, -4.6],
      [8, 0.12, -5],
      [16, 0.11, -4],
    ]),
  );
  // two seats for the receiver, and the switch between them
  const ring = new three.TorusGeometry(0.79, 0.065, 14, 56).rotateX(Math.PI / 2);
  for (const side of [-1, 1]) solid(ring, black, base).position.set(side * EAR, TOP, TZ);
  const button = softBlock(
    { y: -0.3, w: 0.74, d: 0.34, r: 0.12 },
    { y: 0.26, w: 0.68, d: 0.28, r: 0.12 },
    0.05,
    4,
  );
  const plunger = solid(loft(three, button), studio.plastic("#fffdfa"), base);
  plunger.position.set(0, TOP, TZ);
  const led = new three.Mesh(
    new three.SphereGeometry(0.062, 20, 14),
    new three.MeshBasicMaterial({ color: ORANGE, toneMapped: false }),
  );
  led.position.set(0, TOP + 0.005, TZ + 0.62);
  led.scale.y = 0.5;
  base.add(led);

  // the keys lie on the slope
  const [low, high] = [0.24, 1.86];
  const front = (y: number) =>
    (4.46 - ((4.46 - 2.36) * (y - 0.24)) / 1.62) / 2 - (y - 0.24) * SHEAR;
  const panel = new three.Group();
  panel.position.set(0, (low + high) / 2, front((low + high) / 2));
  panel.rotation.x = Math.PI / 2 - Math.atan2(front(low) - front(high), high - low);
  base.add(panel);
  const cap = loft(
    three,
    softBlock(
      { y: -0.05, w: KW, d: KD, r: 0.17 },
      { y: 0.27, w: KW - 0.16, d: KD - 0.15, r: 0.17 },
      0.06,
    ),
    { steps: 8 },
  );
  const paper = new three.PlaneGeometry(KW - 0.2, (KW - 0.2) * (212 / 384)).rotateX(-Math.PI / 2);
  const rows = Math.ceil(names.length / 3);
  const [blank, warm] = [new three.Color("#fffdfa"), new three.Color("#ff8a35")];
  const keys = names.map((name, i) => {
    const row = Math.floor(i / 3);
    const inRow = Math.min(3, names.length - row * 3);
    const group = new three.Group();
    group.position.set(
      ((i % 3) - (inRow - 1) / 2) * (KW + 0.2),
      0,
      (row - (rows - 1) / 2) * (KD + 0.2),
    );
    panel.add(group);
    const spill = softSpot(three, ORANGE, KW, KD, 0.34, 0.17);
    spill.material.blending = three.AdditiveBlending;
    spill.position.y = 0.012;
    const top = new three.Group();
    group.add(spill, top);
    const skin = studio.plastic("#fffdfa");
    skin.emissive.set("#ff5a10");
    const body = solid(cap, skin, top);
    body.userData.key = i;
    const map = drawn(three, 384, 212, () => {});
    const pen = (map.image as HTMLCanvasElement).getContext("2d")!;
    const ink = { map, transparent: true, roughness: 0.6 };
    const over = { polygonOffset: true, polygonOffsetFactor: -2 };
    const print = new three.Mesh(paper, new three.MeshStandardMaterial({ ...ink, ...over }));
    print.position.y = 0.273;
    print.receiveShadow = true;
    top.add(print);
    /** Writes the name on the key, and how many wait there. */
    const write = (count: number) => {
      pen.clearRect(0, 0, 384, 212);
      pen.fillStyle = "#141210";
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      let px = count ? 59 : 81;
      do pen.font = `800 ${(px -= 3)}px ${face}`;
      while (px > 24 && pen.measureText(name).width > 335);
      pen.fillText(name, 192, count ? 48 : 110, 340);
      if (count) {
        pen.font = `800 118px ${face}`;
        pen.fillText(String(Math.min(count, 99)), 192, 140);
      }
      map.needsUpdate = true;
    };
    write(0);
    return {
      name,
      top,
      body,
      skin,
      spill: spill.material,
      write,
      count: 0,
      glow: new Spring(0, 90, 15),
      y: new Spring(0, 420, 22),
      beat: 0,
    };
  });

  // the receiver. Its foot is at zero
  const phone = new three.Group();
  phone.rotation.order = "YXZ";
  scene.add(phone);
  const shell = studio.plastic("#ff7a2e");
  shell.map = null;
  const arch: Pair[] = [
    [-1.88, 0.5],
    [-1.54, 0.82],
    [-0.86, 1.12],
    [0, 1.22],
    [0.86, 1.12],
    [1.54, 0.82],
    [1.88, 0.5],
  ];
  const bow = new three.CatmullRomCurve3(arch.map(([x, y]) => new three.Vector3(x, y, 0)));
  solid(new three.TubeGeometry(bow, 90, 0.33, 32), shell, phone).scale.z = 1.22;
  const outline = new three.SplineCurve(
    points([
      [0, 0.8],
      [0.28, 0.79],
      [0.46, 0.7],
      [0.6, 0.5],
      [0.71, 0.26],
      [0.755, 0.12],
      [0.74, 0.04],
      [0.68, 0.005],
      [0.6, 0],
    ]),
  );
  const cup = new three.LatheGeometry(outline.getPoints(48).reverse(), 56);
  const holes = drawn(three, 256, 256, (pen) => {
    pen.fillStyle = "#1b1a19";
    pen.fillRect(0, 0, 256, 256);
    pen.fillStyle = "#050505";
    for (let r = 0; r < 4; r++)
      for (let q = 0; q < (r * 6 || 1); q++) {
        const a = (q / (r * 6 || 1)) * Math.PI * 2;
        pen.beginPath();
        pen.arc(128 + Math.cos(a) * r * 26, 128 + Math.sin(a) * r * 26, 7, 0, 7);
        pen.fill();
      }
  });
  const sieve = new three.MeshStandardMaterial({ map: holes, roughness: 0.7 });
  const plate = new three.CircleGeometry(0.62, 40).rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    solid(cup, shell, phone).position.x = side * EAR;
    const mesh = new three.Mesh(plate, sieve);
    mesh.position.set(side * EAR, 0.004, 0);
    phone.add(mesh);
  }
  const stub = (a: number, b: number, long: number) =>
    new three.CylinderGeometry(a, b, long, 20).rotateZ(Math.PI / 2);
  // the gap below the bow counts as the bow
  const gap = new three.Mesh(new three.BoxGeometry(EAR * 2, 1.1, 0.4), black);
  gap.position.y = 0.7;
  gap.visible = false;
  phone.add(gap);
  solid(stub(0.1, 0.13, 0.26), black, phone).position.set(-EAR - 0.78, 0.27, 0);
  solid(stub(0.13, 0.13, 0.2), black, base).position.set(-2.78, 0.62, -0.1);

  // the curly cord
  /** A line straight through many points, without looking for a smoother one. */
  class Through extends three.Curve<THREE.Vector3> {
    list: THREE.Vector3[] = [];
    getPoint(t: number, out = new three.Vector3()) {
      const at = clamp(t) * (this.list.length - 1);
      const i = Math.min(this.list.length - 2, Math.floor(at));
      return out.copy(this.list[i]).lerp(this.list[i + 1], at - i);
    }
    getPointAt(t: number, out?: THREE.Vector3) {
      return this.getPoint(t, out);
    }
  }
  const rubber = new three.MeshStandardMaterial({ color: "#23211f", roughness: 0.5 });
  const cord = solid(new three.BufferGeometry(), rubber, scene);
  cord.frustumCulled = false;
  const coil = () => {
    const from = (x: number, y: number, z: number, part: THREE.Object3D) =>
      new three.Vector3(x, y, z).applyMatrix4(part.matrixWorld);
    const a = from(-2.9, 0.62, -0.1, base);
    const b = from(-EAR - 0.9, 0.27, 0, phone);
    const c = from(-3.75, 0.5, 0.05, base);
    const d = from(-EAR - 1.5, 0.16, 0, phone);
    // it hangs down to the desk, if it is long enough
    const far = a.distanceTo(b);
    const deep = Math.max(0.2, Math.min(a.y, b.y) - Math.max(0, 3.4 - far * 0.42));
    const middle = c.clone().add(d).multiplyScalar(0.5).setY(deep);
    middle.x -= clamp(1.4 - far * 0.18, 0, 1.2);
    c.setY(Math.max(deep, c.y * 0.8));
    d.setY(Math.max(0.2, d.y));
    const way = new three.CatmullRomCurve3([a, c, middle, d, b], false, "centripetal");
    const spine = way.getSpacedPoints(120);
    const many = COILS * 11;
    const [t, u, w] = [new three.Vector3(), new three.Vector3(), new three.Vector3()];
    const line = new Through();
    line.list = Array.from({ length: many + 1 }, (_, i) => {
      const f = i / many;
      const k = Math.min(119, Math.floor(f * 120));
      const p = spine[k].clone().lerp(spine[k + 1], f * 120 - k);
      t.subVectors(spine[k + 1], spine[k]).normalize();
      u.crossVectors(t, w.set(0, 1, 0.001)).normalize();
      w.crossVectors(u, t);
      const r = 0.145 * Math.min(1, Math.min(f, 1 - f) * 26);
      const turn = f * COILS * Math.PI * 2;
      p.addScaledVector(u, Math.cos(turn) * r).addScaledVector(w, Math.sin(turn) * r);
      return p.setY(Math.max(0.05, p.y));
    });
    cord.geometry.dispose();
    cord.geometry = new three.TubeGeometry(line, many, 0.046, 6);
  };

  /* what it does */

  /** Where the receiver hangs, and where it lies when it is off. */
  const [hook, rest] = [new three.Vector3(), new three.Vector3()];
  let [baseTurn, restTurn] = [0, 0];
  const [px, py, pz] = [new Spring(0, 95, 17), new Spring(0, 150, 20), new Spring(0, 95, 17)];
  const yaw = new Spring(0, 80, 16);
  const [pitch, roll] = [new Spring(0, 120, 14), new Spring(0, 120, 14)];
  const pose = [px, py, pz, yaw, pitch, roll];
  const plungerY = new Spring(world.muted() ? 0.17 : 0, 500, 26);
  const thump = new Spring(0, 520, 20);
  let state: "on" | "off" | "moving" | "drag" = world.muted() ? "off" : "on";
  /** Seconds of ringing left. */
  let bell = 0;
  const plans = createPlans(wake);
  const { later } = plans;
  const calm = () => world.held() || world.calm();
  /** Goes to a place, this much above it. */
  const go = (place: THREE.Vector3, turn: number, up = 0) => {
    [px.to, py.to, pz.to, yaw.to] = [place.x, place.y + up, place.z, turn];
    wake();
  };
  const free = () => {
    plungerY.to = 0.17;
    knock(250, 0.4, 0.05);
    world.mute(true);
  };
  const lift = () => {
    free();
    if (calm()) {
      state = "off";
      return go(rest, restTurn);
    }
    state = "moving";
    go(hook, baseTurn, 1.14);
    later(0.26, () => go(rest, restTurn, 1.49));
    later(0.72, () => go(rest, restTurn));
    later(1, () => {
      state = "off";
      thump.v -= 0.4;
      knock(150, 0.45, 0.08);
    });
  };
  const hang = () => {
    const down = () => {
      state = "on";
      plungerY.to = 0;
      thump.v -= 4.2;
      knock(88, 0.8, 0.15);
      knock(1300, 0.12, 0.2);
    };
    if (calm()) {
      down();
      go(hook, baseTurn);
      return world.mute(false);
    }
    state = "moving";
    go(hook, baseTurn, 1.04);
    // first up from the desk, and then over
    if (py.x < 1) [px.to, pz.to] = [px.x, pz.x];
    later(0.16, () => go(hook, baseTurn, 1.04));
    later(0.66, () => {
      go(hook, baseTurn);
      py.v = -6;
    });
    later(0.78, down);
    later(1.13, () => world.mute(false));
  };
  const toggle = () => {
    if (state === "on") lift();
    else if (state === "off") hang();
  };
  const ringBell = () => {
    if (state !== "on") return;
    bell = 0.42;
    for (let i = 0; i < 9; i++) later(i * 0.045, () => knock(i % 2 ? 1180 : 1480, 0.13, 0.13));
    wake();
  };
  const press = (i: number) => {
    const key = keys[i];
    if (!key) return;
    key.y.v -= 3.2;
    knock(240, 0.35, 0.06);
    if (key.count) world.open(key.name);
    wake();
  };
  /** The keys show what waits. */
  const sync = () => {
    for (const key of keys) {
      const n = world.waiting(key.name);
      if (n === key.count) continue;
      if (n > key.count) {
        key.y.v += 2;
        key.glow.v += 9;
        key.beat = 0;
      }
      key.count = n;
      key.glow.to = n ? 1 : 0;
      key.write(n);
    }
    wake();
  };

  /* hands */

  type Part = number | "grip" | null;
  let over: Part = null;
  let focus: Part = null;
  let drag: { x: number; y: number; far: boolean; dx: number; dz: number } | null = null;
  const ray = new three.Raycaster();
  const plane = new three.Plane(new three.Vector3(0, 1, 0), 0);
  const aim = (e: MouseEvent) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 2 - 1;
    ray.setFromCamera(new three.Vector2(x, 1 - ((e.clientY - top) / height) * 2), camera);
  };
  const hit = (e: MouseEvent): Part => {
    aim(e);
    const [first] = ray.intersectObjects([phone, ...keys.map((key) => key.body)], true);
    return first ? (first.object.userData.key ?? "grip") : null;
  };
  /** The place under the pointer, at this height. */
  const at = (e: MouseEvent, y: number) => {
    aim(e);
    plane.constant = -y;
    return ray.ray.intersectPlane(plane, new three.Vector3());
  };
  const down = (e: PointerEvent) => {
    if ((state !== "on" && state !== "off") || hit(e) !== "grip") return false;
    const p = at(e, py.x + 0.9);
    if (!p) return false;
    drag = { x: e.clientX, y: e.clientY, far: false, dx: px.x - p.x, dz: pz.x - p.z };
    return true;
  };
  const point = (what: Part) => {
    if (what === over) return;
    over = what;
    canvas.style.cursor = what === "grip" ? "grab" : what === null ? "" : "pointer";
    wake();
  };
  const move = (e: PointerEvent) => {
    if (!drag) return point(e.pointerType === "touch" ? null : hit(e));
    if (!drag.far) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
      drag.far = true;
      if (state === "on") free();
      state = "drag";
      canvas.style.cursor = "grabbing";
    }
    const p = at(e, TOP + 1.7);
    if (!p) return;
    const [x, z] = [clamp(p.x + drag.dx, -8, 8), clamp(p.z + drag.dz, -7, 6)];
    // it looks for the hook when it is close
    const near = Math.hypot(x - hook.x, z - hook.z) < 1.7;
    [px.to, py.to, pz.to] = [x, TOP + (near ? 0.55 : 0.9), z];
    yaw.to = near ? baseTurn : restTurn * 0.6;
    wake();
  };
  const up = () => {
    const was = drag;
    drag = null;
    if (!was?.far) return false;
    canvas.style.cursor = "";
    if (Math.hypot(px.to - hook.x, pz.to - hook.z) < 1.9) hang();
    else {
      state = "moving";
      go(rest, restTurn, 1.19);
      later(0.32, () => go(rest, restTurn));
      later(0.62, () => {
        state = "off";
        knock(150, 0.45, 0.08);
      });
    }
    return true;
  };

  /* the motion */

  const v = new three.Vector3();
  let clock = 0;
  let laid = "";
  let size = 60;
  const tick = (dt: number) => {
    const held = world.held();
    const still = calm();
    if (!held) clock += dt;
    let busy = (!held && plans.pass(dt)) || !!drag;
    const [x, z] = [px.x, pz.x];
    for (const spring of [...pose, plungerY, thump])
      if (still) spring.rest();
      else if (spring.step(dt)) busy = true;
    // never through the desk or the base
    if (state === "on" && py.x < hook.y) [py.x, py.v] = [hook.y, -py.v * 0.25];
    if (py.x < 0.01) [py.x, py.v] = [0.01, -py.v * 0.25];
    const lies = still || state === "on" || state === "off";
    roll.to = lies ? 0 : clamp(-(px.x - x) / dt / 34, -0.3, 0.3);
    pitch.to = lies ? 0 : clamp((pz.x - z) / dt / 34, -0.3, 0.3);
    bell = still ? 0 : Math.max(0, bell - dt);
    if (bell) busy = true;
    const shake = bell && Math.sin(clock * 150) * Math.min(1, bell * 5);
    const lifted = state === "on" && !still && (over === "grip" || focus === "grip") ? 0.05 : 0;
    phone.position.set(px.x + shake * 0.018, py.x + lifted + Math.abs(shake) * 0.035, pz.x);
    phone.rotation.set(pitch.x, yaw.x, roll.x + shake * 0.012);
    plunger.position.y = TOP + plungerY.x;
    base.position.y = clamp(thump.x * 0.4, -0.02, 0.04);
    base.rotation.y = baseTurn + shake * 0.002;
    base.updateMatrixWorld();
    phone.updateMatrixWorld();
    const { x: a, y: b, z: c } = phone.position;
    const where = [a, b, c, yaw.x, base.position.x].map((n) => n.toFixed(3)).join();
    if (where !== laid) {
      laid = where;
      coil();
    }
    keys.forEach((key, i) => {
      for (const spring of [key.glow, key.y])
        if (still) spring.rest();
        else if (spring.step(dt)) busy = true;
      key.beat += held ? 0 : dt;
      const blinks = key.count > 0 && !still;
      if (blinks) busy = true;
      const beat = blinks ? 0.72 + 0.28 * Math.cos(key.beat * 5.2 - i * 0.5) : 1;
      const light = Math.max(0, key.glow.x) * beat;
      key.skin.color.copy(blank).lerp(warm, clamp(key.glow.x));
      key.skin.emissiveIntensity = light * 0.5;
      key.spill.opacity = clamp(light * 0.62);
      key.top.position.y = clamp(key.y.x, -0.1, 0.16) + (focus === i ? 0.03 : 0);
    });
    // the lamp is on when the phone can ring
    led.material.color.set(ORANGE).multiplyScalar(state === "on" ? 0.9 + bell * 2 : 0.12);
    studio.render();
    // the buttons for the keyboard and for screen readers lie on their parts
    const lay = (what: number | "grip", part: THREE.Object3D, y: number, w: number, h: number) => {
      part.localToWorld(v.set(0, y, 0)).project(camera);
      world.spot(what, v.x * 0.5 + 0.5, 0.5 - v.y * 0.5, w * size, h * size);
    };
    keys.forEach((key, i) => lay(i, key.top, 0.25, KW, KD));
    lay("grip", phone, 0.8, 3.4, 1.3);
    return busy && !held;
  };
  sync();
  return {
    studio,
    tick,
    resize() {
      const tall = canvas.clientWidth < canvas.clientHeight * 1.05;
      base.position.set(tall ? 0.72 : 1.75, 0, tall ? -0.7 : -0.35);
      baseTurn = tall ? 0.08 : 0.1;
      rest.set(tall ? 0.55 : -3.25, 0.01, tall ? 3.45 : 1.05);
      restTurn = tall ? -0.1 : -0.85;
      base.rotation.y = baseTurn;
      base.updateMatrixWorld();
      hook.set(0, TOP + 0.012, TZ).applyMatrix4(base.matrixWorld);
      if (state === "on" || state === "off") {
        if (state === "on") go(hook, baseTurn);
        else go(rest, restTurn);
        for (const spring of pose) spring.rest();
      }
      laid = "";
      // the words at the bottom stay free
      size = studio.resize(tall ? 7.8 : 11.2, tall ? 8.4 : 7.3, 64);
    },
    toggle,
    ring: ringBell,
    press,
    sync,
    down,
    move,
    up,
    out: () => point(null),
    tap(e: MouseEvent) {
      const what = hit(e);
      if (typeof what === "number") press(what);
      else if (what) toggle();
    },
    look(what: Part) {
      focus = what;
      wake();
    },
  };
}

// ---------------------------------------------------------------- the component

const STYLE = `
[data-hook] { display: flex; flex-wrap: wrap; align-items: center; align-content: end; justify-content: space-between; gap: 10px 14px; padding: clamp(16px, 4%, 32px) clamp(18px, 4%, 40px); text-align: start; letter-spacing: normal }
[data-hook] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-hook] > [data-spots] { position: absolute; inset: 0; pointer-events: none }
[data-hook] > [data-spots] > * { position: absolute; box-sizing: border-box; margin: 0; padding: 0; border: 0; border-radius: 12px; background: none; transform: translate(-50%, -50%); font-size: 0; outline: 0 solid #141210 }
[data-hook] > [data-spots] > :focus-visible { outline-width: 3px }
[data-hook] > [role=status] { position: relative; flex: 1 1 7em; min-width: 0; margin: 0; font-size: clamp(16px, 11px + 1.3vw, 24px); font-weight: 600; line-height: 1.3; letter-spacing: -0.015em; overflow-wrap: anywhere; pointer-events: none }
[data-hook] > [data-more] { position: relative; display: flex; gap: 8px }
[data-hook] > [data-more]:empty { display: none }
[data-hook][data-plain] > canvas { display: none }
[data-hook][data-plain] > [data-spots] { display: flex; flex-wrap: wrap; align-content: start; gap: 8px; padding: 24px; pointer-events: auto }
[data-hook][data-plain] > [data-spots] > * { position: static; min-height: 44px; padding: 0 16px; background: #FFFFFF; color: inherit; transform: none; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer }
[data-hook]:not([data-plain]) > [data-spots] > * { outline-color: #FF6A1F }
[data-hook]:not([data-plain]) > [data-spots] > :first-child { border-radius: 24px; outline-color: #141210 }
[data-hook][data-plain] > [data-spots] > :first-child { background: #FF6A1F }
[data-hook] > ul { position: absolute; left: clamp(14px, 3%, 28px); right: clamp(14px, 3%, 28px); top: clamp(14px, 5%, 28px); display: flex; flex-direction: column; gap: 8px; max-width: 330px; margin: 0; padding: 0; list-style: none; pointer-events: none; container-type: inline-size }
[data-hook][data-plain] > ul { top: 140px }
[data-hook] > ul > li { margin: 0; padding: clamp(9px, 6px + 0.6vw, 14px) 20px; border-radius: 20px; background: #FBF9F5; color: #141210; box-shadow: 0 10px 24px -8px rgb(0 0 0 / 0.35); font-size: clamp(14px, 11px + 0.6vw, 17px); font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; animation: hook-in 0.3s cubic-bezier(0.2, 1.2, 0.4, 1) }
[data-hook] > ul > li > b { display: block; color: #A83200; font-size: 14px; font-weight: 700 }
@container (max-width: 325px) {
  [data-hook] > ul > li { padding: 8px 16px; border-radius: 18px }
  [data-hook] > ul > li > b { display: inline; margin-right: 8px }
}
@keyframes hook-in { from { opacity: 0; transform: translateY(-20px) scale(0.95) } }
@media (prefers-reduced-motion: reduce) { [data-hook] > ul > li { animation: none } }`;

/**
 * “Do not disturb” as a telephone. Lift the receiver and it is quiet: what you miss blinks on the keys. Put it back, and
 * everything you missed is delivered. Press a blinking key to get only what came from there.
 *
 * `root` can hold an element marked `data-more`, with a button in it for example. It stays at the bottom. After you
 * change the options, send `root` a "refresh" event. Returns a function that takes everything away again.
 */
export function mountOffTheHook(root: HTMLElement, options: OffTheHookOptions): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sounds = createSounds();
  const style = document.createElement("style");
  style.textContent = STYLE;
  const spots = document.createElement("div");
  spots.dataset.spots = "";
  const cards = document.createElement("ul");
  cards.ariaLive = "polite";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  root.dataset.hook = "";
  root.setAttribute("role", "group");
  root.ariaLabel = "Notifications";
  root.prepend(style, spots, cards, status);

  let names: string[] = [];
  let keys: HTMLButtonElement[] = [];
  let muted = !!options.defaultMuted;
  let missed: HookNotice[] = [];
  const seen = new Set<HookNotice["id"]>();
  let alive = true;
  const timers = new Set<number>();
  /** Does something later, but not while everything is held still. */
  const after = (ms: number, run: () => void) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (options.paused) after(250, run);
      else run();
    }, ms);
    timers.add(id);
  };
  const flat = () => root.dataset.plain === "";
  const allow = () => {
    if (options.sound ?? true) sounds.allow();
  };
  const waiting = (name: string) => missed.filter((item) => item.channel === name).length;
  const tell = () => {
    const n = missed.length;
    let text = flat() ? "Mute them for some peace." : "Lift the receiver for some peace.";
    if (muted) text = n ? `Muted. ${n} missed.` : "Muted. Nobody can disturb you.";
    if (status.textContent !== text) status.textContent = text;
    grip.ariaPressed = String(muted);
    grip.textContent = flat() && muted ? "Unmute" : "Mute";
    keys.forEach((key, i) => {
      const count = waiting(names[i]);
      key.textContent = count ? `${names[i]}: ${count} missed` : names[i];
      key.ariaLabel = `${names[i]}: ${count ? `${count} missed. Show them` : "nothing missed"}`;
    });
  };
  const show = ({ channel, text }: HookNotice) => {
    const card = document.createElement("li");
    const from = document.createElement("b");
    from.textContent = channel;
    card.append(from, text);
    cards.prepend(card);
    while (cards.children.length > 3) cards.lastChild!.remove();
    after(4800, () => card.remove());
    stage.scene?.ring();
  };
  /** Shows them one after another, each for a few seconds. */
  const deliver = (list: HookNotice[], asked = false) => {
    if (!list.length) return;
    queueMicrotask(() => alive && options.onDeliver?.(list));
    list.forEach((item, i) =>
      after(i * 420, () => {
        if (!muted || asked) return show(item);
        // the receiver was lifted again in the meantime
        missed = [...missed, item];
        stage.scene?.sync();
        tell();
      }),
    );
  };
  const mute = (on: boolean) => {
    if (on === muted) return;
    muted = on;
    queueMicrotask(() => alive && options.onMute?.(on));
    const all = missed;
    if (on) cards.replaceChildren();
    else missed = [];
    stage.scene?.sync();
    tell();
    if (!on) deliver(all);
  };
  const open = (name: string) => {
    const some = missed.filter((item) => item.channel === name);
    missed = missed.filter((item) => item.channel !== name);
    stage.scene?.sync();
    tell();
    deliver(some, true);
  };

  const button = (act: () => void, look: () => number | "grip") => {
    const el = document.createElement("button");
    el.type = "button";
    el.addEventListener("click", () => {
      if (options.paused) return;
      allow();
      act();
    });
    el.addEventListener("focus", () => {
      if (el.matches(":focus-visible")) stage.scene?.look(look());
    });
    el.addEventListener("blur", () => stage.scene?.look(null));
    return el;
  };
  const grip = button(
    () => {
      if (stage.scene) stage.scene.toggle();
      else mute(!muted);
    },
    () => "grip",
  );
  grip.ariaLabel = "Mute notifications: lift the receiver";

  const stage = createStage(
    root,
    (three, canvas, face) =>
      buildPhone(three, canvas, {
        face,
        names,
        muted: () => muted,
        waiting,
        calm: () => reduced.matches,
        held: () => !!options.paused,
        wake: () => stage.wake(),
        knock: (...how) => {
          if (alive && (options.sound ?? true)) sounds.knock(...how);
        },
        mute,
        open,
        spot: (what, x, y, w, h) => {
          const el = what === "grip" ? grip : keys[what];
          el.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w}px;height:${h}px`;
        },
      }),
    (error) => {
      console.warn("Off the hook is plain buttons, because 3D isn’t available.", error);
      for (const el of [grip, ...keys]) el.style.cssText = "";
      grip.ariaLabel = null;
      tell();
    },
  );
  followHands(root, stage, () => options.paused, allow, signal.signal);
  reduced.addEventListener("change", () => stage.wake(), listen);

  const read = () => {
    const channels = [...new Set(options.channels)].slice(0, MOST);
    if (JSON.stringify(channels) !== JSON.stringify(names) || !spots.firstChild) {
      // other keys, another telephone
      names = channels;
      keys = names.map((name, i) =>
        button(
          () => {
            if (stage.scene) stage.scene.press(i);
            else open(name);
          },
          () => i,
        ),
      );
      spots.replaceChildren(grip, ...keys);
      stage.rebuild();
    }
    const fresh = options.items.filter((item) => !seen.has(item.id));
    for (const item of fresh) seen.add(item.id);
    if (muted) {
      missed = [...missed, ...fresh];
      stage.scene?.sync();
    } else deliver(fresh);
    tell();
    stage.wake();
  };
  root.addEventListener("refresh", read, listen);
  read();

  return () => {
    alive = false;
    signal.abort();
    for (const id of timers) clearTimeout(id);
    stage.close();
    sounds.close();
    for (const node of [style, spots, cards, status]) node.remove();
    delete root.dataset.hook;
    for (const name of ["role", "aria-label"]) root.removeAttribute(name);
  };
}

/* React */

export interface OffTheHookProps extends OffTheHookOptions {
  /** Stays at the bottom, such as a button for the settings. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function OffTheHook({ children, className, style, ...options }: OffTheHookProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<OffTheHookOptions>(options);
  const { channels, items, defaultMuted, onMute, onDeliver, sound, paused } = options;

  useEffect(() => mountOffTheHook(root.current!, live.current), []);
  useEffect(() => {
    const now = { channels, items, defaultMuted, onMute, onDeliver, sound, paused };
    Object.assign(live.current, now);
    root.current!.dispatchEvent(new Event("refresh"));
  }, [channels, items, defaultMuted, onMute, onDeliver, sound, paused]);

  return (
    <div
      ref={root}
      data-slot="off-the-hook"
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
