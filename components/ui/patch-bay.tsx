"use client";

// Patch bay from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type * as THREE from "three";

export interface PatchApp {
  id: string;
  name: string;
  /** Its login has run out, so its plugs hang half out. */
  expired?: boolean;
}
/** The ids of two apps. */
export type PatchLink = [string, string];
export interface PatchBayOptions {
  /** Up to eight apps fit well. Each one has two sockets. */
  apps: PatchApp[];
  /** Which apps are connected. */
  links: PatchLink[];
  /** Gets the new list when somebody plugs or unplugs a cable. Pass it back as `links`. */
  onLinks?: (links: PatchLink[]) => void;
  /** Somebody pushed on a plug that hangs out. Set `expired` to false when the login works again. */
  onSignIn?: (app: string) => void;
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

const FOV = 24;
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

  const target = new three.Vector3();
  let sharp = Math.min(devicePixelRatio || 1, 2);
  /**
   * Fits a field this wide and this high into the canvas, above the lowest `below` pixels, seen from `eye` with
   * `look` in the middle. Returns how many pixels there are to one step.
   */
  const resize = (wide: number, high: number, below: number, eye: V3, look: V3) => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return 0;
    const free = Math.max(h - below, h * 0.3);
    renderer.setPixelRatio(sharp);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = Math.tan((FOV * Math.PI) / 360);
    const far = Math.max((high * h) / (2 * half * free), wide / (2 * half * camera.aspect));
    target.set(...look);
    camera.position
      .set(...eye)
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

// ---------------------------------------------------------------- the wall and its cables

/** What the wall wants to know and to tell. */
interface World {
  face: string;
  apps: () => PatchApp[];
  links: () => PatchLink[];
  calm: () => boolean;
  held: () => boolean;
  wake: () => void;
  /** It needs another shape. */
  rebuild: () => void;
  knock: (tone: number, loud: number, long: number) => void;
  /** Somebody holds the other end of a cable from this app, or nothing. */
  carry: (app: string | null) => void;
  say: (text: string) => void;
  change: (links: PatchLink[]) => void;
  signIn: (app: string) => void;
  /** Where a tile is on the canvas, and its size in pixels. */
  spot: (i: number, x: number, y: number, w: number, h: number) => void;
}

const SOCKETS = 2;
const COLORS = ["#ff7326", "#2b2825", "#8f8a83", "#ffb457"];
const pair = (a: string, b: string) => JSON.stringify([a, b].sort());
/** One tile with the gap around it, how thick it is, and how far down its sockets are. */
const [PX, PY, TOP, JY] = [2.06, 1.76, 0.24, -0.24];
const LEAN = 0.19;
/** A cable: its points, the rings of its skin, the corners of a ring, and how thick it is. */
const [N, M, SIDES, THICK] = [24, 76, 10, 0.07];
/** How far the cable starts behind the tip of a plug, and how far out a loose one hangs. */
const [TAIL, HALF] = [0.62, 0.27];
const STEP = 1 / 120;

function buildWall(three: Three, canvas: HTMLCanvasElement, world: World) {
  const { knock, wake, face } = world;
  const list = world.apps().map(({ id, name }) => ({ id, name }));
  const isTall = () => canvas.clientWidth < canvas.clientHeight * 0.95;
  const tall = isTall();
  const columns = Math.max(
    1,
    Math.min(list.length, tall ? 2 : Math.ceil(list.length / (list.length > 4 ? 2 : 1))),
  );
  const rows = Math.max(1, Math.ceil(list.length / columns));
  const [W, H] = [columns * PX + 0.36, rows * PY + 0.36];
  const studio = createStudio(three, canvas);
  const { scene, camera, black } = studio;
  const nameOf = (id: string) => list.find((app) => app.id === id)?.name ?? id;
  const expired = (id: string | null) => !!world.apps().find((app) => app.id === id)?.expired;
  const solid = (shape: THREE.BufferGeometry, look: THREE.Material, into: THREE.Object3D) => {
    const mesh = new three.Mesh(shape, look);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
    return mesh;
  };
  /** Light that lies on something. */
  const glow = (w: number, d: number, blur: number, r: number) => {
    const spot = softSpot(three, ORANGE, w, d, blur, r);
    spot.material.blending = three.AdditiveBlending;
    return spot;
  };

  // a foot on the desk, and a wall in it that leans back
  const all = new three.Group();
  all.rotation.y = tall ? 0.03 : 0.1;
  scene.add(all);
  const FW = W * 0.82;
  const footRings = [
    [0, 0.1, 2.3, 0.4],
    [0.05, 0, 2.4, 0.45],
    [0.2, 0, 2.4, 0.45],
    [0.27, 0.05, 2.35, 0.43],
    [0.3, 0.18, 2.22, 0.37],
  ].map(([y, less, d, r]) => ({ y, w: FW - less, d, r }));
  solid(loft(three, footRings, { steps: 14, world: true }), black, all);
  const ground = softSpot(three, "rgba(0,0,0,.85)", FW - 0.2, 2.2, 0.6, 0.4);
  ground.position.y = 0.006;
  all.add(
    ground,
    studio.cable([
      [W * 0.3, 0.2, -0.9],
      [W * 0.34, 0.24, -1.9],
      [W * 0.6, 0.18, -3.4],
      [9, 0.12, -4],
      [18, 0.11, -3],
    ]),
  );
  /** x to the right, y up, z towards you. */
  const wall = new three.Group();
  wall.position.set(0, 0.26 + H / 2, 0.1);
  wall.rotation.x = -LEAN;
  all.add(wall);
  /** The same, but y towards you. */
  const lay = new three.Group();
  lay.rotation.x = Math.PI / 2;
  wall.add(lay);
  const wallRings = [
    [-0.62, 0.16, 0.38],
    [-0.56, 0.03, 0.44],
    [-0.4, 0, 0.45],
    [-0.36, 0.05, 0.43],
    [-0.355, 0.13, 0.39],
    [-0.33, 0.13, 0.39],
    [-0.31, 0.05, 0.43],
    [-0.08, 0.06, 0.42],
    [-0.02, 0.12, 0.39],
    [0, 0.24, 0.33],
  ].map(([y, less, r]) => ({ y, w: W - less, d: H - less, r }));
  solid(loft(three, wallRings, { steps: 16, world: true, bottom: true }), black, lay);

  // the tiles
  const [TW, TH] = [PX - 0.12, PY - 0.12];
  const block = loft(
    three,
    softBlock(
      { y: -0.02, w: TW, d: TH, r: 0.17 },
      { y: TOP, w: TW - 0.07, d: TH - 0.07, r: 0.17 },
      0.06,
    ),
    { steps: 8 },
  );
  /** Turned on a lathe. */
  const lathe = (points: Pair[], turns: number) =>
    new three.LatheGeometry(
      points.map(([x, y]) => new three.Vector2(x, y)),
      turns,
    );
  const nut = lathe(
    [
      [0.28, 0],
      [0.275, 0.045],
      [0.25, 0.07],
      [0.19, 0.07],
      [0.165, 0.05],
      [0.165, -0.05],
    ],
    40,
  );
  const steel = studio.metal("#c9c4bc", 0.32);
  const dark = new three.MeshBasicMaterial({ color: "#060505" });
  const disc = new three.CircleGeometry(0.2, 32).rotateX(-Math.PI / 2);
  const paper = new three.PlaneGeometry(1.76, 0.48).rotateX(-Math.PI / 2);
  // one size for all names: the longest one has to fit
  const ruler = document.createElement("canvas").getContext("2d")!;
  let px = 88;
  do ruler.font = `800 ${(px -= 2)}px ${face}`;
  while (px > 36 && list.some((app) => ruler.measureText(app.name).width > 400));
  const { font } = ruler;
  const tiles = list.map((app, i) => {
    const row = Math.floor(i / columns);
    const inRow = row === rows - 1 ? list.length - row * columns : columns;
    const x = ((i % columns) - (inRow - 1) / 2) * PX;
    const y = ((rows - 1) / 2 - row) * PY;
    const group = new three.Group();
    group.position.set(x, 0, -y);
    lay.add(group);
    const spill = glow(TW, TH, 0.2, 0.17);
    spill.position.y = 0.012;
    const body = new three.Group();
    group.add(spill, body);
    solid(block, studio.plastic("#fffdfa"), body);
    const map = drawn(three, 440, 120, (pen) => {
      pen.font = font;
      pen.fillStyle = "#141210";
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillText(app.name, 220, 62, 424);
    });
    const ink = { map, transparent: true, roughness: 0.6 };
    const over = { polygonOffset: true, polygonOffsetFactor: -2 };
    const print = new three.Mesh(paper, new three.MeshStandardMaterial({ ...ink, ...over }));
    print.position.set(0, TOP + 0.002, -0.42);
    print.receiveShadow = true;
    body.add(print);
    const rings = Array.from({ length: SOCKETS }, (_, k) => {
      const jack = (k - (SOCKETS - 1) / 2) * 0.86;
      const hole = new three.Mesh(disc, dark);
      hole.position.set(jack, TOP + 0.004, -JY);
      solid(nut, steel, body).position.set(jack, TOP, -JY);
      const halo = glow(0.42, 0.42, 0.2, 0.21);
      halo.position.set(jack, TOP + 0.006, -JY);
      body.add(hole, halo);
      return { halo: halo.material, at: new three.Vector3(x + jack, y + JY, TOP) };
    });
    return {
      id: app.id,
      x,
      y,
      body,
      spill: spill.material,
      rings,
      lit: new Spring(0, 160, 22),
      bump: new Spring(0, 520, 19),
      shake: 0,
    };
  });
  const tileOf = (id: string) => tiles.find((tile) => tile.id === id)!;

  // the plugs and the cables
  const tip = lathe(
    [
      [0, -0.46],
      [0.05, -0.44],
      [0.085, -0.37],
      [0.06, -0.31],
      [0.1, -0.27],
      [0.1, 0.02],
      [0, 0.02],
    ],
    28,
  ).rotateX(Math.PI / 2);
  const barrel = lathe(
    [
      [0, 0.08],
      [0.17, 0.08],
      [0.185, 0.1],
      [0.185, 0.15],
      [0.17, 0.165],
      [0.17, 0.42],
      [0.155, 0.46],
      [0.11, 0.47],
      [0.1, 0.52],
      [0.092, 0.6],
      [0.075, 0.66],
      [0, 0.66],
    ],
    36,
  ).rotateX(Math.PI / 2);
  const collar = new three.CylinderGeometry(0.178, 0.178, 0.06, 36)
    .rotateX(Math.PI / 2)
    .translate(0, 0, 0.05);
  interface End {
    app: string | null;
    jack: number;
    x: Spring;
    y: Spring;
    z: Spring;
    tilt: Spring;
    group: THREE.Group;
    light: THREE.MeshBasicMaterial;
  }
  interface Rope {
    key: string;
    ends: [End, End];
    /** Its points now, and one step ago. */
    now: THREE.Vector3[];
    then: THREE.Vector3[];
    long: number;
    mesh: THREE.Mesh;
    /** Seconds since it was pulled out, and the end that hangs. */
    dying: number;
    loose: number;
    /** Steps without a move. */
    still: number;
  }
  const ropes: Rope[] = [];
  let made = 0;
  const skinIndex: number[] = [];
  for (let i = 0; i < M; i++)
    for (let j = 0; j < SIDES; j++) {
      const [a, b] = [i * SIDES + j, i * SIDES + ((j + 1) % SIDES)];
      skinIndex.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
  const makeRope = (from: THREE.Vector3, to: THREE.Vector3) => {
    const skin = studio.plastic(COLORS[made++ % COLORS.length]);
    const shape = new three.BufferGeometry();
    shape.setIndex(skinIndex);
    for (const name of ["position", "normal"]) {
      const numbers = new three.BufferAttribute(new Float32Array((M + 1) * SIDES * 3), 3);
      shape.setAttribute(name, numbers.setUsage(three.DynamicDrawUsage));
    }
    const look = new three.MeshStandardMaterial({ color: skin.color, roughness: 0.55 });
    const mesh = solid(shape, look, wall);
    mesh.frustumCulled = false;
    const end = (at: THREE.Vector3): End => {
      const group = new three.Group();
      wall.add(group);
      solid(tip, steel, group);
      solid(barrel, skin, group);
      const light = new three.MeshBasicMaterial({ color: ORANGE, toneMapped: false });
      group.add(new three.Mesh(collar, light));
      return {
        app: null,
        jack: 0,
        x: new Spring(at.x, 320, 30),
        y: new Spring(at.y, 320, 30),
        z: new Spring(at.z, 420, 25),
        tilt: new Spring(0, 190, 13),
        group,
        light,
      };
    };
    const now = Array.from({ length: N }, (_, i) => {
      const point = from.clone().lerp(to, i / (N - 1));
      return point.setZ(from.z + TAIL + 0.1);
    });
    const rope: Rope = {
      key: "",
      ends: [end(from), end(to)],
      now,
      then: now.map((point) => point.clone()),
      long: from.distanceTo(to) + 0.5,
      mesh,
      dying: 0,
      loose: -1,
      still: 0,
    };
    rope.ends.forEach(({ group }, k) =>
      group.traverse((part) => void Object.assign(part.userData, { rope, end: k })),
    );
    ropes.push(rope);
    return rope;
  };
  const living = () => ropes.filter((rope) => !rope.dying);

  /** Where a plug in a socket has to be. */
  const seat = (e: End, hard = false) => {
    if (!e.app) return;
    const { at } = tileOf(e.app).rings[e.jack];
    const out = expired(e.app);
    e.x.to = at.x;
    e.y.to = at.y - (out ? 0.03 : 0);
    e.z.to = at.z + (out ? HALF : 0);
    e.tilt.to = out ? 0.5 : 0;
    if (hard) for (const spring of [e.x, e.y, e.z, e.tilt]) spring.rest();
  };
  /** The free socket of an app that is closest to x. */
  const free = (app: string, x: number, but?: Rope): number | undefined => {
    const used = living()
      .filter((rope) => rope !== but)
      .flatMap((rope) => rope.ends)
      .filter((e) => e.app === app)
      .map((e) => e.jack);
    const { rings } = tileOf(app);
    return rings
      .map((_, k) => k)
      .filter((k) => !used.includes(k))
      .sort((a, b) => Math.abs(rings[a].at.x - x) - Math.abs(rings[b].at.x - x))[0];
  };

  /* how a cable hangs */

  const gravity = new three.Vector3(0, -Math.cos(LEAN), -Math.sin(LEAN)).multiplyScalar(24);
  /** It lies down on the foot. */
  const floor = -H / 2 + 0.13;
  const [t1, t2, t3] = [new three.Vector3(), new three.Vector3(), new three.Vector3()];
  const behind = (e: End, far: number, out: THREE.Vector3) =>
    out.set(e.x.x, e.y.x - Math.sin(e.tilt.x) * far, e.z.x + Math.cos(e.tilt.x) * far);
  /** One step of a cable. Returns how far it moved. */
  const swing = (rope: Rope, calm: boolean) => {
    const { now, then } = rope;
    const gap = rope.long / (N - 3);
    const pin = () =>
      rope.ends.forEach((e, k) => {
        if (rope.loose === k) return;
        behind(e, TAIL, now[k ? N - 1 : 0]);
        behind(e, TAIL + 0.15, now[k ? N - 2 : 1]);
      });
    let far = 0;
    now.forEach((p, i) => {
      t1.copy(p)
        .sub(then[i])
        .multiplyScalar(calm ? 0.9 : 0.982);
      far = Math.max(far, t1.length());
      then[i].copy(p);
      p.add(t1).addScaledVector(gravity, STEP * STEP);
    });
    for (let k = 0; k < 16; k++) {
      pin();
      for (let i = 0; i < N - 1; i++) {
        const [a, b] = [now[i], now[i + 1]];
        t1.copy(b).sub(a);
        const long = t1.length() || 1e-5;
        const want = i === 0 || i === N - 2 ? 0.15 : gap;
        t1.multiplyScalar((0.5 * (long - want)) / long);
        a.add(t1);
        b.sub(t1);
      }
      for (const p of now) {
        const on = Math.abs(p.x) < W / 2 && p.y < H / 2;
        if (on && p.z < TOP + THICK) p.z = TOP + THICK;
        if (p.y < floor) p.y = floor;
      }
    }
    pin();
    return far;
  };
  const curve = new three.CatmullRomCurve3([], false, "catmullrom", 0.5);
  const line = Array.from({ length: M + 1 }, () => new three.Vector3());
  const side = new three.Vector3();
  /** Gives a cable its skin. */
  const wrap = ({ now, mesh }: Rope) => {
    curve.points = now;
    const { position, normal } = mesh.geometry.attributes;
    line.forEach((point, i) => curve.getPoint(i / M, point));
    side.set(1, 0.02, 0.01);
    line.forEach((point, i) => {
      t1.copy(line[Math.min(M, i + 1)])
        .sub(line[Math.max(0, i - 1)])
        .normalize();
      side.addScaledVector(t1, -side.dot(t1)).normalize();
      t2.crossVectors(t1, side);
      for (let j = 0; j < SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2;
        t3.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(t2, Math.sin(a));
        normal.setXYZ(i * SIDES + j, t3.x, t3.y, t3.z);
        t3.multiplyScalar(THICK).add(point);
        position.setXYZ(i * SIDES + j, t3.x, t3.y, t3.z);
      }
    });
    position.needsUpdate = normal.needsUpdate = true;
  };
  const slack = ({ ends: [a, b] }: Rope) =>
    Math.hypot(a.x.to - b.x.to, a.y.to - b.y.to, a.z.to - b.z.to) * 1.07 + 0.75;
  const drop = (rope: Rope, k = 1) => {
    if (rope.dying) return;
    rope.dying = 0.001;
    rope.loose = k;
    rope.still = 0;
    knock(170, 0.35, 0.07);
    wake();
  };
  const bury = (rope: Rope) => {
    ropes.splice(ropes.indexOf(rope), 1);
    for (const part of [rope.mesh, ...rope.ends.map((e) => e.group)]) part.removeFromParent();
    rope.mesh.geometry.dispose();
  };

  /* what people do with them */

  /** The cable in the hand. `sticky`: it was clicked, not dragged. `old`: what it connected before. */
  let carry: { rope: Rope; k: 0 | 1; sticky: boolean; old: string } | null = null;
  /** It was clicked, but both sockets are in use. A click on an app that it is connected to takes that cable away. */
  let asked: string | null = null;
  let over: string | null = null;
  const hold = (what: typeof carry) => {
    asked = null;
    carry = what;
    world.carry(what ? what.rope.ends[1 - what.k].app : null);
    wake();
  };
  const without = (key: string) => world.links().filter(([a, b]) => pair(a, b) !== key);
  const parted = (key: string) => {
    const [a, b] = JSON.parse(key);
    return `${nameOf(a)} and ${nameOf(b)} are disconnected.`;
  };
  /** Both sockets are taken. */
  const full = (app: string) => {
    tileOf(app).shake = 0.4;
    world.say(`Both sockets of ${nameOf(app)} are in use.`);
    knock(120, 0.4, 0.06);
    wake();
  };
  /** Takes a new cable out of an app. */
  const lift = (app: string, sticky: boolean) => {
    const jack = free(app, tileOf(over ?? app).x);
    if (jack === undefined) return full(app);
    const { at } = tileOf(app).rings[jack];
    const rope = makeRope(at, at);
    const [first, last] = rope.ends;
    first.app = app;
    first.jack = jack;
    seat(first, true);
    first.z.x = at.z + 0.35;
    last.z.x = at.z + 0.4;
    [last.x.to, last.y.to, last.z.to, last.tilt.to] = [at.x + 0.35, at.y - 0.25, TOP + 1.05, 0.35];
    rope.long = 0.7;
    knock(330, 0.4, 0.04);
    hold({ rope, k: 1, sticky, old: "" });
  };
  const cancel = () => {
    if (!carry) return;
    const { rope, k, old } = carry;
    hold(null);
    rope.ends[k].app = null;
    drop(rope, k);
    if (!old) return;
    world.say(parted(old));
    world.change(without(old));
  };
  const connect = (app: string) => {
    if (!carry) return;
    const { rope, k, sticky, old } = carry;
    const other = rope.ends[1 - k].app!;
    if (app === other) return cancel();
    const now = pair(app, other);
    const twin = living().find((one) => one !== rope && one.key === now);
    if (twin) {
      rope.ends[k].app = null;
      hold(null);
      drop(rope, k);
      if (sticky) {
        // clicked both again: that takes the cable away
        drop(twin);
        world.say(parted(now));
        world.change(without(now));
      } else {
        world.say(`${nameOf(app)} and ${nameOf(other)} are connected already.`);
        if (old) world.change(without(old));
      }
      return;
    }
    const e = rope.ends[k];
    const jack = free(app, e.x.x, rope);
    if (jack === undefined) {
      if (!sticky) cancel();
      return full(app);
    }
    e.app = app;
    e.jack = jack;
    seat(e);
    e.z.v = -4;
    rope.key = now;
    rope.still = 0;
    hold(null);
    tileOf(app).bump.v -= 1.6;
    knock(230, 0.7, 0.05);
    knock(1500, 0.16, 0.02);
    if (old === now) return;
    world.say(`${nameOf(other)} and ${nameOf(app)} are connected.`);
    world.change([...(old ? without(old) : world.links()), [other, app]]);
  };
  const click = (app: string) => {
    if (carry) return connect(app);
    const from = asked;
    asked = null;
    const twin = from && living().find((one) => one.key === pair(from, app));
    if (twin) {
      const { key } = twin;
      drop(twin);
      world.say(parted(key));
      world.change(without(key));
      return;
    }
    if (from === app) return world.say("");
    if (!expired(app) && free(app, 0) === undefined) {
      full(app);
      world.say(`Both sockets of ${nameOf(app)} are in use. Choose an app to disconnect.`);
      asked = app;
      return;
    }
    const mine = living().flatMap((rope) =>
      rope.ends.filter((e) => e.app === app).map((e) => ({ rope, e })),
    );
    if (!expired(app) || !mine.length) return lift(app, true);
    // push the plug: it needs a login to stay in
    for (const { rope, e } of mine) {
      e.z.v = -3.4;
      e.tilt.v = -5;
      rope.still = 0;
    }
    knock(200, 0.4, 0.05);
    world.signIn(app);
    wake();
  };

  /** Cables for all links, and no others. */
  const sync = () => {
    const want = new Map(
      world
        .links()
        .filter(([a, b]) => a !== b && tileOf(a) && tileOf(b))
        .map((link) => [pair(...link), link]),
    );
    for (const rope of living()) if (rope !== carry?.rope && !want.has(rope.key)) drop(rope);
    for (const [key, [a, b]] of want) {
      if (living().some((rope) => rope.key === key)) continue;
      const jacks = [free(a, tileOf(b).x), free(b, tileOf(a).x)];
      const [ja, jb] = jacks;
      if (ja === undefined || jb === undefined) continue;
      const rope = makeRope(tileOf(a).rings[ja].at, tileOf(b).rings[jb].at);
      rope.key = key;
      Object.assign(rope.ends[0], { app: a, jack: ja });
      Object.assign(rope.ends[1], { app: b, jack: jb });
      for (const e of rope.ends) seat(e, true);
      rope.long = slack(rope);
      for (let i = 0; i < 260; i++) swing(rope, false);
      rope.now.forEach((point, i) => rope.then[i].copy(point));
    }
    for (const rope of living())
      for (const e of rope.ends) {
        if (!e.app) continue;
        const z = e.z.to;
        seat(e);
        if (Math.abs(z - e.z.to) < 0.01) continue;
        // out it hangs, or in it goes again
        rope.still = 0;
        const out = e.z.to > z;
        if (out) [e.z.v, e.tilt.v] = [2.4, 3];
        else tileOf(e.app).bump.v -= 1.6;
        knock(out ? 150 : 230, 0.6, 0.06);
      }
    wake();
  };

  /* hands */

  const ray = new three.Raycaster();
  const flat = new three.Plane();
  const aim = (e: MouseEvent) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 2 - 1;
    ray.setFromCamera(new three.Vector2(x, 1 - ((e.clientY - top) / height) * 2), camera);
  };
  /** The place under the pointer, at some height over the wall. */
  const above = (e: MouseEvent, z: number) => {
    aim(e);
    wall.updateWorldMatrix(true, false);
    flat.setFromNormalAndCoplanarPoint(
      t1.set(0, 0, 1).transformDirection(wall.matrixWorld),
      t2.set(0, 0, z).applyMatrix4(wall.matrixWorld),
    );
    const point = ray.ray.intersectPlane(flat, new three.Vector3());
    return point && wall.worldToLocal(point);
  };
  const tileAt = (e: MouseEvent) => {
    const p = above(e, TOP);
    if (!p) return null;
    const near = tiles.find((t) => Math.abs(p.x - t.x) < PX / 2 && Math.abs(p.y - t.y) < PY / 2);
    return near?.id ?? null;
  };
  const plugAt = (e: MouseEvent) => {
    aim(e);
    const plugs = living()
      .filter((rope) => rope !== carry?.rope)
      .flatMap((rope) => rope.ends.map((one) => one.group));
    const [first] = ray.intersectObjects(plugs, true);
    if (!first) return null;
    const { rope, end } = first.object.userData;
    return { rope: rope as Rope, k: end as 0 | 1 };
  };
  /** Moves the plug in the hand to an app, or to a place in the air. */
  const point = (app: string | null, p: THREE.Vector3 | null) => {
    if (!carry) return;
    const { rope, k } = carry;
    const e = rope.ends[k];
    const jack = app && app !== rope.ends[1 - k].app ? free(app, p?.x ?? e.x.x, rope) : undefined;
    if (app && jack !== undefined) {
      const { at } = tileOf(app).rings[jack];
      [e.x.to, e.y.to, e.z.to, e.tilt.to] = [at.x, at.y, TOP + 0.66, 0.12];
    } else if (p) {
      [e.x.to, e.y.to] = [clamp(p.x, -W, W), Math.max(floor + 0.4, p.y)];
      [e.z.to, e.tilt.to] = [TOP + 1.05, 0.35];
    }
    rope.still = 0;
    wake();
  };
  const enter = (app: string | null) => {
    if (app === over) return;
    over = app;
    wake();
  };
  let press: {
    x: number;
    y: number;
    app: string | null;
    plug: ReturnType<typeof plugAt>;
    far: boolean;
  } | null = null;
  const down = (e: PointerEvent) => {
    const plug = carry ? null : plugAt(e);
    const app = plug ? plug.rope.ends[plug.k].app : tileAt(e);
    // a finger on a tile taps it or scrolls the page, only a plug can be dragged with it
    if (e.pointerType === "touch" ? !plug : !app && !carry) return false;
    press = { x: e.clientX, y: e.clientY, app, plug, far: false };
    return true;
  };
  const move = (e: PointerEvent) => {
    if (press && !press.far && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 7) {
      press.far = true;
      if (!carry && press.plug) {
        const { rope, k } = press.plug;
        rope.ends[k].app = null;
        knock(280, 0.5, 0.05);
        hold({ rope, k, sticky: false, old: rope.key });
      } else if (!carry && press.app) lift(press.app, false);
    }
    if (e.pointerType === "touch" && !press) return;
    const app = tileAt(e);
    if (carry) point(app, above(e, TOP + 1));
    canvas.style.cursor = carry ? "grabbing" : app || plugAt(e) ? "grab" : "";
    enter(app);
  };
  const up = (cancelled: boolean) => {
    const was = press;
    press = null;
    canvas.style.cursor = "";
    if (!was?.far) return false;
    if (carry && (cancelled || !over)) cancel();
    else if (carry && over) connect(over);
    return true;
  };
  const tap = (e: MouseEvent) => {
    const plug = carry ? null : plugAt(e);
    const app = plug ? plug.rope.ends[plug.k].app : tileAt(e);
    if (app) click(app);
    else cancel();
  };

  /* the motion */

  const lamp = new three.PointLight("#ff7a2a", 0, 3.4, 1.7);
  wall.add(lamp);
  const v = new three.Vector3();
  const forward = new three.Vector3(0, 0, 1);
  let clock = 0;
  let rest = 0;
  let size = 60;
  /** Moves a cable, and says if it still swings. */
  const hang = (rope: Rope, dt: number, steps: number, calm: boolean) => {
    if (rope.dying) {
      rope.dying += dt;
      if (rope.dying > 0.3) rope.long = Math.max(0.25, rope.long - dt * 11);
      rope.still = 0;
      const out = clamp((rope.dying - 0.62) / 0.16);
      const kept = rope.ends[1 - rope.loose];
      kept.z.to = TOP + out * 0.8;
      for (const e of rope.ends) e.group.scale.setScalar(Math.max(0.001, 1 - out));
      rope.mesh.visible = out < 0.6;
      if (out === 1 || calm) {
        bury(rope);
        return true;
      }
    } else {
      const want = slack(rope) + (carry?.rope === rope ? 0.35 : 0);
      if (Math.abs(rope.long - want) > 0.004) rope.still = 0;
      rope.long = mix(rope.long, want, calm ? 1 : 1 - Math.exp(-dt * 13));
    }
    for (const e of rope.ends) {
      for (const spring of [e.x, e.y, e.z, e.tilt]) {
        if (calm && spring.x !== spring.to) rope.still = 0;
        if (calm) spring.rest();
        else if (spring.step(dt)) rope.still = 0;
      }
      if (e.app && carry?.rope !== rope && e.z.x < TOP) [e.z.x, e.z.v] = [TOP, -e.z.v * 0.2];
    }
    if (rope.still > 30) return false;
    for (let i = 0; i < (calm ? 200 : steps); i++)
      rope.still = swing(rope, calm) < 0.0011 ? rope.still + 1 : 0;
    if (calm) rope.still = 31;
    wrap(rope);
    return !calm;
  };
  const tick = (dt: number) => {
    const held = world.held();
    const calm = held || world.calm();
    if (!held) clock += dt;
    rest += dt;
    const steps = Math.min(12, Math.floor(rest / STEP));
    rest = Math.min(rest - steps * STEP, STEP);
    let busy = false;
    // a bad contact: on, off, and sometimes nearly there
    const wave =
      Math.sin(clock * 23) * Math.sin(clock * 7.1 + 1) * 1.6 + Math.sin(clock * 61) * 0.35;
    const often = Math.sin(clock * 1.9) > -0.55 ? 1 : 0.06;
    const bad = calm ? 0.35 : clamp(wave, 0.03, 1) * often;
    lamp.intensity = 0;
    for (const rope of [...ropes]) {
      if (hang(rope, dt, steps, calm)) busy = true;
      if (!ropes.includes(rope)) continue;
      const sick = rope.ends.some((e) => expired(e.app));
      rope.ends.forEach((e, k) => {
        if (rope.loose === k) {
          // it falls, and hangs from the end of its cable
          const [a, b] = [rope.now[k ? N - 1 : 0], rope.now[k ? N - 4 : 3]];
          t1.copy(b).sub(a).normalize();
          e.group.position.copy(a).addScaledVector(t1, -TAIL);
          e.group.quaternion.setFromUnitVectors(forward, t1);
        } else {
          e.group.position.set(e.x.x, e.y.x, e.z.x);
          e.group.rotation.set(e.tilt.x, 0, 0);
        }
        const here = expired(e.app);
        const off = rope.dying || carry?.rope === rope;
        e.light.color.set(ORANGE).multiplyScalar(off ? 0.12 : here ? bad : sick ? 0.12 : 1);
        if (!here || rope.dying) return;
        lamp.position.set(e.x.x, e.y.x - 0.1, e.z.x + 0.42);
        lamp.intensity = bad * 5;
        if (!calm) busy = true;
      });
    }
    const target = carry && over !== carry.rope.ends[1 - carry.k].app ? over : null;
    for (const tile of tiles) {
      const mine = living().filter(
        (rope) => carry?.rope !== rope && rope.ends.some((e) => e.app === tile.id),
      );
      const well = mine.some((rope) => !rope.ends.some((e) => expired(e.app)));
      tile.lit.to = +(target === tile.id || well);
      for (const spring of [tile.lit, tile.bump])
        if (calm) spring.rest();
        else if (spring.step(dt)) busy = true;
      if (tile.shake > 0) {
        tile.shake = calm ? 0 : Math.max(0, tile.shake - dt);
        busy = true;
      }
      tile.body.position.x = Math.sin(clock * 55) * tile.shake * 0.12;
      tile.body.position.y = clamp(tile.bump.x, -0.05, 0.05);
      tile.spill.opacity = clamp(expired(tile.id) && mine.length ? bad * 0.8 : tile.lit.x);
      const next =
        carry && target === tile.id
          ? free(tile.id, carry.rope.ends[carry.k].x.x, carry.rope)
          : undefined;
      tile.rings.forEach((ring, k) => (ring.halo.opacity = k === next ? 0.95 : 0));
    }
    studio.render();
    // the buttons for the keyboard and for screen readers lie on their tiles
    tiles.forEach((tile, i) => {
      wall.localToWorld(v.set(tile.x, tile.y, TOP)).project(camera);
      world.spot(i, v.x * 0.5 + 0.5, 0.5 - v.y * 0.5, size * TW, size * TH);
    });
    return busy && !held;
  };
  sync();
  return {
    studio,
    tick,
    resize() {
      // another number of columns fits better
      if (isTall() !== tall && canvas.clientHeight) return world.rebuild();
      // the words at the bottom stay free
      const [more, high]: Pair = tall ? [0.9, H + 1.6] : [2.2, H + 2];
      const from: V3 = tall ? [-2.4, 9.6, 17.4] : [-3.6, 8.6, 16.2];
      size = studio.resize(W + more, high, 64, from, [0, H * 0.46, 0.4]);
    },
    leave: () => world.carry(null),
    down,
    move,
    up,
    tap,
    out: () => enter(null),
    click,
    cancel,
    sync,
    look(app: string) {
      over = app;
      point(app, null);
      wake();
    },
  };
}

// ---------------------------------------------------------------- the component

const STYLE = `
[data-patch] { display: flex; flex-wrap: wrap; align-items: center; align-content: end; justify-content: space-between; gap: 10px 14px; padding: clamp(16px, 4%, 32px) clamp(18px, 4%, 40px); text-align: start; letter-spacing: normal }
[data-patch] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-patch] > [data-spots] { position: absolute; inset: 0; pointer-events: none }
[data-patch] > [data-spots] > * { position: absolute; box-sizing: border-box; margin: 0; padding: 0; border: 0; border-radius: 12px; background: none; transform: translate(-50%, -50%); font-size: 0; outline: 0 solid #141210 }
[data-patch] > [data-spots] > :focus-visible { outline-width: 3px }
[data-patch] > [role=status] { position: relative; flex: 1 1 7em; min-width: 0; margin: 0; font-size: clamp(16px, 11px + 1.3vw, 24px); font-weight: 600; line-height: 1.3; letter-spacing: -0.015em; overflow-wrap: anywhere; pointer-events: none }
[data-patch] > [data-more] { position: relative; display: flex; gap: 8px }
[data-patch] > [data-more]:empty { display: none }
[data-patch][data-plain] > canvas { display: none }
[data-patch][data-plain] > [data-spots] { display: flex; flex-wrap: wrap; align-content: start; gap: 8px; padding: 24px; pointer-events: auto }
[data-patch][data-plain] > [data-spots] > * { position: static; min-height: 44px; padding: 0 16px; background: #FFFFFF; color: inherit; transform: none; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer }
[data-patch]:not([data-plain]) > [data-spots] > * { outline-color: #FF6A1F }
[data-patch][data-plain] > [data-spots] > * { text-align: start }`;

/**
 * Connects apps with cables. Pull a cable from one app to another, or click the one and then the other. Pull a plug out
 * and let go to disconnect. When a login has run out, the plugs of that app hang half out and flicker.
 *
 * `root` can hold an element marked `data-more`, with a button in it for example. It stays at the bottom. After you
 * change the options, send `root` a "refresh" event. Returns a function that takes everything away again.
 */
export function mountPatchBay(root: HTMLElement, options: PatchBayOptions): () => void {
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
  root.dataset.patch = "";
  root.setAttribute("role", "group");
  root.ariaLabel = "Connected apps";
  root.prepend(style, spots, status);

  let apps: PatchApp[] = [];
  let given = "";
  let lost: string[] = [];
  let tiles: HTMLButtonElement[] = [];
  let told = "";
  let carrying: string | null = null;
  let alive = true;
  let check = 0;
  const flat = () => root.dataset.plain === "";
  const allow = () => {
    if (options.sound ?? true) sounds.allow();
  };
  const nameOf = (id: string) => apps.find((app) => app.id === id)?.name ?? id;
  const tell = () => {
    const { links } = options;
    let text = told;
    if (carrying) text = `Connect ${nameOf(carrying)} to…`;
    else if (!text && lost.length)
      text = `${nameOf(lost[0])} is signed out. ${flat() ? "Press it to sign in again." : "Push its plug back in."}`;
    text ||= `${links.length} connection${links.length === 1 ? "" : "s"}, all working.`;
    if (status.textContent !== text) status.textContent = text;
    tiles.forEach((el, i) => {
      const { id, name, expired } = apps[i];
      const others = links.flatMap(([a, b]) =>
        a === id ? [nameOf(b)] : b === id ? [nameOf(a)] : [],
      );
      el.ariaPressed = String(carrying === id);
      el.textContent =
        `${name}. ${expired ? "Signed out. " : ""}` +
        (others.length ? `Connected to ${others.join(" and ")}` : "Not connected");
    });
  };
  const say = (text: string) => {
    told = text;
    tell();
  };
  const change = (links: PatchLink[]) => {
    queueMicrotask(() => alive && options.onLinks?.(links));
    // back to how it was, if the app did not agree
    clearTimeout(check);
    check = window.setTimeout(() => stage.scene?.sync(), 120);
  };
  const signIn = (id: string) => {
    say(`Signing in to ${nameOf(id)}…`);
    queueMicrotask(() => alive && options.onSignIn?.(id));
  };

  const stage = createStage(
    root,
    (three, canvas, face) =>
      buildWall(three, canvas, {
        face,
        apps: () => apps,
        links: () => options.links,
        calm: () => reduced.matches,
        held: () => !!options.paused,
        wake: () => stage.wake(),
        rebuild: () => queueMicrotask(() => stage.rebuild()),
        knock: (...how) => {
          if (alive && (options.sound ?? true)) sounds.knock(...how);
        },
        carry: (id) => {
          carrying = id;
          if (id) told = "";
          if (alive) tell();
        },
        say,
        change,
        signIn,
        spot: (i, x, y, w, h) => {
          tiles[i].style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w}px;height:${h}px`;
        },
      }),
    (error) => {
      console.warn("Patch bay is plain buttons, because 3D isn’t available.", error);
      for (const el of tiles) el.style.cssText = "";
      tell();
    },
  );
  followHands(root, stage, () => options.paused, allow, signal.signal);
  /** Without 3D: the first press takes an app, the second one connects it, or takes the connection away. */
  const pressPlain = (id: string) => {
    if (!carrying && apps.find((app) => app.id === id)?.expired) return signIn(id);
    const from = carrying;
    carrying = from ? null : id;
    if (from && from !== id) {
      const { links } = options;
      const key = pair(from, id);
      const kept = links.filter(([a, b]) => pair(a, b) !== key);
      const count = (one: string) => links.filter((link) => link.includes(one)).length;
      const busy = [from, id].find((one) => count(one) >= SOCKETS);
      const names = `${nameOf(from)} and ${nameOf(id)}`;
      if (kept.length < links.length) {
        told = `${names} are disconnected.`;
        change(kept);
      } else if (busy) told = `Both sockets of ${nameOf(busy)} are in use.`;
      else {
        told = `${names} are connected.`;
        change([...links, [from, id]]);
      }
    } else told = "";
    tell();
  };
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !carrying || options.paused) return;
      if (stage.scene) stage.scene.cancel();
      else carrying = null;
      tell();
    },
    listen,
  );
  reduced.addEventListener("change", () => stage.wake(), listen);

  const read = () => {
    const before = apps;
    const now = JSON.stringify(options.apps.map(({ id, name }) => [id, name]));
    apps = options.apps.map((app) => ({ ...app }));
    const back = lost.find((id) => apps.some((app) => app.id === id && !app.expired));
    const gone = apps.filter((app) => app.expired).map((app) => app.id);
    if (back) told = `${nameOf(back)} is back.`;
    else if (gone.some((id) => !lost.includes(id))) told = "";
    lost = gone;
    if (now !== given) {
      // other apps, another wall
      given = now;
      if (before.length) told = "";
      tiles = apps.map(({ id }) => {
        const el = document.createElement("button");
        el.type = "button";
        el.addEventListener("click", () => {
          if (options.paused) return;
          allow();
          if (stage.scene) stage.scene.click(id);
          else if (flat()) pressPlain(id);
        });
        el.addEventListener("focus", () => {
          if (el.matches(":focus-visible")) stage.scene?.look(id);
        });
        return el;
      });
      spots.replaceChildren(...tiles);
      stage.rebuild();
    } else stage.scene?.sync();
    tell();
    stage.wake();
  };
  root.addEventListener("refresh", read, listen);
  read();

  return () => {
    alive = false;
    signal.abort();
    clearTimeout(check);
    stage.close();
    sounds.close();
    for (const node of [style, spots, status]) node.remove();
    delete root.dataset.patch;
    for (const name of ["role", "aria-label"]) root.removeAttribute(name);
  };
}

/* React */

export interface PatchBayProps extends PatchBayOptions {
  /** Stays at the bottom, such as a button to add an app. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function PatchBay({ children, className, style, ...options }: PatchBayProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<PatchBayOptions>(options);
  const { apps, links, onLinks, onSignIn, sound, paused } = options;

  useEffect(() => mountPatchBay(root.current!, live.current), []);
  useEffect(() => {
    Object.assign(live.current, { apps, links, onLinks, onSignIn, sound, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  }, [apps, links, onLinks, onSignIn, sound, paused]);

  return (
    <div
      ref={root}
      data-slot="patch-bay"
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
