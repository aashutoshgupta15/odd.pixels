"use client";

// Undo or gone from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

interface UndoOrGoneOptions {
  /** Milliseconds to change your mind. While the mouse or the focus is on it, UNDO holds against. */
  duration?: number;
  /** Command Z and Control Z undo as well, except while someone is typing. */
  shortcut?: boolean;
  onUndo?: () => void;
  /** GONE has won. Now you can really delete it. */
  onExpire?: () => void;
  /** Nothing moves any more. Take the notice away here. */
  onClose?: () => void;
  /** Colour of GONE while it pushes. */
  pale?: string;
  /** Holds everything still. */
  paused?: boolean;
}

/** It comes in, runs, and then it was undone or it is gone. */
type Phase = "in" | "run" | "undo" | "gone" | "closed";
type Point = [x: number, y: number, rx?: number, ry?: number];
/** The words: their height, the weight of a bar and of a stem, and the room above and below. */
const [TALL, BAR, STEM, ROOM] = [124, 23, 34, 28];
const WORDS = [..."GONEUNDO"];
const SHARE = [1.02, 1, 1, 0.86, 1, 1, 1, 1.02];
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const both = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const back = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

/** Any CSS colour as red, green and blue. */
const rgb = (color: string) => {
  const dot = document.createElement("canvas").getContext("2d")!;
  dot.fillStyle = color;
  dot.fillRect(0, 0, 1, 1);
  return [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3);
};

/** A line through the points. A point with a radius becomes a curve, a little fuller than an ellipse. */
const trace = (c: CanvasRenderingContext2D, pen: number, points: Point[]) => {
  points.forEach(([x, y, rx, ry], i) => {
    const [a, b] = [points[i - 1], points[i + 1]];
    if (!a) return c.moveTo(x / pen, y);
    if (!rx || !ry || !b) return c.lineTo(x / pen, y);
    /** Where the curve begins, on the way to the next point. */
    const cut = ([tx, ty, round]: Point) => {
      const [dx, dy] = [tx - x, ty - y];
      const long = Math.hypot(dx, dy) || 1;
      const r = Math.min((Math.abs(dx) * rx + Math.abs(dy) * ry) / long, long * (round ? 0.5 : 1));
      return [x + (dx / long) * r, y + (dy / long) * r];
    };
    const [[ax, ay], [bx, by]] = [cut(a), cut(b)];
    c.lineTo(ax / pen, ay);
    const [c1x, c1y] = [mix(ax, x, 0.62), mix(ay, y, 0.62)];
    const [c2x, c2y] = [mix(bx, x, 0.62), mix(by, y, 0.62)];
    c.bezierCurveTo(c1x / pen, c1y, c2x / pen, c2y, bx / pen, by);
  });
};

/** One letter from the top left. Its corners and strokes stay as they are when it is pushed. */
const letter = (c: CanvasRenderingContext2D, name: string, wide: number, high: number) => {
  const stem = Math.min(STEM, wide * 0.4);
  if (name === "N") {
    const cut = Math.min(stem * 1.12, wide * 0.5);
    c.beginPath();
    c.rect(0, 0, stem, high);
    c.rect(wide - stem, 0, stem, high);
    c.moveTo(0, 0);
    c.lineTo(cut, 0);
    c.lineTo(wide, high);
    c.lineTo(wide - cut, high);
    c.fill();
    return;
  }
  const bar = Math.min(BAR, Math.max(stem * 0.92, 11), high * 0.3);
  const [w, h, o, p] = [wide - stem, high - bar, bar / 2, stem / 2];
  // The pen is wider than high, so stems are heavy and bars are light.
  const pen = stem / bar;
  const r = Math.min(w / 2, h * 0.46);
  const side = Math.min(h / 2, w * 0.85);
  c.save();
  c.translate(p, o);
  c.scale(pen, 1);
  c.lineWidth = bar;
  c.beginPath();
  if (name === "O") {
    trace(c, pen, [
      [w / 2, 0],
      [w, 0, r, side],
      [w, h, r, side],
      [0, h, r, side],
      [0, 0, r, side],
      [w / 2, 0],
    ]);
    c.closePath();
  } else if (name === "D") {
    trace(c, pen, [
      [0, h / 2],
      [0, 0],
      [w, 0, r * 1.1, side],
      [w, h, r * 1.1, side],
      [0, h],
      [0, h / 2],
    ]);
    c.closePath();
  } else if (name === "U") {
    trace(c, pen, [
      [0, -o],
      [0, h, r, h * 0.42],
      [w, h, r, h * 0.42],
      [w, -o],
    ]);
  } else if (name === "G") {
    trace(c, pen, [
      [w, h * 0.29],
      [w, 0, r, h * 0.25],
      [0, 0, r, side],
      [0, h, r, side],
      [w, h, r, h * 0.26],
      [w, h * 0.54],
      [w * 0.5, h * 0.54],
    ]);
  } else {
    trace(c, pen, [
      [w + p, 0],
      [0, 0],
      [0, h],
      [w + p, h],
    ]);
    trace(c, pen, [
      [0, h / 2],
      [w + p * 0.6, h / 2],
    ]);
  }
  c.stroke();
  c.restore();
};

/**
 * Runs the notice in `root`, which holds a [role=status], a [data-item] with the name of what was removed, and a
 * button. Returns a function that cleans it up.
 */
export function mountUndoOrGone(root: HTMLElement, options: UndoOrGoneOptions = {}) {
  const box = root.querySelector("button")!;
  const title = root.querySelector<HTMLElement>("[data-item]")!;
  const status = root.querySelector("[role=status]")!;
  const node = document.createElement("canvas");
  node.ariaHidden = "true";
  node.style.cssText = `position:absolute;top:${-ROOM}px;max-width:none;pointer-events:none`;
  box.append(node);
  const c = node.getContext("2d")!;
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;

  let now: Phase = "in";
  let [name, at, frame, last] = ["", 0, 0, 0];
  let [W, side, left, wall, vWall, lean, vLean, won] = [0, 0, 1, 0, 0, 0, 0, 0];
  let [ink, pale] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  let [first, over, waits] = [true, false, false];
  /** Where each letter ends, and how fast that moves. */
  const ends = WORDS.map(() => 0);
  const speed = WORDS.map(() => 0);

  const go = (next: Phase) => {
    [now, at] = [next, 0];
    root.dataset.state = next;
    const done = next !== "in" && next !== "run";
    box.setAttribute("aria-disabled", String(done));
    box.style.cursor = done ? "default" : "pointer";
    title.style.transition = `opacity 0.3s ${next === "gone" ? 0.7 : 0}s`;
    title.style.opacity =
      next === "undo" ? "1" : next === "gone" || next === "closed" ? "0" : "0.55";
    if (next !== "closed")
      status.textContent = `${name} ${next === "undo" ? "restored" : "deleted"}`;
  };
  /** From the beginning, for what was removed just now. */
  const start = () => {
    name = title.textContent!.trim();
    box.ariaLabel = `Undo: ${name}`;
    [left, wall, vWall, lean, vLean, won, first] = [1, 0, 0, 0, 0, 0, true];
    last = 0;
    go(options.paused ? "run" : "in");
  };
  const undo = () => {
    if (now !== "in" && now !== "run") return;
    go("undo");
    options.onUndo?.();
  };

  const move = (dt: number) => {
    at += dt;
    const calm = less.matches;
    const duration = Math.max(options.duration ?? 7000, 1);
    let [to, k, d] = [0.1, 300, 17];
    if (now === "in" && at > (calm ? 0 : 0.75)) go("run");
    if (now === "run") {
      if (!waits) left -= (dt * 1000) / duration;
      // It does not slide. It pushes, once every second.
      const steps = Math.max(Math.round(duration / 1000), 1);
      const done = (1 - Math.max(left, 0)) * steps;
      const push = Math.min((done % 1) / 0.22, 1);
      to = mix(0.1, 0.95, Math.min((Math.floor(done) + push * push) / steps, 1));
      if (waits) [to, k, d] = [Math.min(to - 0.07, 0.68), 260, 15];
      if (left <= 0) {
        go("gone");
        options.onExpire?.();
      }
    }
    if (now === "undo") [to, k, d] = [0, 520, 24];
    if (now === "gone") [to, k, d] = [1, 420, 21];
    const old = vWall;
    vWall += ((to * W - wall) * k - vWall * d) * dt;
    wall += vWall * dt;
    if (first || calm) [wall, vWall] = [to * W, 0];
    if (wall < 0) [wall, vWall] = [0, -vWall * 0.35];
    if (wall > W) [wall, vWall] = [W, -vWall * 0.35];
    const jolt = clamp((vWall - old) / dt / 30000, -0.5, 0.5);
    vLean += ((clamp(vWall / 5200, -0.16, 0.16) + jolt * 0.12 - lean) * 300 - vLean * 18) * dt;
    lean = calm ? 0 : lean + vLean * dt;
    won += ((now === "gone" ? 1 : 0) - won) * (1 - Math.exp(-dt * 14));

    // The push runs through the letters, from one to the next.
    for (const from of [0, 4]) {
      const [a, b] = from ? [wall, W] : [0, wall];
      const all = SHARE.slice(from, from + 4).reduce((sum, n) => sum + n, 0);
      let sum = 0;
      for (let i = from; i < from + 4; i++) {
        sum += SHARE[i];
        const want = mix(a, b, sum / all);
        if (first || calm || i === from + 3) [ends[i], speed[i]] = [want, 0];
        else {
          speed[i] += ((want - ends[i]) * 520 - speed[i] * 19) * dt;
          const loose = ((b - a) / 4) * 0.4;
          ends[i] = clamp(ends[i] + speed[i] * dt, want - loose, want + loose);
        }
      }
    }
    first = false;
    if (now === "undo" && at > (calm ? 0.35 : 1.25)) go("closed");
    if (now === "gone" && at > (calm ? 0.6 : 1.6)) go("closed");
  };

  const paint = () => {
    const calm = less.matches;
    c.clearRect(-side, -ROOM, W + side * 2, TALL + ROOM * 2);
    if (now === "closed") return;
    c.lineJoin = "miter";
    c.miterLimit = 3;
    // When GONE has won, it goes as well.
    const shut = now === "gone" && !calm ? both(clamp((at - 0.85) / 0.4)) : 0;
    const line = now === "gone" && !calm ? clamp((at - 1.22) / 0.25) ** 2 : 0;
    const place = (x: number) => mix(x, W / 2, shut * 0.995);
    c.save();
    c.translate(0, TALL);
    c.transform(1, 0, -lean, 1, 0, 0);
    c.translate(0, -TALL);
    WORDS.forEach((name, i) => {
      const from = i ? ends[i - 1] : 0;
      const [a, b] = [place(from), place(ends[i])];
      const gap = Math.min(4, (b - a) * 0.09, (ends[i] - from) * 0.5);
      const wide = b - a - gap * 2 + (i === 0 || i === 7 ? gap : 0);
      if (wide < 0.6 && (!shut || i > 3)) return;
      // They stand up one after the other, and lie down again.
      const up = calm || now !== "in" ? 1 : back(clamp((at - (7 - i) * 0.035) / 0.42));
      const down = now === "undo" && !calm ? both(clamp((at - 0.72 - (i - 4) * 0.05) / 0.32)) : 0;
      const high = TALL * Math.max(up, 0) * (1 - down) * (1 - line);
      if (high < 1.5) return;
      const color = i < 4 ? pale.map((n, j) => Math.round(mix(n, ink[j], won))) : ink;
      c.fillStyle = c.strokeStyle = `rgb(${color.join()})`;
      c.save();
      c.translate(a + (i ? gap : 0), line ? (TALL - high) / 2 : TALL - high);
      letter(c, name, Math.max(wide, 0.6), high);
      c.restore();
    });
    c.restore();
  };

  const tick = (time: number) => {
    frame = 0;
    const dt = Math.min(last ? (time - last) / 1000 : 0.016, 0.1) || 0.001;
    last = time;
    waits = over || box.matches(":focus-visible");
    const parts = Math.ceil(dt / 0.0055);
    for (let i = 0; i < parts && now !== "closed"; i++) move(dt / parts);
    paint();
    if (now === "closed") options.onClose?.();
    else wake();
  };
  const wake = () => {
    if (options.paused || now === "closed") last = 0;
    else if (!frame && !signal.aborted) frame = requestAnimationFrame(tick);
  };

  const dress = () => {
    ink = rgb(getComputedStyle(box).color);
    const light = ink[0] * 0.3 + ink[1] * 0.6 + ink[2] * 0.1 > 128;
    pale = options.pale ? rgb(options.pale) : light ? [52, 52, 58] : [212, 212, 218];
  };
  const measure = () => {
    W = box.clientWidth;
    // It leans out a little, but never makes the page wider.
    const spot = box.getBoundingClientRect();
    const beside = Math.min(spot.left, document.documentElement.clientWidth - spot.right);
    side = Math.floor(clamp(beside, 0, 30));
    const dpr = Math.min(devicePixelRatio || 1, 3);
    const [w, h] = [W + side * 2, TALL + ROOM * 2];
    [node.width, node.height] = [w * dpr, h * dpr];
    Object.assign(node.style, { width: `${w}px`, height: `${h}px`, left: `${-side}px` });
    c.setTransform(dpr, 0, 0, dpr, side * dpr, ROOM * dpr);
    first = true;
    if (now !== "closed") move(0.0001);
    paint();
  };

  const inside = (event: MouseEvent) => {
    const r = box.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };
  const on = <K extends keyof HTMLElementEventMap>(
    type: K,
    run: (event: HTMLElementEventMap[K]) => void,
  ) => root.addEventListener(type, run, { signal });
  on("pointermove", (event) => (over = inside(event)));
  on("pointerdown", (event) => (over = inside(event)));
  on("pointerup", (event) => event.pointerType === "touch" && (over = false));
  on("pointercancel", () => (over = false));
  on("pointerleave", () => (over = false));
  on("click", (event) => {
    if (box.contains(event.target as Node) || (!event.isTrusted && inside(event))) undo();
  });
  const ring = () => {
    const shown = box.matches(":focus-visible");
    box.style.outline = shown ? "2px solid currentColor" : "none";
  };
  on("focusin", ring);
  on("focusout", ring);
  addEventListener(
    "keydown",
    (event) => {
      const { metaKey, ctrlKey, altKey, shiftKey, key, target } = event;
      if (options.shortcut === false || event.defaultPrevented || shiftKey || altKey) return;
      if (!(metaKey || ctrlKey) || key.toLowerCase() !== "z") return;
      if (now !== "in" && now !== "run") return;
      const field = "input, textarea, select, [contenteditable]";
      if (target instanceof Element && target.closest(field)) return;
      event.preventDefault();
      undo();
    },
    { signal },
  );
  /** Another name means that something else was removed, so it starts again. */
  const refresh = () => {
    dress();
    if (title.textContent!.trim() !== name) {
      start();
      measure();
    } else paint();
    wake();
  };
  root.addEventListener("refresh", refresh, { signal });

  dress();
  start();
  measure();
  const size = new ResizeObserver(() => box.clientWidth !== W && measure());
  size.observe(box);
  wake();
  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    size.disconnect();
    node.remove();
  };
}

/* React */

export function UndoOrGone({
  item,
  duration,
  shortcut,
  onUndo,
  onExpire,
  onClose,
  pale,
  paused,
  className,
  style,
}: UndoOrGoneOptions & {
  /** The name of what was removed. Another name starts it again. */
  item: string;
  className?: string;
  style?: CSSProperties;
}) {
  const root = useRef<HTMLDivElement>(null);
  // The notice reads this as it goes, so new settings don't start it again.
  const live = useRef<UndoOrGoneOptions>({});
  useEffect(() => {
    Object.assign(live.current, { duration, shortcut, onUndo, onExpire, onClose, pale, paused });
  });
  useEffect(() => mountUndoOrGone(root.current!, live.current), []);
  useEffect(() => {
    root.current!.dispatchEvent(new Event("refresh"));
  }, [item, pale, paused]);
  return (
    <div
      ref={root}
      data-slot="undo-or-gone"
      className={className}
      style={{ position: "relative", width: "100%", maxWidth: 520, textAlign: "left", ...style }}
    >
      <span
        role="status"
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          overflow: "hidden",
          clipPath: "inset(50%)",
          whiteSpace: "nowrap",
        }}
      />
      <div
        data-item=""
        aria-hidden="true"
        style={{
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          fontSize: 18,
          fontWeight: 600,
          lineHeight: "44px",
          letterSpacing: "-0.01em",
        }}
      >
        {item}
      </div>
      <button
        type="button"
        style={{
          position: "relative",
          display: "block",
          width: "100%",
          height: TALL,
          marginTop: 12,
          padding: 0,
          border: 0,
          borderRadius: 8,
          outline: "none",
          outlineOffset: 10,
          background: "none",
          color: "inherit",
          touchAction: "manipulation",
          WebkitTapHighlightColor: "transparent",
        }}
      />
    </div>
  );
}
