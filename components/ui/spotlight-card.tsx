"use client";

// Spotlight card from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";

interface SpotlightCardOptions {
  /** Size of the light while someone is looking, in pixels. */
  radius?: number;
  /** Size of the light while it waits. */
  restRadius?: number;
  /** Called when the card opens or closes. */
  onToggle?: (open: boolean) => void;
}

/**
 * Lights up a card. `card` is a <button> holding two layers: the front, then the one underneath.
 * Returns a function that removes the behaviour.
 */
function mountSpotlightCard(
  card: HTMLButtonElement,
  options: SpotlightCardOptions = {},
): () => void {
  const { radius = 104, restRadius = 38, onToggle } = options;
  const [front, under] = Array.from(card.children) as HTMLElement[];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  // The light waits near the right edge as an invitation.
  const light = { x: 0.88, y: 0.6, r: 0 };
  const goal = { x: 0.88, y: 0.6, r: restRadius };
  let open = false,
    frame = 0,
    last = 0;

  function paint() {
    under.style.clipPath = `circle(${light.r}px at ${light.x * 100}% ${light.y * 100}%)`;
  }
  function step(now: number) {
    frame = 0;
    const dt = Math.min((now - last) / 1000, 0.04);
    last = now;
    const target = open ? Math.hypot(card.clientWidth, card.clientHeight) : goal.r;
    const follow = calm.matches ? 1 : 1 - Math.exp(-18 * dt);
    const grow = calm.matches ? 1 : 1 - Math.exp(-7 * dt);
    light.x += (goal.x - light.x) * follow;
    light.y += (goal.y - light.y) * follow;
    light.r += (target - light.r) * grow;
    paint();
    if (
      Math.abs(target - light.r) > 0.3 ||
      Math.abs(goal.x - light.x) + Math.abs(goal.y - light.y) > 0.0005
    )
      run();
  }
  function run() {
    if (frame) return;
    last ||= performance.now();
    frame = requestAnimationFrame(step);
  }
  function move(e: PointerEvent) {
    const box = card.getBoundingClientRect();
    goal.x = (e.clientX - box.left) / box.width;
    goal.y = (e.clientY - box.top) / box.height;
    goal.r = radius;
    if (!frame) last = performance.now();
    run();
  }
  function toggle() {
    open = !open;
    card.setAttribute("aria-pressed", String(open));
    front.setAttribute("aria-hidden", String(open));
    under.setAttribute("aria-hidden", String(!open));
    if (!frame) last = performance.now();
    run();
    onToggle?.(open);
  }
  card.style.touchAction = "pan-y";
  card.setAttribute("aria-pressed", "false");
  front.setAttribute("aria-hidden", "false");
  under.setAttribute("aria-hidden", "true");
  paint();
  run();
  card.addEventListener("pointermove", move);
  card.addEventListener("click", toggle);

  return () => {
    cancelAnimationFrame(frame);
    card.removeEventListener("pointermove", move);
    card.removeEventListener("click", toggle);
  };
}

/* React */

// The two layers sit at different heights, so the light never mixes their words.
const layer: CSSProperties = { gridArea: "1 / 1", display: "grid", placeItems: "center" };

export function SpotlightCard({
  children,
  under,
  radius,
  restRadius,
  onToggle,
  className,
  style,
}: SpotlightCardOptions & {
  /** What everyone sees. Keep it to text and images, because the card is a button. */
  children: ReactNode;
  /** What the light finds. */
  under: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const card = useRef<HTMLButtonElement>(null);
  const toggle = useRef(onToggle);
  useEffect(() => {
    toggle.current = onToggle;
  }, [onToggle]);
  useEffect(
    () =>
      mountSpotlightCard(card.current!, {
        radius,
        restRadius,
        onToggle: (open) => toggle.current?.(open),
      }),
    [radius, restRadius],
  );
  return (
    <button
      ref={card}
      data-slot="spotlight-card"
      type="button"
      className={className}
      style={{
        position: "relative",
        display: "grid",
        width: "100%",
        height: 400,
        padding: 0,
        overflow: "hidden",
        border: "1px solid #212121",
        background: "#101010",
        color: "#eeeeee",
        font: "inherit",
        cursor: "pointer",
        ...style,
      }}
    >
      <span style={{ ...layer, padding: "0 24px 90px" }}>{children}</span>
      <span
        style={{
          ...layer,
          padding: "170px 24px 0",
          background: "#eeeeee",
          color: "#000000",
          clipPath: "circle(0)",
        }}
      >
        {under}
      </span>
    </button>
  );
}
