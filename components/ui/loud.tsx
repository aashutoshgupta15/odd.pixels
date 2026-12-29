"use client";

// Loud from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties } from "react";
import type * as THREE from "three";

/** What it needs of an AnalyserNode. Connect yours before the gain that sets the volume. */
export interface Listener {
  readonly frequencyBinCount: number;
  readonly context: { readonly sampleRate: number };
  getByteFrequencyData(data: Uint8Array<ArrayBuffer>): void;
}
export interface LoudOptions {
  /** The volume, from 0 to 1. */
  value: number;
  /** Gets the volume that somebody set. */
  onChange?: (volume: number) => void;
  /** The plates jump to this sound. */
  analyser?: Listener | null;
  playing?: boolean;
  /** Play or pause was pressed. Without it, there is no such button. */
  onPlay?: (playing: boolean) => void;
  label?: string;
  /** Holds everything still. */
  paused?: boolean;
}

type Three = typeof THREE;

const BLUE = "#2a48f5";
const CREAM = "#fff4dc";
const PLATES = 20;
/** From one plate to the next. */
const PITCH = 0.112;
const THICK = 0.092;
/** The letters: how tall, how thick their strokes are, and how round their corners. */
const TALL = 2.7;
const INK = 0.8;
const EDGE = 0.09;
/** How many moments of sound the floor remembers. */
const PAST = 128;
/** The sounds for L, O, U and D, from low to high, in hertz. */
const RANGE = [
  [30, 140],
  [160, 600],
  [650, 2600],
  [4500, 13000],
];

const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));

// ---------------------------------------------------------------- the stage

/** A picture that moves. */
interface Scene {
  /** Fits it into the canvas. */
  resize: () => void;
  /** Moves everything on, draws it, and says if something still moves. */
  tick: (dt: number) => boolean;
  /** Draws fewer pixels. Says if that was possible. */
  soften: () => boolean;
  dispose: () => void;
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
    scene?.dispose();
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
        if (slow > 24 && scene.soften()) scene.resize();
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
  const eyes = new IntersectionObserver((entries) => {
    seen = entries.at(-1)!.isIntersecting;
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

// ---------------------------------------------------------------- the letters

/** A box with its own radius for each corner: left bottom, right bottom, right top, left top. */
function addBox(
  p: THREE.Path,
  [x, y, w, h]: number[],
  [a, b, c, d]: number[],
  /** Drawn the other way round, for a hole. */
  back = false,
) {
  const H = Math.PI / 2;
  if (back) {
    p.moveTo(x + a, y);
    p.absarc(x + a, y + a, a, 3 * H, 2 * H, true);
    p.lineTo(x, y + h - d);
    p.absarc(x + d, y + h - d, d, 2 * H, H, true);
    p.lineTo(x + w - c, y + h);
    p.absarc(x + w - c, y + h - c, c, H, 0, true);
    p.lineTo(x + w, y + b);
    p.absarc(x + w - b, y + b, b, 0, -H, true);
    return;
  }
  p.moveTo(x + a, y);
  p.lineTo(x + w - b, y);
  p.absarc(x + w - b, y + b, b, -H, 0, false);
  p.lineTo(x + w, y + h - c);
  p.absarc(x + w - c, y + h - c, c, 0, H, false);
  p.lineTo(x + d, y + h);
  p.absarc(x + d, y + h - d, d, H, 2 * H, false);
  p.lineTo(x, y + a);
  p.absarc(x + a, y + a, a, 2 * H, 3 * H, false);
}

function drawLetter(three: Three, letter: string): { w: number; shape: THREE.Shape } {
  const s = new three.Shape();
  const H = Math.PI / 2;
  const S = EDGE;
  if (letter === "L") {
    const w = 1.72;
    const foot = INK * 0.93;
    s.moveTo(S, 0);
    s.lineTo(w - S, 0);
    s.absarc(w - S, S, S, -H, 0, false);
    s.lineTo(w, foot - S);
    s.absarc(w - S, foot - S, S, 0, H, false);
    s.lineTo(INK + 0.05, foot);
    s.absarc(INK + 0.05, foot + 0.05, 0.05, -H, -2 * H, true);
    s.lineTo(INK, TALL - S);
    s.absarc(INK - S, TALL - S, S, 0, H, false);
    s.lineTo(S, TALL);
    s.absarc(S, TALL - S, S, H, 2 * H, false);
    s.lineTo(0, S);
    s.absarc(S, S, S, 2 * H, 3 * H, false);
    return { w, shape: s };
  }
  const w = letter === "O" ? 2.36 : 2.24;
  const inner = w - 2 * INK;
  if (letter === "U") {
    const r = 1.02;
    const q = inner / 2;
    s.moveTo(r, 0);
    s.lineTo(w - r, 0);
    s.absarc(w - r, r, r, -H, 0, false);
    s.lineTo(w, TALL - S);
    s.absarc(w - S, TALL - S, S, 0, H, false);
    s.lineTo(w - INK + S, TALL);
    s.absarc(w - INK + S, TALL - S, S, H, 2 * H, false);
    s.lineTo(w - INK, INK + q - 0.02);
    s.absarc(w / 2, INK + q - 0.02, q, 0, -2 * H, true);
    s.lineTo(INK, TALL - S);
    s.absarc(INK - S, TALL - S, S, 0, H, false);
    s.lineTo(S, TALL);
    s.absarc(S, TALL - S, S, H, 2 * H, false);
    s.lineTo(0, r);
    s.absarc(r, r, r, 2 * H, 3 * H, false);
    return { w, shape: s };
  }
  const round = letter === "O";
  const i = inner / 2 - 0.001;
  const hole = new three.Path();
  addBox(s, [0, 0, w, TALL], round ? [1.08, 1.08, 1.08, 1.08] : [S, 1.08, 1.08, S]);
  addBox(
    hole,
    [INK, INK * 0.92, inner, TALL - INK * 1.84],
    round ? [i, i, i, i] : [0.05, i, i, 0.05],
    true,
  );
  s.holes.push(hole);
  return { w, shape: s };
}

// ---------------------------------------------------------------- the word

/** What the word wants to know. */
interface World {
  value: () => number;
  analyser: () => Listener | null | undefined;
  playing: () => boolean;
  calm: () => boolean;
  held: () => boolean;
}
interface Stack {
  x: number;
  w: number;
  mesh: THREE.InstancedMesh;
  /** The height and the speed of each plate. */
  y: Float32Array;
  v: Float32Array;
  /** How loud its part of the sound is. */
  band: number;
  /** Somebody presses on it, and it tilts. */
  push: number;
  tilt: number;
  tiltV: number;
}

/** Four letters, each a stack of loose plates on a lift, and a floor that shows the sound. */
function buildWord(three: Three, view: HTMLCanvasElement, world: World) {
  const renderer = new three.WebGLRenderer({ canvas: view, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = three.PCFShadowMap;
  const scene = new three.Scene();
  scene.background = new three.Color(BLUE);
  const camera = new three.PerspectiveCamera(22, 1, 1, 120);

  // light
  const room = new three.Scene();
  room.background = new three.Color("#8b9bff");
  const lamp = new three.PlaneGeometry(1, 1);
  for (const [x, y, z, w, h, much] of [
    [-6, 9, 4, 8, 5, 6],
    [9, 5, 2, 3, 9, 3],
    [0, 4, 12, 24, 3, 1.6],
  ]) {
    const color = new three.Color("#fff6e8").multiplyScalar(much);
    const m = new three.Mesh(lamp, new three.MeshBasicMaterial({ color, side: three.DoubleSide }));
    m.position.set(x, y, z);
    m.scale.set(w, h, 1);
    m.lookAt(0, 0, 0);
    room.add(m);
  }
  const maker = new three.PMREMGenerator(renderer);
  scene.environment = maker.fromScene(room, 0.03).texture;
  scene.environmentIntensity = 0.55;
  maker.dispose();
  lamp.dispose();
  const sun = new three.DirectionalLight("#fff5e2", 2.7);
  sun.position.set(-7, 13, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: 1, far: 34 });
  sun.shadow.radius = 3.5;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, new three.HemisphereLight("#ffffff", BLUE, 0.5));

  // what a plate looks like at its height above the floor: quiet is nearly the floor, loud is hot
  const ramp = (
    [
      [0, "#8ea0ff"],
      [0.12, "#dfe0ff"],
      [0.3, "#fff4dc"],
      [0.52, "#ffdc4a"],
      [0.72, "#ff9d1f"],
      [0.86, "#ff5a1c"],
      [1, "#f5203a"],
    ] as const
  ).map(([n, color]) => ({ n, color: new three.Color(color) }));
  const heat = (n: number, out: THREE.Color) => {
    let i = 1;
    while (i < ramp.length - 1 && ramp[i].n < n) i++;
    const [a, b] = [ramp[i - 1], ramp[i]];
    return out.copy(a.color).lerp(b.color, clamp((n - a.n) / (b.n - a.n)));
  };

  // the four stacks
  const plastic = new three.MeshPhysicalMaterial({
    roughness: 0.42,
    clearcoat: 0.35,
    clearcoatRoughness: 0.3,
  });
  const parts = [..."LOUD"].map((letter) => drawLetter(three, letter));
  const gap = 0.17;
  const total = parts.reduce((sum, p) => sum + p.w, 0) + gap * 3;
  const edges: number[][] = [];
  let left = -total / 2;
  const stacks = parts.map(({ w, shape }): Stack => {
    const g = new three.ExtrudeGeometry(shape, {
      depth: THICK - 0.036,
      bevelEnabled: true,
      bevelSize: 0.018,
      bevelThickness: 0.018,
      bevelSegments: 2,
      curveSegments: 14,
    });
    g.translate(-w / 2, -TALL / 2, 0.018);
    g.rotateX(-Math.PI / 2);
    const mesh = new three.InstancedMesh(g, plastic, PLATES + 1);
    mesh.instanceColor = new three.InstancedBufferAttribute(new Float32Array((PLATES + 1) * 3), 3);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    const outline = shape.extractPoints(14);
    for (const line of [outline.shape, ...outline.holes])
      line.forEach((p, i) => {
        const q = line[(i + 1) % line.length];
        edges.push([p.x + left, p.y - TALL / 2, q.x + left, q.y - TALL / 2]);
      });
    const x = left + w / 2;
    left += w + gap;
    return {
      x,
      w,
      mesh,
      y: new Float32Array(PLATES + 1).fill(-3),
      v: new Float32Array(PLATES + 1),
      band: 0,
      push: 0,
      tilt: 0,
      tiltV: 0,
    };
  });

  // the floor: the sound of the last seconds runs outwards from the word, as outlines of it
  const [FW, FH, TW, TH] = [30, 22, 240, 176];
  const field = new Uint16Array(TW * TH);
  for (let j = 0; j < TH; j++)
    for (let i = 0; i < TW; i++) {
      const x = ((i + 0.5) / TW - 0.5) * FW;
      const y = ((j + 0.5) / TH - 0.5) * FH;
      let d = 99;
      for (const [ax, ay, bx, by] of edges) {
        const [ux, uy] = [bx - ax, by - ay];
        const t = clamp(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1));
        d = Math.min(d, Math.hypot(x - ax - ux * t, y - ay - uy * t));
      }
      field[j * TW + i] = three.DataUtils.toHalfFloat(d);
    }
  const far = new three.DataTexture(field, TW, TH, three.RedFormat, three.HalfFloatType);
  far.minFilter = far.magFilter = three.LinearFilter;
  far.needsUpdate = true;
  const past = new Uint8Array(PAST);
  const memory = new three.DataTexture(past, PAST, 1, three.RedFormat, three.UnsignedByteType);
  memory.minFilter = memory.magFilter = three.LinearFilter;
  memory.wrapS = three.RepeatWrapping;
  const ground = new three.ShaderMaterial({
    uniforms: {
      far: { value: far },
      memory: { value: memory },
      head: { value: 0 },
      base: { value: new three.Color(BLUE) },
      glow: { value: new three.Color("#7f95ff") },
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
    fragmentShader: `
        uniform sampler2D far, memory;
        uniform float head;
        uniform vec3 base, glow;
        varying vec2 vUv;
        void main() {
          float d = texture2D(far, vUv).r;
          float wide = .3, n = floor(d / wide), f = fract(d / wide);
          float loud = texture2D(memory, vec2((head - n * 2.6 - 1.) / ${PAST}., .5)).r;
          // each outline is as thick as the sound was loud
          float w = fwidth(d / wide) * 1.2 + .001;
          float thick = loud * .44;
          float line = smoothstep(thick + w, thick - w, abs(f - .5)) * step(.02, loud);
          float fade = exp(-d * .16) * smoothstep(9., 5., d);
          gl_FragColor = vec4(mix(base, glow, line * (.35 + .65 * loud) * fade), 1.);
          #include <colorspace_fragment>
        }`,
  });
  const sheet = new three.PlaneGeometry(FW, FH);
  const floor = new three.Mesh(sheet, ground);
  const shade = new three.Mesh(sheet, new three.ShadowMaterial({ color: "#060d5c", opacity: 0.5 }));
  floor.rotation.x = shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.004;
  shade.receiveShadow = true;
  scene.add(floor, shade);

  // ---- where people point

  const ray = new three.Raycaster();
  const tops = new three.Plane(new three.Vector3(0, 1, 0), 0);
  const at = new three.Vector3();
  /** The letter that is pressed, and how far from its middle. */
  const press = { letter: -1, side: 0 };
  let perUnit = 80;

  // ---- how it moves

  let ratio = Math.min(2, devicePixelRatio);
  let freq = new Uint8Array(0);
  const bands = [0, 0, 0, 0];
  let [base, baseV, head, wrote, energy, quiet] = [-0.02, 0, 0, 0, 0, 0];
  let was = world.value();
  const listen = (dt: number) => {
    const analyser = world.analyser();
    if (!analyser) {
      bands.forEach((band, n) => (bands[n] = Math.max(0, band - dt * 4)));
      return;
    }
    if (freq.length !== analyser.frequencyBinCount)
      freq = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(freq);
    const hz = analyser.context.sampleRate / 2 / freq.length;
    RANGE.forEach(([low, high], n) => {
      const from = Math.max(1, Math.floor(low / hz));
      const upto = Math.min(freq.length - 1, Math.ceil(high / hz));
      let sum = 0;
      for (let i = from; i <= upto; i++) sum += freq[i];
      const now = clamp((sum / (upto - from + 1) / 255 - 0.28) / 0.55);
      bands[n] = now > bands[n] ? now : Math.max(now, bands[n] - dt * 4);
    });
  };
  const sim = (dt: number, calm: boolean) => {
    const v = world.value();
    // the lift under the plates
    const goal = v * PLATES;
    baseV += ((goal - base) * (calm ? 900 : 620) - baseV * (calm ? 60 : 38)) * dt;
    base += baseV * dt;
    stacks.forEach((s, n) => {
      const loud = calm ? 0 : bands[n] * v;
      s.band = loud > s.band ? loud : Math.max(loud, s.band - dt * 5);
      const pressed = press.letter === n ? 1 : 0;
      s.push += (pressed * Math.min(1.1, base * 0.3) - s.push) * (1 - Math.exp(-20 * dt));
      const lean = pressed * press.side * Math.min(0.2, base * 0.03);
      s.tiltV += ((lean - s.tilt) * 700 - s.tiltV * 22) * dt;
      s.tilt += s.tiltV * dt;
      const bottom = (base - s.push - PLATES) * PITCH - THICK + 0.012;
      for (let i = 0; i <= PLATES; i++) {
        // loose plates: they fall, and each lies on the one below
        const over = Math.max(0, i - (PLATES - base));
        const open =
          PITCH * (1 + 0.9 * s.band * clamp(over / 3) * Math.min(1, 9 / Math.max(1, base)));
        const least = i ? s.y[i - 1] + open : bottom;
        if (calm) {
          s.y[i] = least;
          continue;
        }
        // pushed down, they go down with your hand
        s.v[i] -= (goal < base - 1.5 ? 260 : 72) * dt;
        s.y[i] += s.v[i] * dt;
        if (s.y[i] < least) {
          const below = i ? s.v[i - 1] : baseV * PITCH;
          s.v[i] = Math.max(s.v[i], below * (1 + 0.012 * i), ((least - s.y[i]) / dt) * 0.06);
          s.y[i] = least;
        }
        s.v[i] = clamp(s.v[i], -34, 5.5);
      }
    });
  };
  const matrix = new three.Matrix4();
  const turn = new three.Quaternion();
  const place = new three.Vector3();
  const ONE = new three.Vector3(1, 1, 1);
  const Z = new three.Vector3(0, 0, 1);
  const color = new three.Color();
  const pose = () => {
    for (const s of stacks) {
      for (let i = 0; i <= PLATES; i++) {
        // the height of its top, counted in plates
        const n = (s.y[i] + THICK - 0.012) / PITCH;
        place.set(s.x, s.y[i], 0);
        turn.setFromAxisAngle(Z, -s.tilt * clamp(n / 6));
        s.mesh.setMatrixAt(i, matrix.compose(place, turn, ONE));
        s.mesh.setColorAt(i, heat(Math.max(0, n) / PLATES, color));
      }
      s.mesh.instanceMatrix.needsUpdate = true;
      s.mesh.instanceColor!.needsUpdate = true;
    }
  };
  /** Something that changes when anything in the word moves. */
  const state = () =>
    stacks.reduce((sum, s) => s.y.reduce((all, y) => all + y, sum) + s.tilt * 9 + s.push, base);

  return {
    resize() {
      const { clientWidth: w, clientHeight: h } = view;
      const tall = w < 560 && h > w;
      const foot = tall ? 150 : Math.min(70, h * 0.12);
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const see = Math.max(6.1 * (h / (h - foot)), (w < 560 ? 10.9 : 12) / camera.aspect);
      const away = see / 2 / Math.tan((camera.fov * Math.PI) / 360);
      // how far from above we look
      const lift = 0.86;
      camera.position.set(0, 0.95 + Math.sin(lift) * away, Math.cos(lift) * away);
      camera.lookAt(0, 0.95, 0);
      camera.setViewOffset(w, h, 0, Math.round(foot / 2), w, h);
      camera.updateMatrixWorld();
      perUnit = (h / see) * Math.cos(lift);
    },
    tick(time: number) {
      const calm = world.calm();
      const still = world.held();
      const dt = Math.min(0.05, time);
      if (!still) {
        const before = state();
        listen(dt);
        const n = Math.max(1, Math.ceil(dt * 300));
        for (let i = 0; i < n; i++) sim(dt / n, calm);
        // write down how loud it is now
        const v = world.value();
        const stir = Math.min(1, Math.abs(v - was) * 9);
        was = v;
        const sound = (bands[0] * 0.55 + bands[1] * 0.25 + bands[2] * 0.2) * Math.sqrt(v);
        energy = Math.max(calm ? 0 : Math.max(sound, stir), energy - dt * 3.2);
        head += dt * 34;
        while (wrote < head) past[wrote++ % PAST] = Math.round(clamp(energy) * 255);
        memory.needsUpdate = true;
        ground.uniforms.head.value = head;
        const moves = energy > 0 || Math.abs(state() - before) > 2e-4 || Math.abs(baseV) > 0.02;
        quiet = moves ? 0 : quiet + dt;
      }
      pose();
      renderer.render(scene, camera);
      // the floor goes on until the last outline is gone
      return !still && (quiet < PAST / 34 || (!!world.analyser() && world.playing()));
    },
    /** Which letter is at this place on the picture, from -1 to 1, and how far from its middle. */
    find(x: number, y: number) {
      ray.setFromCamera(new three.Vector2(x, y), camera);
      const top = world.value() * PLATES * PITCH;
      // its top, or its side below that
      for (const high of [top, top * 0.67, top * 0.33, 0]) {
        tops.constant = -high;
        if (!ray.ray.intersectPlane(tops, at) || Math.abs(at.z) > TALL / 2 + 0.4) continue;
        const letter = stacks.findIndex((s) => Math.abs(at.x - s.x) < s.w / 2 + 0.1);
        const s = stacks[letter];
        if (s) return { letter, side: clamp((at.x - s.x) / s.w, -0.5, 0.5) };
      }
      return { letter: -1, side: 0 };
    },
    press: (letter: number, side = 0) => void Object.assign(press, { letter, side }),
    /** How many pixels it is from silent to loud. */
    reach: () => PLATES * PITCH * perUnit,
    soften() {
      if (ratio <= 1) return false;
      ratio = Math.max(1, ratio * 0.7);
      return true;
    },
    dispose() {
      renderer.dispose();
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    },
  };
}

// ---------------------------------------------------------------- the component

const STYLE = `
[data-loud] { user-select: none; -webkit-user-select: none; text-align: start; letter-spacing: normal; cursor: grab }
[data-loud][data-held] { cursor: grabbing }
[data-loud] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-loud][data-plain] { cursor: default }
[data-loud][data-plain] > canvas { display: none }
[data-loud] > input { position: absolute; left: 32px; right: 32px; top: 45%; width: calc(100% - 64px); margin: 0; accent-color: ${CREAM}; outline: 0 }
[data-loud]:not([data-plain]) > input { opacity: 0; pointer-events: none }
[data-loud]:has(> input:focus-visible)::after { content: ""; position: absolute; inset: 8px; border-radius: 6px; outline: 3px solid ${CREAM}; pointer-events: none }
[data-loud] > [data-panel] { position: absolute; inset: 0; pointer-events: none; container-type: size }
[data-loud] [data-foot] { position: absolute; left: 32px; right: 32px; bottom: 28px; display: flex; align-items: end; justify-content: space-between; gap: 20px }
[data-loud] p { margin: 0; line-height: 1 }
[data-loud] b { display: block; font-size: 60px; font-weight: 800; line-height: 0.9; letter-spacing: -0.05em; font-variant-numeric: tabular-nums }
[data-loud] p span { display: block; min-height: 1.2em; margin-top: 10px; font-size: 17px; font-weight: 600; line-height: 1.2 }
[data-loud] button { flex: none; display: grid; place-items: center; width: 56px; height: 56px; margin: 0; padding: 0; border: 0; border-radius: 50%; background: ${CREAM}; color: #101a63; cursor: pointer; pointer-events: auto; outline: 0 solid ${CREAM}; outline-offset: 3px; transition: scale 0.15s }
[data-loud] button:hover { scale: 1.05 }
[data-loud] button:active { scale: 0.95 }
[data-loud] button:focus-visible { outline-width: 3px }
[data-loud] svg { width: 24px; height: 24px; fill: currentColor }
[data-loud] [hidden] { display: none }
@container (max-width: 560px) or (max-height: 440px) {
  [data-loud] [data-foot] { left: 24px; right: 24px; bottom: 22px }
  [data-loud] b { font-size: 44px }
  [data-loud] p span { margin-top: 6px; font-size: 16px }
}
@media (prefers-reduced-motion: reduce) { [data-loud] button { transition: none } }
`;
const PLAY = "M7 4.9v14.2c0 .8.9 1.3 1.6.9l11.2-7.1c.6-.4.6-1.4 0-1.8L8.6 4C7.9 3.6 7 4.1 7 4.900Z";
const PAUSE =
  "M6.5 4h3.200a.8.8 0 0 1 .8.8v14.400a.8.8 0 0 1-.8.8H6.500a.8.8 0 0 1-.8-.8V4.800a.8.8 0 0 1 .8-.8Zm7.8 0h3.200a.8.8 0 0 1 .8.8v14.400a.8.8 0 0 1-.8.8h-3.200a.8.8 0 0 1-.8-.8V4.800a.8.8 0 0 1 .8-.8Z";
const STEPS: Record<string, number> = {
  ArrowUp: 0.05,
  ArrowRight: 0.05,
  ArrowDown: -0.05,
  ArrowLeft: -0.05,
  PageUp: 0.2,
  PageDown: -0.2,
  Home: -1,
  End: 1,
};

/** Puts the volume control into `root`. Send it a "refresh" event after you change `options`. */
export function mountLoud(root: HTMLElement, options: LoudOptions): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const style = document.createElement("style");
  style.textContent = STYLE;
  const input = document.createElement("input");
  Object.assign(input, { type: "range", min: "0", max: "1", step: "0.01" });
  const panel = document.createElement("div");
  panel.dataset.panel = "";
  panel.innerHTML = `
    <div data-foot>
      <p aria-hidden="true"><b></b><span></span></p>
      <button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path /></svg></button>
    </div>`;
  root.dataset.loud = "";
  root.setAttribute("role", "group");
  root.prepend(style, input, panel);
  const [big, small] = panel.querySelector("p")!.children;
  const button = panel.querySelector("button")!;
  const icon = panel.querySelector("path")!;

  const volume = () => clamp(options.value);
  /** What it goes back to after it was muted. */
  let before = 0.6;
  const set = (to: number) => {
    const next = clamp(to);
    if (next !== options.value) options.onChange?.(next);
  };
  const slap = () => set(volume() > 0.004 ? 0 : Math.max(0.15, before));

  const stage = createStage(
    root,
    (three, canvas) =>
      buildWord(three, canvas, {
        value: volume,
        analyser: () => options.analyser,
        playing: () => options.playing !== false,
        calm: () => reduced.matches,
        held: () => !!options.paused,
      }),
    (error) => console.warn("Loud is a plain slider, because 3D isn’t available.", error),
  );
  reduced.addEventListener("change", () => stage.wake(), listen);

  /* hands: the top of the word stays under your finger */

  let grab: { id: number; x: number; y: number; from: number; moved: number } | null = null;
  // the pretend hand of a demo points at the whole thing
  const onWord = ({ target, isTrusted }: Event) =>
    target === stage.canvas || (!isTrusted && target === root);
  const letGo = () => {
    grab = null;
    delete root.dataset.held;
    stage.scene?.press(-1);
    stage.wake();
  };
  root.addEventListener(
    "pointerdown",
    (e) => {
      if (options.paused || grab || e.button || !stage.scene || !onWord(e)) return;
      const box = root.getBoundingClientRect();
      const { letter, side } = stage.scene.find(
        ((e.clientX - box.left) / box.width) * 2 - 1,
        1 - ((e.clientY - box.top) / box.height) * 2,
      );
      // beside the word, a finger scrolls the page
      if (e.pointerType === "touch" && letter < 0) return;
      try {
        stage.canvas.setPointerCapture(e.pointerId);
      } catch {
        // the pretend hand has no pointer to hold on to
      }
      grab = { id: e.pointerId, x: e.clientX, y: e.clientY, from: volume(), moved: 0 };
      root.dataset.held = "";
      stage.scene.press(letter, side);
      stage.wake();
    },
    listen,
  );
  root.addEventListener(
    "pointermove",
    (e) => {
      if (!grab || e.pointerId !== grab.id || !stage.scene) return;
      grab.moved = Math.max(grab.moved, Math.hypot(e.clientX - grab.x, e.clientY - grab.y));
      if (grab.moved >= 5) set(grab.from + (grab.y - e.clientY) / stage.scene.reach());
    },
    listen,
  );
  root.addEventListener(
    "pointerup",
    (e) => {
      if (!grab || e.pointerId !== grab.id) return;
      const tapped = grab.moved < 5;
      letGo();
      if (tapped) slap();
    },
    listen,
  );
  root.addEventListener("pointercancel", (e) => e.pointerId === grab?.id && letGo(), listen);
  root.addEventListener(
    "touchmove",
    (e) => {
      if (grab && e.cancelable) e.preventDefault();
    },
    { ...listen, passive: false },
  );

  input.addEventListener(
    "input",
    () => {
      if (!options.paused) set(Number(input.value));
      input.value = String(volume());
    },
    listen,
  );
  input.addEventListener(
    "keydown",
    (e) => {
      if (options.paused || e.ctrlKey || e.metaKey || e.altKey) return;
      const step = STEPS[e.key];
      if (step) set(Math.round((volume() + step) * 20) / 20);
      else if (e.key === "m" || e.key === " " || e.key === "Enter") slap();
      else return;
      e.preventDefault();
    },
    listen,
  );
  button.addEventListener("click", () => options.onPlay?.(!options.playing), listen);

  const read = () => {
    const now = volume();
    if (now > 0.02) before = now;
    const percent = Math.round(now * 100);
    const text = percent ? `${percent}%` : "Muted";
    big.textContent = text;
    small.textContent =
      percent > 85 ? "Go easy on your ears." : percent ? "Push it down." : "Tap to bring it back.";
    input.value = String(now);
    input.ariaLabel = options.label ?? "Volume";
    input.ariaValueText = text;
    button.hidden = !options.onPlay;
    button.ariaLabel = options.playing ? "Pause" : "Play";
    icon.setAttribute("d", options.playing ? PAUSE : PLAY);
    if (options.paused && grab) letGo();
    stage.wake();
  };
  root.addEventListener("refresh", read, listen);
  read();

  return () => {
    signal.abort();
    stage.close();
    for (const node of [style, input, panel]) node.remove();
    for (const name of ["loud", "held"]) delete root.dataset[name];
    root.removeAttribute("role");
  };
}

/* React */

export interface LoudProps extends LoudOptions {
  className?: string;
  style?: CSSProperties;
}

export function Loud({ className, style, ...options }: LoudProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<LoudOptions>(options);

  useEffect(() => mountLoud(root.current!, live.current), []);
  useEffect(() => {
    const { value, onChange, analyser, playing, onPlay, label, paused } = options;
    Object.assign(live.current, { value, onChange, analyser, playing, onPlay, label, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  });

  return (
    <div
      ref={root}
      data-slot="loud"
      className={className}
      style={{
        position: "relative",
        isolation: "isolate",
        boxSizing: "border-box",
        width: "100%",
        aspectRatio: "7 / 5",
        overflow: "hidden",
        background: "#2A48F5",
        color: "#FFF4DC",
        ...style,
      }}
    />
  );
}
