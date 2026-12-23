// The opening screen: the name in large pixels, and the one pixel that got loose.

interface Lettering {
  lines: string[];
  cols: number;
  rest: [number, number];
}
interface Point {
  x: number;
  y: number;
}
interface Cell extends Point {
  c: number;
  r: number;
  vx: number;
  vy: number;
  a: number;
  s: number;
}

export interface HeroElements {
  hero: HTMLElement;
  canvas: HTMLCanvasElement;
  column: HTMLElement;
  stage: HTMLElement;
  letters: HTMLElement;
  intro: HTMLElement;
  /** The loose pixel, with one child that draws it. */
  odd: HTMLButtonElement;
  /** Announces what happened. */
  say: HTMLElement;
}

const FONT: Record<string, string[]> = {
  O: ["01110", "11011", "10001", "10001", "10001", "11011", "01110"],
  D: ["11110", "10011", "10001", "10001", "10001", "10011", "11110"],
  P: ["11110", "10011", "10001", "11110", "10000", "10000", "10000"],
  I: ["111", "010", "010", "010", "010", "010", "111"],
  X: ["10001", "11011", "01110", "00100", "01110", "11011", "10001"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  S: ["01111", "11000", "10000", "01110", "00001", "00011", "11110"],
};
// where the loose pixel rests: like a full stop after ODD, or after PIX on a phone
const WIDE: Lettering = { lines: ["ODD", "PIXELS"], cols: 33, rest: [18, 6] };
const TALL: Lettering = { lines: ["ODD", "PIX", "ELS"], cols: 17, rest: [16, 14] };
const SHAPES = ["square", "circle", "diamond", "leaf", "plus"];
const LINES = [
  "Back to square one. Another one just left.",
  "Home. Now everything is round. Another one just left.",
  "Home. Now it has an edge. Another one just left.",
  "Home. That grew on us. Another one just left.",
  "Home. That’s a plus. Another one just left.",
];
// the same shapes for the loose pixel, which is an element
const CLIP = [
  "none",
  "circle(50%)",
  "polygon(50% 0,100% 50%,50% 100%,0 50%)",
  "inset(0 round 75% 0 75% 0)",
  "polygon(32% 0,68% 0,68% 32%,100% 32%,100% 68%,68% 68%,68% 100%,32% 100%,32% 68%,0 68%,0 32%,32% 32%)",
];
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Starts the opening screen. Returns a function that stops it. */
export function mountHeroWord(elements: HeroElements): () => void {
  const { hero, canvas, column, stage, letters, intro, odd, say } = elements;
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  const g = context;
  const dot = odd.firstElementChild as HTMLElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const listeners = new AbortController();
  const { signal } = listeners;

  let map = WIDE;
  let cells: Cell[] = [];
  let cell = 20;
  let ox = 0;
  let oy = 0;
  let W = 0;
  let H = 0;
  let hole: Cell | null = null;
  let shape = 0;
  let wave: { t: number; c: number; r: number } | null = null;
  let mouse: Point | null = null;
  let raf = 0;
  let flight = 0;
  let drag: { dx: number; dy: number } | null = null;
  let busy = false;
  let keys = false;
  let ink = "#eee";
  let accent = "#fc4c01";
  const loose: Point = { x: 0, y: 0 };

  function build(m: Lettering) {
    map = m;
    cells = [];
    m.lines.forEach((word, r) => {
      let c = 0;
      for (const ch of word) {
        FONT[ch].forEach((row, y) =>
          [...row].forEach((b, x) => {
            if (b === "1")
              cells.push({ c: c + x, r: r * 8 + y, x: 0, y: 0, vx: 0, vy: 0, a: 0, s: shape });
          }),
        );
        c += FONT[ch][0].length + 1;
      }
    });
    // first gap: the inner corner of the X, easy to spot
    hole = cells.find((p) => p.c === 12 && p.r === 11) ?? null;
  }
  function layout() {
    column.style.paddingInline = "";
    const w = stage.clientWidth,
      m = w < 560 ? TALL : WIDE;
    if (m !== map || !cells.length) build(m);
    const rows = m.lines.length * 8 - 1;
    cell = w / m.cols;
    if (innerWidth > 900) cell = Math.min(cell, Math.max((innerHeight - 330) / rows, cell * 0.86));
    if (innerWidth > 900)
      column.style.paddingInline = (column.clientWidth - cell * m.cols) / 2 + "px";
    stage.style.setProperty("--c", cell + "px");
    letters.style.height = rows * cell + "px";
    stage.style.height = rows * cell + "px";
    intro.style.width = innerWidth > 900 ? 14 * cell + "px" : "";
    const h = hero.getBoundingClientRect(),
      s = stage.getBoundingClientRect(),
      d = Math.min(devicePixelRatio || 1, 2);
    ox = s.left - h.left;
    oy = s.top - h.top;
    W = h.width;
    H = h.height;
    canvas.width = W * d;
    canvas.height = H * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    const hit = Math.max(44, cell);
    odd.style.width = odd.style.height = hit + "px";
    dot.style.width = dot.style.height = cell * 0.92 + "px";
    if (!busy) rest();
    tint();
    go();
  }
  function tint() {
    const s = getComputedStyle(hero);
    ink = s.color;
    accent = getComputedStyle(document.documentElement).getPropertyValue("--orange") || "#fc4c01";
    go();
  }
  function rest() {
    loose.x = (map.rest[0] + 0.5) * cell;
    loose.y = (map.rest[1] + 0.5) * cell;
    put();
  }
  function put() {
    const h = odd.offsetWidth / 2;
    odd.style.transform = `translate(${loose.x - h}px,${loose.y - h}px)`;
  }
  function trace(kind: string, s: number) {
    // centred on 0,0
    const h = s / 2;
    g.beginPath();
    if (kind === "circle") g.arc(0, 0, h, 0, 7);
    else if (kind === "diamond") {
      const k = h * 1.12;
      g.moveTo(0, -k);
      g.lineTo(k, 0);
      g.lineTo(0, k);
      g.lineTo(-k, 0);
      g.closePath();
    } else if (kind === "leaf") g.roundRect(-h, -h, s, s, [s * 0.75, 0, s * 0.75, 0]);
    else if (kind === "plus") {
      const t = s * 0.36;
      g.rect(-h, -t / 2, s, t);
      g.rect(-t / 2, -h, t, h - t / 2);
      g.rect(-t / 2, t / 2, t, h - t / 2);
    } else g.rect(-h, -h, s, s);
  }
  function frame(now: number) {
    raf = 0;
    let live = false;
    g.clearRect(0, 0, W, H);
    const reach = cell * (map === TALL ? 2.6 : 3.4);
    for (const p of cells) {
      const hx = ox + (p.c + 0.5) * cell,
        hy = oy + (p.r + 0.5) * cell;
      if (p === hole) {
        g.save();
        g.translate(hx, hy);
        trace(SHAPES[p.s], cell * 0.84);
        g.strokeStyle = accent;
        g.lineWidth = Math.max(1.5, cell * 0.05);
        g.setLineDash([cell * 0.14, cell * 0.1]);
        g.stroke();
        g.restore();
        continue;
      }
      if (!calm.matches) {
        if (mouse) {
          const dx = hx + p.x - mouse.x,
            dy = hy + p.y - mouse.y,
            d = Math.hypot(dx, dy) || 1;
          if (d < reach) {
            const f = (1 - d / reach) ** 2 * cell * 0.2;
            p.vx += (dx / d) * f;
            p.vy += (dy / d) * f;
          }
        }
        p.vx = (p.vx - p.x * 0.07) * 0.8;
        p.vy = (p.vy - p.y * 0.07) * 0.8;
        p.x += p.vx;
        p.y += p.vy;
        p.a = ((p.x - p.y) / cell) * 0.35;
        if (Math.abs(p.vx) + Math.abs(p.vy) > 0.02) live = true;
        else if (!mouse) p.x = p.y = p.a = 0;
      }
      let col = ink,
        k = 1;
      if (wave) {
        const t = (now - wave.t - Math.hypot(p.c - wave.c, p.r - wave.r) * 26) / 380;
        if (t > 0) p.s = shape;
        if (t > 0 && t < 1) {
          col = accent;
          k = 1 + Math.sin(t * Math.PI) * 0.22;
        }
      }
      g.save();
      g.translate(hx + p.x, hy + p.y);
      g.rotate(p.a);
      trace(SHAPES[p.s], cell * 0.92 * k);
      g.fillStyle = col;
      g.fill();
      g.restore();
    }
    if (wave) {
      if (now - wave.t < 1500) live = true;
      else {
        wave = null;
        live = true;
        escape();
      }
    }
    if (live) go();
  }
  function go() {
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function check(): boolean {
    if (!hole) return false;
    const dx = loose.x - (hole.c + 0.5) * cell,
      dy = loose.y - (hole.r + 0.5) * cell;
    if (Math.hypot(dx, dy) > Math.max(cell * 0.9, 20)) return false;
    const p = hole;
    busy = true;
    drag = null;
    mouse = null;
    hole = null;
    shape = (shape + 1) % SHAPES.length;
    p.x = dx;
    p.y = dy;
    odd.style.visibility = "hidden";
    if (calm.matches) {
      cells.forEach((q) => {
        q.s = shape;
        q.x = q.y = 0;
      });
      escape();
    } else {
      wave = { t: performance.now(), c: p.c, r: p.r };
      go();
    }
    say.textContent = LINES[shape];
    return true;
  }
  function escape() {
    // a different pixel leaves the word and settles at the resting spot
    const far = cells.filter((p) => Math.hypot(p.c - map.rest[0], p.r - map.rest[1]) > 5);
    hole = far[(Math.random() * far.length) | 0];
    const from = { x: (hole.c + 0.5) * cell, y: (hole.r + 0.5) * cell },
      t0 = performance.now(),
      had = document.activeElement === document.body;
    dot.style.clipPath = CLIP[shape];
    odd.style.visibility = "";
    go();
    if (had && keys) {
      odd.focus({ preventScroll: true });
    }
    const step = (now: number) => {
      const t = calm.matches ? 1 : clamp((now - t0) / 700, 0, 1),
        e = 1 - (1 - t) ** 3,
        tx = (map.rest[0] + 0.5) * cell,
        ty = (map.rest[1] + 0.5) * cell;
      loose.x = from.x + (tx - from.x) * e;
      loose.y = from.y + (ty - from.y) * e - Math.sin(t * Math.PI) * cell * 2.5;
      put();
      if (t < 1) flight = requestAnimationFrame(step);
      else busy = false;
    };
    flight = requestAnimationFrame(step);
  }
  const local = (e: PointerEvent): Point => {
    const r = hero.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  odd.addEventListener(
    "pointerdown",
    (e) => {
      if (busy) return;
      keys = false;
      odd.setPointerCapture(e.pointerId);
      const m = local(e);
      drag = { dx: loose.x + ox - m.x, dy: loose.y + oy - m.y };
    },
    { signal },
  );
  odd.addEventListener(
    "pointermove",
    (e) => {
      if (!drag) return;
      const m = local(e);
      loose.x = clamp(m.x + drag.dx - ox, cell / 2 - ox, W - ox - cell / 2);
      loose.y = clamp(m.y + drag.dy - oy, cell / 2 - oy, H - oy - cell / 2);
      put();
      check();
    },
    { signal },
  );
  for (const t of ["pointerup", "pointercancel"])
    odd.addEventListener(
      t,
      () => {
        drag = null;
      },
      { signal },
    );
  odd.addEventListener(
    "keydown",
    (e) => {
      const d = ARROWS[e.key];
      if (!d || busy) return;
      e.preventDefault();
      keys = true;
      loose.x = clamp(loose.x + d[0] * cell, cell / 2, (map.cols - 0.5) * cell);
      loose.y = clamp(loose.y + d[1] * cell, cell / 2, (map.lines.length * 8 - 1.5) * cell);
      put();
      check();
    },
    { signal },
  );
  hero.addEventListener(
    "pointermove",
    (e) => {
      if (!busy) {
        mouse = local(e);
        go();
      }
    },
    { signal },
  );
  for (const t of ["pointerleave", "pointerup", "pointercancel"] as const)
    hero.addEventListener(
      t,
      (e) => {
        if (t === "pointerleave" || e.pointerType !== "mouse") {
          mouse = null;
          go();
        }
      },
      { signal },
    );
  const sizer = new ResizeObserver(layout);
  sizer.observe(hero);
  addEventListener("resize", layout, { signal });
  layout();

  return () => {
    cancelAnimationFrame(raf);
    cancelAnimationFrame(flight);
    sizer.disconnect();
    listeners.abort();
  };
}
