"use client";

// OTP padlock from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type * as THREE from "three";

export interface OtpPadlockOptions {
  /** Is this code right? Throw if it couldn't be checked. */
  onComplete: (code: string) => boolean | Promise<boolean>;
  /** The shackle is up. */
  onOpen?: () => void;
  /** How many numbers the code has, from 4 to 8. */
  length?: number;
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

const [EYE, LOOK, FOV]: [V3, V3, number] = [[-3.4, 11.6, 14], [0, 0.2, 0.25], 24];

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

// ---------------------------------------------------------------- the padlock

/** What stays when the picture has to be built again. */
interface State {
  /** One for each wheel. Null is the dot: no number yet. */
  values: (number | null)[];
  open: boolean;
}
type Answer = "right" | "wrong" | "unknown";
/** What the lock wants to know and to tell. */
interface World {
  face: string;
  state: State;
  /** Goes to its place at once, because people want less motion. */
  calm: () => boolean;
  held: () => boolean;
  wake: () => void;
  knock: (tone: number, loud: number, long: number) => void;
  say: (text: string) => void;
  /** A wheel has another number, or the shackle moved. */
  changed: () => void;
  ask: (code: string) => Promise<Answer>;
  opened: () => void;
}

const HELLO = "Type or paste your code.";
const WRONG = "Wrong code. Try again.";
const UNKNOWN = "Couldn’t check the code. Try again.";

const FACES = 11; // a dot, and 0 to 9
const TURN = (Math.PI * 2) / FACES;
const [R, WHEEL, STEP] = [1.02, 0.86, 1.08];
/** Where on the wheel one reads: up, and a little to the front. */
const READ = 1.02;
const LID = 1.32;
const AXLE = LID - 0.24;
const DEEP = 3.5;

/** A wheel with a flat face for every number, and a groove between them to grip. */
function wheelShape(three: Three) {
  const [around, across] = [FACES * 20, [-1, -0.965, -0.9, 0.9, 0.965, 1]];
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  across.forEach((s, j) => {
    const edge = [0.09, 0.03, 0, 0, 0.03, 0.09][j];
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const f = Math.abs(((i / 20 + 0.5) % 1) - 0.5) * 2; // 0 in the middle of a face, 1 between two
      const flat = Math.cos(TURN / 2) / Math.cos((f * TURN) / 2);
      const groove = 0.055 * clamp((f - 0.86) / 0.14) ** 0.7;
      const r = R * (0.45 + 0.55 * flat) - groove - edge;
      pos.push((s * WHEEL) / 2, Math.sin(a) * r, Math.cos(a) * r);
      uv.push(s / 2 + 0.5, i / around + 0.5 / FACES);
    }
  });
  const n = around + 1;
  for (let j = 0; j < across.length - 1; j++)
    for (let i = 0; i < around; i++) {
      const a = j * n + i;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  const wheel = new three.BufferGeometry();
  wheel.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
  wheel.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
  wheel.setIndex(index);
  wheel.computeVertexNormals();
  return wheel;
}

function buildLock(three: Three, canvas: HTMLCanvasElement, world: World) {
  const { state, knock, say, wake, face } = world;
  const { values } = state;
  const n = values.length;
  const studio = createStudio(three, canvas);
  const { scene, camera, black } = studio;
  const at = (i: number) => (i - (n - 1) / 2) * STEP;
  const wide = n * STEP + 1.15;
  const HOME = new three.Vector3(0, 0, 1.15);
  const lock = new three.Group();
  lock.rotation.y = 0.14;
  scene.add(lock);
  const solid = (
    shape: THREE.BufferGeometry,
    look: THREE.Material,
    into: THREE.Object3D = lock,
  ) => {
    const mesh = new three.Mesh(shape, look);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
    return mesh;
  };
  /** Light that lies on something. */
  const shine = (w: number, d: number, blur: number, r?: number) => {
    const spot = softSpot(three, "#ffffff", w, d, blur, r);
    spot.material.blending = three.AdditiveBlending;
    lock.add(spot);
    return spot;
  };
  const points = (p: Pair[], dx = 0) => p.map(([x, y]) => new three.Vector2(x + dx, y));
  const [warm, red] = [new three.Color(ORANGE), new three.Color("#ff1d0c")];

  // the body, from its foot to the lid: how high, and how much wider than the lid
  const rings = [
    [0, 0.2],
    [0.05, 0.34],
    [0.14, 0.42],
    [0.52, 0.44],
    [0.545, 0.4],
    [0.55, 0.33],
    [0.585, 0.33],
    [0.6, 0.38],
    [0.85, 0.33],
    [LID - 0.17, 0.2],
    [LID - 0.08, 0.12],
    [LID - 0.02, 0.03],
    [LID, -0.07],
  ].map(([y, more]) => ({ y, w: wide + more, d: DEEP + more, r: 0.86 + more * 0.45 }));
  solid(loft(three, rings, { top: false, steps: 16, world: true }), black);
  const HOLE = { w: WHEEL + 0.13, d: 2.08, r: 0.13 };
  const lid = new three.Shape(points(roundRect(wide - 0.07, DEEP - 0.07, 0.83, 16)));
  for (let i = 0; i < n; i++)
    lid.holes.push(new three.Path(points(roundRect(HOLE.w, HOLE.d, HOLE.r), at(i))));
  solid(new three.ShapeGeometry(lid).rotateX(-Math.PI / 2).translate(0, LID, 0), black);
  const ground = softSpot(three, "rgba(0,0,0,.85)", wide + 0.1, DEEP + 0.1, 0.6, 0.9);
  ground.position.y = 0.006;
  lock.add(ground);

  // the shackle: a leg, a corner, the bow, a corner, and the short leg
  const bow = new three.Group();
  const [LEG, LY, BACK] = [wide / 2 - 1.35, 0.68, -DEEP / 2 - 0.16];
  bow.position.set(LEG, LY, 0);
  lock.add(bow);
  const far = BACK - 2.35;
  // a short lock has tighter corners
  const corner = Math.min(1.45, LEG / 1.36);
  const dip = 0.42 * corner - (0.38 * corner) / 1.45;
  const p = (x: number, z: number) => new three.Vector3(x - LEG, 0, z);
  const line = (a: THREE.Vector3, b: THREE.Vector3) => path.add(new three.LineCurve3(a, b));
  const bend = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) =>
    path.add(new three.QuadraticBezierCurve3(a, b, c));
  const path = new three.CurvePath<THREE.Vector3>();
  const [inside, middle] = [LEG - corner * 1.35, LEG - corner * 0.42];
  line(p(LEG, BACK + 1.5), p(LEG, far + corner));
  bend(p(LEG, far + corner), p(LEG, far + corner * 0.42), p(middle, far + dip));
  bend(p(middle, far + dip), p(LEG - corner * 0.8, far), p(inside, far));
  line(p(inside, far), p(-inside, far));
  bend(p(-inside, far), p(corner * 0.8 - LEG, far), p(-middle, far + dip));
  bend(p(-middle, far + dip), p(-LEG, far + corner * 0.42), p(-LEG, far + corner));
  line(p(-LEG, far + corner), p(-LEG, BACK + 0.62));
  // even points, so that the bends are round
  const smooth = new three.CatmullRomCurve3(path.getSpacedPoints(70), false, "centripetal");
  const steel = studio.metal("#e3e0db", 0.2);
  steel.envMapIntensity = 1.5;
  const bar = solid(new three.TubeGeometry(smooth, 220, 0.33, 28), steel, bow);
  for (const [x, z] of [
    [0, BACK + 1.5],
    [-LEG * 2, BACK + 0.62],
  ])
    solid(new three.SphereGeometry(0.33, 24, 16), steel, bow).position.set(x, 0, z);
  // the holes it goes into
  const dull = studio.metal("#8d8b88", 0.42);
  const night = new three.MeshBasicMaterial({ color: "#050404" });
  for (const x of [LEG, -LEG]) {
    solid(new three.TorusGeometry(0.4, 0.075, 12, 40), dull).position.set(x, LY, BACK - 0.03);
    const dark = new three.Mesh(new three.CircleGeometry(0.4, 32).rotateY(Math.PI), night);
    dark.position.set(x, LY, BACK - 0.035);
    lock.add(dark);
  }

  // the wheels
  const TALL = 232;
  const strip = drawn(three, 256, TALL * FACES, (pen) => {
    pen.fillStyle = "#fffdfa";
    pen.fillRect(0, 0, 256, TALL * FACES);
    pen.textAlign = "center";
    pen.font = `800 190px ${face}`;
    for (let f = 0; f < FACES; f++) {
      const mid = TALL * (FACES - f - 0.5);
      pen.fillStyle = f ? "#141210" : ORANGE;
      if (f) pen.fillText(String(f - 1), 128, mid + 68);
      else {
        pen.beginPath();
        pen.arc(128, mid, 27, 0, 7);
        pen.fill();
      }
    }
    // a little shade in every groove
    for (let f = 0; f <= FACES; f++) {
      const g = pen.createLinearGradient(0, TALL * f - 20, 0, TALL * f + 20);
      g.addColorStop(0, "rgba(90,80,72,0)");
      g.addColorStop(0.5, "rgba(90,80,72,.5)");
      g.addColorStop(1, "rgba(90,80,72,0)");
      pen.fillStyle = g;
      pen.fillRect(0, TALL * f - 20, 256, 40);
    }
  });
  strip.wrapT = three.RepeatWrapping;
  const roll = wheelShape(three);
  const wall = loft(
    three,
    [
      { y: LID - 1.05, ...HOLE },
      { y: LID, ...HOLE },
    ],
    { top: false },
  );
  const depth = fade(
    three,
    [
      [0, "#d8d8d8"],
      [0.5, "#9a9a9a"],
      [1, "#ffffff"],
    ],
    64,
  );
  const side = new three.MeshStandardMaterial({ color: "#d9d5d0", roughness: 0.6 });
  /** How far a wheel is turned when one reads this on it. */
  const angle = (value: number | null) => (value === null ? 0 : value + 1) * TURN - READ;
  const wheels = values.map((value, i) => {
    const look = { map: depth, side: three.BackSide, toneMapped: false, color: "#000" };
    const glow = new three.MeshBasicMaterial(look);
    const well = new three.Mesh(wall, glow);
    well.position.x = at(i);
    lock.add(well);
    const spill = shine(HOLE.w, HOLE.d, 0.34, 0.14);
    spill.position.set(at(i), LID + 0.01, 0);
    const skin = studio.plastic("#ffffff");
    skin.map = strip;
    // only the row that counts is dark, the other numbers fade
    const spin = { value: 0 };
    const [low, high] = [Math.cos(TURN * 0.72).toFixed(4), Math.cos(TURN * 0.42).toFixed(4)];
    skin.onBeforeCompile = (shader) => {
      shader.uniforms.spin = spin;
      shader.fragmentShader = `uniform float spin;\n${shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
float off = (vMapUv.y - ${(0.5 / FACES).toFixed(5)}) * 6.28319 - spin - ${READ.toFixed(3)};
float here = smoothstep(${low}, ${high}, cos(off));
diffuseColor.rgb = mix(mix(vec3(.93), diffuseColor.rgb, .3), diffuseColor.rgb, here);`,
      )}`;
    };
    const mesh = solid(roll, skin);
    mesh.position.set(at(i), AXLE, 0);
    mesh.userData.wheel = i;
    for (const s of [-1, 1]) {
      const cap = new three.Mesh(
        new three.CircleGeometry(R - 0.14, 44).rotateY((s * Math.PI) / 2),
        side,
      );
      cap.position.x = s * (WHEEL / 2 - 0.004);
      mesh.add(cap);
    }
    return {
      mesh,
      glow: glow.color,
      spill: spill.material,
      skin,
      spin,
      a: new Spring(angle(value), 78, 12.5),
      light: new Spring(value === null ? 0 : 0.75, 110, 19),
      red: new Spring(0, 140, 22),
      landed: true,
      tick: value === null ? 0 : value + 1,
    };
  });
  // two bars mark the row that counts
  const long = n * STEP + 0.16;
  for (const s of [-1, 1]) {
    const a = READ + s * TURN * 0.56;
    const [y, z] = [AXLE + Math.sin(a) * (R + 0.075), Math.cos(a) * (R + 0.075)];
    const rod = new three.CylinderGeometry(0.035, 0.035, long, 14).rotateZ(Math.PI / 2);
    solid(rod, black).position.set(0, y, z);
    for (const x of [-long / 2, long / 2]) {
      const foot = new three.CylinderGeometry(0.05, 0.06, y - LID + 0.05, 14);
      solid(foot, black).position.set(x, (y + LID - 0.02) / 2, z);
    }
  }
  const bulb = new three.MeshBasicMaterial({ color: ORANGE, toneMapped: false });
  const led = new three.Mesh(new three.SphereGeometry(0.066, 20, 14), bulb);
  led.scale.y = 0.5;
  led.position.set(-wide / 2 + 0.46, LID + 0.004, -DEEP / 2 + 0.46);
  const lamp = new three.PointLight(ORANGE, 0, 7, 1.6);
  lamp.position.set(0, LID + 0.5, DEEP / 2 + 0.7);
  lock.add(led, lamp);
  const onDesk = shine(wide * 0.55, 0.5, 1.7);
  onDesk.position.set(0, 0.012, DEEP / 2 + 1.25);

  /* what it does */

  const slide = new Spring(state.open ? -1.02 : 0, 330, 17); // the shackle comes out
  const swing = new Spring(state.open ? 0.4 : 0, 95, 9); // and turns over
  const shake = new Spring(0, 900, 15);
  const thump = new Spring(0, 520, 20);
  const flash = new Spring(0, 40, 10);
  const glow = new Spring(state.open ? 1 : 0, 70, 15);
  const plans = createPlans(wake);
  const { later } = plans;
  let cur = 0;
  let active = false;
  let mode: "write" | "busy" | "open" = state.open ? "open" : "write";
  let bad = false;
  /** What people typed while the wrong numbers were still there. */
  let early = "";
  let alive = true;
  /** Counts the changes, so that a check that waits knows if something is new. */
  let news = 0;
  const full = () => values.every((value) => value !== null);
  const tell = () => {
    const k = values.filter((value) => value !== null).length;
    say(k === 0 ? HELLO : k < n ? `${k} of ${n} numbers` : "Checking…");
  };
  /** Turns a wheel to its number, the short way, or with a whole turn more. */
  const set = (i: number, value: number | null, more = 0) => {
    const w = wheels[i];
    const round = Math.PI * 2;
    const [goal, now] = [angle(value), w.a.x];
    let to = goal + Math.round((now - goal) / round) * round;
    if (more) while (to < now + round * (more - 0.45)) to += round;
    values[i] = value;
    w.a.to = to;
    w.landed = false;
    w.light.to = value === null ? 0 : 0.75;
    news++;
    world.changed();
    wake();
  };
  /** Asks if the code is right, after this many seconds without a change. */
  const checkIn = (seconds: number, block = true) => {
    if (block) mode = "busy";
    const old = news;
    later(seconds, () => old === news && check());
  };
  const check = async () => {
    mode = "busy";
    say("Checking…");
    const answer = await world.ask(values.join(""));
    if (!alive) return;
    if (answer === "right") pop();
    else refuse(answer === "wrong" ? WRONG : UNKNOWN);
  };
  /** It rattles, and all numbers go. */
  const refuse = (why: string) => {
    bad = true;
    say(why);
    for (const w of wheels) w.red.to = 1;
    for (let i = 0; i < 6; i++)
      later(i * 0.085, () => {
        if (world.calm()) return;
        shake.v += (i % 2 ? -1 : 1) * (15 - i * 1.6);
        thump.v += 1.1;
        for (const w of wheels) w.a.v += (Math.random() - 0.5) * 3.4;
        bow.position.y = LY + (i % 2 ? 0.03 : -0.03);
        knock(150 + Math.random() * 90, 0.42, 0.06);
      });
    later(0.62, () => (bow.position.y = LY));
    wheels.forEach((_, k) =>
      later(0.85 + k * 0.055, () => {
        const i = n - 1 - k;
        set(i, null);
        wheels[i].red.to = 0;
      }),
    );
    later(0.95 + n * 0.055, () => {
      mode = "write";
      bad = false;
      cur = 0;
      const typed = early;
      early = "";
      put(typed);
    });
  };
  const pop = () => {
    wheels.forEach((w, i) =>
      later(i * 0.06, () => {
        w.light.x = 1.9;
        w.light.to = 1;
        knock(380 + i * 70, 0.12, 0.04);
      }),
    );
    later(n * 0.06 + 0.12, () => {
      slide.to = -1.02;
      thump.v -= 4.6;
      flash.x = 1;
      flash.v = 0;
      glow.to = 1;
      knock(78, 0.8, 0.18);
      knock(620, 0.3, 0.12);
    });
    later(n * 0.06 + 0.34, () => {
      swing.to = 0.4;
      mode = "open";
      state.open = true;
      say("Open.");
      world.changed();
      world.opened();
    });
  };
  /** Pushes the shackle in again: closed, and no numbers. */
  const shut = () => {
    if (mode !== "open") return;
    mode = "busy";
    state.open = false;
    world.changed();
    swing.to = 0;
    later(0.42, () => (slide.to = 0));
    later(0.56, () => {
      thump.v -= 3;
      glow.to = 0;
      knock(96, 0.7, 0.14);
      for (let i = 0; i < n; i++) later(0.12 + i * 0.05, () => set(i, null));
      later(0.5, () => {
        mode = "write";
        cur = 0;
        tell();
      });
    });
  };
  /** Numbers that were typed or pasted. */
  const put = (digits: string) => {
    if (bad) early += digits;
    if (mode !== "write" || !digits) return;
    if (digits.length >= n) {
      // a whole code: one wheel after the other
      mode = "busy";
      say("Checking…");
      [...digits.slice(0, n)].forEach((d, i) => later(i * 0.17, () => set(i, +d, 1)));
      return later((n - 1) * 0.17 + 0.95, check);
    }
    for (const d of digits) {
      set(cur, +d);
      cur = Math.min(cur + 1, n - 1);
    }
    tell();
    if (full()) checkIn(0.55);
  };
  const back = () => {
    if (mode !== "write") return;
    if (values[cur] === null && cur > 0) cur--;
    set(cur, null);
    tell();
  };
  const step = (by: number) => {
    cur = clamp(cur + by, 0, n - 1);
    wake();
  };
  const turn = (by: number) => {
    if (mode !== "write") return;
    const now = values[cur];
    const f = ((now === null ? 0 : now + 1) + by + FACES) % FACES;
    set(cur, f ? f - 1 : null);
    tell();
    // the last wheel can still turn on for a while
    if (full()) checkIn(1.2, false);
  };

  /* hands */

  let over: string | null = null;
  let drag: { i: number; y: number; a: number; far: boolean; last: number; v: number } | null =
    null;
  let size = 80;
  const ray = new three.Raycaster();
  const hit = (e: MouseEvent): number | "bow" | null => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 2 - 1;
    ray.setFromCamera(new three.Vector2(x, 1 - ((e.clientY - top) / height) * 2), camera);
    const [first] = ray.intersectObjects([...wheels.map((w) => w.mesh), bar], false);
    return first ? (first.object === bar ? "bow" : first.object.userData.wheel) : null;
  };
  /** Takes the wheel at the pointer. Says if there is one. */
  const down = (e: PointerEvent) => {
    const what = mode === "write" ? hit(e) : null;
    if (typeof what !== "number") return false;
    cur = what;
    drag = { i: what, y: e.clientY, a: wheels[what].a.x, far: false, last: e.clientY, v: 0 };
    wake();
    return true;
  };
  const move = (e: PointerEvent) => {
    if (!drag) {
      const what = e.pointerType === "mouse" ? hit(e) : null;
      const name = typeof what === "number" ? "wheel" : what;
      if (name === over) return;
      over = name;
      const open = mode === "open";
      canvas.style.cursor = name === "wheel" && !open ? "ns-resize" : name && open ? "pointer" : "";
      return;
    }
    const d = e.clientY - drag.y;
    if (Math.abs(d) > 5) drag.far = true;
    if (!drag.far) return;
    const { a } = wheels[drag.i];
    a.x = a.to = drag.a + d / (size * R);
    a.v = 0;
    drag.v = (e.clientY - drag.last) / (size * R);
    drag.last = e.clientY;
    wake();
  };
  /** Lets go. Says if a wheel was turned. */
  const up = (cancelled = false) => {
    const d = drag;
    drag = null;
    if (!d?.far) return false;
    const { a } = wheels[d.i];
    // it rolls on a little, and falls into the next number
    const on = cancelled ? 0 : d.v * 1.6;
    const f = ((Math.round((a.x + on + READ) / TURN) % FACES) + FACES) % FACES;
    set(d.i, f ? f - 1 : null);
    tell();
    if (full()) checkIn(0.7);
    return true;
  };

  /* the motion */

  const tint = new three.Color();
  const tick = (dt: number) => {
    const held = world.held();
    const calm = held || world.calm();
    let busy = !held && plans.pass(dt);
    if (drag) busy = true;
    const move = (one: Spring) => {
      if (calm) one.rest();
      else if (one.step(dt)) busy = true;
    };
    for (const one of [slide, swing, shake, thump, flash, glow]) move(one);
    let clicks = false;
    wheels.forEach((w, i) => {
      for (const one of [w.a, w.light, w.red]) move(one);
      w.mesh.rotation.x = w.spin.value = w.a.x;
      // a click for every number that goes by, and a knock when it is there
      const f = Math.round((w.a.x + READ) / TURN);
      if (f !== w.tick) clicks = true;
      w.tick = f;
      if (!w.landed && Math.abs(w.a.to - w.a.x) < 0.05) {
        w.landed = true;
        if (!bad) {
          thump.v -= 0.75;
          knock(170, 0.34, 0.07);
          if (values[i] !== null) w.light.v += 7;
        }
      }
      const here = active && mode === "write" && i === cur;
      if (here && !calm) busy = true;
      const beat = !here ? 0 : calm ? 0.6 : 0.5 + 0.35 * Math.sin(plans.now() * 5);
      const power = Math.max(w.light.x * 0.75, beat, w.red.x) + flash.x * 0.6;
      tint.copy(warm).lerp(red, clamp(w.red.x));
      w.glow.copy(tint).multiplyScalar(0.02 + power * 1.55);
      w.spill.color.copy(tint);
      w.spill.opacity = clamp(power * 0.34);
      // light comes through the plastic from below
      w.skin.emissive.copy(tint);
      w.skin.emissiveIntensity = clamp(power, 0, 1.6) * 0.07;
    });
    if (clicks) knock(900 + Math.random() * 300, 0.045, 0.02);
    const sad = clamp(Math.max(...wheels.map((w) => w.red.x)));
    tint.copy(warm).lerp(red, sad);
    const g = Math.max(glow.x, sad * 0.7) + flash.x * 0.7;
    lamp.color.copy(tint);
    lamp.intensity = Math.max(0, g) * 4;
    onDesk.material.color.copy(tint);
    onDesk.material.opacity = clamp(g * 0.2);
    bulb.color.copy(tint).multiplyScalar(0.8 + g * 0.6);
    lock.position.set(HOME.x + shake.x * 0.14, clamp(thump.x * 0.5, -0.03, 0.12), HOME.z);
    lock.rotation.y = 0.14 + shake.x * 0.035;
    bow.position.z = slide.x;
    bow.rotation.z = -swing.x;
    studio.render();
    return busy && !held;
  };
  if (full() && !state.open) checkIn(0.55);
  return {
    studio,
    tick,
    resize() {
      // a long lock reaches further down, where the words are
      size = studio.resize(wide + 2.1, 7.7 + Math.max(0, n - 6) * 0.5, 72);
    },
    put,
    back,
    step,
    turn,
    shut,
    enter() {
      if (mode === "write" && full()) check();
    },
    isOpen: () => mode === "open",
    look(on: boolean) {
      active = on;
      wake();
    },
    down,
    move,
    up,
    /** Whatever is still on its way is not wanted any more. */
    leave: () => void (alive = false),
  };
}

// ---------------------------------------------------------------- the component

const STYLE = `
[data-padlock] { display: flex; flex-wrap: wrap; align-items: center; align-content: end; justify-content: space-between; gap: 10px 14px; padding: clamp(16px, 4%, 32px) clamp(18px, 4%, 40px); text-align: start; letter-spacing: normal }
[data-padlock] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-padlock] > input { position: absolute; left: 50%; top: 50%; width: 160px; height: 40px; margin: 0; padding: 0; border: 0; transform: translateX(-50%); font-size: 16px; opacity: 0; pointer-events: none }
[data-padlock] > [role=status] { position: relative; flex: 1 1 7em; margin: 0; font-size: clamp(16px, 11px + 1.3vw, 24px); font-weight: 600; line-height: 1.3; letter-spacing: -0.015em; pointer-events: none }
[data-padlock] > [data-more] { position: relative }
[data-padlock] > [data-more]:empty, [data-padlock][data-open] > [data-more] { display: none }
[data-padlock] > button { position: relative; height: 48px; margin: 0; padding: 0 clamp(16px, 9px + 2vw, 24px); border: 0; border-radius: 24px; background: #141210; color: #FFFFFF; font-family: inherit; font-size: 17px; font-weight: 600; cursor: pointer; outline: 0 solid #141210; outline-offset: 2px }
[data-padlock] > button:focus-visible { outline-width: 3px }
[data-padlock]:not([data-open]) > button { display: none }
[data-padlock][data-plain] > canvas { display: none }
[data-padlock][data-plain] > input { left: 24px; top: 24px; box-sizing: border-box; width: min(320px, 100% - 48px); height: 68px; padding: 0 20px; border-radius: 12px; background: #FFFFFF; color: inherit; transform: none; font-family: inherit; font-size: 30px; font-weight: 700; letter-spacing: .1em; opacity: 1; pointer-events: auto }`;

/**
 * A field for a one-time code, as number wheels on a padlock. Paste the code and the wheels spin into place one by one.
 * If it is right, the shackle pops. If not, the lock rattles. People can type, paste, let the phone fill it in, or roll
 * the wheels by hand. A dot means: no number yet.
 *
 * `root` can hold an element marked `data-more`, with a "Send again" button in it for example. It stays at the bottom
 * until the lock is open. After you change the options, send `root` a "refresh" event. Returns a function that takes
 * everything away again.
 */
export function mountOtpPadlock(root: HTMLElement, options: OtpPadlockOptions): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sounds = createSounds();
  const style = document.createElement("style");
  style.textContent = STYLE;
  const input = document.createElement("input");
  input.inputMode = "numeric";
  input.autocomplete = "one-time-code";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.textContent = HELLO;
  const again = document.createElement("button");
  again.type = "button";
  again.textContent = "Lock again";
  root.dataset.padlock = "";
  root.prepend(style, input, status);
  root.append(again);

  let state: State = { values: [], open: false };
  let alive = true;
  let taken: number | null = null;
  /** A wheel was turned, so the click that comes after it means nothing. */
  let turned = false;
  const flat = () => root.dataset.plain === "";
  const allow = () => {
    if (options.sound ?? true) sounds.allow();
  };
  const say = (text: string) => {
    if (status.textContent !== text) status.textContent = text;
  };
  const changed = () => {
    root.toggleAttribute("data-open", state.open);
    const read = state.values.map((value) => value ?? "empty").join(" ");
    input.setAttribute("aria-description", state.open ? "Open" : `Now: ${read}`);
  };
  const ask = async (code: string): Promise<Answer> => {
    try {
      return (await options.onComplete(code)) ? "right" : "wrong";
    } catch (error) {
      console.error(error);
      return "unknown";
    }
  };
  const opened = () => queueMicrotask(() => alive && options.onOpen?.());

  const stage = createStage(
    root,
    (three, canvas, face) => {
      // the field below the canvas keeps its cursor
      canvas.addEventListener("mousedown", (e) => e.preventDefault());
      const lock = buildLock(three, canvas, {
        face,
        state,
        calm: () => reduced.matches,
        held: () => !!options.paused,
        wake: () => stage.wake(),
        knock: (...how) => {
          if (alive && (options.sound ?? true)) sounds.knock(...how);
        },
        say,
        changed,
        ask,
        opened,
      });
      lock.look(document.activeElement === input);
      return lock;
    },
    (error) => {
      console.warn("OTP padlock is a plain field, because 3D isn’t available.", error);
      input.value = "";
    },
  );

  /** Without 3D, it is a plain field. */
  const typePlain = async (text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, state.values.length);
    input.value = digits;
    if (digits.length < state.values.length || input.readOnly) return;
    input.readOnly = true;
    say("Checking…");
    const answer = await ask(digits);
    if (!alive) return;
    input.readOnly = answer === "right";
    state.open = answer === "right";
    say(state.open ? "Open." : answer === "wrong" ? WRONG : UNKNOWN);
    changed();
    if (state.open) opened();
    else input.value = "";
  };
  const shut = () => {
    if (options.paused) return;
    if (!flat()) return stage.scene?.shut();
    state.open = input.readOnly = false;
    input.value = "";
    say(HELLO);
    changed();
  };
  // it always holds one space, so that a phone can tell about its delete key
  const clear = () => {
    if (!flat()) input.value = " ";
  };
  input.addEventListener("input", () => {
    if (flat()) return void typePlain(input.value);
    const digits = input.value.replace(/\D/g, "");
    if (!options.paused) {
      if (digits) stage.scene?.put(digits);
      else if (!input.value) stage.scene?.back();
    }
    clear();
  });
  input.addEventListener("keydown", (e) => {
    allow();
    const lock = stage.scene;
    if (!lock || options.paused || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "ArrowLeft") lock.step(-1);
    else if (e.key === "ArrowRight") lock.step(1);
    else if (e.key === "ArrowUp") lock.turn(1);
    else if (e.key === "ArrowDown") lock.turn(-1);
    else if (e.key === "Enter" && lock.isOpen()) lock.shut();
    else if (e.key === "Enter") return lock.enter();
    else return;
    e.preventDefault();
  });
  input.addEventListener("focus", () => stage.scene?.look(true));
  input.addEventListener("blur", () => stage.scene?.look(false));
  root.addEventListener(
    "paste",
    (e) => {
      // a field that somebody put next to it is not our business
      if (e.target !== input && (e.target as Element).closest?.("input, textarea")) return;
      e.preventDefault();
      const digits = (e.clipboardData?.getData("text") ?? "").replace(/\D/g, "");
      if (options.paused) return;
      if (flat()) typePlain(digits);
      else stage.scene?.put(digits);
    },
    listen,
  );
  again.addEventListener("click", (e) => {
    allow();
    shut();
    // the button goes away, so the keyboard moves on to the field
    if (e.isTrusted && !e.detail) input.focus({ preventScroll: true });
  });

  // the pretend hand of a demo has no target, so only the places count
  const onCanvas = (e: Event) => !e.isTrusted || e.target === stage.canvas;
  root.addEventListener(
    "pointerdown",
    (e) => {
      turned = false;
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
    },
    listen,
  );
  const release = (e: PointerEvent) => {
    if (taken !== e.pointerId) return;
    taken = null;
    if (e.isTrusted) allow();
    turned = !!stage.scene?.up(e.type === "pointercancel");
  };
  root.addEventListener("pointerup", release, listen);
  root.addEventListener("pointercancel", release, listen);
  // a finger on a wheel turns it, anywhere else it scrolls the page
  root.addEventListener(
    "touchmove",
    (e) => {
      if (taken !== null && e.cancelable) e.preventDefault();
    },
    { ...listen, passive: false },
  );
  root.addEventListener(
    "click",
    (e) => {
      if (options.paused || turned || !onCanvas(e) || !stage.scene) return;
      if (e.isTrusted) allow();
      if (stage.scene.isOpen()) stage.scene.shut();
      else if (e.isTrusted) input.focus({ preventScroll: true });
    },
    listen,
  );
  reduced.addEventListener("change", () => stage.wake(), listen);

  const read = () => {
    const n = clamp(Math.round(options.length ?? 6), 4, 8);
    if (n === state.values.length) return stage.wake();
    state = { values: Array.from({ length: n }, () => null), open: false };
    input.ariaLabel = `Code with ${n} numbers`;
    input.readOnly = false;
    input.value = flat() ? "" : " ";
    say(HELLO);
    changed();
    stage.rebuild();
  };
  root.addEventListener("refresh", read, listen);
  read();

  return () => {
    alive = false;
    signal.abort();
    stage.close();
    sounds.close();
    for (const node of [style, input, status, again]) node.remove();
    for (const name of ["padlock", "open"]) delete root.dataset[name];
  };
}

/* React */

export interface OtpPadlockProps extends OtpPadlockOptions {
  /** Stays at the bottom until the lock is open, such as a "Send again" button. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function OtpPadlock({ children, className, style, ...options }: OtpPadlockProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<OtpPadlockOptions>(options);
  const { onComplete, onOpen, length, sound, paused } = options;

  useEffect(() => mountOtpPadlock(root.current!, live.current), []);
  useEffect(() => {
    Object.assign(live.current, { onComplete, onOpen, length, sound, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  }, [onComplete, onOpen, length, sound, paused]);

  return (
    <div
      ref={root}
      data-slot="otp-padlock"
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
