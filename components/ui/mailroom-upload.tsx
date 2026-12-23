"use client";

// Mailroom upload from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";
import type * as THREE from "three";
import type { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

interface MailroomUploadOptions {
  /** Sends the file. Report progress from 0 to 1, and reject if it fails. */
  onUpload?: (
    file: File,
    tools: { onProgress: (share: number) => void; signal: AbortSignal },
  ) => unknown;
  /** Runs when the parcel is in the letterbox. */
  onDone?: (file: File) => void;
  /** The same as on a file input, such as "image/*,.pdf". It's checked for dropped files too. */
  accept?: string;
  /** The largest file it takes, in bytes. */
  maxSize?: number;
  /** Gets a file some other way than the browser's own window for choosing one. */
  pick?: () => File | null | undefined | Promise<File | null | undefined>;
  /** Holds everything still. The upload itself carries on. */
  paused?: boolean;
}

const TAU = Math.PI * 2;
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => n * n * n * (n * (n * 6 - 15) + 10);
const part = (n: number, from: number, to: number) => clamp((n - from) / (to - from));

/** A value on a spring: it is pulled to where it should be, and carries its own speed. */
class Spring {
  v = 0;
  constructor(
    public p: number,
    private pull = 170,
    private drag = 16,
  ) {}
  to(goal: number, dt: number) {
    for (let i = 0; i < 3; i++) {
      this.v += ((goal - this.p) * this.pull - this.v * this.drag) * (dt / 3);
      this.p += this.v * (dt / 3);
    }
    return this.p;
  }
  set(p: number) {
    this.p = p;
    this.v = 0;
  }
}

// Sizes, in scene units. The top of the belt is y = 0.
const BOX = { w: 1.3, h: 0.72, d: 0.98 };
const FLOOR = -1;
const START = -2.55; // The scale
const POST = 3.1; // The letterbox
const END = 1.0; // Where the parcel meets the letterbox's flap
const TWINE_X = 0.27;

// Wrapping, in seconds.
const LAND = 0.62;
const WRAPPED = 1.72;
const STAMP = 2.62;
const LEAVE = 2.95;
const AGAIN = STAMP - 0.62; // A second try starts here, just before the stamp

const TONES: Record<string, string> = {
  PDF: "#E0453E",
  ZIP: "#8A6FD8",
  PNG: "#2E9E78",
  JPG: "#2E9E78",
  SVG: "#E48A24",
  MP4: "#3B74DE",
  DOC: "#3B74DE",
  CSV: "#2E9E50",
  XLS: "#2E9E50",
};
const SANS = "ui-sans-serif, system-ui, sans-serif";

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;
/** A small picture that can be painted again later. */
function picture(three: typeof THREE, w: number, h: number, draw: Draw) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const c = el.getContext("2d")!;
  const map = new three.CanvasTexture(el);
  map.colorSpace = three.SRGBColorSpace;
  map.anisotropy = 8;
  const paint = (next: Draw) => {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.textAlign = "center";
    c.textBaseline = "middle";
    next(c, w, h);
    map.needsUpdate = true;
  };
  paint(draw);
  return { map, paint };
}

const pill = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
) => {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};
const cover = (
  c: CanvasRenderingContext2D,
  img: ImageBitmap,
  x: number,
  y: number,
  w: number,
  h: number,
) => {
  const k = Math.max(w / img.width, h / img.height);
  c.drawImage(img, (img.width - w / k) / 2, (img.height - h / k) / 2, w / k, h / k, x, y, w, h);
};

const pageArt =
  (type: string, photo: ImageBitmap | null): Draw =>
  (c, w, h) => {
    pill(c, 0, 0, w, h, 16, "#AFC4F5");
    pill(c, 9, 9, w - 18, h - 18, 10, photo ? "#FFFFFF" : "#EDF2FF");
    if (photo) return cover(c, photo, 16, 16, w - 32, h - 32);
    for (const [y, n] of [
      [0.12, 0.5],
      [0.22, 0.76],
      [0.32, 0.68],
      [0.42, 0.74],
      [0.52, 0.4],
    ])
      pill(c, w * 0.12, h * y, w * n, h * 0.045, 8, "#A9BCEB");
    if (!type) return;
    pill(c, w * 0.12, h * 0.68, w * 0.76, h * 0.21, 12, TONES[type] ?? "#5B6478");
    c.fillStyle = "#FFFFFF";
    c.font = `800 ${h * 0.14}px ${SANS}`;
    c.fillText(type, w / 2, h * 0.79);
  };
const stampArt =
  (type: string, photo: ImageBitmap | null): Draw =>
  (c, w, h) => {
    // A postage stamp with your file on it
    c.fillStyle = "#FFFDF6";
    c.fillRect(8, 8, w - 16, h - 16);
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i <= 8; i++)
      for (const [x, y] of [
        [8 + (i * (w - 16)) / 8, 8],
        [8 + (i * (w - 16)) / 8, h - 8],
        [8, 8 + (i * (h - 16)) / 8],
        [w - 8, 8 + (i * (h - 16)) / 8],
      ]) {
        c.beginPath();
        c.arc(x, y, 7, 0, TAU);
        c.fill();
      }
    c.globalCompositeOperation = "source-over";
    if (photo) return cover(c, photo, 26, 26, w - 52, h - 52);
    c.fillStyle = TONES[type] ?? "#5B6478";
    c.fillRect(26, 26, w - 52, h - 52);
    c.fillStyle = "#FFFFFF";
    c.font = `800 ${type.length > 3 ? 48 : 60}px ${SANS}`;
    c.fillText(type, w / 2, h / 2 + 4);
  };
const postmark: Draw = (c, w, h) => {
  c.strokeStyle = c.fillStyle = "#43268A";
  c.lineWidth = 9;
  c.beginPath();
  c.arc(h / 2, h / 2, h * 0.42, 0, TAU);
  c.moveTo(h / 2 + h * 0.31, h / 2);
  c.arc(h / 2, h / 2, h * 0.31, 0, TAU);
  for (const y of [-0.24, -0.08, 0.08, 0.24]) {
    c.moveTo(h * 0.94, h * (0.5 + y));
    for (let i = 1; i <= 24; i++)
      c.lineTo(
        h * 0.94 + (i / 24) * (w - h * 0.98),
        h * (0.5 + y) + Math.sin((i / 24) * TAU * 1.5) * 8,
      );
  }
  c.stroke();
  c.font = `800 ${h * 0.125}px ${SANS}`;
  c.fillText("POSTED", h / 2, h / 2 + 2);
};
const returned: Draw = (c, w, h) => {
  pill(c, 0, 0, w, h, 18, "#D7323A");
  c.strokeStyle = "#FFFFFF";
  c.lineWidth = 6;
  c.beginPath();
  c.roundRect(13, 13, w - 26, h - 26, 10);
  c.stroke();
  c.fillStyle = "#FFFFFF";
  c.font = `800 ${h * 0.29}px ${SANS}`;
  c.fillText("RETURN TO", w / 2, h * 0.34);
  c.fillText("SENDER", w / 2, h * 0.68);
};

type Mail = ReturnType<typeof buildMailroom>;

function buildMailroom(
  three: typeof THREE,
  room: RoomEnvironment,
  RoundedBox: typeof RoundedBoxGeometry,
  canvas: HTMLCanvasElement,
) {
  const renderer = new three.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = three.PCFShadowMap;
  const scene = new three.Scene();
  const air = new three.PMREMGenerator(renderer);
  scene.environment = air.fromScene(room, 0.05).texture;
  scene.environmentIntensity = 0.4;
  room.dispose();
  air.dispose();
  const camera = new three.PerspectiveCamera(22, 1, 1, 60);
  const sun = new three.DirectionalLight("#FFF1DC", 1.75);
  sun.position.set(-3.5, 8, 5.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 1024);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 4, bottom: -4, near: 1, far: 20 });
  scene.add(sun);

  const add = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    shadow = true,
  ) => {
    const mesh = new three.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    parent.add(mesh);
    return mesh;
  };
  const paint = (color: string, roughness = 0.6, more: THREE.MeshPhysicalMaterialParameters = {}) =>
    new three.MeshPhysicalMaterial({ color, roughness, ...more });
  const block = (w: number, h: number, d: number, r: number) => new RoundedBox(w, h, d, 5, r);
  const sticker = (
    parent: THREE.Object3D,
    art: { map: THREE.Texture },
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    layer: number,
  ) => {
    const material = new three.MeshStandardMaterial({
      map: art.map,
      transparent: true,
      roughness: 0.75,
      polygonOffset: true,
      polygonOffsetFactor: -layer,
      polygonOffsetUnits: -layer * 4,
      depthWrite: false,
    });
    const mesh = add(parent, new three.PlaneGeometry(w, h), material, x, y, z, false);
    mesh.receiveShadow = true;
    mesh.renderOrder = layer;
    return { mesh, material };
  };

  const floor = add(
    scene,
    new three.PlaneGeometry(40, 20),
    new three.ShadowMaterial({ color: "#0A0A22", opacity: 0.2 }),
    0,
    FLOOR,
    0,
  );
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;

  // ---- The machine.
  const cream = paint("#E9E1D4", 0.55);
  const rubber = paint("#30323D", 0.85);
  const steel = paint("#D5D9E2", 0.28, { metalness: 0.75 });
  const from = -3.72;
  const long = 5.95;
  const mid = from + long / 2;
  add(scene, block(long, 0.74, 1.56, 0.2), cream, mid, -0.45, 0);
  for (const x of [from + 0.6, mid, from + long - 0.6])
    add(scene, block(0.5, 0.3, 1.2, 0.1), paint("#CFC8BD", 0.6), x, -0.86, 0);
  add(scene, block(long - 0.24, 0.2, 1.26, 0.09), rubber, mid, -0.105, 0);
  const tread = picture(three, 128, 256, (c, w, h) => {
    c.fillStyle = "#30323D";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#474A58";
    c.lineWidth = 20;
    c.lineJoin = "round";
    for (const x of [-w, 0, w]) {
      c.beginPath();
      c.moveTo(x + 40, -10);
      c.lineTo(x + 84, h / 2);
      c.lineTo(x + 40, h + 10);
      c.stroke();
    }
  });
  tread.map.wrapS = three.RepeatWrapping;
  tread.map.repeat.set((long - 0.4) / 0.6, 1);
  const belt = add(
    scene,
    new three.PlaneGeometry(long - 0.4, 1.1),
    new three.MeshStandardMaterial({ map: tread.map, roughness: 0.85 }),
    mid,
    0.001,
    0,
  );
  belt.rotation.x = -Math.PI / 2;
  belt.castShadow = false;

  // Lights along the side: they come on as the parcel passes
  const lamps = Array.from({ length: 12 }, (_, i) => {
    const material = new three.MeshStandardMaterial({ color: "#D9D1C4", roughness: 0.4 });
    const x = mix(START + 0.95, END + 0.45, i / 11);
    const ring = add(
      scene,
      new three.SphereGeometry(0.085, 20, 12),
      material,
      x,
      -0.46,
      0.775,
      false,
    );
    ring.scale.z = 0.55;
    return { x, material, glow: 0 };
  });

  // The scale, with a dial on the front
  const plate = add(scene, block(1.62, 0.09, 1.2, 0.045), steel, START, 0.035, 0);
  const dial = new three.Group();
  dial.position.set(START, -0.5, 0.8);
  scene.add(dial);
  const rim = add(
    dial,
    new three.CylinderGeometry(0.5, 0.5, 0.14, 56),
    paint("#D7323A", 0.35, { clearcoat: 0.7 }),
    0,
    0,
    0,
  );
  rim.rotation.x = Math.PI / 2;
  const dialArt = picture(three, 384, 384, () => {});
  const face = add(
    dial,
    new three.CircleGeometry(0.44, 56),
    new three.MeshStandardMaterial({ map: dialArt.map, roughness: 0.6 }),
    0,
    0,
    0.074,
    false,
  );
  face.receiveShadow = true;
  const needle = new three.Group();
  needle.position.z = 0.09;
  add(needle, block(0.028, 0.3, 0.014, 0.007), paint("#D7323A", 0.4), 0, 0.17, 0, false);
  add(needle, new three.SphereGeometry(0.042, 20, 14), paint("#2A2B33", 0.4), 0, 0, 0, false);
  dial.add(needle);
  const setDial = (text: string) =>
    dialArt.paint((c, w, h) => {
      c.fillStyle = "#FFFDF8";
      c.fillRect(0, 0, w, h);
      c.translate(w / 2, h / 2);
      c.strokeStyle = "#2A2B33";
      c.lineCap = "round";
      for (let i = 0; i <= 10; i++) {
        const a = mix(-0.72, 0.72, i / 10) * Math.PI - Math.PI / 2;
        c.lineWidth = i % 5 ? 5 : 9;
        c.beginPath();
        c.moveTo(Math.cos(a) * (i % 5 ? 152 : 142), Math.sin(a) * (i % 5 ? 152 : 142));
        c.lineTo(Math.cos(a) * 166, Math.sin(a) * 166);
        c.stroke();
      }
      c.fillStyle = "#1B1B1F";
      c.font = `800 56px ${SANS}`;
      c.fillText(text, 0, 84);
    });
  setDial("0 B");

  // ---- The letterbox.
  const post = new three.Group();
  post.position.set(POST, FLOOR, 0);
  scene.add(post);
  const red = paint("#CF2A32", 0.42, { clearcoat: 0.3, clearcoatRoughness: 0.35 });
  const deep = paint("#22232B", 0.5);
  const lathe = (points: [number, number][]) =>
    new three.LatheGeometry(
      new three.SplineCurve(points.map(([x, y]) => new three.Vector2(x, y))).getPoints(70),
      72,
    );
  add(post, new three.CylinderGeometry(1.04, 1.1, 0.34, 72), deep, 0, 0.17, 0);
  add(post, new three.CylinderGeometry(0.98, 0.98, 2.4, 72), red, 0, 1.5, 0);
  add(post, new three.TorusGeometry(0.99, 0.045, 14, 72), red, 0, 0.4, 0).rotation.x = Math.PI / 2;
  add(post, new three.TorusGeometry(0.98, 0.04, 14, 72), red, 0, 2.52, 0).rotation.x = Math.PI / 2;
  const cap = new three.Group();
  cap.position.y = 2.68;
  post.add(cap);
  add(
    cap,
    lathe([
      [0.9, -0.02],
      [1.1, 0],
      [1.15, 0.05],
      [1.12, 0.12],
      [0.98, 0.2],
      [0.72, 0.36],
      [0.3, 0.52],
      [0.0001, 0.56],
    ]),
    red,
  );
  // The way in: a rounded hood with rubber strips
  const arch = (w: number, h: number, r: number) => {
    const s = new three.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(-w / 2, h - r);
    s.quadraticCurveTo(-w / 2, h, -w / 2 + r, h);
    s.lineTo(w / 2 - r, h);
    s.quadraticCurveTo(w / 2, h, w / 2, h - r);
    s.lineTo(w / 2, 0);
    s.closePath();
    return s;
  };
  const outline = arch(1.6, 1.34, 0.42);
  outline.holes.push(arch(1.26, 1.15, 0.3));
  const hood = add(
    post,
    new three.ExtrudeGeometry(outline, {
      depth: 0.62,
      bevelEnabled: true,
      bevelSize: 0.05,
      bevelThickness: 0.05,
      bevelSegments: 5,
      curveSegments: 20,
    }),
    red,
    -1.4,
    -FLOOR,
    0,
  );
  hood.rotation.y = Math.PI / 2;
  const dark = add(
    post,
    new three.ShapeGeometry(arch(1.32, 1.2, 0.3)),
    new three.MeshBasicMaterial({ color: "#121218" }),
    -1.02,
    -FLOOR,
    0,
    false,
  );
  dark.rotation.y = -Math.PI / 2;
  const strips = Array.from({ length: 7 }, (_, i) => {
    const hinge = new three.Group();
    hinge.position.set(-1.28, -FLOOR + 1.12, mix(-0.53, 0.53, i / 6));
    post.add(hinge);
    add(hinge, block(0.035, 1.06, 0.16, 0.016), rubber, 0, -0.53, 0);
    return { hinge, swing: new Spring(0, 130, 9) };
  });
  // The sign turns over when your parcel is in
  const sign = new three.Group();
  sign.position.set(0, 1.42, 1.02);
  post.add(sign);
  add(sign, block(1.02, 0.62, 0.09, 0.044), paint("#FFF8EC", 0.5));
  const signFront = picture(three, 320, 180, (c, w, h) => {
    c.fillStyle = "#C2262E";
    c.font = `800 92px ${SANS}`;
    c.letterSpacing = "8px";
    c.fillText("POST", w / 2 + 4, h / 2 + 6);
  });
  const signBack = picture(three, 320, 180, (c, w, h) => {
    pill(c, 0, 0, w, h, 30, "#17A864");
    c.strokeStyle = "#FFFFFF";
    c.lineWidth = 24;
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    c.moveTo(w / 2 - 54, h / 2 + 4);
    c.lineTo(w / 2 - 14, h / 2 + 42);
    c.lineTo(w / 2 + 58, h / 2 - 40);
    c.stroke();
  });
  sticker(sign, signFront, 0.94, 0.53, 0, 0, 0.047, 1);
  sticker(sign, signBack, 0.94, 0.53, 0, 0, -0.047, 1).mesh.rotation.y = Math.PI;
  add(post, block(0.98, 0.15, 0.1, 0.05), deep, 0, 2.08, 0.96);
  const visor = add(post, block(1.14, 0.07, 0.24, 0.035), red, 0, 2.21, 1.0);
  visor.rotation.x = 0.25;

  // ---- Brown paper: soft, and it really bends.
  const grain = document.createElement("canvas");
  grain.width = grain.height = 256;
  const g = grain.getContext("2d")!;
  g.fillStyle = "#808080";
  g.fillRect(0, 0, 256, 256);
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) {
    g.strokeStyle = `rgba(${chance() > 0.5 ? "255,255,255" : "0,0,0"},${0.05 + chance() * 0.12})`;
    g.lineWidth = 0.6 + chance() * 1.4;
    g.beginPath();
    const [x, y, a] = [chance() * 256, chance() * 256, chance() * TAU];
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * 16, y + Math.sin(a) * 16);
    g.stroke();
  }
  const bump = new three.CanvasTexture(grain);
  bump.wrapS = bump.wrapT = three.RepeatWrapping;
  const kraft = new three.MeshStandardMaterial({
    color: "#CB9860",
    roughness: 0.88,
    bumpMap: bump,
    bumpScale: 0.9,
    side: three.DoubleSide,
  });

  const sheet = new three.Group();
  scene.add(sheet);
  add(sheet, new three.BoxGeometry(BOX.w, 0.012, BOX.d), kraft, 0, 0.006, 0);
  const target = picture(three, 384, 288, (c, w, h) => {
    c.strokeStyle = "rgba(92,54,14,0.75)";
    c.lineWidth = 9;
    c.lineCap = c.lineJoin = "round";
    c.setLineDash([24, 22]);
    c.beginPath();
    c.roundRect(12, 12, w - 24, h - 24, 34);
    c.stroke();
    c.setLineDash([]);
    c.lineWidth = 17;
    c.beginPath();
    c.moveTo(w / 2, 78);
    c.lineTo(w / 2, 206);
    c.moveTo(w / 2 - 48, 160);
    c.lineTo(w / 2, 208);
    c.lineTo(w / 2 + 48, 160);
    c.stroke();
  });
  const mark = sticker(sheet, target, 0.98, 0.73, 0, 0.014, 0, 1);
  mark.mesh.rotation.x = -Math.PI / 2;

  const ALONG = 30;
  const ACROSS = 6;
  const flaps = (["left", "right", "back", "front"] as const).map((side) => {
    const ends = side === "left" || side === "right";
    const geometry = new three.PlaneGeometry(1, 1, ACROSS, ALONG);
    const mesh = add(sheet, geometry, kraft);
    mesh.frustumCulled = false;
    const start = (ends ? BOX.w : BOX.d) / 2;
    const half = (ends ? BOX.d : BOX.w) / 2;
    const tall = BOX.h - (ends ? 0.02 : 0);
    const reach = tall + start + 0.04;
    const sign = side === "left" || side === "back" ? -1 : 1;
    /** wall and lid go from 0 to 1. curl lifts the loose end. */
    const bend = (wall: number, lid: number, curl: number) => {
      const at = geometry.attributes.position as THREE.BufferAttribute;
      const soft = 0.075;
      let out = start - soft * 0.7;
      let up = 0.006;
      for (let i = 0; i <= ALONG; i++) {
        const s = (i / ALONG) * reach;
        const angle =
          wall * (Math.PI / 2) * ease(part(s, 0, soft * 2)) +
          lid * (Math.PI / 2) * ease(part(s, tall - soft, tall + soft)) +
          curl * (s / reach) ** 1.6 * (1 - lid);
        const wide =
          half * (1 - 0.1 * ease(part(s, tall, reach)) - 0.12 * ease(part(s, reach - 0.12, reach)));
        for (let j = 0; j <= ACROSS; j++) {
          const w = mix(-wide, wide, j / ACROSS);
          at.setXYZ(i * (ACROSS + 1) + j, ends ? sign * out : w, up, ends ? w : sign * out);
        }
        const step = reach / ALONG;
        out += Math.cos(angle) * step;
        up += Math.sin(angle) * step;
      }
      at.needsUpdate = true;
      geometry.computeVertexNormals();
    };
    return { side, ends, bend };
  });

  // The file itself
  const pageMap = picture(three, 300, 380, pageArt("", null));
  const pageShape = new three.PlaneGeometry(0.68, 0.86, 10, 14);
  const flat = (pageShape.attributes.position as THREE.BufferAttribute).clone();
  const page = add(
    scene,
    pageShape,
    new three.MeshStandardMaterial({
      map: pageMap.map,
      roughness: 0.7,
      side: three.DoubleSide,
      alphaTest: 0.5,
    }),
  );
  page.rotation.order = "YXZ";
  const bendPage = (arc: number, wave: number, time: number) => {
    const at = pageShape.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < at.count; i++) {
      const x = flat.getX(i);
      const y = flat.getY(i);
      at.setZ(i, arc * x * x + Math.sin(y * 5 + time * 9) * wave * (0.4 + Math.abs(x)));
    }
    at.needsUpdate = true;
    pageShape.computeVertexNormals();
  };

  // ---- The finished parcel. Its pivot is the middle of its base.
  const parcel = new three.Group();
  scene.add(parcel);
  add(parcel, block(BOX.w + 0.02, BOX.h + 0.02, BOX.d + 0.02, 0.07), kraft, 0, BOX.h / 2, 0);
  const cotton = paint("#FBEFD8", 0.8);
  const ring = (points: THREE.Vector3[]) => {
    const geometry = new three.TubeGeometry(
      new three.CatmullRomCurve3(points, true, "centripetal"),
      180,
      0.024,
      8,
      true,
    );
    return { mesh: add(parcel, geometry, cotton), count: geometry.index!.count };
  };
  const loop = (half: number, place: (o: number, y: number) => THREE.Vector3) => {
    const h = BOX.h + 0.012;
    const o = half + 0.012;
    const r = 0.055;
    // Over the top, down one side, underneath and back up
    return ring([
      place(0, h),
      place(o - r, h),
      place(o - r * 0.3, h - r * 0.3),
      place(o, h - r),
      place(o, r),
      place(o - r, 0.004),
      place(0, 0.004),
      place(-o + r, 0.004),
      place(-o, r),
      place(-o, h - r),
      place(-o + r * 0.3, h - r * 0.3),
      place(-o + r, h),
    ]);
  };
  const twine = [
    loop(BOX.d / 2 + 0.01, (o, y) => new three.Vector3(TWINE_X, y, o)),
    loop(BOX.w / 2 + 0.01, (o, y) => new three.Vector3(o, y, 0)),
  ];
  const bow = new three.Group();
  bow.position.set(TWINE_X, BOX.h + 0.03, 0);
  parcel.add(bow);
  add(bow, new three.SphereGeometry(0.052, 20, 14), cotton, 0, 0.02, 0);
  const ears = [-1, 1].map((side) => {
    const ear = new three.Group();
    bow.add(ear);
    const p = (x: number, y: number, z: number) => new three.Vector3(x * side, y, z);
    add(
      ear,
      new three.TubeGeometry(
        new three.CatmullRomCurve3(
          [
            p(0, 0.02, 0),
            p(0.13, 0.15, 0.07),
            p(0.3, 0.17, 0.05),
            p(0.34, 0.09, -0.02),
            p(0.2, 0.05, -0.05),
          ],
          true,
        ),
        48,
        0.021,
        8,
        true,
      ),
      cotton,
    );
    add(
      ear,
      new three.TubeGeometry(
        new three.CatmullRomCurve3([p(0, 0.02, 0), p(0.08, 0.02, 0.11), p(0.15, 0.012, 0.24)]),
        20,
        0.02,
        8,
      ),
      cotton,
    );
    return ear;
  });
  const front = BOX.d / 2 + 0.013;
  const postage = picture(three, 200, 240, stampArt("FILE", null));
  const stamp = sticker(parcel, postage, 0.4, 0.48, -0.34, 0.38, front, 1);
  stamp.mesh.rotation.z = 0.05;
  const inked = sticker(
    parcel,
    picture(three, 420, 240, postmark),
    0.7,
    0.4,
    -0.14,
    0.32,
    front + 0.002,
    2,
  );
  inked.mesh.rotation.z = -0.1;
  const label = sticker(
    parcel,
    picture(three, 480, 210, returned),
    1.04,
    0.455,
    0,
    0.35,
    front + 0.03,
    3,
  );
  label.mesh.rotation.z = 0.07;

  // ---- The hand stamp. It points down, with its rubber at 0.
  const stamper = new three.Group();
  scene.add(stamper);
  const ink = paint("#43268A", 0.6);
  add(stamper, block(0.62, 0.07, 0.36, 0.03), ink, 0, 0.035, 0);
  add(stamper, block(0.7, 0.2, 0.44, 0.07), paint("#7A4526", 0.4, { clearcoat: 0.6 }), 0, 0.16, 0);
  add(
    stamper,
    lathe([
      [0.17, 0.24],
      [0.09, 0.34],
      [0.075, 0.5],
      [0.12, 0.62],
      [0.2, 0.76],
      [0.19, 0.9],
      [0.1, 0.99],
      [0.0001, 1.0],
    ]),
    paint("#D79A5E", 0.35, { clearcoat: 0.7 }),
  );

  // ---- The way out: a paper plane.
  const plane = new three.Group();
  scene.add(plane);
  const wings = new three.BufferGeometry();
  const nose = [0, 0, 0.42];
  wings.setAttribute(
    "position",
    new three.Float32BufferAttribute(
      [
        ...nose,
        0.3,
        0.07,
        -0.3,
        0.035,
        0,
        -0.26,
        ...nose,
        -0.035,
        0,
        -0.26,
        -0.3,
        0.07,
        -0.3,
        ...nose,
        0.035,
        0,
        -0.26,
        0,
        -0.14,
        -0.28,
        ...nose,
        0,
        -0.14,
        -0.28,
        -0.035,
        0,
        -0.26,
      ],
      3,
    ),
  );
  wings.computeVertexNormals();
  add(
    plane,
    wings,
    new three.MeshStandardMaterial({
      color: "#4A7BF0",
      roughness: 0.6,
      side: three.DoubleSide,
      flatShading: true,
    }),
  );
  const V = (x: number, y: number, z: number) => new three.Vector3(x, y, z);
  const flight = new three.CatmullRomCurve3(
    [
      V(POST, 1.7, 0),
      V(2.75, 2.35, 0.1),
      V(1.7, 2.3, 0.5),
      V(0.55, 1.35, 0.9),
      V(-0.35, 1.15, 0.8),
      V(-0.95, 1.7, 0.6),
      V(-0.45, 2.25, 0.45),
      V(0.1, 1.75, 0.5),
      V(-0.5, 1.2, 0.8),
      V(-1.9, 1.35, 0.9),
      V(-3.6, 2.2, 0.8),
      V(-6.4, 4.2, 0.4),
    ],
    false,
    "centripetal",
  );
  const dots = Array.from({ length: 54 }, (_, i) => {
    const t = 0.05 + (i / 54) * 0.93;
    const dot = add(
      scene,
      new three.SphereGeometry(0.03, 10, 8),
      new three.MeshBasicMaterial({ color: "#4A7BF0" }),
      0,
      0,
      0,
      false,
    );
    dot.position.copy(flight.getPointAt(t));
    dot.scale.setScalar(0);
    return { t, dot };
  });

  function dispose() {
    scene.traverse((thing) => {
      if (!(thing instanceof three.Mesh)) return;
      thing.geometry.dispose();
      thing.material.map?.dispose();
      thing.material.dispose();
    });
    bump.dispose();
    scene.environment?.dispose();
    sun.shadow.map?.dispose();
    renderer.dispose();
    // Browsers only allow a few of these at a time, so don't wait for it to be cleared away.
    renderer.forceContextLoss();
  }

  return {
    dispose,
    /** For mixing colours. */
    tint: new three.Color(),
    renderer,
    scene,
    camera,
    sun,
    floor,
    tread,
    lamps,
    plate,
    needle,
    setDial,
    post,
    cap,
    strips,
    sign,
    sheet,
    mark,
    flaps,
    page,
    pageMap,
    bendPage,
    kraft,
    parcel,
    twine,
    bow,
    ears,
    postage,
    stamp,
    inked,
    label,
    stamper,
    ink,
    plane,
    flight,
    dots,
  };
}

function readableSize(bytes: number) {
  if (bytes < 1000) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let n = bytes / 1000;
  let i = 0;
  while (n >= 999.5 && i < 2) {
    n /= 1000;
    i++;
  }
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${units[i]}`;
}

/** Whether a file fits an accept list. The browser only checks that in its own window. */
function isAccepted(file: File, accept = "") {
  const rules = accept.toLowerCase().split(",");
  const wanted = rules.map((rule) => rule.trim()).filter(Boolean);
  const name = file.name.toLowerCase();
  return (
    !wanted.length ||
    wanted.some((rule) => {
      if (rule.startsWith(".")) return name.endsWith(rule);
      if (rule.endsWith("/*")) return file.type.startsWith(rule.slice(0, -1));
      return rule === "*" || file.type === rule;
    })
  );
}

/** What to print on a file: up to four letters, such as PDF. */
function kindOf(name: string) {
  const end = name.split(".").pop() ?? "";
  if (!end || end === name || end.length > 4) return "FILE";
  const kind = end.toUpperCase();
  return { DOCX: "DOC", XLSX: "XLS", JPEG: "JPG" }[kind] ?? kind;
}

/** Whether a CSS colour is light, whatever way it's written. */
function isLight(color: string) {
  const c = document.createElement("canvas").getContext("2d")!;
  c.fillStyle = color;
  c.fillRect(0, 0, 1, 1);
  const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
  return r * 0.3 + g * 0.6 + b * 0.1 > 128;
}

type Phase = "empty" | "wrapping" | "moving" | "arriving" | "done" | "failing" | "returned";

/**
 * Opens the mailroom in an element with these parts: [data-scene] for the 3D, [data-title] and
 * [data-note] for the words, a file input, an element with role="progressbar", one with
 * role="status", and buttons with data-do set to choose, cancel, bin, again and next. Options are
 * read as it goes. Returns a function that removes the behaviour and stops an upload.
 */
function mountMailroomUpload(box: HTMLElement, options: MailroomUploadOptions = {}): () => void {
  const find = (selector: string) => box.querySelector<HTMLElement>(selector)!;
  const holder = find("[data-scene]");
  const title = find("[data-title]");
  const note = find("[data-note]");
  const status = find("[role=status]");
  const progress = find("[role=progressbar]");
  const input = box.querySelector<HTMLInputElement>("input[type=file]")!;
  const buttons = [...box.querySelectorAll<HTMLButtonElement>("[data-do]")];
  const first = { title: title.textContent ?? "", note: note.textContent ?? "" };
  // React keeps new words in the attributes, because the text itself changes all the time.
  const welcome = () => ({
    title: title.dataset.title || first.title,
    note: note.dataset.note ?? first.note,
  });
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  let mail: Mail | null = null;
  let three: typeof THREE;
  let started = false;
  let removed = false;
  let phase: Phase = "empty";
  // Seconds of moving, so holding still doesn't skip anything.
  let time = 0;
  let since = 0;
  let file: File | null = null;
  let real = 0; // progress as reported
  let answer: "sent" | "failed" | null = null;
  let reason = "";
  let stopping: AbortController | null = null;
  let retry = false;
  let percent = 0;
  let over = false; // a file is being held above it
  let frame = 0;
  let last = 0;
  let held = 0; // how long it has been paused
  let seen = false;
  let photo = 0; // which picture we are waiting for

  let x = START;
  let speed = 0;
  let belt = 0;
  let hoverTo = 0;
  let thrown = -9; // when the last parcel was binned
  let sheetAt = -9; // when a fresh sheet was laid out
  let hits = 0; // which hard moments have been felt already
  let doneAt = -9;
  let dialText = "";
  let slow = 0;
  let sharp = 2;
  let tone = { color: "", light: false };
  let look = { x: 0, y: 0 };
  const hover = new Spring(0, 90, 15);
  const squash = new Spring(0, 260, 13);
  const lean = new Spring(0, 90, 9);
  const rock = new Spring(0, 200, 12);
  const load = new Spring(0, 190, 10);
  const weight = new Spring(0, 60, 6.5);
  const gulp = new Spring(0, 150, 9);
  const hop = new Spring(0, 120, 8);
  const turn = new Spring(0, 70, 9);
  const tie = new Spring(0, 210, 12);
  const eyeX = new Spring(0, 40, 13);
  const eyeY = new Spring(0, 40, 13);

  /** The words, the buttons and the progress, for where it is now. */
  function tell() {
    const words = {
      empty: over ? "" : welcome().note,
      wrapping: "Wrapping",
      moving: `On its way, ${percent}%`,
      arriving: "Nearly there",
      done: "Delivered",
      failing: "Coming back",
      returned: `Returned to sender. ${reason}`,
    }[phase];
    title.textContent =
      phase === "empty" ? (over ? "Let go to post it" : welcome().title) : (file?.name ?? "");
    note.textContent = words;
    const bad = phase === "failing" || phase === "returned";
    if (bad) note.style.color = tone.light ? "#FF8A84" : "#C4262E";
    else if (phase === "done") note.style.color = tone.light ? "#4BE39A" : "#0E8A50";
    else note.style.color = "";

    const busy = phase === "wrapping" || phase === "moving" || phase === "arriving";
    progress.hidden = !busy;
    progress.setAttribute("aria-label", `Uploading ${file?.name ?? ""}`);
    progress.setAttribute("aria-valuenow", String(percent));
    // Percentages would be too much to read out, and they are on the progress bar.
    const spoken = phase === "moving" ? "On its way" : phase === "empty" ? "" : (words ?? "");
    if (status.textContent !== spoken) status.textContent = spoken;

    const shown: Record<string, boolean> = {
      choose: phase === "empty",
      // Once it has all gone, there is nothing left to cancel.
      cancel: busy && answer === null,
      bin: phase === "returned",
      again: phase === "returned",
      next: phase === "done",
    };
    // Someone using a keyboard keeps their place when a button makes way for another.
    const focused = [box, ...buttons].find((thing) => thing === document.activeElement);
    for (const button of buttons) button.hidden = !shown[button.dataset.do!];
    if (focused && (focused === box || focused.hidden)) {
      const next = buttons.filter((button) => !button.hidden).pop() ?? box;
      if (next !== focused) next.focus({ preventScroll: true });
    }
    holder.style.cursor = phase === "empty" ? "pointer" : "";
    box.dataset.phase = phase;
  }
  function enter(next: Phase, head = 0) {
    phase = next;
    since = time - head;
    hits = 0;
    if (next === "wrapping" || next === "empty") percent = 0;
    tell();
    wake();
  }

  async function post() {
    if (!file) return;
    const sending = file;
    const ticket = new AbortController();
    const { signal } = ticket;
    stopping = ticket;
    real = 0;
    answer = null;
    reason = "";
    const { maxSize, accept } = options;
    try {
      if (!isAccepted(sending, accept)) throw new Error("This kind of file can’t be posted here.");
      if (maxSize && sending.size > maxSize)
        throw new Error(`Too heavy. The limit is ${readableSize(maxSize)}.`);
      await Promise.race([
        options.onUpload?.(sending, {
          signal,
          onProgress: (share) => {
            if (stopping === ticket) real = clamp(share);
          },
        }),
        new Promise((_, stop) => signal.addEventListener("abort", stop)),
      ]);
      if (stopping !== ticket) return;
      real = 1;
      answer = "sent";
    } catch (error) {
      if (stopping !== ticket) return;
      answer = "failed";
      reason = "Something went wrong.";
      if (error instanceof Error && error.message) reason = error.message;
      if (signal.aborted) reason = "Cancelled.";
    }
    tell();
  }
  /** Something that is felt once, at a moment in the phase. */
  function felt(bit: number, when: boolean, what: () => void) {
    if (when && !(hits & bit)) {
      hits |= bit;
      what();
    }
  }

  async function open3D() {
    if (started) return;
    started = true;
    try {
      const [lib, { RoomEnvironment }, { RoundedBoxGeometry }] = await Promise.all([
        import("three"),
        import("three/examples/jsm/environments/RoomEnvironment.js"),
        import("three/examples/jsm/geometries/RoundedBoxGeometry.js"),
      ]);
      if (removed) return;
      three = lib;
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
      mail = buildMailroom(three, new RoomEnvironment(), RoundedBoxGeometry, canvas);
      holder.replaceChildren(canvas);
      if (file) print(file);
      wake();
    } catch (error) {
      if (removed) return;
      // The words and the buttons still do the whole job.
      console.warn(
        "Mailroom upload is working without its scene, because 3D isn’t available.",
        error,
      );
      holder.style.border = "1px dashed";
    }
  }

  function tick(now: number) {
    frame = 0;
    const raw = last ? now / 1000 - last : 0;
    last = now / 1000;
    if (options.paused) {
      // Paused from the start, it still shows the empty mailroom.
      held += raw;
      if (held > 0.5) open3D();
      if (!mail || time > 0) return wake();
    } else {
      held = 0;
      open3D();
    }
    time += clamp(raw, 0.001, 0.1);
    const dt = clamp(raw, 0, 0.04);
    const quiet = calm.matches;
    const { color } = getComputedStyle(box);
    if (tone.color !== color) {
      tone = { color, light: isLight(color) };
      tell();
    }

    // ---- Where the parcel is, and how fast it goes. Its speed only ever changes gently.
    let want = 0;
    let grip = 7;
    if (phase === "wrapping" && (time - since > LEAVE || quiet)) {
      retry = false;
      enter("moving");
    }
    if (phase === "moving") {
      if (answer === "failed") enter("failing");
      else {
        const goal = answer === "sent" ? END + 1 : mix(START, END, Math.min(real, 0.985));
        want = clamp((goal - x) * 3.6, 0, 2.1);
        const whole = Math.floor(part(x, START, END) * 100);
        if (whole !== percent) {
          percent = whole;
          tell();
        }
        if (answer === "sent" && x >= END - 0.03) enter("arriving");
      }
    }
    if (phase === "arriving") {
      want = 2.3;
      felt(1, x > END + 0.75, () => (gulp.v += 2.6));
      if (x > POST - 0.05) {
        doneAt = time;
        enter("done");
        turn.v += 4;
        hop.v += 3.4;
        gulp.v -= 2.2;
        if (file) options.onDone?.(file);
      }
    }
    if (phase === "failing" && time - since > 0.98) {
      want = -clamp((x - START) * 3.4, 0, 2.5);
      grip = 5;
      if (x - START < 0.012 && Math.abs(speed) < 0.08) {
        enter("returned");
        squash.v += 1.6;
      }
    }
    const before = speed;
    speed += (want - speed) * (1 - Math.exp(-dt * grip));
    if (phase === "empty" || phase === "done" || phase === "returned") speed = 0;
    x += speed * dt;
    if (phase === "wrapping" || phase === "returned") x = START;
    belt += speed * dt;

    const s = time - since;
    if (mail) draw(mail, s, dt, quiet, dt ? (speed - before) / dt : 0);

    // Go easy on slow machines.
    if (raw < 0.2) slow = slow * 0.95 + raw * 1000 * 0.05;
    if (slow > 30 && sharp > 1) {
      sharp -= 0.5;
      slow = 16;
    }
    const waiting = phase === "done" || phase === "empty" || phase === "returned";
    const resting =
      (phase === "done" && s > 5.5) ||
      (phase === "returned" && s > 2) ||
      (quiet && phase === "empty" && s > 1) ||
      (!mail && waiting);
    if (resting && !options.paused) last = 0;
    else wake();
  }

  function draw(m: Mail, s: number, dt: number, quiet: boolean, push: number) {
    const gone = time - thrown < 0.9;
    const wrapping = phase === "wrapping" && !retry;
    const h = hover.to(hoverTo, dt);

    // ---- The sheet of paper, and the file dropping onto it.
    const lying = phase === "empty" || (wrapping && s < WRAPPED);
    const come = quiet ? 1 : part(time - sheetAt, 0, 0.75);
    felt(1, wrapping && s > LAND, () => {
      load.v += 5;
      squash.v += 1;
    });
    const onScale =
      (phase === "wrapping" && (retry || s > LAND)) ||
      ((phase === "moving" || phase === "failing" || phase === "returned") && x < START + 1.1);
    const sink = load.to(onScale ? 1 : 0, dt) * 0.02;
    m.plate.position.y = 0.035 - sink;
    const top = 0.08 - sink;
    m.sheet.visible = lying && come > 0;
    if (m.sheet.visible) {
      const c = 1 - ease(come);
      m.sheet.position.set(START + Math.sin(come * 5) * c * 0.5, top + c * 2.6, 0);
      m.sheet.rotation.set(c * 0.5, c * 0.9, Math.sin(come * 7) * c * 0.35);
      m.sheet.scale.setScalar(mix(1, 0.6, c * c));
      const breath = quiet ? 0 : Math.sin(time * 1.8);
      m.mark.material.opacity =
        phase === "empty" ? clamp(0.62 + h * 0.38 + breath * 0.06) : 1 - part(s, 0, 0.3);
      m.flaps.forEach((flap, i) => {
        const wait = flap.ends ? (i ? 0.06 : 0) : 0.36 + (i - 2) * 0.1;
        const a = phase === "wrapping" ? ease(part(s, LAND + 0.02 + wait, LAND + 0.5 + wait)) : 0;
        const b = phase === "wrapping" ? ease(part(s, LAND + 0.32 + wait, LAND + 0.74 + wait)) : 0;
        const idle = 0.22 + breath * 0.035 * (i % 2 ? 1 : -1) + h * 0.5 + c * 1.1;
        // The paper gives a little when the file lands
        const give =
          phase === "wrapping" && s > LAND
            ? Math.sin((s - LAND) * 24) * Math.exp(-(s - LAND) * 7) * 0.2
            : 0;
        flap.bend(clamp(a + (1 - a) * h * 0.1), b, (1 - a) * (idle + give));
      });
    }
    const waiting = phase === "empty" && h > 0.02;
    m.page.visible = waiting || (wrapping && s < WRAPPED);
    if (m.page.visible) {
      const fall = phase === "empty" ? 0 : part(s, 0, LAND);
      const drop = fall * fall * (2.2 - 1.2 * fall);
      const sway = 1 - fall;
      const high = mix(2.75, 1.45, clamp(phase === "empty" ? h : Math.max(h, 0.0)));
      m.page.position.set(
        START + Math.sin(fall * 6 + 0.4) * 0.2 * sway,
        mix(high + (quiet ? 0 : Math.sin(time * 2.4) * 0.05 * sway), top + 0.03, drop),
        mix(0.1, 0, drop),
      );
      m.page.rotation.set(
        -Math.PI / 2 + sway * (0.85 + Math.sin(fall * 7) * 0.25),
        Math.sin(fall * 5) * 0.3 * sway,
        0,
      );
      m.bendPage(
        0.5 * sway + Math.exp(-Math.max(s - LAND, 0) * 9) * 0.25 * fall,
        0.05 * sway,
        time,
      );
    }

    // ---- The parcel.
    const m2 = m.parcel;
    const here =
      (phase === "wrapping" && (retry || s >= WRAPPED)) ||
      phase === "moving" ||
      phase === "arriving" ||
      phase === "failing" ||
      phase === "returned" ||
      gone;
    m2.visible = here;
    const t = wrapping ? s : 99;
    felt(2, wrapping && s >= WRAPPED, () => (squash.v += 2.4));
    felt(4, wrapping && s >= WRAPPED + 0.42, () => (squash.v += 1.5));
    const thump = phase === "wrapping" ? STAMP : phase === "failing" ? 0.5 : 99;
    felt(8, s >= thump, () => {
      rock.v -= 2.3;
      squash.v += 1.2;
    });
    const sq = squash.to(0, dt);
    const tilt = lean.to(clamp(push * 0.016, -0.09, 0.09), dt);
    const back = rock.to(0, dt);
    const knot = tie.to(t > WRAPPED + 0.4 ? 1 : 0, dt);
    if (here) {
      const q = clamp(1 - sq * 0.9, 0.75, 1.2);
      const wide = 1 / Math.sqrt(q);
      const off = ease(part(x, START + 0.55, START + 1.35));
      m2.position.set(
        x,
        mix(top, 0, off) + (quiet ? 0 : Math.sin(belt * 9) * 0.006 * clamp(Math.abs(speed))),
        back * 0.5,
      );
      m2.rotation.set(back, 0, tilt);
      m2.scale.set(wide, q, wide);
      if (gone && phase === "empty") {
        // Binned: a hop off the front of the belt
        const b = time - thrown;
        m2.position.set(START, 0.08 + b * 3.6 - b * b * 8.4, b * 2.7);
        m2.rotation.set(b * 4.2, 0, b * 0.7);
        m2.scale.setScalar(1 - ease(part(b, 0.45, 0.85)));
      }
      m.twine.forEach((string, i) => {
        const share = ease(part(t, WRAPPED + 0.02 + i * 0.16, WRAPPED + 0.42 + i * 0.12));
        string.mesh.geometry.setDrawRange(0, Math.floor((string.count * share) / 3) * 3);
        string.mesh.visible = share > 0;
      });
      m.bow.scale.setScalar(Math.max(knot, 0.001));
      m.ears.forEach((ear, i) => {
        ear.rotation.z = (i ? -1 : 1) * (tilt * 3 + sq * 1.4) - speed * 0.05;
      });
      const stuck = part(t, WRAPPED + 0.5, WRAPPED + 0.74);
      m.stamp.mesh.visible = stuck > 0;
      m.stamp.mesh.scale.setScalar(mix(1.9, 1, ease(stuck)));
      m.stamp.mesh.position.z = BOX.d / 2 + 0.013 + (1 - ease(stuck)) * 0.5;
      m.stamp.material.opacity = clamp(stuck * 3);
      m.inked.mesh.visible = phase === "wrapping" ? s >= STAMP : true;
      const red = phase === "failing" ? s >= 0.5 : phase === "returned" || gone;
      const peel = retry && phase === "wrapping" ? ease(part(s, AGAIN, AGAIN + 0.4)) : 0;
      m.label.mesh.visible = red || (retry && peel < 1);
      m.label.mesh.position.set(peel * 0.3, 0.35 + peel * 0.9, BOX.d / 2 + 0.043 + peel * 0.7);
      m.label.mesh.rotation.set(-peel * 1.2, 0, 0.07 - peel);
      m.label.material.opacity = 1 - peel;
    }

    // ---- The stamp swings down, turns, and thumps the front.
    const at = s - thump;
    m.stamper.visible = !quiet && at > -0.6 && at < 0.62;
    if (m.stamper.visible) {
      const u = at < 0 ? part(at, -0.6, 0) ** 2.1 : 1 - ease(part(at, 0.07, 0.62));
      const mx = phase === "failing" ? x : x - 0.16;
      const my = 0.42;
      const bez = (a: number, b: number, c: number) =>
        (1 - u) ** 2 * a + 2 * u * (1 - u) * b + u * u * c;
      m.stamper.position.set(
        bez(mx - 0.5, mx - 0.1, mx),
        bez(3.4, 0.9, my),
        bez(1, 2.6, BOX.d / 2 + 0.05 + back * 0.5),
      );
      m.stamper.rotation.set(ease(part(u, 0.1, 0.85)) * (Math.PI / 2), 0, (1 - u) * 0.5);
      m.ink.color.set(phase === "failing" ? "#D7323A" : "#43268A");
    }

    // ---- The scale's needle, the belt and its lights.
    const size = file?.size ?? 0;
    const heavy = weight.to(onScale ? clamp(Math.log10(Math.max(size, 1)) / 9, 0.04, 1) : 0, dt);
    m.needle.rotation.z = -mix(-0.72, 0.72, clamp(heavy, -0.02, 1.04)) * Math.PI;
    const count = onScale
      ? phase === "wrapping" && !retry
        ? 1 - (1 - part(s, LAND, LAND + 0.9)) ** 3
        : 1
      : 0;
    const text = readableSize(Math.round(size * count));
    if (text !== dialText) m.setDial((dialText = text));
    m.tread.map.offset.x = -belt / 0.6;
    const bad = phase === "failing" || phase === "returned";
    for (const lamp of m.lamps) {
      const on =
        phase === "done" || phase === "arriving"
          ? 1
          : (phase === "moving" || bad) && x + 0.3 > lamp.x
            ? 1
            : 0;
      lamp.glow += (on - lamp.glow) * (1 - Math.exp(-dt * 11));
      lamp.material.color.set("#B9B0A2").lerp(m.tint.set(bad ? "#E8302A" : "#10B568"), lamp.glow);
      lamp.material.emissive.copy(m.tint);
      lamp.material.emissiveIntensity = lamp.glow * 0.45;
    }

    // ---- The letterbox: it swallows, hops and lets a paper plane go.
    const g = quiet ? 0 : gulp.to(0, dt);
    m.post.scale.set(1 + g * 0.42, 1 - g * 0.36, 1 + g * 0.42);
    const lid = quiet ? 0 : Math.abs(hop.to(0, dt));
    m.cap.position.y = 2.68 + lid * 1.5;
    m.cap.rotation.z = -lid * 0.55;
    m.sign.rotation.y = turn.to(phase === "done" ? 1 : 0, dt) * Math.PI;
    m.strips.forEach((strip, i) => {
      const near = x + BOX.w / 2 - (POST - 1.3);
      const lift =
        (phase === "moving" || phase === "arriving") && near > -0.02 && x < POST - 0.5
          ? clamp(0.25 + near * 1.5, 0, 1.15)
          : 0;
      strip.hinge.rotation.z = strip.swing.to(lift * (1 - Math.abs(i - 3) * 0.03), dt);
    });
    const air = time - doneAt;
    const f = part(air, 0.06, 2.5);
    const flying = !quiet && f > 0 && f < 1;
    m.plane.visible = flying;
    const gliding = mix(f, ease(f), 0.35);
    if (flying) {
      const p = m.flight.getPointAt(gliding);
      const dir = m.flight.getTangentAt(gliding);
      m.plane.position.copy(p);
      m.plane.lookAt(p.x + dir.x, p.y + dir.y, p.z + dir.z);
      m.plane.rotateZ(Math.sin(f * 11) * 0.35);
      m.plane.scale.setScalar(1.35 * clamp(f * 9));
    }
    for (const { t: when, dot } of m.dots) {
      const old = (gliding - when) * 2.44 + Math.max(air - 2.5, 0);
      dot.scale.setScalar(
        !quiet && air < 5 && old > 0.03
          ? ease(part(old, 0.03, 0.12)) * (1 - ease(part(old, 0.5, 1.1)))
          : 0,
      );
    }

    // ---- Camera.
    const wide = holder.clientWidth;
    const high = holder.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, sharp);
    if (m.renderer.getPixelRatio() !== ratio) m.renderer.setPixelRatio(ratio);
    const old = m.renderer.getSize(new three.Vector2());
    if (wide && high && (old.x !== wide || old.y !== high)) {
      m.renderer.setSize(wide, high, false);
      m.camera.aspect = wide / high;
      // In a narrow space it steps back, so both ends still fit.
      const fit = Math.max(16 / 9 / m.camera.aspect, 1);
      m.camera.fov = (Math.atan(Math.tan((22 * Math.PI) / 360) * fit) * 360) / Math.PI;
      m.camera.updateProjectionMatrix();
    }
    const ex = eyeX.to(quiet ? 0 : look.x, dt);
    const ey = eyeY.to(quiet ? 0 : look.y, dt);
    m.camera.position.set(-2.6 + ex * 1.2, 7.2 - ey * 0.7, 14.3);
    m.camera.lookAt(0.2, 0.62, 0);
    (m.floor.material as THREE.ShadowMaterial).opacity = tone.light ? 0.6 : 0.2;
    m.renderer.render(m.scene, m.camera);
  }

  /** Everything keeps going while a file is on its way, even when nobody is looking. */
  function wake() {
    if (!removed && (seen || phase !== "empty")) frame ||= requestAnimationFrame(tick);
  }

  /** Puts the kind of file on the page and on its postage stamp, or the photo itself. */
  function print(next: File) {
    const kind = kindOf(next.name);
    const mine = ++photo;
    mail?.pageMap.paint(pageArt(kind, null));
    mail?.postage.paint(stampArt(kind, null));
    if (!mail || !next.type.startsWith("image/")) return;
    createImageBitmap(next).then(
      (bitmap) => {
        if (mine === photo) {
          mail?.pageMap.paint(pageArt(kind, bitmap));
          mail?.postage.paint(stampArt(kind, bitmap));
        }
        bitmap.close();
      },
      () => {}, // Not a picture after all, so the letters stay.
    );
  }
  const ready = () => phase === "empty" || phase === "done" || phase === "returned";
  function take(next: File) {
    if (!ready()) return;
    file = next;
    print(next);
    retry = false;
    thrown = sheetAt = -9;
    x = START;
    speed = hoverTo = 0;
    post();
    enter("wrapping");
  }
  function clear() {
    thrown = phase === "returned" && !calm.matches ? time : -9;
    sheetAt = time + (phase === "returned" ? 0.35 : 0);
    file = null;
    answer = null;
    real = 0;
    x = START;
    enter("empty");
  }
  async function choose() {
    if (!options.pick) return input.click();
    const next = await options.pick();
    if (next && !removed) take(next);
  }
  const actions: Record<string, () => void> = {
    choose,
    cancel: () => stopping?.abort(),
    bin: clear,
    next: clear,
    again() {
      retry = true;
      post();
      enter("wrapping", AGAIN);
    },
  };

  /** Where the pointer is in the scene, from 0 to 1, or null when it's somewhere else. */
  function locate(e: MouseEvent) {
    const { left, top, width, height } = holder.getBoundingClientRect();
    const at = { x: (e.clientX - left) / width, y: (e.clientY - top) / height };
    return at.x >= 0 && at.x <= 1 && at.y >= 0 && at.y <= 1 ? at : null;
  }
  function click(e: MouseEvent) {
    const button = (e.target as Element).closest<HTMLElement>("[data-do]");
    if (button) actions[button.dataset.do!]?.();
    else if (e.target !== input && phase === "empty" && locate(e)) choose();
  }
  function move(e: PointerEvent) {
    if (e.pointerType === "touch") return;
    const at = locate(e);
    look = at ? { x: at.x * 2 - 1, y: at.y * 2 - 1 } : { x: 0, y: 0 };
    hoverTo = at && phase === "empty" ? 1 : 0;
    wake();
  }
  function leave() {
    look = { x: 0, y: 0 };
    hoverTo = 0;
    wake();
  }
  function hold(on: boolean) {
    hoverTo = on ? 1 : 0;
    if (over !== on) {
      over = on;
      tell();
    }
    wake();
  }
  function dragging(e: DragEvent) {
    if (!e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    hold(phase === "empty");
  }
  function dragLeave(e: DragEvent) {
    if (!box.contains(e.relatedTarget as Node | null)) hold(false);
  }
  function drop(e: DragEvent) {
    e.preventDefault();
    hold(false);
    const next = e.dataTransfer?.files[0];
    if (next) take(next);
  }
  function chosen() {
    const next = input.files?.[0];
    if (next) take(next);
    input.value = "";
  }

  const sizes = new ResizeObserver(wake);
  const sight = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (!seen) last = 0;
    wake();
  });
  const looks = new MutationObserver(wake);
  const words = new MutationObserver(tell);
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  sizes.observe(box);
  sight.observe(box);
  looks.observe(document.documentElement, { attributes: true });
  words.observe(title, { attributeFilter: ["data-title"] });
  words.observe(note, { attributeFilter: ["data-note"] });
  scheme.addEventListener("change", wake);
  box.addEventListener("click", click);
  box.addEventListener("pointermove", move);
  box.addEventListener("pointerleave", leave);
  box.addEventListener("dragenter", dragging);
  box.addEventListener("dragover", dragging);
  box.addEventListener("dragleave", dragLeave);
  box.addEventListener("drop", drop);
  input.addEventListener("change", chosen);
  tell();

  return () => {
    removed = true;
    cancelAnimationFrame(frame);
    stopping?.abort();
    stopping = null;
    sizes.disconnect();
    sight.disconnect();
    looks.disconnect();
    words.disconnect();
    scheme.removeEventListener("change", wake);
    box.removeEventListener("click", click);
    box.removeEventListener("pointermove", move);
    box.removeEventListener("pointerleave", leave);
    box.removeEventListener("dragenter", dragging);
    box.removeEventListener("dragover", dragging);
    box.removeEventListener("dragleave", dragLeave);
    box.removeEventListener("drop", drop);
    input.removeEventListener("change", chosen);
    mail?.dispose();
    holder.replaceChildren();
    phase = "empty";
    over = false;
    file = null;
    tell();
  };
}

/* React */

const HIDDEN: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
};
const BUTTON: CSSProperties = {
  padding: "0 20px",
  border: 0,
  font: "inherit",
  fontWeight: 500,
  lineHeight: "44px",
  letterSpacing: "inherit",
  cursor: "pointer",
};
const PLAIN: CSSProperties = {
  ...BUTTON,
  padding: "0 12px",
  background: "none",
  color: "inherit",
  textDecoration: "underline",
  textDecorationThickness: 1,
  textUnderlineOffset: 5,
};

export function MailroomUpload({
  title = "Drop a file to post it",
  hint = "",
  color = "#fc4c01",
  className,
  style,
  onUpload,
  onDone,
  accept,
  maxSize,
  pick,
  paused,
}: MailroomUploadOptions & {
  onUpload: NonNullable<MailroomUploadOptions["onUpload"]>;
  /** The words before there is a file. */
  title?: string;
  /** A smaller line under the title, such as what kinds of files you take. */
  hint?: string;
  /** The main button. */
  color?: string;
  className?: string;
  /** Without a `height`, the scene is 16 by 9 with the words under it. */
  style?: CSSProperties;
}) {
  const box = useRef<HTMLDivElement>(null);
  // The mailroom reads this as it goes, so new settings don't interrupt an upload.
  const live = useRef<MailroomUploadOptions>({});
  useEffect(() => {
    Object.assign(live.current, { onUpload, onDone, accept, maxSize, pick, paused });
  });
  useEffect(() => mountMailroomUpload(box.current!, live.current), []);
  const main = { ...BUTTON, background: color, color: "#000" };
  return (
    <div
      ref={box}
      data-slot="mailroom-upload"
      tabIndex={-1}
      className={className}
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        boxSizing: "border-box",
        width: 680,
        maxWidth: "100%",
        fontSize: 16,
        fontWeight: 400,
        lineHeight: 1.4,
        letterSpacing: 0,
        textAlign: "left",
        outline: "none",
        ...style,
      }}
    >
      <div
        data-scene=""
        aria-hidden="true"
        style={{ position: "relative", flex: "1 1 auto", minHeight: 0, aspectRatio: "16 / 9" }}
      />
      <div
        data-words=""
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px 16px",
          minHeight: 56,
        }}
      >
        <div style={{ flex: "1 1 160px", minWidth: 0 }}>
          <div
            data-title={title}
            style={{
              overflow: "hidden",
              fontWeight: 500,
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {title}
          </div>
          <div data-note={hint} style={{ fontVariantNumeric: "tabular-nums", opacity: 0.8 }}>
            {hint}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" data-do="choose" style={main}>
            Choose a file
          </button>
          <button type="button" data-do="cancel" hidden style={PLAIN}>
            Cancel
          </button>
          <button type="button" data-do="bin" hidden style={PLAIN}>
            Bin it
          </button>
          <button type="button" data-do="again" hidden style={main}>
            Send again
          </button>
          <button type="button" data-do="next" hidden style={main}>
            Send another
          </button>
        </div>
      </div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} hidden style={HIDDEN} />
      <span role="status" style={HIDDEN} />
      <input type="file" accept={accept} hidden />
    </div>
  );
}
