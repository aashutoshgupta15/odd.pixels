// "Coming soon": the full stop hops off, wrecks the word, and leads the pieces home again.

import { glyph } from "@/lib/pixel-font";

interface Cell {
  /** Where it belongs, in pixels of the word. */
  col: number;
  row: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  /** 1 is orange, 0 is grey. */
  heat: number;
  /** Its own random number, from 0 to 1. */
  luck: number;
  state: "home" | "loose" | "heap" | "chase";
  /** Its place in the heap. */
  hx: number;
  hy: number;
}

/** One part of the show. `t` goes from 0 to 1 while it lasts. */
interface Scene {
  long: number;
  start?: () => void;
  play: (t: number, dt: number) => void;
}

const TAU = Math.PI * 2;
const GREY = [54, 54, 54];
const ORANGE = [252, 76, 1];
const SHADES = Array.from({ length: 33 }, (_, i) => {
  const [r, g, b] = GREY.map((n, k) => Math.round(n + (ORANGE[k] - n) * (i / 32)));
  return `rgb(${r},${g},${b})`;
});

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * Plays inside `section`, on a `canvas` that covers it and a little above it. `word` holds the drawing of the text,
 * which stays in charge of the size and is all there is with reduced motion.
 */
export function mountSoonWord(
  section: HTMLElement,
  canvas: HTMLCanvasElement,
  word: HTMLElement,
  text: string,
): () => void {
  const c = canvas.getContext("2d")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;

  // ---- The letters, as separate pixels.
  const cells: Cell[] = [];
  /** The middle of each letter, and the row that its middle starts in. */
  const steps: { col: number; row: number }[] = [];
  let cols = 0;
  for (const char of text.toUpperCase()) {
    const { width, cells: dots } = glyph(char);
    const middle = (width - 1) / 2;
    if (dots.length) {
      // The full stop lands on whichever pixel is highest near the middle.
      const near = dots.filter((dot) => Math.abs(dot.x - middle) < 1);
      steps.push({ col: cols + middle, row: Math.min(...near.map((dot) => dot.y)) });
    }
    for (const dot of dots) {
      cells.push({
        col: cols + dot.x,
        row: dot.y,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        turn: 0,
        spin: 0,
        heat: 0,
        luck: Math.random(),
        state: "home",
        hx: 0,
        hy: 0,
      });
    }
    cols += width + 1;
  }
  const dot = { x: 0, y: 0, wide: 1, tall: 1, turn: 0 };

  // ---- The place. All sizes are in CSS pixels, and `unit` is one pixel of the word.
  let width = 0;
  let height = 0;
  let left = 0;
  let top = 0;
  let unit = 0;
  /** How high things fly, and the floor they fall on. */
  let sky = 0;
  let floor = 0;
  const homeX = (cell: { col: number }) => left + (cell.col + 0.46) * unit;
  const homeY = (cell: { row: number }) => top + (cell.row + 0.46) * unit;
  const rest = { col: cols, row: 6 };

  // ---- The state of the show.
  let scenes: Scene[] = [];
  let scene = 0;
  let sceneTime = 0;
  let time = 0;
  let last = 0;
  let frame = 0;
  let shake = 0;
  let heap: number[] = [];
  let hit = { x: 0, y: 0 };
  let waves: { x: number; at: number; force: number }[] = [];
  let blasts: { x: number; y: number; at: number }[] = [];
  let trail: { x: number; y: number; size: number; turn: number }[] = [];
  let hand: { x: number; y: number } | undefined;
  let seen = false;

  /** Sends a bump through the letters, away from `x`. */
  const wave = (x: number, force: number) => waves.push({ x, at: 0, force });

  function settle() {
    scenes = [];
    waves = [];
    blasts = [];
    trail = [];
    shake = 0;
    for (const cell of cells) {
      Object.assign(cell, { x: homeX(cell), y: homeY(cell), state: "home" });
      cell.vx = cell.vy = cell.turn = cell.spin = cell.heat = 0;
    }
    Object.assign(dot, { x: homeX(rest), y: homeY(rest), wide: 1, tall: 1, turn: 0 });
  }

  function explode() {
    shake = 1;
    blasts.push({ x: hit.x, y: hit.y, at: 0 });
    heap = Array.from({ length: Math.ceil(width / unit) + 1 }, () => 0);
    const force = Math.max(sky * 5.4, 480);
    for (const cell of cells) {
      const [dx, dy] = [cell.x - hit.x, cell.y - hit.y];
      const far = Math.hypot(dx, dy) || 1;
      const push = force * (0.4 + cell.luck * 0.6) * (0.45 + 0.75 * Math.exp(-far / (unit * 16)));
      cell.vx = (dx / far) * push * 0.95 + (cell.luck - 0.5) * force * 0.2;
      cell.vy = (dy / far) * push * 0.5 - push * 0.85;
      cell.spin = (cell.luck - 0.5) * 34;
      cell.heat = clamp(1.25 - far / (unit * 26), 0.35);
      cell.state = "loose";
    }
  }

  /** A pixel that touches the heap bounces, or finds the nearest gap in it. */
  function fall(cell: Cell, dt: number) {
    cell.vy += sky * 9.5 * dt;
    // Once the blast is over, everything rolls back towards the full stop.
    const pull = clamp(sceneTime * 2.4 - 0.5);
    const goal = hit.x + (cell.luck - 0.5) * unit * 26;
    cell.vx += ((goal - cell.x) * 26 - cell.vx * 5) * pull * dt;
    cell.x += cell.vx * dt;
    cell.y += cell.vy * dt;
    cell.turn += cell.spin * dt;
    if (cell.x < unit || cell.x > width - unit) {
      cell.x = clamp(cell.x, unit, width - unit);
      cell.vx *= -0.6;
    }
    let slot = Math.floor(cell.x / unit);
    if (cell.vy < 0 || cell.y + unit / 2 < floor - heap[slot] * unit) return;
    if (cell.vy > sky * 1.9 && sceneTime < 1.3) {
      cell.y = floor - (heap[slot] + 0.5) * unit;
      cell.vy *= -0.26 - cell.luck * 0.2;
      cell.vx *= 0.62;
      cell.spin *= -0.6;
      cell.heat = Math.max(cell.heat, 0.4);
      return;
    }
    for (;;) {
      const next = [slot - 1, slot + 1].find((n) => heap[n] < heap[slot]);
      if (next === undefined) break;
      slot = next;
    }
    cell.hx = (slot + 0.5) * unit;
    cell.hy = floor - (heap[slot]++ + 0.5) * unit;
    cell.state = "heap";
  }

  /** The way home: a curl up out of the heap, then loops above the word from left to right. */
  function path(t: number): [x: number, y: number] {
    const above = top - sky * 0.36;
    const start = left - unit * 3;
    if (t < 0.34) {
      const k = clamp(t / 0.34);
      const curl = Math.sin(k * TAU) * (1 - k);
      return [mix(hit.x, start, ease(k)) + curl * width * 0.2, mix(floor - unit, above, ease(k))];
    }
    const k = clamp((t - 0.34) / 0.66);
    const loop = k * 4 * TAU;
    const wide = sky * 0.22 * Math.sin(k * Math.PI);
    return [
      mix(start, homeX(rest), k) - Math.sin(loop) * wide,
      above + (1 - Math.cos(loop)) * sky * 0.16,
    ];
  }

  function chase(t: number) {
    [dot.x, dot.y] = path(t);
    dot.turn += 0.2;
    for (const cell of cells) {
      if (cell.state === "home") continue;
      if (t > 0.4 && (t === 1 || dot.x > homeX(cell) + unit * 2)) {
        cell.state = "home";
        cell.heat = 1;
        // It turns the short way back.
        cell.turn -= Math.round(cell.turn / (Math.PI / 2)) * (Math.PI / 2);
      } else if (cell.state !== "chase" && t > cell.luck * 0.16) cell.state = "chase";
    }
  }

  /** The show, from the full stop's place or from wherever someone pressed. */
  function plan(at?: { x: number; y: number }) {
    const hops: Scene[] = [];
    let from = { x: homeX(rest), y: homeY(rest) };
    if (!at) {
      hops.push({
        long: 0.55,
        play: (t) => {
          // It gathers itself.
          const low = Math.sin(t * Math.PI) * 0.42;
          Object.assign(dot, { wide: 1 + low, tall: 1 - low, y: homeY(rest) + low * unit * 0.5 });
        },
      });
      for (const step of [...steps].reverse()) {
        const [a, b] = [from, { x: homeX(step), y: homeY(step) - unit }];
        hops.push({
          long: 0.2,
          start: () => (dot.wide = dot.tall = 1),
          play: (t) => {
            dot.x = mix(a.x, b.x, t);
            dot.y = mix(a.y, b.y, t) - Math.sin(t * Math.PI) * sky * 0.2;
            dot.turn = (-t * Math.PI) / 2;
            if (t === 1) wave(b.x, 1);
          },
        });
        from = b;
      }
    }
    const aim = at ?? { x: left + (cols / 2) * unit, y: top + 3.5 * unit };
    const peak = { x: aim.x, y: top - sky * 1.05 };
    const down = { x: aim.x, y: aim.y };
    const [a, first] = [from, !at];
    return [
      ...hops,
      {
        long: first ? 0.75 : 0.4,
        play: (t) => {
          dot.x = mix(a.x, peak.x, ease(t));
          dot.y = mix(a.y, peak.y, 1 - (1 - t) ** 3);
          dot.wide = dot.tall = 1 + ease(t) * 2.4;
          dot.turn = -ease(t) * TAU;
        },
      },
      {
        // It hangs there for a moment.
        long: 0.28,
        play: (t) => (dot.y = peak.y - Math.sin(t * Math.PI) * unit * 1.2),
      },
      {
        long: 0.13,
        play: (t) => {
          dot.y = mix(peak.y, down.y, t * t);
          dot.wide = 2.6;
          dot.tall = 4.6;
        },
      },
      {
        long: 2.1,
        start: () => {
          hit = down;
          explode();
        },
        play: (t) => {
          // It drops on through to the floor, and the pieces fall on top.
          const k = clamp(t * 5);
          dot.wide = dot.tall = mix(3.4, 1, k);
          dot.y = mix(down.y, floor - unit * 0.5, k * k);
          dot.turn = 0;
        },
      },
      {
        long: 0.6,
        play: (t) => {
          // Something moves under the heap.
          shake = Math.max(shake, t * 0.22);
          for (const cell of cells) {
            if (cell.state !== "heap") continue;
            const near = Math.exp(-Math.abs(cell.x - hit.x) / (unit * 7));
            cell.y -= near * Math.abs(Math.sin(time * 42 + cell.luck * 9)) * unit * 0.45 * t;
            cell.heat = Math.max(cell.heat, near * t * 0.9);
          }
        },
      },
      {
        long: 3.4,
        start: () => {
          blasts.push({ x: hit.x, y: floor, at: 0.35 });
          shake = 0.5;
        },
        play: chase,
      },
      {
        long: 0.3,
        play: (t) => {
          dot.x = homeX(rest);
          dot.y = mix(top - sky * 0.36, homeY(rest), t * t);
          dot.turn = 0;
          if (t === 1) {
            shake = 0.35;
            wave(dot.x, 2.6);
          }
        },
      },
      {
        long: 1.6,
        play: (t) => {
          const wobble = Math.cos(t * 26) * Math.exp(-t * 7) * 0.5;
          dot.wide = 1 + wobble;
          dot.tall = 1 - wobble;
          dot.y = homeY(rest) + wobble * unit * 0.5;
        },
      },
    ] satisfies Scene[] as Scene[];
  }

  function begin(at?: { x: number; y: number }) {
    settle();
    scenes = plan(at);
    scene = 0;
    sceneTime = 0;
    scenes[0].start?.();
    wake();
  }

  // ---- Every frame.
  function direct(dt: number) {
    if (!scenes.length) return;
    sceneTime += dt;
    for (;;) {
      const now = scenes[scene];
      now.play(clamp(sceneTime / now.long), dt);
      if (sceneTime < now.long) return;
      sceneTime -= now.long;
      scene++;
      if (scene === scenes.length) {
        scenes = [];
        Object.assign(dot, { x: homeX(rest), y: homeY(rest), wide: 1, tall: 1, turn: 0 });
        return;
      }
      scenes[scene].start?.();
    }
  }

  /** Moves the pixels, and says whether anything still moves. */
  function move(dt: number) {
    let busy = scenes.length > 0 || blasts.length > 0 || waves.length > 0 || shake > 0.01;
    const speed = unit * 62;
    for (const w of waves) {
      const before = w.at * speed;
      w.at += dt;
      for (const cell of cells) {
        const far = Math.abs(cell.x - w.x);
        if (cell.state !== "home" || far < before || far >= w.at * speed) continue;
        const force = w.force * Math.exp(-far / (unit * 9 * w.force ** 1.5));
        cell.vy += force * unit * 17;
        cell.heat = Math.max(cell.heat, clamp(force * 1.2));
      }
    }
    waves = waves.filter((w) => w.at * speed < width);
    for (const blast of blasts) blast.at += dt * 1.7;
    blasts = blasts.filter((blast) => blast.at < 1);
    shake *= Math.exp(-dt * 5);

    const t = scenes[scene]?.play === chase ? sceneTime / scenes[scene].long : 0;
    for (const cell of cells) {
      cell.heat *= Math.exp(-dt * (cell.state === "chase" ? 0.4 : 1.5));
      if (cell.state === "loose") fall(cell, dt);
      else if (cell.state === "heap") {
        const pull = 1 - Math.exp(-dt * 20);
        cell.x += (cell.hx - cell.x) * pull;
        cell.y += (cell.hy - cell.y) * pull;
        const flat = Math.round(cell.turn / (Math.PI / 2)) * (Math.PI / 2);
        cell.turn += (flat - cell.turn) * pull;
      } else if (cell.state === "chase") {
        const [x, y] = path(Math.max(t - 0.02 - cell.luck * 0.14, 0));
        const round = time * (7 + cell.luck * 5) + cell.luck * 60;
        const wide = sky * (0.05 + ((cell.luck * 7) % 1) * 0.13);
        const pull = 1 - Math.exp(-dt * mix(3, 13, clamp((t - cell.luck * 0.16) * 6)));
        const [ox, oy] = [cell.x, cell.y];
        cell.x += (x + Math.cos(round) * wide - cell.x) * pull;
        cell.y += (y + Math.sin(round) * wide - cell.y) * pull;
        if (dt) [cell.vx, cell.vy] = [(cell.x - ox) / dt, (cell.y - oy) / dt];
        cell.turn += dt * 9;
        cell.heat = Math.max(cell.heat, 0.35 + cell.luck * 0.5);
      } else {
        let [fx, fy] = [(homeX(cell) - cell.x) * 210, (homeY(cell) - cell.y) * 210];
        if (hand) {
          const [dx, dy] = [cell.x - hand.x, cell.y - hand.y];
          const far = Math.hypot(dx, dy) || 1;
          const push = clamp(1 - far / (unit * 5.5)) ** 2 * unit * 900;
          fx += (dx / far) * push;
          fy += (dy / far) * push;
          if (push) cell.heat = Math.max(cell.heat, clamp(push / (unit * 420)));
        }
        const drag = Math.exp(-dt * 13);
        cell.vx = (cell.vx + fx * dt) * drag;
        cell.vy = (cell.vy + fy * dt) * drag;
        cell.x += cell.vx * dt;
        cell.y += cell.vy * dt;
        cell.turn *= Math.exp(-dt * 11);
        const still = Math.abs(cell.vx) + Math.abs(cell.vy) + Math.abs(cell.y - homeY(cell));
        if (still > 0.4 || cell.heat > 0.015) busy = true;
      }
    }
    return busy;
  }

  function square(x: number, y: number, wide: number, tall: number, turn: number) {
    if (Math.abs(turn) < 0.01) {
      c.fillRect(x - wide / 2, y - tall / 2, wide, tall);
      return;
    }
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.fillRect(-wide / 2, -tall / 2, wide, tall);
    c.restore();
  }

  function draw() {
    const scale = canvas.width / width;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    const jolt = shake * unit * 0.9;
    c.setTransform(
      scale,
      0,
      0,
      scale,
      Math.sin(time * 71) * jolt * scale,
      Math.cos(time * 57) * jolt * scale,
    );
    // Square rings, because everything here is square.
    c.strokeStyle = SHADES[32];
    for (const { x, y, at } of blasts) {
      for (const late of [0, 0.16]) {
        const t = clamp(at - late);
        if (!t) continue;
        const r = (1 - (1 - t) ** 3) * sky * 2.2;
        c.globalAlpha = (1 - t) ** 2;
        c.lineWidth = unit * (1 - t);
        c.strokeRect(x - r, y - r, r * 2, r * 2);
      }
    }
    const size = unit * 0.92;
    // Behind the pixels, the way the full stop came.
    c.fillStyle = SHADES[32];
    trail.forEach((spot, i) => {
      c.globalAlpha = ((i + 1) / trail.length) * 0.3;
      square(spot.x, spot.y, spot.size, spot.size, spot.turn);
    });
    c.globalAlpha = 1;
    const full = size * Math.max(dot.wide, dot.tall);
    trail.push({ x: dot.x, y: dot.y, size: full * 0.86, turn: dot.turn });
    // It is as long as nine frames, and gone once the full stop is still.
    const [gone] = trail;
    if (Math.hypot(gone.x - dot.x, gone.y - dot.y) < 1) trail.splice(0, 2);
    else if (trail.length > 9) trail.shift();
    square(dot.x, dot.y, size * dot.wide, size * dot.tall, dot.turn);
    for (const cell of cells) {
      c.fillStyle = SHADES[Math.round(clamp(cell.heat) * 32)];
      square(cell.x, cell.y, size, size, cell.turn);
    }
  }

  function tick(now: number) {
    frame = 0;
    const dt = last ? Math.min((now - last) / 1000, 0.034) : 0;
    last = now;
    time += dt;
    direct(dt);
    const busy = move(dt);
    draw();
    if (busy || hand || trail.length > 1) wake();
    else last = 0;
  }
  function wake() {
    if (seen && unit && !signal.aborted) frame ||= requestAnimationFrame(tick);
  }

  // ---- The page around it.
  function measure() {
    const area = canvas.getBoundingClientRect();
    const box = word.getBoundingClientRect();
    if (!box.width) return;
    const scale = Math.min(devicePixelRatio || 1, 2);
    [width, height] = [area.width, area.height];
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    left = box.left - area.left;
    top = box.top - area.top;
    unit = box.width / (cols + 1);
    sky = clamp(unit * 9, 110, 210);
    floor = Math.min(top + unit * 7 + sky * 0.7, height - unit);
    settle();
    if (calm.matches) return;
    draw();
  }
  function motion() {
    // With reduced motion, the drawing shows instead.
    canvas.style.visibility = calm.matches ? "hidden" : "";
    word.style.visibility = calm.matches ? "" : "hidden";
    cancelAnimationFrame(frame);
    frame = last = 0;
    measure();
  }

  const spot = (e: PointerEvent | MouseEvent) => {
    const area = canvas.getBoundingClientRect();
    return { x: e.clientX - area.left, y: e.clientY - area.top };
  };
  const over = ({ x, y }: { x: number; y: number }) =>
    x > left - unit * 3 && x < width && y > top - unit * 3 && y < top + unit * 10;
  section.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" || calm.matches) return;
      const at = spot(e);
      hand = over(at) ? at : undefined;
      if (hand) wake();
    },
    { signal },
  );
  section.addEventListener("pointerleave", () => (hand = undefined), { signal });
  // Press the word, and the full stop comes down right there.
  section.addEventListener(
    "click",
    (e) => {
      const at = spot(e);
      if (calm.matches || scenes.length || !over(at)) return;
      begin({
        x: clamp(at.x, left, left + cols * unit),
        y: clamp(at.y, top, top + unit * 7),
      });
    },
    { signal },
  );
  calm.addEventListener("change", motion, { signal });

  const sizes = new ResizeObserver(measure);
  const sight = new IntersectionObserver(
    ([entry]) => {
      const was = seen;
      seen = entry.isIntersecting;
      if (seen && !was && !calm.matches && unit) begin();
      if (seen) return;
      cancelAnimationFrame(frame);
      frame = last = 0;
      if (unit) settle();
    },
    // It starts once the word is well inside the screen.
    { rootMargin: "0px 0px -22% 0px" },
  );
  motion();
  sizes.observe(section);
  sight.observe(word);

  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    sizes.disconnect();
    sight.disconnect();
    word.style.visibility = "";
  };
}
