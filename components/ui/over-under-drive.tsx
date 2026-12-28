"use client";

// Over under drive from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { useEffect, useRef, type CSSProperties } from "react";
import type * as THREE from "three";

export type Level = "over" | "under";
export interface OverUnderDriveOptions {
  /** Metres to the split. Negative after it. */
  distance: number;
  /** The road of the route. */
  take: Level;
  /** Where the phone thinks you are, after the split. Leave it out while it does not know. */
  level?: Level;
  over?: string;
  under?: string;
  /** How high the flyover is, in metres. */
  rise?: number;
  trip?: { arrival: string; minutes: number; km: number };
  /** The driver moved along the road. Leave it out for a real trip: then nobody can move the map. */
  onDistance?: (metres: number) => void;
  /** Another road was chosen, before the split. */
  onTake?: (take: Level) => void;
  /** The driver changed roads, after the split. */
  onLevel?: (level: Level) => void;
  /** Drives once when it appears. */
  autoPlay?: boolean;
  /** Holds everything still. */
  paused?: boolean;
}

/**
 * The map knows where the ramp climbs, and the pressure sensor of the phone feels a climb: 1 hPa less is about 8.3 m up.
 * Together they say on which road you are. Undefined means: too early to tell.
 */
export function guessLevel(at: {
  pressureAtSplit: number;
  pressure: number;
  metresPast: number;
  rise?: number;
  rampLength?: number;
}): Level | undefined {
  const { pressureAtSplit, pressure, metresPast, rise = 6, rampLength = 80 } = at;
  const expected = rise * clamp(metresPast / rampLength);
  if (expected < 2.5) return undefined;
  return (pressureAtSplit - pressure) * 8.3 > expected / 2 ? "over" : "under";
}

type Three = typeof THREE;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const soft = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

// The world: s runs along the road with the split at 0, one unit is about 4 m. Height is a little exaggerated
const [START, END] = [500, -220];
const HIGH = 4.6;
const BLUE = "#2f8dff";
/** How far along the bar a place is, from 0 to 100. The split is at FORK. */
const along = (metres: number) => ((START - metres) / (START - END)) * 100;
const FORK = along(0);
const wind = (s: number) => 9 * Math.sin(s / 46) + 4 * Math.sin(s / 21 + 1) - 4 * Math.sin(1);
const lane = {
  over: (s: number) => 3.5 * soft(-26, 10, s) - 3.5 * soft(19, 35, s),
  under: (s: number) => -2.1 * soft(-26, 6, s) + 2.1 * soft(17, 34, s),
};
const climb = (s: number) => HIGH * soft(0, 21, s);
const height = { over: climb, under: () => 0 };
const [FROM, UPTO] = [-190, 190];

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

// ---------------------------------------------------------------- the city

/** What the city wants to know and to tell. */
interface World {
  face: string;
  names: () => [string, string];
  where: () => { distance: number; now: Level };
  /** How far somebody pulls to the other road, and where the mouse is. */
  hand: { pull: number; x: number; y: number };
  calm: () => boolean;
  held: () => boolean;
  /** Where the arrow is on the picture, from 0 to 1. */
  arrow: (x: number, y: number) => void;
}

/** A dark city from the driver's seat, with a road that splits into two heights. */
function buildCity(three: Three, view: HTMLCanvasElement, world: World) {
  const { face } = world;
  const renderer = new three.WebGLRenderer({ canvas: view, antialias: false });
  /** A place on the map: s along the road, side to the right of it, y up. */
  const spot = (s: number, side: number, y: number, out = new three.Vector3()) => {
    const dx = (wind(s + 0.1) - wind(s - 0.1)) / 0.2;
    const n = Math.hypot(1, dx);
    return out.set(wind(s) + side / n, y, -s + (side * dx) / n);
  };
  /** A flat box that follows the road. */
  function strip(
    from: number,
    upto: number,
    l: (s: number) => number,
    r: (s: number) => number,
    y: (s: number) => number,
    thick: number,
    step = 0.8,
  ) {
    const n = Math.ceil((upto - from) / step);
    const pos = new Float32Array((n + 1) * 24);
    const nor = new Float32Array((n + 1) * 24);
    const along = new Float32Array((n + 1) * 8);
    const index: number[] = [];
    const v = new three.Vector3();
    const face = [
      [0, 1, 0],
      [1, 0, 0],
      [-1, 0, 0],
      [0, -1, 0],
    ];
    for (let i = 0; i <= n; i++) {
      const s = mix(from, upto, i / n);
      const [a, b, t] = [l(s), r(s), y(s)];
      [
        [a, t],
        [b, t],
        [b, t],
        [b, t - thick],
        [a, t - thick],
        [a, t],
        [b, t - thick],
        [a, t - thick],
      ].forEach(([side, h], k) => {
        spot(s, side, h, v).toArray(pos, (i * 8 + k) * 3);
        nor.set(face[k >> 1], (i * 8 + k) * 3);
        along[i * 8 + k] = s;
      });
      if (i < n)
        for (let f = 0; f < 4; f++) {
          const o = i * 8 + f * 2;
          index.push(o, o + 1, o + 8, o + 1, o + 9, o + 8);
        }
    }
    const g = new three.BufferGeometry();
    g.setAttribute("position", new three.BufferAttribute(pos, 3));
    g.setAttribute("normal", new three.BufferAttribute(nor, 3));
    g.setAttribute("along", new three.BufferAttribute(along, 1));
    g.setIndex(index);
    return g;
  }

  let sharp = Math.min(1.75, devicePixelRatio);
  renderer.setPixelRatio(1);
  const scene = new three.Scene();
  const fog = (scene.fog = new three.Fog("#141a26", 28, 125));
  const camera = new three.PerspectiveCamera(50, 1, 0.2, 400);
  const hemi = new three.HemisphereLight("#a9bfe8", "#171a24", 2.2);
  const moon = new three.DirectionalLight("#cfdcff", 1.6);
  moon.position.set(-30, 40, 20);
  scene.add(hemi, moon);
  const add = <M extends THREE.Material>(
    g: THREE.BufferGeometry,
    m: M,
    parent: THREE.Object3D = scene,
  ) => {
    const mesh = new three.Mesh(g, m);
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };
  const lit = (color: string, more = {}) =>
    new three.MeshLambertMaterial({ color, side: three.DoubleSide, ...more });
  const flat = (color: string, more = {}) =>
    new three.MeshBasicMaterial({ color, side: three.DoubleSide, ...more });

  // the same city every time
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // the sky
  const dome = new three.ShaderMaterial({
    side: three.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      low: { value: new three.Color() },
      high: { value: new three.Color() },
      dawn: { value: 0 },
    },
    vertexShader:
      "varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec3 p; uniform vec3 low, high; uniform float dawn;
        void main(){
          vec3 d = normalize(p);
          vec3 c = mix(low, high, smoothstep(0., .42, d.y));
          c += dawn * vec3(.34, .2, .3) * exp(-max(d.y, 0.) * 13.) * (.55 + .45 * d.x);
          vec3 g = floor(d * 330.); float n = fract(sin(dot(g, vec3(12.99, 78.23, 37.72))) * 43758.5);
          c += step(.9985, n) * smoothstep(.1, .4, d.y) * .35;
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
  });
  const sky = add(new three.SphereGeometry(300, 32, 20), dome);

  // the ground, streets, a park and water
  const plane = (w: number, d: number, x: number, y: number, z: number, m: THREE.Material) =>
    add(new three.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z), m);
  plane(700, 700, 0, -0.04, 0, lit("#262b37"));
  const street = lit("#3a4150");
  const [BLOCK_X, BLOCK_Z] = [24, 21];
  for (let k = -9; k <= 9; k++) {
    plane(360, 2.1, 0, -0.02, k * BLOCK_Z + 10.5, street);
    if (Math.abs(k) < 8 && k) plane(1.9, 420, k * BLOCK_X, -0.015, 0, street);
  }
  plane(20, 38, -36, 0, -31.5, lit("#1f4a3a"));
  plane(20.5, 37, 60, 0, 10.5, lit("#1f4a3a"));
  plane(150, 420, 178, 0.01, 0, lit("#17375c"));

  // the houses
  const box = new three.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const shade = new Float32Array(box.attributes.position.count * 3);
  for (let i = 0; i < box.attributes.position.count; i++)
    shade.fill(box.attributes.position.getY(i) > 0.5 ? 1 : 0.5, i * 3, i * 3 + 3);
  box.setAttribute("color", new three.BufferAttribute(shade, 3));
  const houses: THREE.Matrix4[] = [];
  const trees: THREE.Matrix4[] = [];
  const inPark = (x: number, z: number) =>
    (Math.abs(x + 36) < 10.5 && Math.abs(z + 31.5) < 20) ||
    (Math.abs(x - 60) < 11 && Math.abs(z - 10.5) < 19.5);
  const clear = (x: number, z: number, r: number) => Math.abs(x - wind(-z)) > 7.2 + r;
  for (let bx = -7; bx < 4; bx++)
    for (let bz = -9; bz < 9; bz++) {
      const [cx, cz] = [(bx + 0.5) * BLOCK_X, bz * BLOCK_Z + 21];
      const [nx, nz] = [3, 2];
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) {
          const [w, d] = [mix(4.2, 6.2, rnd()), mix(5.5, 8, rnd())];
          const x = cx + (i - (nx - 1) / 2) * 7 + (rnd() - 0.5);
          const z = cz + (j - (nz - 1) / 2) * 8.8;
          const r = Math.max(w, d) / 2;
          const tall = rnd();
          const far = Math.abs(x - wind(-z));
          const h =
            far < 17 ? mix(1.3, 3.4, tall) : mix(1.6, 6.5, tall) + (tall > 0.86 ? 7 * rnd() : 0);
          if (!clear(x, z, r) || rnd() < 0.08) {
            if (clear(x, z, 0) && rnd() < 0.7)
              trees.push(new three.Matrix4().makeScale(0.8, 0.9, 0.8).setPosition(x, 0.8, z));
            continue;
          }
          if (inPark(x, z)) {
            for (let k = 0; k < 5; k++) {
              const q = mix(0.7, 1.25, rnd());
              trees.push(
                new three.Matrix4()
                  .makeScale(q, q * 1.1, q)
                  .setPosition(x + (rnd() - 0.5) * 7, q, z + (rnd() - 0.5) * 8),
              );
            }
            continue;
          }
          houses.push(new three.Matrix4().makeScale(w, h, d).setPosition(x, 0, z));
          if (rnd() < 0.4)
            houses.push(
              new three.Matrix4()
                .makeScale(w * 0.5, h + 0.7, d * 0.45)
                .setPosition(x + 0.4, 0, z - 0.5),
            );
        }
    }
  const wall = lit("#566079", { vertexColors: true });
  const lights = { value: 1 };
  wall.onBeforeCompile = (k) => {
    k.uniforms.lights = lights;
    k.vertexShader = k.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vP, vF; flat varying vec3 vS; flat varying float vK;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vP = position; vF = normal; vK = fract(instanceMatrix[3].x * .371 + instanceMatrix[3].z * .737);
        vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));`,
      );
    k.fragmentShader = k.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vP, vF; flat varying vec3 vS; flat varying float vK; uniform float lights;\nfloat hh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }",
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
          vec3 size = vP * vS;
          if (vF.y < .5) {
            vec2 w = abs(vF.x) > .5 ? size.zy : size.xy;
            w = w / vec2(.62, .66) + vec2(37., 0.);
            vec2 c = floor(w), f = fract(w), e = fwidth(w) + .001;
            float near = clamp(1.5 - max(e.x, e.y) * 1.8, 0., 1.);
            vec2 a = smoothstep(vec2(.24) - e, vec2(.24) + e, f) * (1. - smoothstep(vec2(.76) - e, vec2(.76) + e, f));
            float r = hh(c + vK * 91.), on = step(.66, r) * step(.5, c.y);
            vec3 warm = mix(vec3(1., .56, .2), vec3(.55, .72, 1.), step(.93, r));
            totalEmissiveRadiance += warm * lights * on * mix(.12, a.x * a.y, near) * (.35 + .65 * hh(c.yx + vK)) * .95;
            totalEmissiveRadiance += vec3(.09, .1, .16) * lights * exp(-size.y * .9); // the street lights it from below
          } else {
            vec2 q = min(vP.xz + .5, .5 - vP.xz) * vS.xz;
            float d = min(q.x, q.y), g = fwidth(d) + .001;
            totalEmissiveRadiance += vec3(.12, .17, .3) * (1. - smoothstep(.07, .07 + g * 1.5, d)) * lights;
          }`,
      );
  };
  const city = new three.InstancedMesh(box, wall, houses.length);
  houses.forEach((m, i) => city.setMatrixAt(i, m));
  const tint = new three.Color();
  houses.forEach((_, i) =>
    city.setColorAt(i, tint.set("#ffffff").multiplyScalar(mix(0.82, 1.1, rnd()))),
  );
  city.frustumCulled = false;
  // trees along the road, and every tree is a few round crowns
  for (let s = FROM; s < UPTO; s += 3.1)
    for (const k of [-1, 1]) {
      if (rnd() < 0.22) continue;
      const v = spot(s + rnd() * 1.6, k * mix(6.1, 7.4, rnd()), 0);
      trees.push(new three.Matrix4().makeScale(0.7, 0.75, 0.7).setPosition(v.x, 0.7, v.z));
    }
  const crowns = trees.flatMap((m) => {
    const [at, size] = [new three.Vector3().setFromMatrixPosition(m), m.elements[0]];
    const turn = rnd() * 6;
    return [0, 1, 2, 3].map((i) => {
      const q = size * (i ? mix(0.42, 0.62, rnd()) : 0.68);
      const a = turn + i * 2.1;
      const o = i ? size * 0.5 : 0;
      return new three.Matrix4()
        .makeScale(q, q * 0.92, q)
        .setPosition(
          at.x + Math.cos(a) * o,
          size * (i ? mix(0.55, 0.95, rnd()) : 1.05),
          at.z + Math.sin(a) * o,
        );
    });
  });
  const wood = new three.InstancedMesh(
    new three.IcosahedronGeometry(1, 2),
    lit("#22503f"),
    crowns.length,
  );
  crowns.forEach((m, i) => wood.setMatrixAt(i, m));
  wood.frustumCulled = false;
  scene.add(city, wood);

  // the roads
  const [tar, edge] = ["#414a5e", "#8e9ab3"];
  const road = { over: lit(tar, { transparent: true }), under: lit(tar, { transparent: true }) };
  const curb = {
    over: flat(edge, { transparent: true }),
    under: flat(edge, { transparent: true }),
  };
  const paint = flat("#c5cede", { transparent: true, opacity: 0.75 });
  const HALF = 1.95;
  add(
    strip(
      FROM,
      1.4,
      () => -3.7,
      () => 3.7,
      () => 0.03,
      0.05,
    ),
    lit(tar),
  );
  for (const k of [-1, 1])
    add(
      strip(
        FROM,
        0,
        () => k * 3.7 - 0.07,
        () => k * 3.7 + 0.07,
        () => 0.06,
        0.03,
      ),
      flat(edge),
    );
  const make = (on: Level) => {
    const c = lane[on];
    const y = height[on];
    add(
      strip(
        on === "over" ? 0.4 : -1,
        UPTO,
        (s) => c(s) - HALF,
        (s) => c(s) + HALF,
        (s) => y(s) + 0.035,
        on === "over" ? 0.42 : 0.05,
      ),
      road[on],
    );
    for (const k of [-1, 1])
      add(
        strip(
          1.4,
          UPTO,
          (s) => c(s) + k * HALF - 0.07,
          (s) => c(s) + k * HALF + 0.07,
          (s) => y(s) + (on === "over" ? 0.3 : 0.07),
          on === "over" ? 0.3 : 0.03,
        ),
        curb[on],
      );
  };
  make("under");
  make("over");
  for (let s = FROM; s < -3; s += 3.4)
    add(
      strip(
        s,
        s + 1.5,
        () => -0.05,
        () => 0.05,
        () => 0.045,
        0.01,
      ),
      paint,
    );

  // pillars, and lamps under the deck
  const pillar = road.over;
  const lampLight = flat("#ffcf8a", { transparent: true, fog: false });
  const pool = flat("#ffb765", {
    transparent: true,
    blending: three.AdditiveBlending,
    depthWrite: false,
  });
  const lamps = new three.Group();
  scene.add(lamps);
  for (let s = 14; s < UPTO; s += 9) {
    const c = lane.over(s);
    const h = climb(s) - 0.35;
    const turn = Math.atan2(wind(s + 1) - wind(s - 1), 2);
    for (const k of s > 27 ? [-1, 1] : [0]) {
      const m = add(new three.BoxGeometry(0.5, h, 0.5).translate(0, h / 2, 0), pillar);
      spot(s, c + k * 2.75, 0, m.position);
      m.rotation.y = -turn;
    }
    if (s > 27) {
      const beam = add(new three.BoxGeometry(6, 0.4, 0.55), pillar);
      spot(s, c, h - 0.12, beam.position);
      beam.rotation.y = -turn;
    }
    if (s > 23)
      for (const o of [2.5, 6.5]) {
        const m = add(new three.BoxGeometry(0.75, 0.06, 0.16), lampLight, lamps);
        spot(s + o, lane.over(s + o), climb(s + o) - 0.44, m.position);
        const g = add(new three.CircleGeometry(1.7, 28).rotateX(-Math.PI / 2), pool, lamps);
        spot(s + o, lane.over(s + o), 0.05, g.position);
      }
  }
  // a soft round light
  const round = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.4, "rgba(255,255,255,.4)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new three.CanvasTexture(c);
  })();
  pool.map = round;

  // street lamps: a pole, a bulb and a pool of light
  const posts: [number, number, number, number][] = [];
  for (let s = FROM + 5; s < UPTO; s += 8.5) {
    if (s < -3) for (const k of [-1, 1]) posts.push([s, k * 4.35, 0, k]);
    else if (s < 24) posts.push([s, lane.under(s) - 2.6, 0, -1]);
    if (s > 2)
      for (const k of [-1, 1]) posts.push([s, lane.over(s) + k * 2.02, climb(s), k * 0.45]);
  }
  const m4 = new three.Matrix4();
  const many = (
    g: THREE.BufferGeometry,
    m: THREE.Material,
    put: (o: [number, number, number, number], v: THREE.Vector3) => number,
  ) => {
    const it = new three.InstancedMesh(g, m, posts.length);
    it.frustumCulled = false;
    const v = new three.Vector3();
    posts.forEach((o, i) => {
      const h = put(o, v);
      it.setMatrixAt(i, m4.makeScale(1, h, 1).setPosition(v));
    });
    scene.add(it);
    return it;
  };
  const tallOf = (y: number) => (y > 0.05 ? 0.95 : 1.9);
  many(
    new three.CylinderGeometry(0.035, 0.05, 1, 6).translate(0, 0.5, 0),
    lit("#7c879d"),
    ([s, a, y], v) => (spot(s, a, y, v), tallOf(y)),
  );
  const bulbs = flat("#ffd9a0", { fog: true });
  many(
    new three.SphereGeometry(0.1, 10, 8),
    bulbs,
    ([s, a, y, k], v) => (spot(s, a - k * 0.22, y + tallOf(y), v), 0.6),
  );
  const pools = flat("#ff9c45", {
    map: round,
    transparent: true,
    blending: three.AdditiveBlending,
    depthWrite: false,
    opacity: 0.2,
  });
  many(
    new three.CircleGeometry(2.1, 24).rotateX(-Math.PI / 2),
    pools,
    ([s, a, y, k], v) => (spot(s, a - k * 0.7, y + 0.075, v), 1),
  ).renderOrder = 1;

  // traffic on the streets of the city
  const cars = Array.from({ length: 150 }, () => {
    const cross = rnd() < 0.62;
    const k = Math.floor(mix(-8, 8, rnd()));
    const dir = rnd() < 0.5 ? -1 : 1;
    return {
      cross,
      at: cross ? k * BLOCK_Z + 10.5 + dir * 0.5 : (k || 1) * BLOCK_X * 0.999 - dir * 0.45,
      dir,
      go: mix(4.5, 8.5, rnd()),
      from: rnd() * 260,
    };
  });
  const lampFront = new three.InstancedMesh(
    new three.BoxGeometry(0.46, 0.13, 0.13),
    flat("#fff1d2"),
    cars.length,
  );
  const lampBack = new three.InstancedMesh(
    new three.BoxGeometry(0.46, 0.13, 0.13),
    flat("#ff2f2a"),
    cars.length,
  );
  const hull = new three.InstancedMesh(
    new three.BoxGeometry(0.52, 0.36, 1.05),
    lit("#2a3040"),
    cars.length,
  );
  const shine = new three.InstancedMesh(
    new three.PlaneGeometry(1.5, 3.4).rotateX(-Math.PI / 2).translate(0, 0, -1.9),
    flat("#ffe2ae", {
      map: round,
      transparent: true,
      blending: three.AdditiveBlending,
      depthWrite: false,
      opacity: 0.4,
    }),
    cars.length,
  );
  for (const m of [lampFront, lampBack, hull, shine]) {
    m.frustumCulled = false;
    scene.add(m);
  }
  const turnY = new three.Quaternion();
  const [one, none, upY] = [
    new three.Vector3(1, 1, 1),
    new three.Vector3(0, 0, 0),
    new three.Vector3(0, 1, 0),
  ];
  const carAt = new three.Vector3();
  const traffic = (t: number) => {
    cars.forEach((c, i) => {
      const w = ((((c.from + t * c.go) % 260) + 260) % 260) - 130;
      carAt.set(c.cross ? w * c.dir - 40 : c.at, 0.28, c.cross ? c.at : w * c.dir);
      const hidden = Math.abs(carAt.x - wind(-carAt.z)) < 5.2 || carAt.x > 98;
      turnY.setFromAxisAngle(upY, c.cross ? (-c.dir * Math.PI) / 2 : c.dir > 0 ? Math.PI : 0);
      const put = (m: THREE.InstancedMesh, z: number, y: number) => {
        const v = new three.Vector3(0, y, z).applyQuaternion(turnY).add(carAt);
        m.setMatrixAt(i, m4.compose(v, turnY, hidden ? none : one));
      };
      put(hull, 0, 0);
      put(lampFront, -0.5, -0.03);
      put(lampBack, 0.5, 0);
      put(shine, -0.4, -0.24);
    });
    for (const m of [lampFront, lampBack, hull, shine]) m.instanceMatrix.needsUpdate = true;
  };

  // the divider
  const board = document.createElement("canvas");
  [board.width, board.height] = [64, 128];
  const bg = board.getContext("2d")!;
  bg.fillStyle = "#ffc93c";
  bg.fillRect(0, 0, 64, 128);
  bg.strokeStyle = "#15181f";
  bg.lineWidth = 13;
  for (let i = -1; i < 6; i++) {
    bg.beginPath();
    bg.moveTo(0, i * 32 + 26);
    bg.lineTo(32, i * 32);
    bg.lineTo(64, i * 32 + 26);
    bg.stroke();
  }
  const boardMap = new three.CanvasTexture(board);
  boardMap.colorSpace = three.SRGBColorSpace;
  const nose = add(
    new three.BoxGeometry(0.62, 1.15, 0.24).translate(0, 0.6, 0),
    new three.MeshBasicMaterial({ map: boardMap }),
  );
  spot(6.4, 0.45, 0, nose.position);

  // the route
  const route = (["over", "under"] as const).map((on) => {
    const u = {
      from: { value: FROM },
      upto: { value: UPTO },
      alpha: { value: 1 },
      move: { value: 0 },
      time: { value: 0 },
    };
    const m = new three.ShaderMaterial({
      transparent: true,
      side: three.DoubleSide,
      uniforms: u,
      vertexShader:
        "attribute float along; attribute float across; varying float s, w, far; void main(){ s = along; w = across; vec4 p = modelViewMatrix * vec4(position, 1.); far = -p.z; gl_Position = projectionMatrix * p; }",
      fragmentShader: `varying float s, w, far; uniform float from, upto, alpha, move, time;
          void main(){
            if (s < from || s > upto) discard;
            float e = fwidth(w);
            vec3 c = mix(vec3(.03, .22, .62), vec3(.028, .266, 1.), 1. - smoothstep(.76 - e, .76 + e, abs(w)));
            // arrows run ahead where the roads part
            float k = fract((s - abs(w) * -.55 - move) / 3.2), f = fwidth(s) / 3.2 + .01;
            float a = smoothstep(.0, f, k) * (1. - smoothstep(.13, .13 + f, k)) * step(abs(w), .5) * smoothstep(-24., -8., s) * (1. - smoothstep(16., 26., s));
            // light runs ahead of you, and shows the way
            float run = fract((s - time * 17.) / 34.);
            c += vec3(.03, .3, .55) * exp(-(1. - run) * 9.) * (1. - w * w * .6) * 1.3;
            c = mix(c, vec3(.85, .93, 1.), a);
            c *= 1.12 + .5 * exp(-(s - from) * .22);
            gl_FragColor = vec4(c, alpha * (1. - smoothstep(70., 125., far)));
            #include <colorspace_fragment>
          }`,
    });
    const g = strip(
      FROM,
      UPTO,
      (s) => lane[on](s) - 0.82,
      (s) => lane[on](s) + 0.82,
      (s) => height[on](s) + 0.085,
      0.03,
      0.6,
    );
    const n = g.attributes.position.count;
    const across = new Float32Array(n);
    for (let i = 0; i < n; i++) across[i] = [-1, 1, 1, 1, -1, -1, 1, -1][i % 8];
    g.setAttribute("across", new three.BufferAttribute(across, 1));
    const mesh = add(g, m);
    mesh.renderOrder = 2;
    return { on, u, mesh, show: 1, end: UPTO };
  });

  // you
  const you = new three.Group();
  scene.add(you);
  you.scale.setScalar(0.88);
  const dart = (k: number) => {
    const s = new three.Shape();
    s.moveTo(0, 1.02 * k);
    s.quadraticCurveTo(0.12 * k, 1.0 * k, 0.2 * k, 0.82 * k);
    s.lineTo(0.8 * k, -0.62 * k);
    s.quadraticCurveTo(0.86 * k, -0.9 * k, 0.56 * k, -0.82 * k);
    s.lineTo(0, -0.52 * k);
    s.lineTo(-0.56 * k, -0.82 * k);
    s.quadraticCurveTo(-0.86 * k, -0.9 * k, -0.8 * k, -0.62 * k);
    s.lineTo(-0.2 * k, 0.82 * k);
    s.quadraticCurveTo(-0.12 * k, 1.0 * k, 0, 1.02 * k);
    return s;
  };
  const solid = (k: number, h: number) =>
    new three.ExtrudeGeometry(dart(k), {
      depth: h,
      bevelEnabled: true,
      bevelSize: 0.06,
      bevelThickness: 0.06,
      bevelSegments: 6,
      curveSegments: 16,
    }).rotateX(-Math.PI / 2);
  const rimMat = new three.MeshStandardMaterial({
    color: "#ffffff",
    emissive: "#b9c8ee",
    emissiveIntensity: 0.36,
    roughness: 0.35,
    fog: false,
  });
  const inMat = new three.MeshStandardMaterial({
    color: "#2f8dff",
    emissive: "#0f62ff",
    emissiveIntensity: 1.25,
    roughness: 0.25,
    fog: false,
  });
  const arrow = new three.Group(); // it leans to you, so that you see it from above
  arrow.rotation.x = 0.44;
  arrow.position.y = 0.62;
  you.add(arrow);
  add(solid(1.0, 0.05), rimMat, arrow).position.y = -0.1;
  add(solid(0.69, 0.1), inMat, arrow);
  const halo = add(
    new three.CircleGeometry(2.5, 40).rotateX(-Math.PI / 2),
    flat("#3d95ff", {
      map: round,
      transparent: true,
      blending: three.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
    you,
  );
  halo.position.y = 0.13;
  halo.renderOrder = 3;
  // headlights
  const heads = add(
    new three.PlaneGeometry(4.6, 13).rotateX(-Math.PI / 2).translate(0, 0.12, -6),
    flat("#ffe6b8", {
      map: round,
      transparent: true,
      blending: three.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
    you,
  );
  heads.renderOrder = 4;

  // names on the map
  const sign = (text: string, color: string, size: number, dot?: string) => {
    const c = document.createElement("canvas");
    const g = c.getContext("2d")!;
    const font = `650 52px ${face}`;
    g.font = font;
    const pad = dot ? 84 : 14;
    [c.width, c.height] = [Math.ceil(g.measureText(text).width) + pad + 14, 76];
    g.font = font;
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 11;
    g.strokeStyle = "rgba(16,20,29,.92)";
    g.strokeText(text, pad, 40);
    g.fillStyle = color;
    g.fillText(text, pad, 40);
    if (dot) {
      g.fillStyle = dot;
      g.beginPath();
      g.arc(38, 38, 32, 0, 7);
      g.fill();
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(38, 38, 11, 0, 7);
      g.fill();
    }
    const t = new three.CanvasTexture(c);
    t.colorSpace = three.SRGBColorSpace;
    const sp = new three.Sprite(
      new three.SpriteMaterial({ map: t, transparent: true, fog: false, depthTest: false }),
    );
    sp.scale.set((c.width / 76) * size, size, 1);
    sp.renderOrder = 6;
    scene.add(sp);
    return sp;
  };
  let nameUp: THREE.Sprite;
  let nameLow: THREE.Sprite;
  /** Writes the names of both roads. */
  const name = () => {
    for (const old of [nameUp, nameLow]) {
      if (!old) continue;
      old.removeFromParent();
      old.material.map?.dispose();
      old.material.dispose();
    }
    const [over, under] = world.names();
    nameUp = sign(over, "#ffffff", 1.05);
    nameLow = sign(under, "#ffffff", 1.05);
    spot(25, 7.4, HIGH + 2.4, nameUp.position);
    spot(21, -7.6, 1.1, nameLow.position);
  };
  name();
  const places = (
    [
      ["Cinema", "#e14f9a", -92, 11],
      ["Bakery", "#f08a24", -58, -11],
      ["Pharmacy", "#e5484d", -26, 11.5],
      ["Green Park", "#2fa36b", 24, -24],
      ["Fuel", "#3b82f6", 62, 11],
      ["Hotel", "#8b5cf6", 88, -12],
    ] as const
  ).map(([text, color, s, side]) => {
    const m = sign(text, "#e6ebf5", 0.92, color);
    spot(s, side, 4.4, m.position);
    return { m, s };
  });

  // the picture goes through a lens: bright things glow, corners are darker
  const screen = () =>
    new three.WebGLRenderTarget(2, 2, { type: three.HalfFloatType, depthBuffer: false });
  const shot = new three.WebGLRenderTarget(2, 2, { type: three.HalfFloatType, samples: 4 });
  const [a1, a2, b1, b2] = [screen(), screen(), screen(), screen()];
  const pass = (fragment: string, uniforms: Record<string, THREE.IUniform>) => {
    const s = new three.Scene();
    const m = new three.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms,
      vertexShader:
        "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `varying vec2 v; ${fragment}`,
    });
    const q = new three.Mesh(new three.PlaneGeometry(2, 2), m);
    q.frustumCulled = false;
    s.add(q);
    return {
      u: uniforms,
      draw(to: THREE.WebGLRenderTarget | null) {
        renderer.setRenderTarget(to);
        renderer.render(s, camera);
      },
    };
  };
  const pick = pass(
    "uniform sampler2D t; void main(){ vec3 c = min(texture2D(t, v).rgb, vec3(3.)); float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.62, 1.2, m), 1.); }",
    { t: { value: null } },
  );
  const blur = pass(
    "uniform sampler2D t; uniform vec2 by; void main(){ vec3 c = texture2D(t, v).rgb * .196; c += (texture2D(t, v + by * 1.41).rgb + texture2D(t, v - by * 1.41).rgb) * .297; c += (texture2D(t, v + by * 3.29).rgb + texture2D(t, v - by * 3.29).rgb) * .0945; c += (texture2D(t, v + by * 5.2).rgb + texture2D(t, v - by * 5.2).rgb) * .0105; gl_FragColor = vec4(c, 1.); }",
    { t: { value: null }, by: { value: new three.Vector2() } },
  );
  const lens = pass(
    `uniform sampler2D t, a, b; uniform float rush, ratio;
      float r(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 q = v - .5; float e = dot(q * vec2(1., .9), q);
        vec3 c = texture2D(t, v).rgb;
        if (rush > .01) for (int i = 1; i < 6; i++) c += texture2D(t, v - q * float(i) * .012 * rush * smoothstep(.02, .3, e)).rgb;
        if (rush > .01) c /= 6.;
        c += texture2D(a, v).rgb * .55 + texture2D(b, v).rgb * .75;
        c *= 1. - e * .85;
        c = c / (1. + max(0., max(c.r, max(c.g, c.b)) - .8) * .55);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (r(gl_FragCoord.xy) - .5) * .012;
      }`,
    {
      t: { value: shot.texture },
      a: { value: a1.texture },
      b: { value: b1.texture },
      rush: { value: 0 },
      ratio: { value: 1 },
    },
  );
  const develop = () => {
    pick.u.t.value = shot.texture;
    pick.draw(a1);
    const smear = (
      from: THREE.WebGLRenderTarget,
      over: THREE.WebGLRenderTarget,
      to: THREE.WebGLRenderTarget,
      k: number,
    ) => {
      blur.u.t.value = from.texture;
      blur.u.by.value.set(k / over.width, 0);
      blur.draw(over);
      blur.u.t.value = over.texture;
      blur.u.by.value.set(0, k / over.height);
      blur.draw(to);
    };
    smear(a1, a2, a1, 1);
    smear(a1, b2, b1, 1);
    smear(b1, b2, b1, 2.1);
    lens.draw(null);
  };

  // motion. Everything follows from the distance, so it runs backwards as well
  let d = world.where().distance;
  let side = +(world.where().now === "over");
  let speed = 0;
  let look = side;
  let was = world.where().now;
  let [W, H] = [1, 1];
  let [clock, rush, before, mx, my, pulled] = [0, 0, world.where().distance, 0, 0, 0];
  const [p, q, eye, aim] = [0, 0, 0, 0].map(() => new three.Vector3());
  const color = (a: string, b: string, t: number, out: THREE.Color) =>
    out.set(a).lerp(tint.set(b), t);
  const tick = (dt: number) => {
    const held = world.held();
    const calm = world.calm();
    const { distance, now } = world.where();
    const hand = world.hand;
    const go = (a: number, b: number, k: number) =>
      calm || Math.abs(a - b) < 1e-3 ? b : mix(a, b, 1 - Math.exp(-dt * k));
    d = Math.abs(d - distance) < 0.05 ? distance : go(d, distance, 8);
    if (!held) clock += dt;
    rush = go(rush, Math.min(1, Math.abs(d - before) / dt / 260), 5);
    before = d;
    mx = go(mx, hand.x, 4);
    my = go(my, hand.y, 4);
    pulled = go(pulled, hand.pull, 16);
    const goal = +(now === "over");
    if (calm || d >= 0) [side, speed] = [go(side, goal, 7), 0];
    else {
      // in small steps, so that it stays the same on a slow device
      for (let left = dt; left > 0; left -= 1 / 60) {
        const step = Math.min(left, 1 / 60);
        speed += ((goal - side) * 52 - speed * 9) * step;
        side += speed * step;
      }
    }
    look = go(look, goal, 4);
    const s = -d / 4;
    const post = soft(0, -95, d);
    const down = post * (1 - look);
    const high = post * look;
    if (now !== was) {
      was = now;
      if (d < 0 && !calm) route.find((r) => r.on === now)!.end = s;
    }

    // you
    const y = mix(0, climb(s), side);
    const across = mix(lane.under(s), lane.over(s), clamp(side));
    spot(s, across, y, p);
    you.position.copy(p);
    you.position.y += Math.max(0, pulled) * 0.9;
    const ahead = (on: Level, o: number, out: THREE.Vector3) =>
      spot(s + o, lane[on](s + o), height[on](s + o), out);
    ahead(goal ? "over" : "under", 1.2, q);
    ahead(goal ? "over" : "under", -1.2, eye);
    const yaw = Math.atan2(-(q.x - eye.x), -(q.z - eye.z));
    const falling = clamp(Math.abs(goal - side) * 3);
    you.rotation.set(
      (Math.atan2(q.y - eye.y, 2.4) + (goal ? 1 : -1) * falling * 0.25) *
        +(Math.abs(goal - side) < 0.999) +
        pulled * 0.22,
      yaw,
      clamp((wind(s + 5) - 2 * wind(s + 1) + wind(s - 3)) * -0.35, -0.3, 0.3),
      "YXZ",
    );

    // the route starts at you
    for (const r of route) {
      const mine = r.on === now;
      r.show = go(r.show, +mine, 7);
      r.end = mine ? go(r.end, UPTO, 1.9) : UPTO;
      r.u.from.value = s + 0.4;
      r.u.upto.value = mine ? r.end : UPTO;
      r.u.alpha.value = r.show;
      r.u.move.value = calm ? 0 : s * 0.55 + clock * 1.6;
      r.u.time.value = calm ? 0 : clock;
      r.mesh.visible = r.show > 0.01;
    }

    // your road is solid. The other one is like glass, until it is over your head
    const sure = soft(330, 190, d);
    road.over.opacity = mix(1, 0.24, sure * (1 - look) * (1 - post));
    road.under.opacity = mix(1, 0.35, sure * look);
    road.over.depthWrite = road.over.opacity > 0.7;
    color(tar, "#2b303d", down, road.over.color);
    color("#a3b6e2", "#8391b0", clamp(sure * (1 - look)), curb.over.color);
    color("#a3b6e2", "#6c7893", clamp(sure * look), curb.under.color);
    curb.over.opacity = mix(1, 0.35, down);

    // light is the message, also at night
    color("#1c2436", "#364a74", high, fog.color);
    fog.color.lerp(tint.set("#080a10"), down);
    fog.near = mix(mix(30, 44, high), 9, down);
    fog.far = mix(mix(125, 170, high), 62, down);
    dome.uniforms.low.value.copy(fog.color);
    color("#0c101a", "#16264a", high, dome.uniforms.high.value);
    dome.uniforms.high.value.lerp(tint.set("#04050a"), down);
    dome.uniforms.dawn.value = high;
    hemi.intensity = mix(mix(2.9, 3.9, high), 0.95, down);
    moon.intensity = mix(mix(1.6, 2.6, high), 0.25, down);
    lights.value = mix(mix(1, 1.15, high), 0.45, down);
    pools.opacity = mix(0.2, 0.1, down);
    traffic(calm ? 0 : clock);
    lamps.visible = down > 0.02;
    lampLight.opacity = down;
    pool.opacity = down * 0.34;
    heads.material.opacity = mix(0.05, 0.42, down);
    halo.material.opacity = mix(0.5, 0.75, down);

    // the driver's view
    const near = soft(170, 45, d) * (1 - post);
    const slim = W < H * 0.95;
    const back = mix(mix(12, 11, near), mix(8.8, 12.6, look), post) * (slim ? 1.12 : 1);
    const tall = mix(mix(5.6, 3.6, near), mix(2.35, 4.9, look), post);
    const shift = mix(-1.5 * near, mix(-0.5, -1.7, look), post);
    const track = across * 0.55;
    spot(s - back, mix(track, lane.under(s - back) * 0.6 + shift, 0.5) + shift, 0, eye);
    eye.y = y + tall - (y - mix(0, climb(s - back), clamp(side))) * 0.35;
    spot(
      s + mix(8, 11, near),
      mix(across, lane[goal ? "over" : "under"](s + 9), 0.4) + near * 0.8,
      0,
      aim,
    );
    aim.y = y + mix(mix(0.2, 1.5, near), mix(1.35, -0.5, look), post);
    spot(s, 0, 0, q);
    eye.x += mx * 0.9;
    eye.y = Math.max(0.6, eye.y - my * 0.5 * (1 - down * 0.7));
    camera.position.copy(eye);
    camera.fov = (slim ? 58 : 41) + rush * 9;
    camera.aspect = W / H;
    camera.lookAt(aim);
    // in a low box, the arrow moves up, so that the bar does not cover it
    const lift = Math.min(H * 0.12, Math.max(0, (800 - H) * 0.28));
    const [left, up] = slim ? [0, lift - H * 0.07] : [-W * 0.1, lift - H * 0.03];
    camera.setViewOffset(W, H, left, up, W, H);
    sky.position.copy(eye);

    // names stay readable from far away
    for (const o of [nameUp, nameLow, ...places.map((x) => x.m)]) {
      const own = (o.userData.size ??= o.scale.clone()) as THREE.Vector3;
      o.scale
        .copy(own)
        .multiplyScalar(Math.max(0.75, o.position.distanceTo(eye) / (slim ? 24 : 25)));
    }
    const names = soft(330, 210, d) * (1 - post);
    nameUp.material.opacity = names * mix(0.55, 1, look);
    nameLow.material.opacity = names * mix(1, 0.55, look);
    for (const o of places) {
      const far = o.s - s;
      o.m.material.opacity = soft(3, 9, far) * soft(62, 40, far) * (1 - down) * 0.95;
      o.m.visible = o.m.material.opacity > 0.01;
    }

    renderer.setRenderTarget(shot);
    renderer.clear();
    renderer.render(scene, camera);
    lens.u.rush.value = rush;
    develop();
    const busy =
      !calm ||
      d !== distance ||
      Math.abs(side - goal) > 0.001 ||
      Math.abs(speed) > 0.01 ||
      Math.abs(look - goal) > 0.001 ||
      route.some((r) => (r.on === now ? r.show < 0.99 || r.end < UPTO - 0.5 : r.show > 0.01));
    // where the arrow is on the picture, so that a finger can find it
    you.getWorldPosition(q).project(camera);
    world.arrow(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5);
    return busy && !held;
  };
  return {
    tick,
    name,
    resize() {
      [W, H] = [view.clientWidth || 1, view.clientHeight || 1];
      const [w, h] = [Math.round(W * sharp), Math.round(H * sharp)];
      renderer.setSize(w, h, false);
      shot.setSize(w, h);
      for (const t of [a1, a2]) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      for (const t of [b1, b2]) t.setSize(Math.ceil(w / 12), Math.ceil(h / 12));
    },
    soften() {
      if (sharp <= 0.75) return false;
      sharp = sharp > 1 ? 1 : 0.75;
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
[data-drive] { user-select: none; -webkit-user-select: none; text-align: start; letter-spacing: normal }
[data-drive] > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
[data-drive][data-free] > canvas { cursor: grab }
[data-drive][data-free] > canvas:active { cursor: grabbing }
[data-drive][data-plain] > canvas { display: none }
[data-drive] > [data-panel] { position: absolute; inset: 0; pointer-events: none; container-type: size }
[data-drive] [data-glass] { background: rgb(22 26 36 / 0.75); box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.09), 0 14px 34px rgb(0 0 0 / 0.45); -webkit-backdrop-filter: blur(24px); backdrop-filter: blur(24px) }
[data-drive] :is(p, dl, dd) { margin: 0 }
[data-drive] button { margin: 0; padding: 0; border: 0; cursor: pointer; pointer-events: auto }
[data-drive] svg { display: block }
[data-drive] :is(button, input) { outline: 0 solid #fff; outline-offset: 2px }
[data-drive] :is(button, input):focus-visible { outline-width: 3px }
[data-drive] [data-turn] { position: absolute; left: 16px; top: 16px; box-sizing: border-box; width: 316px; padding: 20px; border-radius: 28px }
[data-drive] [data-lane] { position: relative; height: 92px }
[data-drive] :is([data-lane], [data-road]) > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible }
[data-drive] :is([data-lane], [data-road]) > svg path { vector-effect: non-scaling-stroke; stroke-linecap: round; fill: none }
[data-drive] [data-quick] { transition: d 0.5s cubic-bezier(0.3, 1.3, 0.5, 1), top 0.5s cubic-bezier(0.3, 1.3, 0.5, 1) }
[data-drive] [data-lane] > i { position: absolute; box-sizing: border-box; width: 18px; height: 18px; border: 4px solid #fff; border-radius: 50%; background: ${BLUE}; box-shadow: 0 4px 6px rgb(0 0 0 / 0.3); transform: translate(-50%, -50%) }
[data-drive] [data-lane] > p { position: absolute; top: 0; bottom: 0; display: flex; align-items: center; white-space: nowrap; font-size: 60px; font-weight: 700; line-height: 1; letter-spacing: -0.045em; text-shadow: 0 0 7px #161a24, 0 0 3px #161a24 }
[data-drive] [data-lane] > button { position: absolute; left: 0; right: 0; top: 0; height: 50%; border-radius: 8px; background: none }
[data-drive] [data-lane] > button + button { top: 50% }
[data-drive] [data-turn] > p { margin-top: 16px; font-size: 20px; font-weight: 600; line-height: 1.25; letter-spacing: -0.01em; overflow-wrap: anywhere }
[data-drive] [data-turn] > p > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
[data-drive] [data-hint] { position: absolute; left: 50%; bottom: 116px; box-sizing: border-box; width: max-content; max-width: calc(100% - 32px); padding: 10px 20px; border-radius: 22px; font-size: 15px; font-weight: 600; line-height: 1.4; text-align: center; transform: translateX(-50%); transition: opacity 0.5s }
[data-drive] [data-hint][data-gone] { opacity: 0 }
[data-drive] [data-bar] { position: absolute; left: 16px; right: 16px; bottom: 16px; display: flex; align-items: center; gap: 20px; box-sizing: border-box; height: 84px; padding: 0 28px 0 16px; border-radius: 28px }
[data-drive] [data-bar] > button { display: grid; flex: none; place-items: center; width: 52px; height: 52px; border-radius: 50%; background: ${BLUE}; transition: transform 0.15s }
[data-drive] [data-bar] > button:active { transform: scale(0.9) }
[data-drive] [data-bar] > button svg { width: 24px; height: 24px; fill: #04101f }
[data-drive] [data-road] { position: relative; flex: 1; min-width: 0; height: 52px }
[data-drive] [data-road] > i { position: absolute; box-sizing: border-box; width: 22px; height: 22px; border: 5px solid #fff; border-radius: 50%; background: ${BLUE}; box-shadow: 0 2px 8px rgb(0 0 0 / 0.5); transform: translate(-50%, -50%) }
[data-drive] [data-road] > i[data-past] { transition: top 0.3s }
[data-drive] [data-road] > input { position: absolute; left: -10px; top: 0; box-sizing: border-box; width: calc(100% + 20px); height: 100%; margin: 0; border-radius: 12px; background: none; -webkit-appearance: none; appearance: none; cursor: pointer; pointer-events: auto; touch-action: pan-y }
[data-drive] [data-road] > input::-webkit-slider-runnable-track { height: 52px; background: none }
[data-drive] [data-road] > input::-webkit-slider-thumb { width: 20px; height: 52px; -webkit-appearance: none; opacity: 0 }
[data-drive] [data-road] > input::-moz-range-track { background: none }
[data-drive] [data-road] > input::-moz-range-thumb { opacity: 0 }
[data-drive] dl { display: flex; flex: none; gap: 24px; padding: 0; border: 0 }
[data-drive] dl > div { display: flex; flex-direction: column-reverse; margin: 0; padding: 0; border: 0 }
[data-drive] dt { color: #aab4c8; font-size: 14px; font-weight: 500; line-height: 1.4 }
[data-drive] dd { color: inherit; font-size: 23px; font-weight: 700; line-height: 1.25; letter-spacing: -0.02em }
[data-drive]:not([data-free]) dl { flex: 1; justify-content: space-between }
[data-drive] [hidden] { display: none }
@container (max-width: 460px) {
  [data-drive] [data-turn] { right: 16px; width: auto }
}
@container (max-width: 560px) {
  [data-drive] [data-bar] { gap: 14px; padding-right: 20px }
  [data-drive][data-free] dl > div + div { display: none }
}
@container (max-height: 520px) {
  [data-drive] [data-turn] { left: 12px; top: 12px; width: 250px; padding: 12px 16px; border-radius: 22px }
  [data-drive] [data-lane] { height: 60px }
  [data-drive] [data-lane] > p { font-size: 42px }
  [data-drive] [data-turn] > p { margin-top: 10px; font-size: 17px }
  [data-drive] [data-bar] { left: 12px; right: 12px; bottom: 12px; height: 64px; padding-left: 10px; border-radius: 22px }
  [data-drive] [data-bar] > button { width: 44px; height: 44px }
  [data-drive] [data-road] { height: 44px }
  [data-drive] [data-hint] { bottom: 88px }
  [data-drive] dd { font-size: 20px }
}
@container (max-width: 460px) and (max-height: 520px) {
  [data-drive] [data-turn] { right: 12px; width: auto }
}
@container (max-height: 380px) {
  [data-drive] [data-hint] { display: none }
}
@media (prefers-reduced-motion: reduce) {
  [data-drive] :is([data-quick], [data-road] > i, [data-hint]) { transition: none }
}`;

let count = 0;

/**
 * A turn card you can drive: a dark 3D city from the driver's seat, with the road split into two heights. Drag the map
 * to drive, and flick up or down to change to the other road. The bar shows the road from the side.
 *
 * `distance` goes below 0 after the split. `level` is the road that the phone thinks you are on, and `guessLevel` helps
 * to find it. When it is the wrong one, you change to the other road. After you change the options, send `root` a
 * "refresh" event. Returns a function that takes everything away again.
 */
export function mountOverUnderDrive(root: HTMLElement, options: OverUnderDriveOptions): () => void {
  const signal = new AbortController();
  const listen = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const id = `drive-${++count}`;
  const style = document.createElement("style");
  style.textContent = STYLE;
  const panel = document.createElement("div");
  panel.dataset.panel = "";
  const line = 'preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden="true"';
  panel.innerHTML = `
    <div data-turn data-glass>
      <div data-lane>
        <svg ${line}>
          <path stroke="#8793ab" stroke-width="2.5" stroke-dasharray="1 7" />
          <path data-quick stroke="${BLUE}" stroke-width="18" stroke-opacity="0.35" style="filter: blur(5px)" />
          <path data-quick stroke="${BLUE}" stroke-width="8" />
        </svg>
        <i data-quick></i>
        <p></p>
        <button type="button"></button>
        <button type="button"></button>
      </div>
      <p role="status"><span></span><b style="font-weight: inherit"></b></p>
    </div>
    <p data-hint data-glass aria-hidden="true"></p>
    <div data-bar data-glass>
      <button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path /></svg></button>
      <div data-road>
        <svg ${line}>
          <defs>
            <linearGradient id="${id}-earth" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#fff" stop-opacity=".16" />
              <stop offset="1" stop-color="#fff" stop-opacity="0" />
            </linearGradient>
            <clipPath id="${id}-done"><rect x="-2" y="-20" height="140" /></clipPath>
          </defs>
          <path d="M0 78 L100 78 L100 112 L0 112 Z" style="fill: url(#${id}-earth)" />
          ${[0, 1, 2, 3].map((i) => `<path d="M${FORK + 13 + i * 5.6} 24 V76" stroke="#8793ab" stroke-width="2" stroke-opacity="0.5" />`).join("")}
          <path data-way stroke="#8793ab" stroke-width="3" />
          <path data-way stroke="#24467e" stroke-width="7" />
          <path data-way stroke="${BLUE}" stroke-width="7" clip-path="url(#${id}-done)" />
        </svg>
        <i></i>
        <input type="range" min="${-START}" max="${-END}" step="any" aria-label="Where you are on the road" />
      </div>
      <dl></dl>
    </div>`;
  root.dataset.drive = "";
  root.setAttribute("role", "group");
  root.ariaLabel = "Next turn";
  root.prepend(style, panel);
  const find = <T extends Element>(what: string) => panel.querySelector<T>(what)!;
  const [idle, glow, main] = panel.querySelectorAll<SVGPathElement>("[data-lane] path");
  const dot = find<HTMLElement>("[data-lane] > i");
  const big = find<HTMLElement>("[data-lane] > p");
  const roads = [...panel.querySelectorAll<HTMLButtonElement>("[data-lane] > button")];
  const [spoken, words] = find("[role=status]").children;
  const hint = find<HTMLElement>("[data-hint]");
  const bar = find<HTMLElement>("[data-bar]");
  const play = find<HTMLButtonElement>("[data-bar] > button");
  const track = find<HTMLElement>("[data-road]");
  const ways = panel.querySelectorAll("[data-way]");
  const done = find("clipPath > rect");
  const car = find<HTMLElement>("[data-road] > i");
  const input = find<HTMLInputElement>("input");
  const facts = find("dl");

  const NAMES = { over: "Flyover", under: "Road below" };
  const named = (on: Level) => options[on] ?? NAMES[on];
  const wrong = () => options.distance < 0 && !!options.level && options.level !== options.take;
  const now = (): Level => (wrong() ? options.level! : options.take);
  const hand = { pull: 0, x: 0, y: 0 };
  const arrow = { x: 0.5, y: 0.7 };
  let alive = true;
  let used = false;
  let begun = false;
  let given = "";

  /* driving: by itself, by hand, and rolling on after a push */

  let playing = false;
  let push = 0;
  let speed = 0;
  let frame = 0;
  let last = 0;
  const drive = (metres: number) => {
    const to = clamp(metres, END, START);
    if (to !== options.distance) options.onDistance?.(to);
    return to;
  };
  const run = (time: number) => {
    frame = 0;
    const dt = last ? Math.min(0.1, (time - last) / 1000) : 0;
    last = time;
    const d = options.distance;
    let to = d;
    if (playing) {
      // slower where there is more to see
      speed = mix(speed, d > 130 ? 78 : d > 0 ? 34 : 42, 1 - Math.exp(-dt * 2.2));
      to = drive(d - speed * dt);
      if (to <= END) playing = false;
    } else {
      push *= Math.exp(-dt * 2.6);
      to = drive(d - push * dt);
      if (Math.abs(push) < 4 || to <= END || to >= START) push = 0;
    }
    if (alive) read();
  };
  /** Goes on with what it was doing, unless it is paused. */
  const roll = () => {
    if (options.paused || (!playing && !push)) last = 0;
    else frame ||= requestAnimationFrame(run);
  };
  const stop = () => {
    playing = false;
    push = speed = 0;
  };
  const start = () => {
    if (options.distance <= END + 1) drive(START);
    push = speed = 0;
    playing = true;
  };
  const change = (to: Level) => {
    used = true;
    if (to !== now()) {
      navigator.vibrate?.(14);
      if (options.distance >= 0) options.onTake?.(to);
      else options.onLevel?.(to);
    }
    read();
  };

  /* the picture */

  const appear = () => {
    if (begun) return;
    begun = true;
    if (!options.autoPlay || !options.onDistance || reduced.matches) return;
    start();
    roll();
    tell();
  };
  const stage = createStage(
    root,
    (three, canvas, face) => {
      queueMicrotask(() => alive && appear());
      return buildCity(three, canvas, {
        face,
        names: () => [named("over"), named("under")],
        where: () => ({ distance: options.distance, now: now() }),
        hand,
        calm: () => reduced.matches,
        held: () => !!options.paused,
        arrow: (x, y) => Object.assign(arrow, { x, y }),
      });
    },
    (error) => {
      console.warn("Over under drive has no map, because 3D isn’t available.", error);
      appear();
    },
  );
  reduced.addEventListener("change", () => stage.wake(), listen);

  /* hands */

  interface Grab {
    id: number;
    x: number;
    y: number;
    d: number;
    /** "done" after a flick, until it lets go. */
    axis: "" | "x" | "y" | "done";
    at: number;
    last: number;
    v: number;
    /** It can go up and down. A finger only can on the arrow, because elsewhere it scrolls the page. */
    free: boolean;
  }
  let grab: Grab | null = null;
  // the pretend hand of a demo points at the whole thing
  const onMap = ({ target, isTrusted }: Event) =>
    target === stage.canvas || (!isTrusted && target === root);
  const pull = (much: number) => {
    hand.pull = much;
    tell();
    stage.wake();
  };
  const letGo = () => {
    grab = null;
    pull(0);
  };
  const down = (e: PointerEvent) => {
    if (options.paused || !options.onDistance || e.button || grab || !onMap(e)) return;
    push = 0;
    try {
      stage.canvas.setPointerCapture(e.pointerId);
    } catch {
      // the pretend hand has no pointer to hold on to
    }
    const box = root.getBoundingClientRect();
    const far = Math.hypot(
      e.clientX - box.left - arrow.x * box.width,
      e.clientY - box.top - arrow.y * box.height,
    );
    grab = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      d: options.distance,
      axis: "",
      at: e.timeStamp,
      last: e.clientX,
      v: 0,
      free: e.pointerType !== "touch" || far < 60,
    };
    tell();
  };
  const move = (e: PointerEvent) => {
    if (options.paused) return;
    const box = root.getBoundingClientRect();
    if (e.pointerType === "mouse" && onMap(e)) {
      hand.x = ((e.clientX - box.left) / box.width) * 2 - 1;
      hand.y = ((e.clientY - box.top) / box.height) * 2 - 1;
      stage.wake();
    }
    const g = grab;
    if (!g || e.pointerId !== g.id) return;
    const [dx, dy] = [e.clientX - g.x, e.clientY - g.y];
    if (!g.axis && Math.hypot(dx, dy) > 8) {
      g.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      // this finger scrolls the page
      if (g.axis === "y" && !g.free) return letGo();
      used = true;
      if (g.axis === "x") {
        stop();
        g.d = options.distance;
      }
    }
    if (g.axis === "x") {
      // one push across the card is most of the way
      const metres = 420 / box.width;
      drive(g.d - dx * metres);
      const dt = Math.max(1, e.timeStamp - g.at) / 1000;
      g.v = mix(g.v, ((e.clientX - g.last) * metres) / dt, 0.35);
      [g.at, g.last] = [e.timeStamp, e.clientX];
      read();
    } else if (g.axis === "y") {
      // it gives a little, and then it lets go
      const much = clamp(-dy / 64, -1, 1);
      pull(much);
      if (Math.abs(much) < 1) return;
      g.axis = "done";
      pull(0);
      change(much > 0 ? "over" : "under");
    }
  };
  const up = (e: PointerEvent) => {
    const g = grab;
    if (!g || e.pointerId !== g.id) return;
    if (!g.axis) stop();
    letGo();
    if (g.axis !== "x" || e.timeStamp - g.at > 80 || Math.abs(g.v) < 25) return;
    push = clamp(g.v, -420, 420);
    roll();
  };
  root.addEventListener("pointerdown", down, listen);
  root.addEventListener("pointermove", move, listen);
  root.addEventListener("pointerup", up, listen);
  root.addEventListener("pointercancel", (e) => e.pointerId === grab?.id && letGo(), listen);
  root.addEventListener(
    "pointerleave",
    () => {
      hand.x = hand.y = 0;
      stage.wake();
    },
    listen,
  );
  // while a finger holds the arrow or drives, the page stays where it is
  root.addEventListener(
    "touchmove",
    (e) => {
      if (grab && (grab.free || grab.axis) && e.cancelable) e.preventDefault();
    },
    { ...listen, passive: false },
  );
  root.addEventListener(
    "keydown",
    (e) => {
      if (options.paused || !options.onDistance || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        change(e.key === "ArrowUp" ? "over" : "under");
      }
      const steps: Record<string, number> = {
        ArrowLeft: 10,
        ArrowRight: -10,
        PageDown: 50,
        PageUp: -50,
      };
      if (e.target !== input || !steps[e.key]) return;
      e.preventDefault();
      used = true;
      stop();
      drive(options.distance + steps[e.key]);
      read();
    },
    listen,
  );
  roads.forEach((button, i) =>
    button.addEventListener("click", () => options.paused || change(i ? "under" : "over"), listen),
  );
  play.addEventListener(
    "click",
    () => {
      if (options.paused) return;
      used = true;
      if (playing) stop();
      else start();
      read();
    },
    listen,
  );
  input.addEventListener(
    "input",
    () => {
      if (options.paused) return tell();
      used = true;
      stop();
      drive(-Number(input.value));
      read();
    },
    listen,
  );

  /* the banner and the bar */

  const write = (el: Element, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };
  const tell = () => {
    const { distance, trip, rise = 6 } = options;
    const [over, under] = [named("over"), named("under")];
    const past = distance < 0;
    const isUp = now() === "over";
    const free = !!options.onDistance;
    const metres = Math.max(
      0,
      Math.round(distance / (distance < 100 ? 5 : 10)) * (distance < 100 ? 5 : 10),
    );
    const short = past ? (isUp ? "Over" : "Under") : `${metres} m`;
    let text: string;
    if (wrong())
      text = isUp ? `You’re above. New route, on ${over}` : `You’re below. New route, on ${under}`;
    else if (past && !isUp) text = `${over} is over you`;
    else if (past) text = distance > -80 ? `Climb onto ${over}` : `${rise} m above ${under}`;
    else if (distance > 330) text = `${over} ahead`;
    else if (distance > 110) text = isUp ? `Go over, on ${over}` : `Stay below, on ${under}`;
    else text = isUp ? "Keep right, go up" : "Keep left, stay below";
    root.toggleAttribute("data-free", free);
    write(big, short);
    write(spoken, past ? `${short}. ` : "");
    write(words, text);

    // the line: through the number, then over it or under it
    const peel = soft(470, 205, distance);
    const post = soft(5, -40, distance);
    const path = (to: number) => {
      const y = mix(50, to, peel);
      const from = mix(50, y, post);
      return `M0 ${from} L14 ${from} C22 ${from} 21 ${y} 30 ${y} L100 ${y}`;
    };
    const [mine, other] = isUp ? [5, 95] : [95, 5];
    // the line gives when somebody pulls
    const bent = mix(mine, other, clamp(isUp ? -hand.pull : hand.pull) * 0.45);
    idle.setAttribute("d", path(other));
    idle.setAttribute("opacity", String(peel));
    for (const one of [glow, main]) one.setAttribute("d", path(bent));
    dot.style.left = `${distance > 0 ? mix(12, 2, clamp(distance / 500)) : mix(12, 94, clamp(-distance / 220))}%`;
    dot.style.top = `${distance > 0 ? 50 : mix(50, bent, post)}%`;
    big.style.left = `${mix(31, 3, post)}%`;
    roads.forEach((button, i) => {
      button.hidden = !free;
      button.ariaPressed = String(isUp === !i);
      button.ariaLabel = `Take ${i ? under : over}`;
    });

    write(
      hint,
      `Drag to drive. Flick ${matchMedia("(pointer: coarse)").matches ? "the arrow " : ""}up or down to change roads.`,
    );
    hint.hidden = !free;
    hint.toggleAttribute("data-gone", used);

    // the bar: the same road, cut open and seen from the side
    bar.hidden = !free && !trip;
    play.hidden = track.hidden = !free;
    play.ariaLabel = playing ? "Stop" : "Drive";
    play
      .querySelector("path")!
      .setAttribute(
        "d",
        playing
          ? "M7 5h3.4v14H7zM13.6 5H17v14h-3.4z"
          : "M8 4.8c0-.9 1-1.4 1.7-.9l10 7.2c.6.45.6 1.35 0 1.8l-10 7.2c-.7.5-1.7 0-1.7-.9z",
      );
    const cutOpen = (on: Level) =>
      on === "under"
        ? "M0 78 L100 78"
        : `M0 78 L${FORK - 1} 78 C${FORK + 7} 78 ${FORK + 5} 22 ${FORK + 13} 22 L100 22`;
    ways.forEach((way, i) => way.setAttribute("d", cutOpen(isUp === i > 0 ? "over" : "under")));
    done.setAttribute("width", String(along(distance) + 2));
    car.style.left = `${along(distance)}%`;
    car.style.top = `${past && isUp ? mix(78, 22, soft(-4, -84, distance)) : 78}%`;
    car.toggleAttribute("data-past", past);
    input.value = String(-distance);
    input.ariaValueText = past
      ? `${Math.round(-distance)} metres after the split, ${isUp ? "up" : "below"}`
      : `${metres} metres to the split`;
    const rows = trip
      ? [
          [trip.arrival, "arrival"],
          [trip.minutes, "min"],
          [trip.km, "km"],
        ]
      : [];
    if (facts.childElementCount !== rows.length)
      facts.innerHTML = rows.map(() => "<div><dt></dt><dd></dd></div>").join("");
    rows.forEach(([value, unit], i) => {
      write(facts.children[i].firstElementChild!, String(unit));
      write(facts.children[i].lastElementChild!, String(value));
    });
  };
  const read = () => {
    const names = JSON.stringify([options.over, options.under]);
    if (given && names !== given) stage.scene?.name();
    given = names;
    if (!options.onDistance) stop();
    if (options.paused && grab) letGo();
    roll();
    tell();
    stage.wake();
  };
  root.addEventListener("refresh", read, listen);
  read();

  return () => {
    alive = false;
    signal.abort();
    cancelAnimationFrame(frame);
    stage.close();
    for (const node of [style, panel]) node.remove();
    for (const name of ["drive", "free"]) delete root.dataset[name];
    for (const name of ["role", "aria-label"]) root.removeAttribute(name);
  };
}

/* React */

export interface OverUnderDriveProps extends OverUnderDriveOptions {
  className?: string;
  style?: CSSProperties;
}

export function OverUnderDrive({ className, style, ...options }: OverUnderDriveProps) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef<OverUnderDriveOptions>(options);

  useEffect(() => mountOverUnderDrive(root.current!, live.current), []);
  useEffect(() => {
    const { distance, take, level, over, under, rise, trip, autoPlay, paused } = options;
    const { onDistance, onTake, onLevel } = options;
    Object.assign(live.current, {
      distance,
      take,
      level,
      over,
      under,
      rise,
      trip,
      autoPlay,
      paused,
    });
    Object.assign(live.current, { onDistance, onTake, onLevel });
    root.current!.dispatchEvent(new Event("refresh"));
  });

  return (
    <div
      ref={root}
      data-slot="over-under-drive"
      className={className}
      style={{
        position: "relative",
        isolation: "isolate",
        boxSizing: "border-box",
        width: "100%",
        aspectRatio: "7 / 5",
        overflow: "hidden",
        background: "#10151F",
        color: "#FFFFFF",
        ...style,
      }}
    />
  );
}
