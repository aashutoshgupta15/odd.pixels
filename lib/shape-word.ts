// A page title whose squares break loose, turn into something from the library, and come home again.

import { glyph } from "@/lib/pixel-font";
import { type Shape, type ShapeName, type Square, shapes } from "@/lib/title-shapes";

interface Bit {
  /** Where it belongs in the word, counted in squares. */
  col: number;
  row: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  turn: number;
  spin: number;
  color: number[];
  /** Its own random number, from 0 to 1. */
  luck: number;
  /** It drifts for this many seconds before it heads for its place. */
  drift: number;
  /** Its place in the drawing, or nothing when it belongs in the word. */
  place?: Square & { color: number[] };
}

export interface ShapeWord {
  /** Holds one drawing, for a search. Without a name, the squares go back to the word. */
  hold: (name: ShapeName | null, searching: boolean) => void;
  pause: (paused: boolean) => void;
  stop: () => void;
}

const WHITE = [238, 238, 238];
const ORANGE = [252, 76, 1];
const COLORS: Record<string, number[]> = { w: WHITE, o: ORANGE, g: [162, 162, 162] };
/** Seconds that the word rests, and that a drawing lasts. */
const REST = 2.4;
const LAST = 3.8;

const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);

/**
 * Plays on `canvas`. `word` is the drawing of the text, which sets the size of the squares and is all there is with
 * reduced motion. `stand` marks the room for the things they turn into.
 */
export function mountShapeWord(
  canvas: HTMLCanvasElement,
  word: SVGElement,
  stand: HTMLElement,
  text: string,
): ShapeWord {
  const c = canvas.getContext("2d")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const stopper = new AbortController();
  const { signal } = stopper;

  const bits: Bit[] = [];
  let cols = 0;
  for (const char of text.toUpperCase()) {
    const { width, cells } = glyph(char);
    for (const { x, y } of cells)
      bits.push({
        ...{ col: cols + x, row: y, x: 0, y: 0, vx: 0, vy: 0, size: 0, turn: 0, spin: 0 },
        color: [...WHITE],
        luck: Math.random(),
        drift: 0,
      });
    cols += width + 1;
  }
  cols -= 1;

  // ---- The room, in CSS pixels.
  let width = 0;
  let height = 0;
  let left = 0;
  let top = 0;
  let unit = 0;
  const room = { x: 0, y: 0, width: 0, height: 0 };
  /** One square of the drawing. */
  let big = 0;

  // ---- What is going on.
  const queue = (Object.keys(shapes) as ShapeName[]).filter((name) => name !== "question");
  let next = 0;
  let shape: Shape | null = null;
  let clock = 0;
  let held = false;
  let paused = false;
  let seen = false;
  let frame = 0;
  let last = 0;
  let hand: { x: number; y: number } | undefined;

  function fit() {
    if (!shape) return;
    // Room for the parts that move out of the drawing.
    big = Math.min(room.width / (shape.rows[0].length + 2), room.height / (shape.rows.length + 3));
  }

  /** Sends every square to its place in a drawing, or back home. */
  function change(name: ShapeName | null) {
    const to = name && shapes[name];
    if (to === shape) return;
    shape = to;
    clock = 0;
    fit();
    const places: Bit["place"][] = [];
    if (shape) {
      const [wide, tall] = [shape.rows[0].length, shape.rows.length];
      for (let x = 0; x < wide; x++)
        for (let y = 0; y < tall; y++) {
          const mark = shape.rows[y][x];
          if (mark === ".") continue;
          places.push({
            x: x - (wide - 1) / 2,
            y: y - (tall - 1) / 2,
            moves: mark < "a",
            color: COLORS[mark.toLowerCase()],
          });
        }
    }
    // From left to right, so that they don't all cross. The spare ones share a place.
    const order = [...bits].sort((a, b) => a.x - b.x);
    const middle = { x: 0, y: 0 };
    for (const bit of bits) {
      middle.x += bit.x / bits.length;
      middle.y += bit.y / bits.length;
    }
    order.forEach((bit, i) => {
      bit.place = places[Math.floor((i * places.length) / order.length)];
      const [dx, dy] = [bit.x - middle.x, bit.y - middle.y];
      const far = Math.hypot(dx, dy) || 1;
      const push = unit * (14 + bit.luck * 30);
      bit.vx += (dx / far) * push * 0.6 + (Math.random() - 0.5) * push * 1.4;
      bit.vy += (dy / far) * push * 0.6 + (Math.random() - 0.7) * push * 1.6;
      bit.spin = (Math.random() - 0.5) * 26;
      bit.drift = 0.05 + bit.luck * 0.42;
    });
    wake();
  }

  function goal(bit: Bit): { x: number; y: number; size: number; color: number[] } {
    const { place } = bit;
    if (!shape || !place)
      return {
        x: left + (bit.col + 0.46) * unit,
        y: top + (bit.row + 0.46) * unit,
        size: unit * 0.92,
        color: WHITE,
      };
    const at = paused ? {} : shape.move(Math.max(clock - 0.9, 0), place);
    return {
      x: room.x + room.width / 2 + (place.x + (at.x ?? 0)) * big,
      // It stands on the floor of its room.
      y: room.y + room.height - (shape.rows.length / 2 - place.y - (at.y ?? 0)) * big,
      size: big * 0.92,
      color: place.color,
    };
  }

  function settle() {
    for (const bit of bits) {
      const { x, y, size, color } = goal(bit);
      Object.assign(bit, { x, y, size, vx: 0, vy: 0, turn: 0, spin: 0, drift: 0 });
      bit.color = [...color];
    }
  }

  /** Moves the squares, and says whether anything still moves. */
  function move(dt: number) {
    let busy = !!shape && !paused;
    for (const bit of bits) {
      const to = goal(bit);
      bit.drift -= dt;
      const pull = bit.drift > 0 ? 0 : 120 + bit.luck * 70;
      let [fx, fy] = [(to.x - bit.x) * pull, (to.y - bit.y) * pull];
      if (hand) {
        const [dx, dy] = [bit.x - hand.x, bit.y - hand.y];
        const far = Math.hypot(dx, dy) || 1;
        const reach = 40 + bit.size * 4;
        const push = clamp(1 - far / reach) ** 2 * reach * 260;
        fx += (dx / far) * push;
        fy += (dy / far) * push;
      }
      const drag = Math.exp(-dt * (bit.drift > 0 ? 2 : 13));
      bit.vx = (bit.vx + fx * dt) * drag;
      bit.vy = (bit.vy + fy * dt) * drag;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      const quick = bit.drift > 0 ? 0 : 1 - Math.exp(-dt * 9);
      bit.size += (to.size - bit.size) * quick;
      bit.color.forEach((n, i) => (bit.color[i] = n + (to.color[i] - n) * quick));
      if (bit.drift > 0) bit.turn += bit.spin * dt;
      else {
        // It turns the short way back.
        const quarter = Math.PI / 2;
        bit.turn += (Math.round(bit.turn / quarter) * quarter - bit.turn) * quick;
      }
      if (bit.drift > 0 || Math.abs(bit.vx) + Math.abs(bit.vy) + Math.abs(to.x - bit.x) > 0.5)
        busy = true;
    }
    return busy;
  }

  function draw() {
    const scale = canvas.width / width;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.clearRect(0, 0, width, height);
    // The word stays readable while its squares are out.
    c.fillStyle = "#212121";
    for (const { col, row } of bits)
      c.fillRect(left + col * unit, top + row * unit, unit * 0.92, unit * 0.92);
    for (const { x, y, size, turn, color } of bits) {
      c.fillStyle = `rgb(${color.map(Math.round)})`;
      if (Math.abs(Math.sin(turn * 2)) < 0.02) {
        c.fillRect(x - size / 2, y - size / 2, size, size);
        continue;
      }
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.fillRect(-size / 2, -size / 2, size, size);
      c.restore();
    }
  }

  function tick(now: number) {
    frame = 0;
    const dt = Math.min((now - (last || now)) / 1000, 0.25);
    last = now;
    clock += dt;
    if (!held && !paused && clock > (shape ? LAST : REST)) {
      change(shape ? null : queue[next++ % queue.length]);
    }
    // Small steps, so that a slow computer shows fewer pictures, not a slower show.
    let busy = false;
    const steps = Math.ceil(dt / 0.02) || 1;
    for (let i = 0; i < steps; i++) busy = move(dt / steps);
    if (!busy) settle();
    draw();
    if (busy || (!held && !paused)) wake();
    else last = 0;
  }
  function wake() {
    if (seen && unit && !calm.matches && !signal.aborted) frame ||= requestAnimationFrame(tick);
  }
  function sleep() {
    cancelAnimationFrame(frame);
    frame = last = 0;
  }

  // ---- The page around it.
  function measure() {
    const area = canvas.getBoundingClientRect();
    const box = word.getBoundingClientRect();
    const free = stand.getBoundingClientRect();
    if (!box.width) return;
    const scale = Math.min(devicePixelRatio || 1, 2);
    [width, height] = [area.width, area.height];
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    left = box.left - area.left;
    top = box.top - area.top;
    unit = box.width / cols;
    room.x = free.left - area.left;
    room.y = free.top - area.top;
    room.width = free.width;
    room.height = free.height;
    fit();
    settle();
    draw();
    wake();
  }
  function motion() {
    // With reduced motion, the drawing of the text shows instead.
    canvas.style.visibility = calm.matches ? "hidden" : "";
    word.style.visibility = calm.matches ? "" : "hidden";
    sleep();
    measure();
  }

  const home = canvas.parentElement!;
  addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" || !seen) return;
      const area = canvas.getBoundingClientRect();
      const at = { x: e.clientX - area.left, y: e.clientY - area.top };
      const inside = at.x > 0 && at.x < width && at.y > 0 && at.y < height;
      if (!inside && !hand) return;
      hand = inside ? at : undefined;
      wake();
    },
    { signal },
  );
  document.documentElement.addEventListener(
    "pointerleave",
    () => {
      hand = undefined;
      wake();
    },
    { signal },
  );
  // Press the title for the next thing.
  home.querySelector("h1")?.addEventListener(
    "click",
    () => {
      if (!held && !paused && !calm.matches) change(shape ? null : queue[next++ % queue.length]);
    },
    { signal },
  );
  calm.addEventListener("change", motion, { signal });

  const sizes = new ResizeObserver(measure);
  const sight = new IntersectionObserver((entries) => {
    seen = entries.at(-1)!.isIntersecting;
    if (seen) wake();
    else sleep();
  });
  motion();
  sizes.observe(home);
  sight.observe(canvas);

  return {
    hold(name, searching) {
      if (held === searching && !searching) return;
      held = searching;
      if (shape !== (name && shapes[name])) change(name);
      // A drawing that was already there stays a while longer.
      else clock = Math.min(clock, 1);
      wake();
    },
    pause(now) {
      if (paused === now) return;
      paused = now;
      if (paused && !held) change(null);
      wake();
    },
    stop() {
      stopper.abort();
      sleep();
      sizes.disconnect();
      sight.disconnect();
      word.style.visibility = "";
    },
  };
}
