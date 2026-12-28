"use client";

// Flag fuse box from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type * as THREE from "three";

export interface Flag {
  id: string;
  name: string;
  /** The ids of the flags that this one can't work without. */
  needs?: string[];
}
export interface FlagChange {
  /** The flag that was switched. */
  flag: string;
  on: boolean;
  /** The ones that tripped, or came back, with it. */
  also: string[];
}
export interface FlagFuseBoxOptions {
  /** Up to eight flags fit well. */
  flags: Flag[];
  /** The ids of the ones that start switched off. */
  defaultOff?: string[];
  /** Gets the ids of all flags that are on now, and what has changed. */
  onChange?: (on: string[], change: FlagChange) => void;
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

const [EYE, LOOK, FOV]: [V3, V3, number] = [[-2.5, 12.4, 13.1], [0, 0.75, -0.35], 24];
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

// ---------------------------------------------------------------- which flag needs which

/** Tripped: it went off because a flag that it needs did. It comes back with that flag. */
type State = "on" | "off" | "tripped";
interface Step {
  i: number;
  to: State;
  wave: number;
}

/** The places of the flags that this one needs. Names that aren't there don't count. */
const needsOf = (flags: Flag[], i: number) =>
  (flags[i].needs ?? [])
    .map((id) => flags.findIndex((flag) => flag.id === id))
    .filter((k) => k >= 0 && k !== i);

/** Everything that changes when flag i is switched, and in which wave. Wave 0 is the flag itself. */
function plan(flags: Flag[], states: State[], i: number): Step[] {
  const next = [...states];
  const steps: Step[] = [{ i, to: states[i] === "on" ? "off" : "on", wave: 0 }];
  next[i] = steps[0].to;
  for (let wave = 1; wave <= flags.length; wave++) {
    const now = flags.flatMap((_, k): Step[] => {
      const fed = needsOf(flags, k).every((n) => next[n] === "on");
      if (next[k] === "on" && !fed) return [{ i: k, to: "tripped", wave }];
      if (next[k] === "tripped" && fed) return [{ i: k, to: "on", wave }];
      return [];
    });
    if (!now.length) break;
    for (const step of now) next[step.i] = step.to;
    steps.push(...now);
  }
  return steps;
}
/** How all flags stand when these are switched off. */
function settle(flags: Flag[], off: string[]) {
  let states = flags.map((flag): State => (off.includes(flag.id) ? "off" : "on"));
  for (let i = 0; i < flags.length; i++)
    states = states.map((state, k) =>
      state === "on" && needsOf(flags, k).some((n) => states[n] !== "on") ? "tripped" : state,
    );
  return states;
}
const list = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

// ---------------------------------------------------------------- the breakers and their cables

/** What the box wants to know and to tell. */
interface World {
  face: string;
  flags: Flag[];
  states: () => State[];
  calm: () => boolean;
  held: () => boolean;
  wake: () => void;
  knock: (tone: number, loud: number, long: number) => void;
  flip: (i: number) => void;
  /** Somebody points at a breaker, or at none. */
  aim: (i: number | null) => void;
  /** Where a breaker is on the canvas, and its size in pixels. */
  spot: (i: number, x: number, y: number, w: number, h: number) => void;
}

const PITCH = 0.98;
const DEEP = 4.3;
const TOP = 0.42;
/** How far back the levers and the cables are. */
const [NZ, TZ] = [-0.42, -1.44];
const LEAN = { on: -0.56, off: 0.56, tripped: 0.02 };
/** Seconds between a flag and the ones that go with it. */
const WAVE = 0.3;
const SPARKS = 150;

function buildBox(three: Three, canvas: HTMLCanvasElement, world: World) {
  const { flags, knock, wake, face } = world;
  const studio = createStudio(three, canvas);
  const { scene, camera, black } = studio;
  const box = new three.Group();
  scene.add(box);
  const solid = (shape: THREE.BufferGeometry, look: THREE.Material, into: THREE.Object3D = box) => {
    const mesh = new three.Mesh(shape, look);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
    return mesh;
  };
  /** Light that lies on something. */
  const glow = (w: number, d: number, blur: number, r: number, color = ORANGE) => {
    const spot = softSpot(three, color, w, d, blur, r);
    spot.material.blending = three.AdditiveBlending;
    return spot;
  };

  // the tray
  const wide = Math.max(flags.length, 1) * PITCH + 0.5;
  const rings = [
    [0, 0.14, 0.42],
    [0.05, 0.02, 0.47],
    [0.14, 0, 0.48],
    [0.17, 0.05, 0.46],
    [0.175, 0.13, 0.42],
    [0.2, 0.13, 0.42],
    [0.22, 0.06, 0.45],
    [TOP - 0.08, 0.08, 0.44],
    [TOP - 0.02, 0.14, 0.41],
    [TOP, 0.26, 0.36],
  ].map(([y, less, r]) => ({ y, w: wide - less, d: DEEP - less, r }));
  solid(loft(three, rings, { steps: 16, world: true }), black);
  const ground = softSpot(three, "rgba(0,0,0,.85)", wide - 0.3, DEEP - 0.3, 0.6, 0.5);
  ground.position.y = 0.006;
  box.add(
    ground,
    studio.cable([
      [wide / 2 - 1.2, 0.25, -DEEP / 2 + 0.1],
      [wide / 2 - 0.9, 0.3, -DEEP / 2 - 0.8],
      [wide / 2 + 0.8, 0.22, -4.4],
      [9, 0.12, -4.9],
      [17, 0.11, -4],
    ]),
  );

  // the breakers
  const [BW, BD] = [0.88, 3.7];
  const block = (low: Ring, high: Ring, edge: number, steps: number) =>
    loft(three, softBlock(low, high, edge), { steps });
  const foot = block(
    { y: 0, w: BW, d: BD, r: 0.09 },
    { y: 0.42, w: BW - 0.03, d: BD - 0.05, r: 0.09 },
    0.04,
    6,
  );
  const nose = block(
    { y: 0.36, w: BW - 0.02, d: 1.32, r: 0.09 },
    { y: 0.8, w: BW - 0.05, d: 1.16, r: 0.09 },
    0.05,
    6,
  );
  const stick = block(
    { y: -0.1, w: 0.4, d: 0.3, r: 0.07 },
    { y: 0.6, w: 0.44, d: 0.24, r: 0.08 },
    0.05,
    8,
  );
  const pit = new three.MeshBasicMaterial({ color: "#070605" });
  const hole = (w: number, d: number, into: THREE.Object3D, look: THREE.Material = pit) => {
    const edge = roundRect(w, d, Math.min(w, d) * 0.28, 8);
    const shape = new three.Shape(edge.map(([x, y]) => new three.Vector2(x, y)));
    const mesh = new three.Mesh(new three.ShapeGeometry(shape).rotateX(-Math.PI / 2), look);
    into.add(mesh);
    return mesh;
  };
  // one size for all names: the longest one has to fit
  const ruler = document.createElement("canvas").getContext("2d")!;
  let px = 120;
  do ruler.font = `800 ${(px -= 2)}px ${face}`;
  while (px > 40 && flags.some((flag) => ruler.measureText(flag.name).width > 456));
  const { font } = ruler;
  const breakers = flags.map((flag, i) => {
    const group = new three.Group();
    group.position.set((i - (flags.length - 1) / 2) * PITCH, TOP - 0.01, 0);
    box.add(group);
    const spill = glow(BW, BD, 0.2, 0.09);
    spill.position.y = 0.016;
    const body = new three.Group();
    group.add(spill, body);
    const white = studio.plastic("#fffdfa");
    solid(foot, white, body);
    solid(nose, white, body).position.z = NZ;
    hole(0.54, 0.74, body).position.set(0, 0.803, NZ - 0.12);
    // the little window: lit when it is on
    const pane = new three.MeshBasicMaterial({ color: ORANGE, toneMapped: false });
    hole(0.5, 0.12, body, pane).position.set(0, 0.804, NZ + 0.41);
    const lever = new three.Group();
    lever.position.set(0, 0.74, NZ - 0.12);
    body.add(lever);
    solid(stick, studio.plastic("#ff7326"), lever);
    const map = drawn(three, 470, 190, (pen) => {
      pen.fillStyle = "#141210";
      pen.textBaseline = "middle";
      pen.font = font;
      pen.fillText(flag.name, 6, 98, 458);
    });
    const ink = { map, transparent: true, roughness: 0.6 };
    const over = { polygonOffset: true, polygonOffsetFactor: -2 };
    const name = new three.Mesh(
      new three.PlaneGeometry(1.46, 1.46 * (190 / 470)).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2),
      new three.MeshStandardMaterial({ ...ink, ...over }),
    );
    name.position.set(0, 0.422, 1.05);
    name.receiveShadow = true;
    body.add(name);
    const state = world.states()[i];
    return {
      group,
      body,
      lever,
      spill: spill.material,
      pane,
      state,
      lean: new Spring(LEAN[state], 760, 24),
      y: new Spring(0, 560, 19),
      power: new Spring(+(state === "on"), 160, 22),
      blink: 9,
      warn: new Spring(0, 200, 24),
    };
  });

  // the cables: light runs in them while the flag they come from is on
  const shine = (halo: boolean) =>
    new three.ShaderMaterial({
      transparent: true,
      depthWrite: !halo,
      blending: halo ? three.AdditiveBlending : three.NormalBlending,
      uniforms: {
        from: { value: 0 },
        upto: { value: 1 },
        flow: { value: 0 },
        move: { value: 1 },
        size: { value: 1 },
        warn: { value: 0 },
      },
      vertexShader: `
        varying vec3 n, e;
        varying float u;
        void main() {
          vec4 m = modelViewMatrix * vec4(position, 1.);
          n = normalMatrix * normal;
          e = -m.xyz;
          u = uv.x;
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: `
        varying vec3 n, e;
        varying float u;
        uniform float from, upto, flow, move, size, warn;
        float tipAt(float x) { return x > 0. && x < 1. ? exp(-abs(u - x) * 16.) : 0.; }
        void main() {
          float near = max(0., dot(normalize(n), normalize(e)));
          float lit = smoothstep(from - .004, from + .02, u) * (1. - smoothstep(upto - .02, upto + .004, u));
          float tip = tipAt(from) + tipAt(upto);
          float d = fract(u * size / 1.15 - flow);
          float bead = smoothstep(.62, .97, d) * (1. - smoothstep(.985, 1., d)) * move;
          float beat = 1. - warn * .55;
          ${
            halo
              ? "gl_FragColor = vec4(vec3(1., .2, .02), pow(near, 2.2) * lit * beat * (.2 + bead * .22 + tip * .6));"
              : `vec3 c = mix(vec3(.85, .1, .004), vec3(1., .3, .035), near);
          c = mix(c, vec3(1., .74, .36), clamp(bead * near + tip * .8, 0., 1.));
          gl_FragColor = vec4(c * beat, lit);`
          }
          #include <colorspace_fragment>
        }`,
    });
  const rubber = new three.MeshStandardMaterial({ color: "#1d1b19", roughness: 0.5 });
  const cuffShape = new three.CylinderGeometry(0.1, 0.12, 0.17, 24);
  const cables = flags.flatMap((_, to) =>
    needsOf(flags, to).map((from) => {
      const side = Math.sign(to - from);
      const [a, b] = [
        breakers[from].group.position.x + side * 0.2,
        breakers[to].group.position.x - side * 0.2,
      ];
      const far = Math.abs(to - from);
      const points = Array.from({ length: 25 }, (_, k) => {
        const t = (k / 24) * Math.PI;
        const rise = Math.sin(t) ** 0.72;
        return new three.Vector3(
          mix(a, b, (1 - Math.cos(t)) / 2),
          TOP + 0.36 + rise * (0.62 + far * 0.4),
          TZ - rise * (0.12 + far * 0.13),
        );
      });
      const curve = new three.CatmullRomCurve3(points);
      const tube = (r: number) => new three.TubeGeometry(curve, 90, r, 14);
      solid(tube(0.062), rubber);
      const [core, halo] = [shine(false), shine(true)];
      const air = new three.Mesh(tube(0.2), halo);
      air.renderOrder = 4;
      box.add(new three.Mesh(tube(0.066), core), air);
      for (const x of [a, b]) solid(cuffShape, black).position.set(x, TOP + 0.47, TZ);
      const cut = breakers[from].state === "on" ? 0 : 1;
      return { from, to, long: curve.getLength(), core, halo, cut, fill: 1, runs: false };
    }),
  );
  breakers.forEach((b, i) => {
    if (!cables.some((c) => c.from === i || c.to === i))
      hole(0.24, 0.24, b.body).position.set(0, 0.424, TZ);
  });

  // sparks
  const heat = new three.InstancedMesh(
    new three.BoxGeometry(0.026, 0.026, 1),
    new three.MeshBasicMaterial({ toneMapped: false }),
    SPARKS,
  );
  heat.frustumCulled = false;
  const lamp = new three.PointLight("#ff8a3a", 0, 5, 1.6);
  const flash = glow(0.5, 0.5, 0.9, 0.25, "#ffd9a8");
  flash.renderOrder = 5;
  box.add(heat, lamp, flash);
  const bits = Array.from({ length: SPARKS }, () => ({
    p: new three.Vector3(),
    v: new three.Vector3(),
    life: 0,
    full: 1,
  }));
  let burst = 0;
  let nextBit = 0;
  const spark = (i: number, big = 1) => {
    knock(2600, 0.16 * big, 0.03);
    knock(3700, 0.1 * big, 0.05);
    if (world.calm()) return;
    const { x } = breakers[i].group.position;
    lamp.position.set(x, TOP + 1.5, NZ);
    flash.position.set(x, TOP + 0.95, NZ - 0.1);
    burst = big;
    for (let k = 0; k < 30 * big; k++) {
      const bit = bits[nextBit++ % SPARKS];
      const a = Math.random() * Math.PI * 2;
      const out = 0.5 + Math.random() * 2.9;
      const near = () => (Math.random() - 0.5) * 0.3;
      bit.p.set(x + near(), TOP + 0.9, NZ - 0.1 + near());
      bit.v.set(Math.cos(a) * out, 2.2 + Math.random() * 4.6, Math.sin(a) * out + 0.7);
      bit.life = bit.full = 0.35 + Math.random() * 0.6;
    }
  };

  /* what it does */

  const plans = createPlans(wake);
  const change = (i: number, to: State) => {
    const b = breakers[i];
    if (b.state === to) return;
    b.state = to;
    b.lean.to = LEAN[to];
    b.power.to = +(to === "on");
    b.y.v -= 2.1;
    knock(to === "on" ? 260 : 170, 0.55, 0.05);
    knock(1700, 0.1, 0.015);
    if (to === "tripped") spark(i);
    for (const c of cables) {
      if (c.from !== i) continue;
      [c.cut, c.fill] = to === "on" ? [0, 0] : [0.001, 1];
      c.runs = true;
    }
  };
  const run = (steps: Step[]) => {
    // a newer switch takes over: what an older one had not reached yet goes at once
    plans.clear();
    for (const b of breakers) {
      b.warn.to = 0;
      b.lean.to = LEAN[b.state];
    }
    const coming = new Set(steps.map((step) => step.i));
    world.states().forEach((state, i) => coming.has(i) || change(i, state));
    for (const { i, to, wave } of steps)
      if (wave) plans.later(wave * WAVE, () => change(i, to));
      else change(i, to);
    wake();
  };
  /** It won't go on, because of these. */
  const refuse = (i: number, missing: number[]) => {
    const b = breakers[i];
    b.lean.to = LEAN.on * 0.8;
    plans.later(0.13, () => {
      b.lean.to = LEAN[b.state];
      b.y.v -= 1.4;
      knock(140, 0.5, 0.06);
      spark(i, 0.4);
    });
    for (const k of missing) breakers[k].blink = 0;
    wake();
  };

  /* hands */

  let over: number | null = null;
  let focus: number | null = null;
  /** The ones that would trip start to shiver. */
  const warn = () => {
    const at = over ?? focus;
    world.aim(at);
    const states = world.states();
    const steps = at !== null && states[at] === "on" ? plan(flags, states, at).slice(1) : [];
    breakers.forEach((b, k) => (b.warn.to = +steps.some((step) => step.i === k)));
    wake();
  };
  const ray = new three.Raycaster();
  const hit = (e: MouseEvent): number | null => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 2 - 1;
    ray.setFromCamera(new three.Vector2(x, 1 - ((e.clientY - top) / height) * 2), camera);
    const parts = breakers.map((b) => b.body);
    let part: THREE.Object3D | null = ray.intersectObjects(parts, true)[0]?.object ?? null;
    while (part && !parts.includes(part as THREE.Group)) part = part.parent;
    return part && parts.indexOf(part as THREE.Group);
  };
  const point = (i: number | null) => {
    if (i === over) return;
    over = i;
    canvas.style.cursor = i === null ? "" : "pointer";
    warn();
  };

  /* the motion */

  const v = new three.Vector3();
  const dummy = new three.Object3D();
  const tint = new three.Color();
  const [hot, cold] = [new three.Color("#fff0cf"), new three.Color("#ff5a10")];
  let flow = 0;
  let size = 60;
  /** Moves the sparks. Says if one still glows. */
  const fly = (dt: number) => {
    let glowing = false;
    bits.forEach((bit, k) => {
      if (bit.life > 0) {
        glowing = true;
        bit.life -= dt;
        bit.v.y -= 13 * dt;
        bit.p.addScaledVector(bit.v, dt);
        const inside = Math.abs(bit.p.x) < wide / 2 && Math.abs(bit.p.z) < DEEP / 2;
        const floor = inside ? TOP + 0.46 : 0.03;
        if (bit.p.y < floor && bit.v.y < 0) {
          bit.p.y = floor;
          bit.v.set(bit.v.x * 0.6, -bit.v.y * 0.42, bit.v.z * 0.6);
        }
      }
      const left = clamp(bit.life / bit.full);
      const fat = left && 0.35 + left * 0.8;
      dummy.position.copy(bit.p);
      dummy.lookAt(v.copy(bit.p).add(bit.v).applyMatrix4(box.matrixWorld));
      dummy.scale.set(fat, fat, left && 0.03 + bit.v.length() * 0.042);
      dummy.updateMatrix();
      heat.setMatrixAt(k, dummy.matrix);
      heat.setColorAt(k, tint.copy(cold).lerp(hot, left * left));
    });
    heat.visible = glowing;
    heat.instanceMatrix.needsUpdate = true;
    if (heat.instanceColor) heat.instanceColor.needsUpdate = true;
    return glowing;
  };
  const tick = (dt: number) => {
    const held = world.held();
    const calm = held || world.calm();
    let busy = !held && plans.pass(dt);
    const now = plans.now();
    if (!held) flow = (flow + dt * 0.85) % 1000;
    breakers.forEach((b, i) => {
      for (const spring of [b.lean, b.y, b.power, b.warn])
        if (calm) spring.rest();
        else if (spring.step(dt)) busy = true;
      if (b.blink < 0.9) {
        b.blink += held ? 0 : dt;
        busy = true;
      }
      // about to go: it shivers
      const w = clamp(b.warn.x);
      if (w > 0.01 && !calm) busy = true;
      b.lever.rotation.x = b.lean.x + (calm ? 0 : w * Math.sin(now * 46 + i * 2) * 0.045);
      const up = over === i || focus === i ? 0.035 : 0;
      b.body.position.y = clamp(b.y.x, -0.05, 0.08) + up;
      const call = b.blink < 0.9 && Math.sin(b.blink * 21) > 0 ? 1 : 0;
      const dim = calm ? 0.6 : 0.45 + 0.3 * Math.sin(now * 17 + i);
      const power = clamp(b.power.x * (1 - w * dim) + call);
      b.pane.color.set(ORANGE).multiplyScalar(0.05 + power * 0.95);
      b.spill.opacity = power * 0.95;
    });
    for (const c of cables) {
      if (c.runs) {
        const go = calm ? 1 : dt / (WAVE * 0.92);
        if (c.fill < 1) c.fill = Math.min(1, c.fill + go);
        else if (c.cut > 0) c.cut = Math.min(1, c.cut + go);
        c.runs = c.fill < 1 || (c.cut > 0 && c.cut < 1);
        busy = true;
      }
      const flows = !calm && breakers[c.to].state === "on" && c.cut < 1;
      if (flows) busy = true;
      const shiver = calm ? 1 : 0.5 + 0.5 * Math.sin(now * 17);
      for (const { uniforms } of [c.core, c.halo]) {
        uniforms.from.value = c.cut * 1.03 - (c.cut ? 0 : 0.1);
        uniforms.upto.value = c.fill * 1.1;
        uniforms.flow.value = flow;
        uniforms.size.value = c.long;
        uniforms.move.value = +flows;
        uniforms.warn.value = clamp(breakers[c.to].warn.x) * shiver;
      }
    }
    if (fly(held ? 0 : dt)) busy = true;
    burst *= Math.exp(-dt * 11);
    if (burst < 0.01) burst = 0;
    else busy = true;
    lamp.intensity = burst * 26;
    flash.visible = burst > 0;
    flash.material.opacity = clamp(burst);
    flash.scale.setScalar(0.7 + (1 - burst) * 0.9);
    studio.render();
    // the buttons for the keyboard and for screen readers lie on their breakers
    breakers.forEach((b, i) => {
      b.group.localToWorld(v.set(0, 0.6, 0.1)).project(camera);
      world.spot(i, v.x * 0.5 + 0.5, 0.5 - v.y * 0.5, size * 0.9, size * 2.9);
    });
    return busy && !held;
  };
  return {
    studio,
    tick,
    resize() {
      const tall = canvas.clientWidth < canvas.clientHeight * 1.05;
      box.rotation.y = tall ? -0.08 : 0.08;
      // the words at the bottom stay free
      // a cable to a flag far away goes up high
      const far = Math.max(3, ...cables.map((c) => Math.abs(c.to - c.from)));
      size = studio.resize(wide + (tall ? 0.9 : 2.2), 5.2 + far * 0.5, 64);
    },
    run,
    refuse,
    move: (e: PointerEvent) => point(e.pointerType === "touch" ? null : hit(e)),
    out: () => point(null),
    tap(e: MouseEvent) {
      const i = hit(e);
      if (i !== null) world.flip(i);
    },
    look(i: number | null) {
      focus = i;
      warn();
    },
  };
}

// ---------------------------------------------------------------- the component

const STYLE = `
[data-fuses] { display: flex; flex-wrap: wrap; align-items: center; align-content: end; justify-content: space-between; gap: 10px 14px; padding: clamp(16px, 4%, 32px) clamp(18px, 4%, 40px); text-align: start; letter-spacing: normal }
[data-fuses] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-fuses] > [data-spots] { position: absolute; inset: 0; pointer-events: none }
[data-fuses] > [data-spots] > * { position: absolute; box-sizing: border-box; margin: 0; padding: 0; border: 0; border-radius: 12px; background: none; transform: translate(-50%, -50%); font-size: 0; outline: 0 solid #141210 }
[data-fuses] > [data-spots] > :focus-visible { outline-width: 3px }
[data-fuses] > [role=status] { position: relative; flex: 1 1 7em; min-width: 0; margin: 0; font-size: clamp(16px, 11px + 1.3vw, 24px); font-weight: 600; line-height: 1.3; letter-spacing: -0.015em; overflow-wrap: anywhere; pointer-events: none }
[data-fuses] > [data-more] { position: relative; display: flex; gap: 8px }
[data-fuses] > [data-more]:empty { display: none }
[data-fuses][data-plain] > canvas { display: none }
[data-fuses][data-plain] > [data-spots] { display: flex; flex-wrap: wrap; align-content: start; gap: 8px; padding: 24px; pointer-events: auto }
[data-fuses][data-plain] > [data-spots] > * { position: static; min-height: 44px; padding: 0 16px; background: #FFFFFF; color: inherit; transform: none; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer }
[data-fuses][data-plain] > [data-spots] > [aria-checked=true] { background: #FF6A1F }`;

/**
 * Feature flags as breakers. A cable runs from each flag to the flags that need it. Switch one off and the power
 * leaves its cables: everything that needs it trips, with a spark. Switch it on, and they come back.
 *
 * `root` can hold an element marked `data-more`, with a button in it for example. It stays at the bottom. After you
 * change the options, send `root` a "refresh" event. Returns a function that takes everything away again.
 */
export function mountFlagFuseBox(root: HTMLElement, options: FlagFuseBoxOptions): () => void {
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
  root.dataset.fuses = "";
  root.setAttribute("role", "group");
  root.ariaLabel = "Feature flags";
  root.prepend(style, spots, status);

  let flags: Flag[] = [];
  let given = "";
  let states: State[] = [];
  let switches: HTMLButtonElement[] = [];
  let told = "";
  let aim: number | null = null;
  let alive = true;
  const allow = () => {
    if (options.sound ?? true) sounds.allow();
  };
  const tell = () => {
    let text = told;
    if (!text && aim !== null && states[aim] === "on") {
      const more = plan(flags, states, aim).length - 1;
      const { name } = flags[aim];
      text = more
        ? `Without ${name}, ${more} more ${more > 1 ? "go" : "goes"} off.`
        : `Only ${name} goes off.`;
    }
    const lit = states.filter((state) => state === "on").length;
    text ||= flags.length ? `${lit} of ${flags.length} flags are on.` : "No flags yet.";
    if (status.textContent !== text) status.textContent = text;
    switches.forEach((el, i) => {
      const { name } = flags[i];
      const needs = needsOf(flags, i).map((k) => flags[k].name);
      el.ariaChecked = String(states[i] === "on");
      el.textContent = name;
      el.ariaLabel =
        name +
        (states[i] === "tripped" ? ", tripped" : "") +
        (needs.length ? `. Needs ${list(needs)}` : "");
    });
  };
  const flip = (i: number) => {
    const { name, id } = flags[i];
    const missing = needsOf(flags, i).filter((k) => states[k] !== "on");
    if (states[i] !== "on" && missing.length) {
      told = `${name} needs ${list(missing.map((k) => flags[k].name))} first.`;
      stage.scene?.refuse(i, missing);
      return tell();
    }
    const steps = plan(flags, states, i);
    states = [...states];
    for (const step of steps) states[step.i] = step.to;
    const on = states[i] === "on";
    const also = steps.slice(1).map((step) => flags[step.i].id);
    told = `${name} is ${on ? "on" : "off"}.`;
    if (also.length) told += on ? ` ${also.length} came back.` : ` ${also.length} tripped with it.`;
    tell();
    stage.scene?.run(steps);
    const lit = flags.filter((_, k) => states[k] === "on").map((flag) => flag.id);
    queueMicrotask(() => alive && options.onChange?.(lit, { flag: id, on, also }));
  };

  const stage = createStage(
    root,
    (three, canvas, face) =>
      buildBox(three, canvas, {
        face,
        flags,
        states: () => states,
        calm: () => reduced.matches,
        held: () => !!options.paused,
        wake: () => stage.wake(),
        knock: (...how) => {
          if (alive && (options.sound ?? true)) sounds.knock(...how);
        },
        flip,
        aim: (i) => {
          if (i === aim) return;
          aim = i;
          if (i !== null) told = "";
          tell();
        },
        spot: (i, x, y, w, h) => {
          switches[i].style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w}px;height:${h}px`;
        },
      }),
    (error) => {
      console.warn("Flag fuse box is plain buttons, because 3D isn’t available.", error);
      for (const el of switches) el.style.cssText = "";
    },
  );
  followHands(root, stage, () => options.paused, allow, signal.signal);
  reduced.addEventListener("change", () => stage.wake(), listen);

  const read = () => {
    const now = JSON.stringify(options.flags.map(({ id, name, needs }) => [id, name, needs]));
    if (now !== given) {
      // other flags, another box. The ones that were switched off stay off
      const off = given
        ? flags.filter((_, i) => states[i] === "off").map((flag) => flag.id)
        : (options.defaultOff ?? []);
      given = now;
      flags = options.flags.map((flag) => ({ ...flag }));
      states = settle(flags, off);
      told = "";
      aim = null;
      switches = flags.map((_, i) => {
        const el = document.createElement("button");
        el.type = "button";
        el.setAttribute("role", "switch");
        el.addEventListener("click", () => {
          if (options.paused) return;
          allow();
          flip(i);
        });
        el.addEventListener("focus", () => {
          if (el.matches(":focus-visible")) stage.scene?.look(i);
        });
        el.addEventListener("blur", () => stage.scene?.look(null));
        return el;
      });
      spots.replaceChildren(...switches);
      stage.rebuild();
    }
    tell();
    stage.wake();
  };
  root.addEventListener("refresh", read, listen);
  read();

  return () => {
    alive = false;
    signal.abort();
    stage.close();
    sounds.close();
    for (const node of [style, spots, status]) node.remove();
    delete root.dataset.fuses;
    for (const name of ["role", "aria-label"]) root.removeAttribute(name);
  };
}

/* React */

export interface FlagFuseBoxProps extends FlagFuseBoxOptions {
  /** Stays at the bottom, such as a button to save. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function FlagFuseBox({ children, className, style, ...options }: FlagFuseBoxProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<FlagFuseBoxOptions>(options);
  const { flags, defaultOff, onChange, sound, paused } = options;

  useEffect(() => mountFlagFuseBox(root.current!, live.current), []);
  useEffect(() => {
    Object.assign(live.current, { flags, defaultOff, onChange, sound, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  }, [flags, defaultOff, onChange, sound, paused]);

  return (
    <div
      ref={root}
      data-slot="flag-fuse-box"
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
