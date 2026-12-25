"use client";

// Not found drop from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";

interface NotFoundDropOptions {
  /** How long the fall home takes, in milliseconds. */
  duration?: number;
  /** You have arrived. Without this, the browser goes where the link goes. */
  onHome?: () => void;
  /** Holds everything still. */
  paused?: boolean;
}

type Point = [x: number, y: number];
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const both = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const back = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
/** How much of the width the 0 takes, and how many seconds you stand on the ground before it is over. */
const [ZERO, LAND] = [0.32, 0.12];
/** How many pages deep it is. */
const DEPTH = 3.6;
const [PAPER, WHITE] = ["#FFEFD6", "#FFFFFF"];
/** The ribbon, from its outer side to its inner side. */
const RIBBON = ["#2B1145", "#E5273F", "#FF6B1F", "#FFC02E", "#12B5A0"];
/** The air on the way down, and how many pages deep each one ends. After the last one it is the colour of home. */
const AIR: [color: string, end: number][] = [
  ["#2B1145", 0.6],
  ["#5A1FA8", 1.62],
  ["#3A34E0", 2.5],
];

/** Draws a line as the ribbon. `path` is its middle, and `inside` is the area on its inner side. */
const ribbon = (
  c: CanvasRenderingContext2D,
  width: number,
  path: () => void,
  inside: () => void,
) => {
  const half = (colors: string[]) =>
    colors.forEach((color, i) => {
      c.strokeStyle = color;
      c.lineWidth = width * (1 - i * 0.4);
      path();
      c.stroke();
    });
  half(RIBBON.slice(0, 3));
  c.save();
  inside();
  c.clip();
  half(RIBBON.slice(2).reverse());
  c.restore();
};

/** When the fall is at its fastest, and how it begins and ends. */
const [TURN, START, END] = [0.52, 2.1, 2.9];
/**
 * One movement without a stop: it gets faster until the turn, and then slower until it stands still. Both halves meet
 * with the same speed, so you never feel where one ends. It gives the way, and the speed from 0 to 1.
 */
const glide = (t: number) => {
  // The two halves have to meet in the same place, too.
  const share = (END * TURN) / (END * TURN + START * (1 - TURN));
  if (t < TURN) return [share * (t / TURN) ** START, (t / TURN) ** (START - 1)];
  const left = (1 - t) / (1 - TURN);
  return [1 - (1 - share) * left ** END, left ** (END - 1)];
};

/** A 4 from the top left. Heavy stems, light bars, and its strokes stay as they are when it is pushed. */
const four = (c: CanvasRenderingContext2D, wide: number, high: number) => {
  const stem = Math.min(high * 0.25, wide * 0.36);
  const bar = Math.min(high * 0.18, stem * 0.95);
  const [w, h, o, p, pen] = [wide - stem, high - bar, bar / 2, stem / 2, stem / bar];
  const [q, s] = [h * 0.73, w * 0.78];
  const points: Point[] = [
    [w + p, q],
    [0, q],
    [0, q - h * 0.09],
    [s - Math.min(w * 0.2, h * 0.16), 0],
    [s, 0],
    [s, h + o],
  ];
  c.save();
  c.translate(p, o);
  c.scale(pen, 1);
  c.lineWidth = bar;
  c.lineJoin = "miter";
  c.miterLimit = 3;
  const line = (list: Point[]) => () => {
    c.beginPath();
    list.forEach(([x, y]) => c.lineTo(x / pen, y));
  };
  const far = wide + high;
  ribbon(c, bar, line(points), line([[far, q], ...points.slice(1, 4), [far, 0]]));
  // The stem goes over the bar.
  c.beginPath();
  c.rect(s / pen - bar / 2 - 0.5, -bar, far, far * 2);
  c.clip();
  ribbon(c, bar, line(points.slice(1)), line([...points.slice(1, 5), [s, far], [0, far]]));
  c.restore();
};

/** The shape of a 0 around x, y with the half sizes a and b. */
const oval = (c: CanvasRenderingContext2D, x: number, y: number, a: number, b: number, pen = 1) => {
  const [rx, ry] = [Math.min(a, b), Math.min(b, a * 1.7)];
  const [kx, ky] = [rx * 0.36, ry * 0.36];
  const X = (n: number) => (x + n) / pen;
  c.beginPath();
  c.moveTo(X(-a + rx), y - b);
  c.lineTo(X(a - rx), y - b);
  c.bezierCurveTo(X(a - kx), y - b, X(a), y - b + ky, X(a), y - b + ry);
  c.lineTo(X(a), y + b - ry);
  c.bezierCurveTo(X(a), y + b - ky, X(a - kx), y + b, X(a - rx), y + b);
  c.lineTo(X(-a + rx), y + b);
  c.bezierCurveTo(X(-a + kx), y + b, X(-a), y + b - ky, X(-a), y + b - ry);
  c.lineTo(X(-a), y - b + ry);
  c.bezierCurveTo(X(-a), y - b + ky, X(-a + kx), y - b, X(-a + rx), y - b);
  c.closePath();
};

/**
 * Runs the page in `root`, which holds a [data-home] with a picture of home in it, a link [data-zero] that lies on the
 * 0, and a paragraph with a link. Returns a function that cleans it up. A "restart" event starts it again.
 */
export function mountNotFoundDrop(root: HTMLElement, options: NotFoundDropOptions = {}) {
  const scene = root.querySelector<HTMLElement>("[data-home]")!;
  const zero = root.querySelector<HTMLAnchorElement>("[data-zero]")!;
  const note = root.querySelector<HTMLElement>("p")!;
  const link = note.querySelector("a")!;
  const node = document.createElement("canvas");
  node.ariaHidden = "true";
  node.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  zero.before(node);
  const c = node.getContext("2d")!;
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;

  let [W, H, wide, high, top, frame, last, at] = [0, 0, 0, 0, 0, 0, 0, 0];
  // How far the 0 is pulled down, how much the 4s lean, and how fast that changes. At 1 its end is below the page.
  let [open, vOpen, lean, vLean] = [0, 0, 0, 0];
  let [own, falling, since] = [false, false, 0];
  // How fast the end of the 0 was when you began to fall. You fall on with the same speed.
  let dash = 0;
  let [over, focus, visible, skip] = [false, false, true, false];
  /** The hand that pulls. */
  let hand: null | { y: number; from: number; moved: boolean } = null;
  /** How far it is pulled. 1 is all the way. */
  let far = 0;

  const go = () => {
    if (own) return;
    own = true;
    root.dataset.state = "leaving";
    zero.style.pointerEvents = "none";
    wake();
  };
  const restart = () => {
    [open, vOpen, lean, vLean, since, dash, far, last] = [0, 0, 0, 0, 0, 0, 0, 0];
    // Held still, it shows the page as it is after everything has stood up.
    at = options.paused ? 1.5 : 0;
    [own, falling, hand] = [false, false, null];
    root.dataset.state = "waiting";
    zero.style.pointerEvents = "auto";
    note.style.visibility = "";
    if (W) paint();
    wake();
  };

  const measure = () => {
    [W, H] = [root.clientWidth, root.clientHeight];
    wide = Math.min(W - 40, 1180, H * 1.75);
    high = Math.min(Math.max(wide * 0.36, Math.min(wide * 0.68, 270)), H * 0.5);
    top = (H - high) / 2 - H * 0.055;
    // A very big screen gets a few pixels less, so that no picture comes late.
    const density = Math.min(devicePixelRatio || 1, 2, Math.max(Math.sqrt(4.2e6 / (W * H)), 1));
    [node.width, node.height] = [W * density, H * density];
    c.setTransform(density, 0, 0, density, 0, 0);
    // At home there is nothing left to paint.
    if (W && root.dataset.state !== "home") paint();
  };

  const move = (dt: number) => {
    const calm = less.matches;
    // It is heavy at the bottom: now and then it sinks a little.
    const heavy = calm || at < 1.6 ? 0 : Math.max(Math.sin((at - 1.6) * 1.5), 0) ** 6 * 0.07;
    let [to, k, d] = [over || focus ? 0.12 : heavy, 170, 12.5];
    if (hand?.moved) {
      const raw = (hand.y - hand.from) / Math.max(H - top - high, 60);
      far = raw * 1.15;
      to = raw < 0 ? -0.25 * (1 - Math.exp(raw * 2)) : Math.min(raw, 1);
      [k, d] = [420, 38];
      if (raw > 0.8) go();
    }
    // Let go, it falls by itself, faster and faster, and does not stop at the end of the page.
    if (own) vOpen += (falling ? 0 : 5.5) * dt;
    else vOpen += ((to - open) * k - vOpen * d) * dt;
    open = calm ? (own ? 1 : 0) : Math.min(open + vOpen * dt, 1.1);
    // The 4s look down after it.
    const look = clamp(open, -0.3) * 0.12 + clamp(vOpen * 0.03, -0.12, 0.12);
    vLean += ((look - lean) * 170 - vLean * 15) * dt;
    lean = calm ? 0 : lean + vLean * dt;
    if (own && !falling && open > 0.97) {
      [falling, since, dash] = [true, 0, vOpen * (H - top - high)];
    }
    if (falling) since += dt;
  };

  /** Draws everything. It answers true when you are home. */
  const paint = () => {
    const calm = less.matches;
    const time = calm ? 0.2 : (options.duration ?? 2150) / 1000;
    const stand = (i: number) =>
      calm ? 1 : Math.max(back(clamp((at - 0.05 - i * 0.09) / 0.6)), 0);
    const t = clamp(since / time);
    const deep = DEPTH * H;
    // Faster and faster, and then the ground catches you softly.
    const [way, fast] = calm ? [t, 0] : glide(t);
    const fallen = Math.min(way * deep + (calm ? 0 : dash * since * (1 - t) ** 6), deep);
    const zeroWide = wide * ZERO;
    const [cx, ground] = [W / 2, top + high];
    const [left, right] = [cx - zeroWide / 2, cx + zeroWide / 2];
    const gap = Math.max(high * 0.03, 4);
    const long = clamp(open, -0.4, 1.1);
    const full = (zeroWide - gap * 2) * (1 - 0.16 * long);
    const stem = Math.min(high * 0.25, full * 0.3) * (1 - 0.14 * long);
    const bar = Math.min(high * 0.18, stem * 0.95);
    const born = Math.max(stand(1), 0.01);
    const y0 = ground - high * born + bar / 2;
    const y1 = ground - bar / 2 + long * (H - ground + bar * 1.6);
    const a = (full - stem) / 2;

    c.globalCompositeOperation = "source-over";
    c.fillStyle = PAPER;
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(0, -fallen);
    const shape = (pen: number) => {
      const tall = Math.max((y1 - y0) / 2, 1);
      if (!falling) return oval(c, 0, (y0 + y1) / 2, a, tall, pen);
      // Now it has no bottom any more. It gets wider and wider, until the page is gone.
      const [rx, ry, end] = [Math.min(a, tall), Math.min(tall, a * 1.7), W * 0.5 + stem * 2];
      const X = (n: number) => n / pen;
      c.beginPath();
      c.moveTo(X(-end), deep + H * 2);
      c.lineTo(X(-end), y1 + H * 1.25);
      c.bezierCurveTo(X(-end), y1 + H * 0.6, X(-a), y1 + H * 0.65, X(-a), y1);
      c.lineTo(X(-a), y0 + ry);
      c.bezierCurveTo(X(-a), y0 + ry * 0.36, X(-a + rx * 0.36), y0, X(-a + rx), y0);
      c.lineTo(X(a - rx), y0);
      c.bezierCurveTo(X(a - rx * 0.36), y0, X(a), y0 + ry * 0.36, X(a), y0 + ry);
      c.lineTo(X(a), y1);
      c.bezierCurveTo(X(a), y1 + H * 0.65, X(end), y1 + H * 0.6, X(end), y1 + H * 1.25);
      c.lineTo(X(end), deep + H * 2);
      c.closePath();
    };
    c.save();
    c.translate(cx, 0);
    shape(1);
    c.globalCompositeOperation = "destination-out";
    c.fill();
    c.globalCompositeOperation = "source-over";
    c.clip();
    // The air has its own colours, and between them the ribbon goes across.
    const [thick, wave] = [Math.min(H * 0.034, W * 0.05), Math.max(W * 0.95, 520)];
    const [above, below] = [fallen - 20, fallen + H + 20];
    const fillTo = (color: string, end: number, turn: number) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(-W / 2 - 20, above);
      for (let x = -W / 2 - 20; x < W / 2 + 32; x += 12) {
        const y = end + Math.sin((x / wave) * Math.PI * 2 + turn) * H * 0.075;
        c.lineTo(x, Math.max(y, above));
      }
      c.lineTo(W / 2 + 32, above);
      c.fill();
    };
    for (let i = AIR.length - 1; i >= 0; i--) {
      const [color, pages] = AIR[i];
      const end = pages * H;
      if (end + H * 0.4 <= above) continue;
      if (end - H * 0.1 < below) {
        for (let n = RIBBON.length - 1; n >= 0; n--) {
          fillTo(RIBBON[n], end + (n + 1) * thick, i * 2.3 + 0.6);
        }
      }
      fillTo(color, end, i * 2.3 + 0.6);
    }
    // The wind.
    if (t > 0 && !calm) {
      c.fillStyle = `rgba(255,255,255,${0.24 * fast ** 1.5})`;
      for (let i = 0; i < 22; i++) {
        const x = (((i * 0.618) % 1) - 0.5) * W * 1.05;
        const tall = H * (0.05 + 0.42 * fast) * (0.5 + ((i * 0.37) % 1));
        const place = ((i * 0.731) % 1) * 2.2 * H - fallen * (0.55 + ((i * 0.29) % 1) * 0.7);
        c.beginPath();
        c.roundRect(x, fallen + (place % (H * 2.2)) + H, 3 + ((i * 7) % 4), tall, 4);
        c.fill();
      }
    }
    // The floors: from 404 down to 0. You only see them through the 0.
    if (t > 0.02 && t < 1 && !calm) {
      const size = Math.min(W * 0.27, H * 0.36);
      const pages = (deep - fallen) / H;
      c.save();
      c.translate(0, H / 2 + fallen);
      c.scale(1, 1 + 0.3 * fast);
      c.globalAlpha = clamp((t - 0.05) / 0.12) * clamp(pages - 0.42);
      c.font = `900 ${size}px ${getComputedStyle(root).fontFamily}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      const floor = `${Math.round(404 * (1 - clamp(fallen / (deep - H * 0.6))))}`;
      // The faster you are, the longer the colours behind it.
      const tail = both(clamp((t - 0.17) / 0.12)) * both(clamp(pages - 1.42));
      const trail = size * (0.035 + 0.1 * fast) * tail;
      [RIBBON[1], RIBBON[2], RIBBON[3], WHITE].forEach((color, i) => {
        // While the number fades there is only the white one.
        if (i < 3 && trail < 0.3) return;
        c.fillStyle = color;
        c.fillText(floor, 0, size * 0.04 - (3 - i) * trail);
      });
      c.restore();
    }
    c.restore();

    const digit = (i: number, x: number, w: number, by: number) => {
      const tall = high * stand(i);
      if (w < 2 || tall < 2) return;
      c.save();
      c.translate(x, ground);
      c.transform(1, 0, by, 1, 0, 0);
      c.translate(0, -tall);
      four(c, w, tall);
      c.restore();
    };
    const edge = (W - wide) / 2;
    if (fallen < H * 1.5) {
      digit(0, edge, left - edge - gap, -lean);
      digit(2, right + gap, edge + wide - right - gap, lean);
    }
    c.save();
    c.translate(cx, 0);
    c.scale(stem / bar, 1);
    const outline = () => shape(stem / bar);
    ribbon(c, bar, outline, outline);
    c.restore();
    c.restore();

    // Home comes up to you.
    const come = t < 1 ? Math.max(deep - fallen, 0) : 0;
    scene.style.transform = come ? `translateY(${Math.min(come, H * 1.5)}px)` : "";
    const shown = clamp((at - 0.7) / 0.5) * clamp(1 - open * 2.2);
    note.style.opacity = `${shown}`;
    if (own && !shown) note.style.visibility = "hidden";
    Object.assign(zero.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${right - left}px`,
      height: `${Math.max(y1 + bar / 2 - top, 0)}px`,
    });
    return falling && since > (calm ? 0.3 : time + LAND);
  };

  const tick = (time: number) => {
    frame = 0;
    const dt = Math.min(last ? (time - last) / 1000 : 0.016, 0.1);
    last = time;
    at += dt;
    const parts = Math.max(Math.ceil(dt / 0.0057), 1);
    for (let i = 0; i < parts; i++) move(dt / parts);
    if (!W || !paint()) return wake();
    root.dataset.state = "home";
    if (options.onHome) options.onHome();
    else location.assign(zero.href);
  };
  const wake = () => {
    if (options.paused || !visible || root.dataset.state === "home") last = 0;
    else if (!frame && !signal.aborted) frame = requestAnimationFrame(tick);
  };

  /** If this happened on the 0. The place counts when it did not come from a person. */
  const hit = (event: MouseEvent) => {
    if (event.isTrusted || event.target === zero) return event.target === zero;
    const r = zero.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    return x > r.left && x < r.right && y > r.top && y < r.bottom;
  };
  const on = <K extends keyof HTMLElementEventMap>(
    type: K,
    run: (event: HTMLElementEventMap[K]) => void,
  ) => root.addEventListener(type, run, { signal });
  on("pointermove", (event) => {
    const touch = event.pointerType === "touch";
    over = !touch && hit(event);
    if (!hand) return;
    hand.y = event.clientY;
    if (Math.abs(hand.y - hand.from) > 5) hand.moved = true;
  });
  on("pointerleave", () => (over = false));
  on("pointerdown", (event) => {
    if (event.button || own || !hit(event)) return;
    if (event.isTrusted) zero.setPointerCapture(event.pointerId);
    hand = { y: event.clientY, from: event.clientY, moved: false };
  });
  on("pointerup", () => {
    const pulled = hand?.moved;
    hand = null;
    if (!pulled) return;
    // After a pull, the click that follows is not a click.
    skip = true;
    setTimeout(() => (skip = false));
    if (far > 0.6) go();
  });
  on("pointercancel", () => (hand = null));
  on("click", (event) => {
    if (!hit(event) && !link.contains(event.target as Node)) return;
    // A new tab stays a new tab.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
    event.preventDefault();
    if (!skip) go();
  });
  const dress = () => {
    focus = zero.matches(":focus-visible");
    zero.style.outline = focus ? "3px solid #2B1145" : "none";
    link.style.outline = link.matches(":focus-visible") ? "2px solid #2B1145" : "none";
    const strong = link.matches(":hover");
    link.style.textDecorationColor = strong ? "currentColor" : "rgba(0,0,0,0.35)";
  };
  (["focusin", "focusout", "pointerover", "pointerout"] as const).forEach((type) =>
    on(type, dress),
  );

  root.addEventListener("restart", restart, { signal });
  root.addEventListener("refresh", wake, { signal });
  // Somebody who comes back with the back button finds the page as it was at first.
  addEventListener("pageshow", (event) => event.persisted && restart(), { signal });
  const eyes = new IntersectionObserver(([{ isIntersecting }]) => {
    visible = isIntersecting;
    wake();
  });
  eyes.observe(root);
  const size = new ResizeObserver(() => {
    if (root.clientWidth !== W || root.clientHeight !== H) measure();
  });
  size.observe(root);
  dress();
  restart();
  measure();
  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    eyes.disconnect();
    size.disconnect();
    node.remove();
  };
}

/* React */

export function NotFoundDrop({
  href = "/",
  home,
  message = "This page doesn’t exist.",
  linkLabel = "Pull the zero down and drop home",
  duration,
  onHome,
  paused,
  className,
  style,
}: NotFoundDropOptions & {
  /** Where home is. */
  href?: string;
  /** What you see through the 0. Give it your home page, and the fall ends in it without a cut. */
  home?: ReactNode;
  message?: string;
  linkLabel?: string;
  className?: string;
  /** It fills the window unless you set another `height`. */
  style?: CSSProperties;
}) {
  const root = useRef<HTMLElement>(null);
  // The page reads this as it goes, so new settings don't start it again.
  const live = useRef<NotFoundDropOptions>({});
  useEffect(() => {
    Object.assign(live.current, { duration, onHome, paused });
  });
  useEffect(() => mountNotFoundDrop(root.current!, live.current), []);
  useEffect(() => {
    root.current!.dispatchEvent(new Event("refresh"));
  }, [paused]);
  return (
    <section
      ref={root}
      data-slot="not-found-drop"
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: "100%",
        height: "100dvh",
        overflow: "hidden",
        containerType: "size",
        background: "#FFEFD6",
        color: "#2B1145",
        ...style,
      }}
    >
      <h1
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          margin: 0,
          overflow: "hidden",
          clipPath: "inset(50%)",
          whiteSpace: "nowrap",
        }}
      >
        404. {message}
      </h1>
      <div
        aria-hidden="true"
        inert
        style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#2B5BFF" }}
      >
        <div data-home="" style={{ position: "absolute", inset: 0, willChange: "transform" }}>
          {home ?? (
            <div
              style={{
                display: "grid",
                placeItems: "center",
                height: "100%",
                color: "#FFFFFF",
                fontSize: "min(24cqw, 44cqh)",
                fontWeight: 900,
                lineHeight: 1,
                letterSpacing: "-0.05em",
              }}
            >
              Home
            </div>
          )}
        </div>
      </div>
      <a
        data-zero=""
        href={href}
        draggable={false}
        aria-label="Go back home"
        style={{
          position: "absolute",
          borderRadius: 40,
          outline: "none",
          outlineOffset: 6,
          cursor: "ns-resize",
          touchAction: "none",
          userSelect: "none",
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
          WebkitTapHighlightColor: "transparent",
        }}
      />
      <p
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: "max(6cqh, 16px)",
          margin: 0,
          padding: "0 24px",
          color: "#6B4A6E",
          fontSize: "clamp(16px, 13px + 1cqw, 20px)",
          fontWeight: 500,
          lineHeight: 1.5,
          letterSpacing: 0,
          textAlign: "center",
          opacity: 0,
        }}
      >
        {message}{" "}
        <a
          href={href}
          style={{
            color: "#2B1145",
            display: "inline-block",
            fontWeight: 600,
            textDecoration: "underline 2px rgba(0,0,0,0.35)",
            textUnderlineOffset: 5,
            outline: "none",
            outlineOffset: 4,
          }}
        >
          {linkLabel}
        </a>
      </p>
    </section>
  );
}
