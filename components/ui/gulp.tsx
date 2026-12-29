"use client";

// Gulp from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties } from "react";
import type * as THREE from "three";

export interface GulpFile {
  name: string;
  /** In bytes. */
  size: number;
  /** The file itself. A sample has none. */
  file?: File;
}
export interface GulpOptions {
  /** Sends the file. Call progress with 0 to 1. If it fails, the file is spat out for another try. */
  onUpload: (
    file: GulpFile,
    tools: { progress: (part: number) => void; signal: AbortSignal },
  ) => Promise<unknown>;
  /** Why it doesn’t want a file, written to follow the name of the file, or nothing. */
  check?: (file: GulpFile) => string | null | undefined;
  /** Gets a file that was uploaded. */
  onDone?: (file: GulpFile) => void;
  /** Files that lie there from the start. */
  samples?: GulpFile[];
  /** Eats the first sample by itself, once. */
  autoPlay?: boolean;
  /** Holds everything still. */
  paused?: boolean;
}

type Three = typeof THREE;

const PINK = "#ff9ebd";
const RED = "#f02a14";
const INK = "#5a0a12";

const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const soft = (a: number, b: number, n: number) => {
  const t = clamp((n - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** A file, and how far its upload is. */
interface Job {
  file: GulpFile;
  sample: boolean;
  state: "waiting" | "going" | "sent" | "failed" | "stopped" | "refused";
  /** From 0 to 1. */
  part: number;
  /** Why it failed, or was refused. */
  why: string;
  stop?: AbortController;
}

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

// ---------------------------------------------------------------- the word

/**
 * "gulp" in one stroke, from the mouth to the end. Where a pen would go back over its own line, the tube turns round
 * behind itself.
 */
// prettier-ignore
const LINE = [
  [1.98, 2.5, 1.5], [1.86, 2.44, 1.16], [1.6, 2.24, 0.82], [1.08, 1.8, 0.58], [0.5, 1.56, 0.3], [0.02, 1.2, 0.1], [-0.12, 0.74, 0], [0.08, 0.26, -0.08], [0.52, 0.03, -0.15], [0.96, 0.3, -0.24], [1.14, 0.8, -0.26],
  [1.18, 1.22, -0.24], [1.19, 1.46, 0], [1.19, 1.2, 0.2], [1.19, 0.5, 0.2], [1.18, -0.5, 0.18], [1.02, -1.12, 0.12], [0.5, -1.4, 0], [0.02, -1.12, -0.12], [0.3, -0.7, -0.26], [1.05, -0.42, -0.36], [1.72, 0, -0.32],
  [2.06, 0.7, -0.26], [2.13, 1.22, -0.22], [2.14, 1.46, 0], [2.14, 1.18, 0.2], [2.16, 0.55, 0.2], [2.4, 0.1, 0.12], [2.76, 0.03, 0], [3.1, 0.35, -0.12], [3.24, 0.85, -0.22],
  [3.26, 1.22, -0.22], [3.27, 1.46, 0], [3.27, 1.18, 0.2], [3.29, 0.5, 0.2], [3.5, 0.08, 0.08], [3.88, 0.16, -0.12], [4.34, 0.82, -0.28], [4.8, 1.68, -0.26], [4.92, 2.4, -0.1], [4.6, 2.86, 0.06], [4.26, 2.5, 0.18],
  [4.17, 1.7, 0.24], [4.18, 0.75, 0.22], [4.4, 0.14, 0.12], [4.82, 0.1, -0.02], [5.2, 0.5, -0.16], [5.42, 1.02, -0.24],
  [5.48, 1.26, -0.22], [5.5, 1.48, 0], [5.5, 1.2, 0.22], [5.5, 0.2, 0.22], [5.5, -1.0, 0.18], [5.5, -1.38, -0.04], [5.5, -1.02, -0.26], [5.5, 0, -0.28], [5.52, 0.8, -0.26],
  [5.78, 1.36, -0.12], [6.3, 1.54, 0], [6.8, 1.22, 0.06], [6.96, 0.74, 0.06], [6.78, 0.26, 0.04], [6.32, 0.01, 0], [5.85, 0.08, -0.04], [5.52, 0.22, -0.12],
];
/** Rings along the tube, down the throat and over the lip, and the points of each ring. */
const N = 460;
const INNER = 9;
const LIP = 6;
const M = 30;
/** How thick the empty tube is, and the middle of the word. */
const FAT = 0.27;
const MID = 3.42;
/** Half of a file card, and its folded corner. */
const [W, H, CUT] = [0.5, 0.63, 0.24];

const weigh = (n: number) => {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  return n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`;
};
const kindOf = (name: string) =>
  (name.includes(".") ? name.split(".").pop()! : "file").slice(0, 4).toUpperCase();

/** What the word wants to know, and what it says. */
interface World {
  jobs: Job[];
  face: string;
  calm: () => boolean;
  held: () => boolean;
  autoPlay: () => boolean;
  /** Why it doesn’t want a file. */
  reason: (job: Job) => string;
  /** Starts the upload, or refuses the file. */
  start: (job: Job) => void;
  tell: (text: string, bad?: boolean) => void;
  /** It is through with this file. */
  over: (job: Job) => void;
  /** The percentages go in here. */
  pills: HTMLElement;
  /** The pixels at the bottom that the words need. */
  foot: () => number;
}
interface Item {
  id: number;
  /** A file that is still over the page has none. */
  job?: Job;
  phase: "tray" | "held" | "fly" | "in" | "back" | "done" | "drop" | "gone";
  /** The seconds in this phase. Less than 0 is waiting for its turn. */
  t: number;
  /** How far down it is, how much it swells the tube, and how much it can. */
  shown: number;
  amp: number;
  fat: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  from: THREE.Vector3;
  turn: number;
  spin: number;
  lift: number;
  card: THREE.Group;
  pill: HTMLElement;
  paint: () => void;
  free: () => void;
}

/** One rubber tube that spells gulp, with an open end that eats files. */
function buildTube(three: Three, view: HTMLCanvasElement, world: World) {
  const renderer = new three.WebGLRenderer({ canvas: view, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = three.PCFShadowMap;
  const scene = new three.Scene();
  const camera = new three.PerspectiveCamera(26, 1, 1, 80);
  const v3 = (x = 0, y = 0, z = 0) => new three.Vector3(x, y, z);

  // what the rubber reflects: a pink room with a few soft lamps
  const room = new three.Scene();
  room.background = new three.Color("#c4637f");
  for (const [x, y, z, w, h, much] of [
    [-5, 9, 7, 7, 3.4, 9],
    [6, 7, 8, 1.4, 6, 5],
    [0, -9, 5, 16, 3, 1.3],
    [-12, 0, 3, 1.4, 9, 2.6],
  ]) {
    const color = new three.Color("#fff4ee").multiplyScalar(much);
    const m = new three.Mesh(
      new three.PlaneGeometry(w, h),
      new three.MeshBasicMaterial({ color, side: three.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  }
  const maker = new three.PMREMGenerator(renderer);
  scene.environment = maker.fromScene(room, 0.025).texture;
  scene.environmentIntensity = 0.62;
  maker.dispose();
  const sun = new three.DirectionalLight("#fff3ea", 2.3);
  sun.position.set(-0.6, 7.2, 14);
  sun.target.position.set(MID, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 1, far: 34 });
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.03;
  const wall = new three.Mesh(
    new three.PlaneGeometry(80, 60),
    new three.ShadowMaterial({ color: "#a3123f", opacity: 0.34 }),
  );
  wall.position.z = -0.95;
  wall.receiveShadow = true;
  scene.add(sun, sun.target, new three.HemisphereLight("#ffffff", PINK, 0.55), wall);

  // ---- the tube

  const line = new three.CatmullRomCurve3(
    LINE.map(([x, y, z]) => v3(x, y, z)),
    false,
    "centripetal",
  );
  line.arcLengthDivisions = 1600;
  const long = line.getLength();
  const step = long / (N - 1);
  const smooth = (points: THREE.Vector3[], times: number) => {
    for (let k = 0; k < times; k++)
      for (let i = 1; i < N - 1; i++)
        points[i]
          .multiplyScalar(0.5)
          .addScaledVector(points[i - 1], 0.25)
          .addScaledVector(points[i + 1], 0.25);
    return points;
  };
  const base = smooth(line.getSpacedPoints(N - 1), 26);
  // the same line with its bends pulled out: a full tube can't turn as tightly
  const lazy = smooth(
    base.map((v) => v.clone()),
    420,
  );
  const rings = INNER + LIP + N + 1;
  const [pos, nor, col] = [0, 0, 0].map(() => new Float32Array(rings * M * 3));
  const ids: number[] = [];
  for (let i = 0; i < rings - 1; i++)
    for (let j = 0; j < M; j++) {
      const a = i * M + j;
      const b = i * M + ((j + 1) % M);
      ids.push(a, a + M, b, b, a + M, b + M);
    }
  const skin = new three.BufferGeometry();
  for (const [name, list] of Object.entries({ position: pos, normal: nor, color: col }))
    skin.setAttribute(name, new three.BufferAttribute(list, 3).setUsage(three.DynamicDrawUsage));
  skin.setIndex(ids);
  const tube = new three.Mesh(
    skin,
    new three.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.36,
      clearcoat: 1,
      clearcoatRoughness: 0.13,
      side: three.DoubleSide,
    }),
  );
  tube.castShadow = tube.receiveShadow = true;
  tube.frustumCulled = false;
  scene.add(tube);

  // ---- the file cards: paper with one corner folded

  const sheet = new three.Shape();
  const c = 0.08;
  sheet.moveTo(-W + c, -H);
  sheet.lineTo(W - c, -H);
  sheet.quadraticCurveTo(W, -H, W, -H + c);
  sheet.lineTo(W, H - CUT);
  sheet.lineTo(W - CUT, H);
  sheet.lineTo(-W + c, H);
  sheet.quadraticCurveTo(-W, H, -W, H - c);
  sheet.lineTo(-W, -H + c);
  sheet.quadraticCurveTo(-W, -H, -W + c, -H);
  const slab = new three.ExtrudeGeometry(sheet, {
    depth: 0.05,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    bevelSegments: 3,
  });
  const print = new three.ShapeGeometry(sheet);
  const { position: at2, uv } = print.attributes;
  for (let i = 0; i < at2.count; i++)
    uv.setXY(i, (at2.getX(i) + W) / (2 * W), (at2.getY(i) + H) / (2 * H));
  const flap = new three.Shape();
  flap.moveTo(W - CUT, H);
  flap.lineTo(W - CUT + 0.02, H - CUT + 0.05);
  flap.quadraticCurveTo(W - CUT + 0.02, H - CUT + 0.01, W - CUT + 0.06, H - CUT + 0.01);
  flap.lineTo(W, H - CUT);
  const fold = new three.ExtrudeGeometry(flap, { depth: 0.02, bevelEnabled: false });
  const paper = new three.MeshStandardMaterial({
    color: "#fff6f1",
    roughness: 0.75,
    emissive: "#fff6f1",
    emissiveIntensity: 0.12,
  });

  const items: Item[] = [];
  let count = 0;
  const make = (job: Job | undefined, at: THREE.Vector3, phase: Item["phase"]): Item => {
    const file = job?.file ?? { name: "file", size: 0 };
    const sketch = document.createElement("canvas");
    [sketch.width, sketch.height] = [400, 504];
    const map = new three.CanvasTexture(sketch);
    map.colorSpace = three.SRGBColorSpace;
    map.anisotropy = 8;
    const front = new three.MeshStandardMaterial({
      map,
      roughness: 0.75,
      emissive: "#ffffff",
      emissiveMap: map,
      emissiveIntensity: 0.2,
    });
    const corner = new three.MeshStandardMaterial({ roughness: 0.6 });
    const [back, page, edge] = [
      new three.Mesh(slab, paper),
      new three.Mesh(print, front),
      new three.Mesh(fold, corner),
    ];
    page.position.z = 0.0635;
    edge.position.z = 0.066;
    back.castShadow = back.receiveShadow = page.receiveShadow = true;
    const card = new three.Group();
    card.add(back, page, edge);
    scene.add(card);
    const pill = document.createElement("span");
    world.pills.append(pill);
    const paint = () => {
      const failed = job?.state === "failed";
      const pen = sketch.getContext("2d")!;
      const font = (weight: number, size: number) =>
        (pen.font = `${weight} ${size}px ${world.face}`);
      pen.fillStyle = "#fff6f1";
      pen.fillRect(0, 0, 400, 504);
      pen.fillStyle = failed ? RED : INK;
      const kind = kindOf(file.name);
      let size = 146;
      font(850, size);
      while (pen.measureText(kind).width > 326) font(850, (size -= 4));
      pen.fillText(kind, 34, 268);
      let name = file.name.replace(/\.[^.]+$/, "") || file.name;
      font(700, 46);
      if (pen.measureText(name).width > 330) {
        while (pen.measureText(`${name}…`).width > 330) name = name.slice(0, -1);
        name += "…";
      }
      pen.fillText(name, 36, 400);
      pen.globalAlpha = 0.78;
      font(600, 42);
      pen.fillText(failed ? "Try again" : job ? weigh(file.size) : "", 36, 456);
      pen.globalAlpha = 1;
      corner.color.set(failed ? RED : "#ffc9cf");
      map.needsUpdate = true;
    };
    paint();
    const item: Item = {
      id: count++,
      job,
      phase,
      t: 0,
      shown: 0,
      amp: 0,
      fat: clamp(0.15 + 0.033 * Math.log2(1 + file.size / 1e6), 0.15, 0.4),
      pos: at.clone(),
      vel: v3(),
      from: v3(),
      turn: 0,
      spin: 0,
      lift: 0,
      card,
      pill,
      paint,
      free() {
        scene.remove(card);
        for (const one of [map, front, corner]) one.dispose();
        pill.remove();
        items.splice(items.indexOf(item), 1);
      },
    };
    items.push(item);
    return item;
  };
  // also after the graphics card was gone: then some of them are on their way
  world.jobs.forEach((job, i) => {
    const going = job.state === "going" || job.state === "sent";
    const item = make(job, v3(MID + (i - 1.5) * 1.3, -7 - i * 0.6, 0.3), going ? "in" : "tray");
    item.shown = going ? Math.min(0.96, job.part) : 0;
  });

  // ---- the bubble that comes up when a file has gone down

  const film = new three.MeshPhysicalMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0.4,
    roughness: 0.04,
    clearcoat: 1,
    envMapIntensity: 2.4,
    depthWrite: false,
  });
  const check = new three.CatmullRomCurve3(
    [
      [-0.17, 0.01],
      [-0.06, -0.12],
      [-0.045, -0.12],
      [0.18, 0.13],
    ].map(([x, y]) => v3(x, y)),
    false,
    "catmullrom",
    0.1,
  );
  const bubble = new three.Group();
  bubble.add(
    new three.Mesh(
      new three.TubeGeometry(check, 40, 0.05, 14),
      new three.MeshStandardMaterial({ color: "#ffffff", roughness: 0.4 }),
    ),
    new three.Mesh(new three.SphereGeometry(0.42, 40, 28), film),
  );
  bubble.visible = false;
  scene.add(bubble);
  const bead = new three.SphereGeometry(0.05, 12, 8);
  const drops = Array.from({ length: 9 }, () => {
    const m = new three.Mesh(bead, film);
    m.visible = false;
    scene.add(m);
    return m;
  });

  // ---- the shape of the word

  const p = base.map((v) => v.clone());
  const [T, A, B, axis, last, bow] = [v3(), v3(), v3(), v3(), v3(), v3()];
  const q = new three.Quaternion();
  const mouth = p[0].clone();
  /** Where the mouth points. */
  const way = v3(0, 1);
  const lean = v3();
  const leanV = v3();
  let clock = 0;
  /** How far the mouth is open, less than 0 is shut tight. */
  let open = 0.3;
  let openV = 0;
  /** It shakes its head. */
  let no = 0;
  /** Where the burp is on its way up. */
  let burp = -1;
  /** The mouse is on a lump. */
  let squeeze = 0;
  const rgb = (tone: string) => new three.Color(tone).toArray();
  const [red, pale, dark] = [rgb(RED), rgb("#ffcdb8"), rgb("#3d0208")];
  const cos = Array.from({ length: M }, (_, j) => Math.cos((j / M) * Math.PI * 2));
  const sin = Array.from({ length: M }, (_, j) => Math.sin((j / M) * Math.PI * 2));
  /** Where along the tube a lump is. */
  const along = (item: Item) => mix(0.55, long - 0.75, item.shown);
  const ringOf = (item: Item) => p[clamp(Math.round(along(item) / step), 0, N - 1)];

  const build = () => {
    const calm = world.calm();
    const lumps = items.filter((i) => i.amp > 0.004).map((i) => ({ ...i, s: along(i) }));
    for (let i = 0; i < N; i++) {
      const s = i * step;
      const w = s < 3.4 ? (1 - s / 3.4) ** 2 : 0;
      p[i].copy(base[i]).addScaledVector(lean, w);
      if (no > 0 && w) p[i].x += Math.sin(no * 34) * no * 0.32 * w;
      let [front, stiff] = [0, 0];
      for (const l of lumps) {
        const d = s - l.s;
        front += Math.min(1, l.amp * 7) * (0.42 + l.amp * 0.5) * Math.exp(-((d / 0.75) ** 2));
        const wide = Math.exp(-((d / (0.62 + l.amp * 1.3)) ** 4));
        stiff = Math.max(stiff, Math.min(1, l.amp * 3.2) * wide);
      }
      if (stiff) p[i].addScaledVector(lazy[i], stiff).addScaledVector(base[i], -stiff);
      p[i].z += front;
      if (!calm) {
        p[i].x += Math.sin(clock * 1.1 + s * 0.35) * 0.012;
        p[i].y += Math.sin(clock * 0.9 + s * 0.3) * 0.016;
      }
    }
    T.copy(p[1]).sub(p[0]).normalize();
    way.copy(T).negate();
    A.set(0, 0, 1).cross(T).normalize();
    last.copy(T);
    /** One ring of points: which row, round which point, how far back, how big and how dark. */
    const ring = (row: number, i: number, back: number, scale: number, shade: number) => {
      const s = i * step;
      const o = p[i];
      B.copy(T).cross(A).normalize();
      // which way the tube curves here, and how much
      const near = clamp(i, 7, N - 8);
      bow
        .copy(p[near + 7])
        .add(p[near - 7])
        .addScaledVector(p[near], -2)
        .divideScalar((7 * step) ** 2);
      const [ba, bb] = [bow.dot(A), bow.dot(B)];
      const lip =
        open >= 0
          ? open * 0.34 * Math.exp(-((s / 0.5) ** 2))
          : open * 0.24 * Math.exp(-((s / 0.26) ** 2));
      const breath = calm ? 0 : Math.sin(clock * 1.7 - s * 0.55) * 0.006;
      const wave = burp >= 0 ? 0.13 * Math.exp(-(((s - burp) / 0.55) ** 2)) : 0;
      const close = lumps.filter((l) => Math.abs(s - l.s) < 3 * (0.3 + l.fat * 0.95));
      for (let j = 0; j < M; j++) {
        const [cx, cy] = [cos[j], sin[j]];
        let r = FAT + lip + breath + wave;
        let grown = wave * 0.8;
        for (const l of close) {
          // a file inside: flat sides and corners, longer than it is wide
          const d = (s - l.s) / (0.3 + l.fat * 0.95);
          const bell = Math.exp(-(d ** 4));
          const edge = (Math.abs(cx) ** 5 + Math.abs(cy) ** 5) ** -0.2;
          const more = l.amp * bell * (edge * 1.12 - 0.12 + squeeze * 0.12);
          grown += more;
          // the tube is squeezed shut behind it
          r += more - 0.07 * Math.exp(-(((d + 1.7) / 0.5) ** 2)) * clamp(l.amp * 5);
        }
        // on the inside of a bend there is less room
        const tight = (ba * cx + bb * cy) * r;
        if (tight > 0.45) r *= (0.45 + 0.45 * (1 - Math.exp(-(tight - 0.45) / 0.45))) / tight;
        r *= scale;
        const k = (row * M + j) * 3;
        pos[k] = o.x + (A.x * cx + B.x * cy) * r - T.x * back;
        pos[k + 1] = o.y + (A.y * cx + B.y * cy) * r - T.y * back;
        pos[k + 2] = o.z + (A.z * cx + B.z * cy) * r - T.z * back;
        // stretched rubber turns pale
        const u = clamp(grown * 1.75) ** 0.85 * 0.86;
        for (let n = 0; n < 3; n++) col[k + n] = mix(mix(red[n], pale[n], u), dark[n], shade);
      }
    };
    /** Goes on to this point, without twisting. */
    const turnTo = (i: number) => {
      T.copy(p[Math.min(N - 1, i + 1)])
        .sub(p[Math.max(0, i - 1)])
        .normalize();
      axis.copy(last).cross(T);
      const n = axis.length();
      if (n > 1e-5)
        A.applyQuaternion(q.setFromAxisAngle(axis.divideScalar(n), Math.asin(clamp(n))));
      A.addScaledVector(T, -A.dot(T)).normalize();
      last.copy(T);
    };
    const [startA, startT] = [A.clone(), T.clone()];
    // inside: first walk down the throat, then make it from deep to shallow
    const deep = Math.round(1.3 / step);
    const throat: THREE.Vector3[][] = [];
    for (let i = 0; i <= deep; i++) {
      turnTo(i);
      throat.push([A.clone(), T.clone()]);
    }
    const goTo = (i: number) => {
      A.copy(throat[i][0]);
      T.copy(throat[i][1]);
    };
    for (let r = 0; r < INNER; r++) {
      const i = Math.round(deep * (1 - r / (INNER - 0.4)));
      goTo(i);
      ring(r, i, 0, r ? 0.74 : 0.001, clamp(0.35 + i * step * 1.5));
    }
    goTo(0);
    for (let r = 0; r < LIP; r++) {
      const g = ((r + 0.5) / LIP) * Math.PI;
      ring(INNER + r, 0, Math.sin(g) * 0.075, 0.87 - Math.cos(g) * 0.15, 0.22 * (1 - r / LIP));
    }
    // outside
    A.copy(startA);
    T.copy(startT);
    last.copy(startT);
    for (let i = 0; i < N; i++) {
      turnTo(i);
      const end = clamp((long - i * step) / FAT);
      ring(INNER + LIP + i, i, 0, Math.sqrt(1 - (1 - end) ** 2), 0);
    }
    ring(rings - 1, N - 1, 0, 0.001, 0);
    // which way each point faces
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < M; j++) {
        const k = (i * M + j) * 3;
        const u = (Math.min(rings - 1, i + 1) * M + j) * 3;
        const d = (Math.max(0, i - 1) * M + j) * 3;
        const l = (i * M + ((j + 1) % M)) * 3;
        const r = (i * M + ((j + M - 1) % M)) * 3;
        const ax = pos[u] - pos[d];
        const ay = pos[u + 1] - pos[d + 1];
        const az = pos[u + 2] - pos[d + 2];
        const bx = pos[l] - pos[r];
        const by = pos[l + 1] - pos[r + 1];
        const bz = pos[l + 2] - pos[r + 2];
        const x = by * az - bz * ay;
        const y = bz * ax - bx * az;
        const z = bx * ay - by * ax;
        const n = Math.hypot(x, y, z) || 1;
        nor[k] = -x / n;
        nor[k + 1] = -y / n;
        nor[k + 2] = -z / n;
      }
    for (const one of Object.values(skin.attributes)) one.needsUpdate = true;
    mouth.copy(p[0]);
  };

  // ---- where people point

  const ray = new three.Raycaster();
  const glass = new three.Plane(new three.Vector3(0, 0, 1), -1.25);
  const tmp = v3();
  /** Where a place on the picture is, in front of the word. */
  const place = (x: number, y: number, out: THREE.Vector3) => {
    ray.setFromCamera(new three.Vector2(x, y), camera);
    ray.ray.intersectPlane(glass, out);
    return out;
  };
  /** Where a point is on the picture, in pixels. */
  const screen = (v: THREE.Vector3): [number, number] => {
    tmp.copy(v).project(camera);
    return [((tmp.x + 1) / 2) * view.clientWidth, ((1 - tmp.y) / 2) * view.clientHeight];
  };
  /** How many pixels one step is. */
  const unit = () =>
    view.clientHeight / (2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360));
  const cardAt = (x: number, y: number) => {
    place(x, y, tmp);
    const cards = items.filter((i) => i.phase === "tray");
    const hit = ray.intersectObjects(
      cards.map((i) => i.card),
      true,
    )[0];
    return cards.find((i) => i.card === hit?.object.parent);
  };
  const lumpAt = (x: number, y: number) =>
    items.find((i) => {
      if (i.phase !== "in" || i.job?.state !== "going") return false;
      const [a, b] = screen(ringOf(i));
      const far = Math.hypot(
        a - ((x + 1) / 2) * view.clientWidth,
        b - ((1 - y) / 2) * view.clientHeight,
      );
      return far < Math.max(26, unit() * (FAT + i.amp + 0.12));
    });
  const hand = v3(0, 0, 1.25);
  let held: Item | undefined;
  let hover: Item | undefined;
  let ghost: Item | undefined;
  /** The hand has moved, so it isn’t a tap. */
  let pulled = false;
  let touched = false;

  // ---- how it eats

  const eat = (item: Item) => {
    const job = item.job!;
    if (job.state === "waiting" || job.state === "failed") world.start(job);
    if (job.state === "refused") {
      no = 1;
      item.phase = job.sample ? "tray" : "drop";
      item.t = 0;
      item.vel.set(1.5, 3.4, 0);
      item.spin = -5;
      world.tell(`${job.file.name} ${job.why}`, true);
      world.over(job);
      return;
    }
    Object.assign(item, { phase: "fly", t: 0, shown: 0, amp: 0 });
    item.paint();
    item.from.copy(item.pos);
    world.tell(`${job.file.name} is going down.`);
  };
  const pull = (item: Item, to: THREE.Vector3, k: number, d: number, dt: number) => {
    item.vel.addScaledVector(tmp.copy(to).sub(item.pos), k * dt).multiplyScalar(Math.exp(-d * dt));
    item.pos.addScaledVector(item.vel, dt);
  };
  const [want, goal, bend] = [v3(), v3(), v3()];
  /** Seconds that it is shut, that it burps, and since the bubble came up. */
  let [snap, burps, rise] = [0, 0, -1];
  let waited = 0;
  /** How big the cards are. They are bigger in a tall box, as on a phone. */
  let big = 1;

  const moveMouth = (dt: number, calm: boolean) => {
    // it reaches for food, and turns away from what it can't have
    let near = held ?? ghost ?? items.find((i) => i.phase === "fly");
    let gape = 0.3;
    want.set(0, 0, 0);
    if (near) {
      const flies = near.phase === "fly";
      const bad = !flies && near.job && world.reason(near.job);
      tmp.copy(near.pos).sub(base[0]);
      const keen = flies ? 1 : soft(5.2, 1.2, tmp.length());
      if (bad) {
        want
          .copy(tmp)
          .setLength(0.75 * keen)
          .negate();
        gape = mix(0.3, -0.75, keen);
      } else {
        want
          .copy(tmp)
          .multiplyScalar((flies ? 0.34 : 0.42) * keen)
          .clampLength(0, 1.35);
        gape = mix(0.3, 1.25, keen);
      }
      if (near === held && !bad && pulled && near.pos.distanceTo(mouth) < 0.85) {
        const food = near;
        held = near = undefined;
        eat(food);
      }
    }
    if (items.some((i) => i.phase === "back" && i.shown < 0.14)) gape = 1.2;
    if (burps > 0) {
      gape = 0.85;
      burps -= dt;
    }
    if (snap > 0) {
      gape = -0.8;
      snap -= dt;
    }
    openV += ((gape - open) * 260 - openV * (calm ? 34 : 17)) * dt;
    open = clamp(open + openV * dt, -0.95, 1.7);
    leanV
      .addScaledVector(tmp.copy(want).sub(lean), 120 * dt)
      .multiplyScalar(Math.exp(-(calm ? 24 : 9.5) * dt));
    lean.addScaledVector(leanV, dt);
    no = calm ? 0 : Math.max(0, no - dt * 1.7);
  };

  const moveItem = (i: Item, slot: number, many: number, dt: number, calm: boolean) => {
    const gap = Math.min(1.36 * big, 7.4 / Math.max(1, many));
    const x = MID + (slot - (many - 1) / 2) * gap;
    const { job } = i;
    const name = job?.file.name;
    i.t += dt;
    const up = hover === i && i.phase === "tray" ? 1 : 0;
    i.lift += (up - i.lift) * (1 - Math.exp(-12 * dt));
    if (i.phase === "tray") {
      goal.set(x, -3.02 - (big - 1) * 1.6 + i.lift * 0.16, 0.1 + i.lift * 0.5);
      pull(i, goal, 70, 9, dt);
      const rest = (slot % 2 ? -0.05 : 0.06) * (1 - i.lift);
      i.spin += ((rest - i.turn) * 60 - i.spin * 8) * dt;
      i.turn += i.spin * dt;
    } else if (i.phase === "held") {
      // several files wait for their turn at the mouth
      if (i !== held && i !== ghost && i.t >= 0) return eat(i);
      pull(i, i === held || i === ghost ? hand : i.pos, 420, 26, dt);
      i.turn += (clamp(-i.vel.x * 0.05, -0.6, 0.6) - i.turn) * (1 - Math.exp(-14 * dt));
      i.spin = 0;
    } else if (i.phase === "fly") {
      // up in an arc, thinner and longer, and in
      const n = clamp(i.t / (calm ? 0.05 : 0.62));
      const e = n * n * (3 - 2 * n) * mix(n, 1, 0.3);
      bend.copy(mouth).addScaledVector(way, 1.5);
      goal.copy(mouth).addScaledVector(way, -0.35);
      i.pos
        .copy(i.from)
        .multiplyScalar((1 - e) ** 2)
        .addScaledVector(bend, 2 * (1 - e) * e)
        .addScaledVector(goal, e * e);
      i.turn = mix(i.turn, Math.atan2(way.y, way.x) - Math.PI / 2, soft(0.35, 0.95, n));
      if (n < 1) return;
      Object.assign(i, { phase: "in", t: 0, shown: 0 });
      snap = 0.2;
      leanV.addScaledVector(way, -3);
    } else if (i.phase === "in") {
      i.amp += (i.fat - i.amp) * (1 - Math.exp(-13 * dt));
      if (job!.state === "failed" || job!.state === "stopped") {
        i.phase = "back";
        i.t = 0;
        return;
      }
      const sent = job!.state === "sent";
      const to = sent ? 1 : Math.min(0.96, job!.part);
      // it goes down in swallows
      const push = calm ? 1 : 0.45 + 1.1 * Math.sin(i.t * 4.2) ** 2;
      i.shown += clamp(to - i.shown, 0, 0.3 * push * dt);
      if (sent && i.shown > 0.995) {
        i.phase = "done";
        i.t = 0;
      }
    } else if (i.phase === "back") {
      i.shown -= dt * mix(0.5, 1.5, soft(0, 0.4, i.t));
      if (i.shown > 0 && i.t < 3) return;
      const failed = job!.state === "failed";
      i.shown = i.amp = i.t = 0;
      i.pos.copy(mouth).addScaledVector(way, 0.4);
      i.vel
        .copy(way)
        .multiplyScalar(calm ? 0 : 15)
        .add(tmp.set(4, 0, 3));
      i.spin = calm ? 0 : -13;
      i.phase = failed || job!.sample ? "tray" : "drop";
      leanV.addScaledVector(way, -7);
      i.paint();
      world.tell(failed ? `${name} ${job!.why}` : `${name} was stopped.`, failed);
      if (!failed) world.over(job!);
    } else if (i.phase === "done") {
      i.amp = i.fat * (1 - soft(0, 0.45, i.t));
      if (i.t > 0.3 && i.t - dt <= 0.3) burp = long;
      if (i.t < 0.45) return;
      i.phase = "gone";
      world.tell(`${name} is uploaded.`);
      if (!job!.sample) world.over(job!);
    } else if (i.phase === "drop") {
      i.vel.y -= 26 * dt;
      i.pos.addScaledVector(i.vel, dt);
      i.turn += i.spin * dt;
      if (i.pos.y < -12) i.phase = "gone";
    } else if (!job?.sample) {
      i.free();
    } else if (i.t > 2.2) {
      // a sample comes back
      Object.assign(i, { phase: "tray", t: 0, lift: 0, turn: 0.4, spin: 0, shown: 0, amp: 0 });
      i.pos.set(x, -7, 0.3);
      i.vel.set(0, 0, 0);
      world.over(job);
    }
  };

  const moveBubble = (dt: number, calm: boolean) => {
    if (burp >= 0) {
      burp -= dt * (calm ? 1e4 : mix(26, 46, 1 - burp / long));
      if (burp < 0) {
        burp = -1;
        burps = 0.42;
        rise = 0;
        leanV.addScaledVector(way, 5);
      }
    }
    if (rise < 0) return;
    rise += dt;
    const pop = 1.75;
    const k = soft(0, 0.4, rise);
    const { x, y, z } = base[0];
    const wobble = calm ? 0 : Math.sin(rise * 15) * 0.13 * Math.exp(-rise * 2.4);
    const size = 0.25 + 0.75 * k;
    bubble.visible = rise < pop;
    bubble.position.set(
      x + 0.75 * k + rise * 0.2,
      y + 0.05 * k + Math.sin(rise * 2.6) * 0.1,
      z + 0.5 * k,
    );
    bubble.scale.set(size * (1 + wobble), size * (1 - wobble), size);
    // it bursts into drops
    const g = rise - pop;
    const far = 0.42 + (1 - (1 - clamp(g / 0.34)) ** 3) * 0.42;
    drops.forEach((m, n) => {
      const a = (n / drops.length) * Math.PI * 2 + 0.3;
      m.visible = g > 0 && g < 0.34 && !calm;
      m.position.copy(bubble.position).add(tmp.set(Math.cos(a) * far, Math.sin(a) * far, 0));
      m.scale.setScalar(Math.max(0.01, 1 - g / 0.34));
    });
    if (g > 0.4) rise = -1;
  };

  const move = (dt: number, calm: boolean) => {
    clock += dt;
    if (world.autoPlay() && !touched && (waited += dt) > 1.5) {
      touched = true;
      const one = items.find((i) => i.phase === "tray" && i.job?.sample);
      if (one) eat(one);
    }
    moveMouth(dt, calm);
    const tray = items.filter((i) => i.phase === "tray" || (i.job?.sample && i.phase !== "gone"));
    for (const i of [...items]) moveItem(i, tray.indexOf(i), tray.length, dt, calm);
    moveBubble(dt, calm);
  };
  const show = () => {
    for (const i of items) {
      i.card.visible = ["tray", "held", "fly", "drop"].includes(i.phase);
      if (i.card.visible) {
        const n = i.phase === "fly" ? soft(0.3, 1, i.t / 0.62) : 0;
        const size = mix(0.92, 1.1, clamp((i.fat - 0.15) / 0.25)) * big * mix(1, 0.4, n);
        i.card.position.copy(i.pos);
        i.card.scale.set(size, size * (1 + Math.sin(n * Math.PI) * 0.7), 1);
        i.card.rotation.set(
          clamp(-i.vel.y * 0.03, -0.5, 0.5) - i.lift * 0.12,
          clamp(i.vel.x * 0.05, -0.7, 0.7),
          i.turn,
        );
      }
      const on = i.phase === "in";
      i.pill.style.opacity = on ? "1" : "0";
      if (!on) continue;
      const { x, y, z } = ringOf(i);
      const [left, top] = screen(goal.set(x, y, z + FAT + i.amp));
      // two lumps in the same place: one number above the other
      const twin = items.find(
        (k) => k !== i && k.phase === "in" && Math.abs(along(k) - along(i)) < 0.75,
      );
      const size = unit();
      const down = top + (twin ? size * 0.24 * (twin.id > i.id ? -1 : 1) : 0);
      i.pill.textContent = `${Math.round(i.shown * 100)}%`;
      i.pill.style.fontSize = `${size * (FAT + i.amp) * (twin ? 0.52 : 0.72)}px`;
      i.pill.style.transform = `translate(${left}px, ${down}px) translate(-50%, -50%)`;
    }
  };
  /** If something is still on its way. */
  const busy = () =>
    rise >= 0 ||
    burp >= 0 ||
    burps > 0 ||
    Math.abs(openV) + leanV.length() > 0.004 ||
    items.some((i) => i.phase !== "tray" || i.vel.length() + Math.abs(i.spin) > 0.004);

  let ratio = Math.min(2, devicePixelRatio);
  return {
    resize() {
      const { clientWidth: w, clientHeight: h } = view;
      const foot = Math.min(world.foot(), h * 0.5);
      big = w < 560 && h > w ? 1.38 : 1;
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const see = Math.max(7.65 * (h / (h - foot)), 8.15 / camera.aspect);
      camera.position.set(MID, 0, see / 2 / Math.tan((camera.fov * Math.PI) / 360));
      camera.setViewOffset(w, h, 0, Math.round((0.32 * h) / see + foot / 2), w, h);
      camera.updateMatrixWorld();
    },
    tick(time: number) {
      const still = world.held();
      const calm = world.calm();
      const dt = Math.min(0.05, time);
      if (!still) for (let n = 0; n < 3; n++) move(dt / 3, calm);
      build();
      show();
      renderer.render(scene, camera);
      // it always breathes a little
      return !still && (!calm || busy());
    },
    /** Takes hold of a card at this place on the picture, from -1 to 1. */
    grab(x: number, y: number) {
      const item = cardAt(x, y);
      if (!item) return false;
      held = item;
      touched = true;
      pulled = false;
      item.phase = "held";
      item.t = 0;
      place(x, y, hand);
      return true;
    },
    /** Moves the hand here. Says what a click would do. */
    reach(x: number, y: number, moved: boolean): "" | "card" | "lump" {
      if (held) {
        pulled ||= moved;
        place(x, y, hand);
        return "card";
      }
      hover = cardAt(x, y);
      squeeze = !hover && lumpAt(x, y) ? 1 : 0;
      return hover ? "card" : squeeze ? "lump" : "";
    },
    /** Lets go of the card: a tap feeds it, and so does letting go near the mouth. */
    letGo(feeds: boolean) {
      const item = held;
      held = hover = undefined;
      squeeze = 0;
      if (!item) return;
      item.phase = "tray";
      // it can have turned away
      const far = Math.min(item.pos.distanceTo(mouth), item.pos.distanceTo(base[0]));
      if (feeds && (!pulled || far < 2)) eat(item);
    },
    /** The upload that is at this place. */
    find: (x: number, y: number) => lumpAt(x, y)?.job,
    /** Eats a file that lies there. */
    feed(job: Job) {
      const item = items.find((i) => i.job === job && i.phase === "tray");
      touched = true;
      if (item) eat(item);
    },
    /** New files, which are eaten one after another. */
    add(jobs: Job[], x?: number, y?: number) {
      touched = true;
      jobs.forEach((job, n) => {
        const at = v3(MID + 3 + n * 0.5, -6, 1.2);
        if (x !== undefined && y !== undefined) place(x, y, at);
        make(job, at, "held").t = -n * 0.42;
      });
    },
    /** Shows a file that somebody drags over the page, at this place. */
    ghost(x?: number, y?: number) {
      touched = true;
      if (x !== undefined && y !== undefined) {
        place(x, y, hand);
        ghost ??= make(undefined, hand, "held");
      } else {
        ghost?.free();
        ghost = undefined;
      }
    },
    soften() {
      if (ratio <= 1) return false;
      ratio = Math.max(1, ratio * 0.7);
      return true;
    },
    dispose() {
      world.pills.replaceChildren();
      renderer.dispose();
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    },
  };
}

// ---------------------------------------------------------------- the component

const HIDE =
  "position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap";
const PILL = `border: 0; border-radius: 999px; background: ${INK}; color: #ffffff; font-family: inherit; font-size: 16px; font-weight: 700; line-height: 1; letter-spacing: normal; cursor: pointer`;
const STYLE = `
[data-gulp] { user-select: none; -webkit-user-select: none; text-align: start; letter-spacing: normal }
[data-gulp][data-over=card] { cursor: grab }
[data-gulp][data-over=lump] { cursor: pointer }
[data-gulp][data-held] { cursor: grabbing }
[data-gulp] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-gulp][data-plain] > canvas { display: none }
[data-gulp] > [data-pills] { position: absolute; inset: 0; overflow: hidden; pointer-events: none }
[data-gulp] > [data-pills] span { position: absolute; left: 0; top: 0; font-weight: 800; line-height: 1; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; opacity: 0; transition: opacity 0.2s }
[data-gulp] > [data-panel] { position: absolute; inset: 0; container-type: size; pointer-events: none; cursor: auto }
[data-gulp] [data-foot] { position: absolute; left: 0; right: 0; bottom: 0; display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 0 32px 28px }
[data-gulp] p { margin: 0; font-size: 21px; font-weight: 700; line-height: 1.2; letter-spacing: -0.015em; text-wrap: balance; overflow-wrap: anywhere }
[data-gulp] p[data-bad] { color: #8f0310 }
[data-gulp] label { position: relative; flex: none; padding: 15px 24px; ${PILL}; pointer-events: auto; transition: scale 0.15s }
[data-gulp] label:hover { scale: 1.03 }
[data-gulp] label:active { scale: 0.97 }
[data-gulp] label:focus-within:has(:focus-visible) { outline: 3px solid ${INK}; outline-offset: 3px }
[data-gulp] input { ${HIDE} }
[data-gulp] ul { margin: 0; padding: 0; list-style: none }
[data-gulp] li { ${HIDE}; margin: 0; padding: 0 }
[data-gulp] li:has(:focus-visible) { left: 24px; top: 24px; width: auto; height: auto; max-width: calc(100% - 48px); overflow: visible; clip-path: none; white-space: normal }
[data-gulp] li button { max-width: 100%; margin: 0; padding: 14px 20px; ${PILL}; pointer-events: auto; overflow-wrap: anywhere }
[data-gulp] li button:focus-visible { outline: 3px solid ${INK}; outline-offset: 3px }
[data-gulp][data-plain] ul { position: absolute; inset: 24px 32px 120px; display: flex; flex-wrap: wrap; place-content: center; gap: 12px; overflow: auto; pointer-events: auto }
[data-gulp][data-plain] li { position: static; width: auto; height: auto; max-width: 100%; overflow: visible; clip-path: none; white-space: normal }
@container (max-width: 560px) {
  [data-gulp] [data-foot] { flex-direction: column; gap: 12px; padding: 0 20px 20px }
  [data-gulp] p { display: grid; align-items: end; min-height: 2.4em; font-size: 18px; text-align: center }
}
@container (max-height: 380px) {
  [data-gulp] [data-foot] { padding-bottom: 18px }
  [data-gulp] p { font-size: 18px }
}
@media (prefers-reduced-motion: reduce) { [data-gulp] label { transition: none } }
`;

/** Puts the upload into `root`. Send it a "refresh" event after you change `options`. */
export function mountGulp(root: HTMLElement, options: GulpOptions): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const style = document.createElement("style");
  style.textContent = STYLE;
  const pills = document.createElement("div");
  pills.dataset.pills = "";
  pills.ariaHidden = "true";
  const panel = document.createElement("div");
  panel.dataset.panel = "";
  panel.innerHTML = `
    <ul aria-label="Files"></ul>
    <div data-foot>
      <p role="status">Feed me a file.</p>
      <label>Choose files<input type="file" multiple></label>
    </div>`;
  root.dataset.gulp = "";
  root.prepend(style, pills, panel);
  const list = panel.querySelector("ul")!;
  const foot = panel.querySelector<HTMLElement>("[data-foot]")!;
  const line = panel.querySelector("p")!;
  const input = panel.querySelector("input")!;

  /* the uploads. They go on when nobody looks, so the picture only follows them */

  const jobs: Job[] = [];
  const rows = new Map<Job, HTMLLIElement>();
  const tell = (text: string, bad = false) => {
    line.textContent = text;
    line.toggleAttribute("data-bad", bad);
  };
  const reason = ({ file }: Job) => options.check?.(file) || "";
  const label = (job: Job) => {
    const { name } = job.file;
    if (job.state === "going") return `Stop ${name}, ${Math.round(job.part * 100)}%`;
    if (job.state === "sent") return `${name} is uploaded`;
    return job.state === "failed" ? `Try ${name} again` : `Upload ${name}`;
  };
  const write = (job: Job) => {
    const button = rows.get(job)?.firstElementChild;
    if (button) button.textContent = label(job);
  };
  const add = (file: GulpFile, sample: boolean) => {
    const job: Job = { file, sample, state: "waiting", part: 0, why: "" };
    const row = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.addEventListener(
      "click",
      () => {
        if (job.state === "going") stop(job);
        else if (job.state !== "sent") feed(job);
      },
      listen,
    );
    row.append(button);
    list.append(row);
    jobs.push(job);
    rows.set(job, row);
    write(job);
    return job;
  };
  /** It is through with a file. A sample can be used again. */
  const over = (job: Job) => {
    if (job.sample) {
      Object.assign(job, { state: "waiting", part: 0 });
      return write(job);
    }
    const row = rows.get(job);
    if (!row) return;
    if (row.contains(document.activeElement)) input.focus();
    row.remove();
    rows.delete(job);
    jobs.splice(jobs.indexOf(job), 1);
  };
  /** The upload has come to an end. Without the picture, that is the end of it. */
  const end = (job: Job, state: Job["state"], why = "") => {
    Object.assign(job, { state, why, stop: undefined });
    write(job);
    if (stage.scene) return stage.wake();
    const { name } = job.file;
    if (state === "sent") tell(`${name} is uploaded.`);
    else if (state === "stopped") tell(`${name} was stopped.`);
    else tell(`${name} ${why}`, true);
    if (state !== "failed") over(job);
  };
  const start = (job: Job) => {
    const why = reason(job);
    if (why) return end(job, "refused", why);
    const abort = new AbortController();
    const mine = () => job.stop === abort;
    Object.assign(job, { state: "going", part: 0, stop: abort });
    write(job);
    if (!stage.scene) tell(`${job.file.name} is going down.`);
    const progress = (part: number) => {
      if (!mine()) return;
      job.part = Math.max(job.part, clamp(part));
      write(job);
      stage.wake();
    };
    // a promise, so that an error in onUpload counts as one that failed
    new Promise((done) =>
      done(options.onUpload(job.file, { progress, signal: abort.signal })),
    ).then(
      () => {
        if (!mine()) return;
        job.part = 1;
        end(job, "sent");
        options.onDone?.(job.file);
      },
      (error) => {
        const words = error instanceof Error ? error.message : "";
        if (mine()) end(job, "failed", words || "didn’t go through.");
      },
    );
  };
  const stop = (job: Job) => {
    const abort = job.stop;
    end(job, "stopped");
    abort?.abort();
  };
  const feed = (job: Job) => {
    if (!stage.scene) return start(job);
    stage.scene.feed(job);
    stage.wake();
  };
  for (const file of options.samples ?? []) add(file, true);

  const stage = createStage(
    root,
    (three, canvas, face) =>
      buildTube(three, canvas, {
        jobs,
        face,
        calm: () => reduced.matches,
        held: () => !!options.paused,
        autoPlay: () => !!options.autoPlay,
        reason,
        start,
        tell,
        over,
        pills,
        foot: () => foot.offsetHeight,
      }),
    (error) => console.warn("Gulp shows plain buttons, because 3D isn’t available.", error),
  );
  reduced.addEventListener("change", () => stage.wake(), listen);

  /* hands */

  const place = (e: MouseEvent): [number, number] => {
    const box = root.getBoundingClientRect();
    return [
      ((e.clientX - box.left) / box.width) * 2 - 1,
      1 - ((e.clientY - box.top) / box.height) * 2,
    ];
  };
  const take = (files: Iterable<File>, at?: [number, number]) => {
    const fresh = [...files].map((file) => add({ name: file.name, size: file.size, file }, false));
    // the picture first, so that it knows them when they start
    stage.scene?.add(fresh, ...(at ?? []));
    fresh.forEach(start);
    stage.wake();
  };
  input.addEventListener(
    "change",
    () => {
      take(input.files ?? []);
      input.value = "";
    },
    listen,
  );
  const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
  root.addEventListener(
    "dragover",
    (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (!options.paused) stage.scene?.ghost(...place(e));
      stage.wake();
    },
    listen,
  );
  root.addEventListener(
    "dragleave",
    (e) => {
      if (root.contains(e.relatedTarget as Node | null)) return;
      stage.scene?.ghost();
      stage.wake();
    },
    listen,
  );
  root.addEventListener(
    "drop",
    (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      stage.scene?.ghost();
      take(e.dataTransfer!.files, place(e));
    },
    listen,
  );

  /** What the pointer is down on: a card, or the lump of an upload. */
  let press: { id: number; x: number; y: number; moved: boolean; job?: Job } | null = null;
  // the pretend hand of a demo points at the whole thing
  const onWord = ({ target, isTrusted }: Event) =>
    target === stage.canvas || (!isTrusted && target === root);
  const letGo = (feeds: boolean) => {
    const { job, moved } = press!;
    press = null;
    delete root.dataset.held;
    if (!job) stage.scene?.letGo(feeds);
    else if (feeds && !moved && job.state === "going") stop(job);
    stage.wake();
  };
  root.addEventListener(
    "pointerdown",
    (e) => {
      if (options.paused || press || e.button || !stage.scene || !onWord(e)) return;
      const card = stage.scene.grab(...place(e));
      const job = card ? undefined : stage.scene.find(...place(e));
      if (!card && !job) return;
      try {
        stage.canvas.setPointerCapture(e.pointerId);
      } catch {
        // the pretend hand has no pointer to hold on to
      }
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, job };
      if (card) root.dataset.held = "";
      stage.wake();
    },
    listen,
  );
  root.addEventListener(
    "pointermove",
    (e) => {
      if (options.paused || !stage.scene) return;
      if (press ? e.pointerId !== press.id : e.pointerType === "touch" || !onWord(e)) return;
      if (press) press.moved ||= Math.hypot(e.clientX - press.x, e.clientY - press.y) > 7;
      root.dataset.over = stage.scene.reach(...place(e), !!press?.moved);
      stage.wake();
    },
    listen,
  );
  root.addEventListener("pointerup", (e) => e.pointerId === press?.id && letGo(true), listen);
  root.addEventListener("pointercancel", (e) => e.pointerId === press?.id && letGo(false), listen);
  root.addEventListener(
    "touchmove",
    (e) => {
      // a finger that holds no card scrolls the page
      if (press && !press.job && e.cancelable) e.preventDefault();
    },
    { ...listen, passive: false },
  );
  root.addEventListener(
    "refresh",
    () => {
      if (options.paused && press) letGo(false);
      stage.wake();
    },
    listen,
  );

  return () => {
    signal.abort();
    stage.close();
    for (const job of jobs) {
      const { stop: abort } = job;
      job.stop = undefined;
      abort?.abort();
    }
    for (const node of [style, pills, panel]) node.remove();
    for (const name of ["gulp", "held", "over"]) delete root.dataset[name];
  };
}

/* React */

export interface GulpProps extends GulpOptions {
  className?: string;
  style?: CSSProperties;
}

export function Gulp({ className, style, ...options }: GulpProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<GulpOptions>(options);

  useEffect(() => mountGulp(root.current!, live.current), []);
  useEffect(() => {
    const { onUpload, check, onDone, samples, autoPlay, paused } = options;
    Object.assign(live.current, { onUpload, check, onDone, samples, autoPlay, paused });
    root.current!.dispatchEvent(new Event("refresh"));
  });

  return (
    <div
      ref={root}
      data-slot="gulp"
      className={className}
      style={{
        position: "relative",
        isolation: "isolate",
        boxSizing: "border-box",
        width: "100%",
        aspectRatio: "7 / 5",
        overflow: "hidden",
        background: "#FF9EBD",
        color: "#5A0A12",
        ...style,
      }}
    />
  );
}
