// The sponsor code: a pixel heart fills up, beats twice, bursts, and its pixels land as a code to scan.

import { upiCode } from "@/lib/upi";

export const HEART = [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."];

/** The empty edge a scanner needs around a code, in dots. */
const EDGE = 4;
const SIZE = upiCode.length + EDGE * 2;
/** When the heart is full, when it bursts, and when the last pixel has landed, in seconds. */
const [FULL, BURST, LANDED] = [0.55, 1.35, 2.75];
/** How long one pixel flies. */
const FLIGHT = 0.8;

const PAPER = [238, 238, 238];
const ORANGE = [252, 76, 1];
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const rgb = (from: number[], t: number) => `rgb(${from.map((n) => Math.round(n * t)).join(" ")})`;

/** Every dark dot of the code, and the place in the heart it starts from. */
function makeDots() {
  const homes = upiCode.flatMap((row, y) =>
    [...row].flatMap((dot, x) => (dot === "#" ? [{ x: x + EDGE, y: y + EDGE }] : [])),
  );
  // Each pixel of the heart is a block of small ones. What's left over doubles up.
  const blocks = HEART.flatMap((row, y) =>
    [...row].flatMap((dot, x) => (dot === "#" ? [{ x, y }] : [])),
  );
  const side = Math.floor(Math.sqrt(homes.length / blocks.length));
  const step = 3.7 / side;
  const starts = blocks.flatMap((block) =>
    Array.from({ length: side * side }, (_, i) => ({
      x: SIZE / 2 + (block.x - 3.5) * 4 + 0.15 + (i % side) * step,
      y: SIZE / 2 + (block.y - 3) * 4 + 0.15 + Math.floor(i / side) * step,
    })),
  );
  const byPlace = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    a.y - b.y || a.x - b.x;
  starts.sort(byPlace);
  return homes.map((home, i) => {
    const start = starts[Math.floor((i * starts.length) / homes.length)];
    const luck = (Math.sin(i * 127.1) * 43758.5) % 1;
    const away = Math.atan2(start.y - SIZE / 2, start.x - SIZE / 2) + luck * 0.9;
    const late = Math.hypot(home.x - SIZE / 2, home.y - SIZE / 2) / (SIZE * 0.6);
    return {
      home,
      start,
      step,
      // It flies out past its place, and comes back to it.
      out: { x: Math.cos(away) * (9 + luck * 6), y: Math.sin(away) * (9 + luck * 6) },
      leaves: BURST + clamp(late) * (LANDED - BURST - FLIGHT),
    };
  });
}

/** Plays once on `canvas`, and then stands still to be scanned. Returns a function that stops it. */
export function playSponsorCode(canvas: HTMLCanvasElement): () => void {
  const c = canvas.getContext("2d")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const dots = makeDots();
  let [frame, start, dot] = [0, 0, 1];

  /** Whole pixels for every dot, so the edges are sharp. */
  const fit = () => {
    const dpr = Math.min(devicePixelRatio || 1, 3);
    const room = Math.min(canvas.parentElement!.clientWidth, 405, innerHeight * 0.6);
    dot = Math.max(2, Math.floor((room * dpr) / SIZE));
    canvas.width = canvas.height = dot * SIZE;
    canvas.style.width = canvas.style.height = `${(dot * SIZE) / dpr}px`;
  };

  const paint = (t: number) => {
    const done = t >= LANDED;
    c.setTransform(dot, 0, 0, dot, 0, 0);
    c.clearRect(0, 0, SIZE, SIZE);
    // The paper opens from the middle, in steps of one dot.
    const paper = done ? SIZE : Math.round(ease((t - BURST) / 0.6) * SIZE);
    c.fillStyle = rgb(PAPER, 1);
    c.fillRect((SIZE - paper) / 2, (SIZE - paper) / 2, paper, paper);
    if (done) {
      // No gaps between the dots here, because some scanners trip over them.
      c.fillStyle = "#000";
      for (const { home } of dots) c.fillRect(home.x, home.y, 1, 1);
      return;
    }
    // Two beats, the second one bigger.
    const beat = (at: number, by: number) => by * Math.sin(Math.PI * clamp((t - at) / 0.26));
    const big = 1 + beat(0.65, 0.07) + beat(1, 0.16);
    const middle = SIZE / 2;
    // It fills from the bottom up, one row of the heart after the other.
    const filled = middle + 12 - Math.floor(clamp(t / FULL) * 6) * 4;
    for (const { home, start: from, step, out, leaves } of dots) {
      const p = clamp((t - leaves) / FLIGHT);
      const e = ease(p);
      const arc = Math.sin(Math.PI * p) ** 1.2;
      const x = mix(middle + (from.x - middle) * big, home.x, e) + out.x * arc;
      const y = mix(middle + (from.y - middle) * big, home.y, e) + out.y * arc;
      const size = mix(step * big, 1, e);
      // It cools down to black as it lands.
      c.fillStyle = from.y < filled && !p ? "#212121" : rgb(ORANGE, 1 - ease((p - 0.6) / 0.4));
      c.fillRect(x, y, size, size);
    }
  };

  const tick = (now: number) => {
    start ||= now;
    const t = (now - start) / 1000;
    paint(t);
    canvas.dataset.state = t < LANDED ? "playing" : "ready";
    frame = t < LANDED ? requestAnimationFrame(tick) : 0;
  };
  const resize = () => {
    fit();
    if (!frame) paint(LANDED);
  };

  fit();
  if (calm.matches) start = -LANDED * 1000;
  frame = requestAnimationFrame(tick);
  addEventListener("resize", resize);
  return () => {
    cancelAnimationFrame(frame);
    removeEventListener("resize", resize);
  };
}
