"use client";

// Sentence dialog from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useId, useRef } from "react";

interface SentenceDialogOptions {
  /** The verb of the question, also on the button: "Delete". */
  yes: string;
  /** The other verb, also on the button: "Keep". */
  no: string;
  /** What it is about: "this project". */
  what: string;
  /** What the first verb turns into: "Deleted". */
  done: string;
  /** A line below the question. */
  detail?: string;
  /** The first verb has to be held. Without this, one click is enough. */
  danger?: boolean;
  /** What the detail says after somebody only tapped a dangerous button. */
  hint?: string;
  /** How long to hold, in milliseconds. */
  hold?: number;
  /** The two colours of the cursor and of the first verb. */
  colors?: [string, string];
  /** The typeface of the sentence. */
  font?: string;
  /** A dark or a light dialog. Without this, it goes by the text colour around it. */
  dark?: boolean;
  /** Shows it in its own place on the page, and not on top of everything. */
  inline?: boolean;
  /** Holds everything still. */
  paused?: boolean;
  onYes?: () => void;
  /** Also for Escape, and for a click next to the dialog. */
  onNo?: () => void;
  /** Everything is gone from the screen. Take it away here. */
  onClose?: () => void;
}

type Answer = "" | "yes" | "no";
type Row = 0 | 1;
type Glyph = {
  text: string;
  node: HTMLSpanElement;
  x: number;
  wide: number;
  /** How much of its room it takes, from 0 to 1, and how fast that changes. */
  open: number;
  v: number;
  dying: boolean;
  tint: string;
};
const [BIG, LEADING, PAD, TRACK] = [75, 1.03, 28, -0.028];
const SERIF = "'Fraunces Variable', Fraunces, Georgia, serif";
const HOT: [string, string] = ["#FF2458", "#FF7A2B"];
// The display cut of the font: high contrast, soft corners, no swashes.
const FACE =
  'font-weight:700;font-optical-sizing:none;font-variation-settings:"opsz" 144,"SOFT" 70,"WONK" 0;';
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const back = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

/** Any CSS colour as red, green and blue. */
const rgb = (color: string) => {
  const dot = document.createElement("canvas").getContext("2d")!;
  dot.fillStyle = color;
  dot.fillRect(0, 0, 1, 1);
  return [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3);
};

/**
 * Opens `host`, a dialog with a [data-card] that holds a [data-line] with the [data-cursor], and a [data-foot] with a
 * paragraph and the buttons [data-no] and [data-yes]. Returns a function that closes it and cleans it up.
 */
export function mountSentenceDialog(host: HTMLDialogElement, options: SentenceDialogOptions) {
  const find = (name: string) => host.querySelector<HTMLElement>(`[data-${name}]`)!;
  const [box, sheet, caret, below] = ["card", "line", "cursor", "foot"].map(find);
  const buttons = { no: find("no"), yes: find("yes") };
  const about = below.querySelector("p")!;
  const status = host.querySelector("[role=status]")!;
  const { yes, no, what, done } = options;
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;

  // A hidden twin of the text, to measure it. A canvas would not know the fine settings of the font.
  const attic = document.createElement("div");
  attic.ariaHidden = "true";
  attic.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden";
  const twin = document.createElement("span");
  attic.append(twin);
  host.append(attic);
  const known = new Map<string, number>();

  const lines: [Glyph[], Glyph[]] = [[], []];
  const words = [yes, `${what}?`];
  let [size, W, H, frame, last, at, since, wait] = [BIG, 0, 0, 0, 0, 0, 0, 0];
  let [cx, cy, vx, vy, beat, quiet] = [0, 0, 0, 0, 0, 0];
  let [w, h, vw, vh] = [0, 0, 0, 0];
  let row: Row = 1;
  /** Seconds for each key of a hold. It is worked out when the hold begins. */
  let push = 0;
  let [there, gone, finished, tapped] = [false, false, false, false];
  let [said, mood, over, focus, pressed]: Answer[] = ["", "", "", "", ""];
  // Held by a hand, or by a screen reader that can only click.
  let [held, alone, outside] = [false, false, false];
  let colors = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  const blend = (t: number) =>
    `rgb(${colors[0].map((n, i) => Math.round(mix(n, colors[1][i], clamp(t)))).join()})`;

  /** How wide it is at a size of one pixel. */
  const raw = (text: string) => {
    if (!known.has(text)) {
      twin.textContent = text;
      // A page can show the dialog smaller than it is.
      const zoom = host.getBoundingClientRect().width / host.offsetWidth || 1;
      known.set(text, text ? twin.getBoundingClientRect().width / 100 / zoom : 0);
    }
    return known.get(text)!;
  };
  const width = (text: string) => (raw(text) + [...text].length * TRACK) * size;
  /** The room of each letter depends on the next one: "Ke" stands closer than "Kl". */
  const fit = (line: Glyph[]) => {
    const here = line.filter((one) => !one.dying);
    here.forEach((one, i) => {
      const next = here[i + 1]?.text ?? "";
      one.wide = (raw(one.text + next) - raw(next) + TRACK) * size;
    });
  };
  const put = (n: Row, text: string, open = 0) => {
    const node = document.createElement("span");
    node.textContent = text;
    node.style.cssText =
      "position:absolute;left:0;top:0;white-space:pre;line-height:1;will-change:transform;transition:color 0.15s";
    sheet.append(node);
    lines[n].push({ text, node, x: 0, wide: 0, open, v: 0, dying: false, tint: "" });
  };

  /** One key: type the next letter, or delete the last one. It answers false when there is nothing to do. */
  const key = (goal: [string, string]) => {
    const same = (n: Row) => words[n] === goal[n];
    if (same(row)) {
      if (same(row ? 0 : 1)) return false;
      row = row ? 0 : 1;
      // The way to the other line takes a moment.
      wait = less.matches ? 0 : 0.07;
      return true;
    }
    const now = [...words[row]];
    if (goal[row].startsWith(words[row])) {
      const letter = [...goal[row]][now.length];
      words[row] += letter;
      put(row, letter, less.matches ? 1 : 0);
    } else {
      words[row] = now.slice(0, -1).join("");
      lines[row].findLast((one) => !one.dying)!.dying = true;
    }
    fit(lines[row]);
    [beat, quiet] = [1, 0];
    return true;
  };

  /** How many keys it takes from here to the end of a hold, with the way to the other line. */
  const keys = () => {
    const [from, to] = [[...words[0]], [...`${done}.`]];
    let common = 0;
    while (common < from.length && from[common] === to[common]) common++;
    return from.length + to.length - common * 2 + [...words[1]].length + 2;
  };

  const say = (answer: "yes" | "no") => {
    if (said) return;
    said = answer;
    host.dataset.state = answer;
    status.textContent = answer === "yes" ? done : no;
    dress();
    (answer === "yes" ? options.onYes : options.onNo)?.();
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    host.dataset.state = "closed";
    host.close();
    options.onClose?.();
  };

  /** What is typed next, and when. It answers true when everything is over. */
  const move = (dt: number) => {
    [at, since, quiet] = [at + dt, since + dt, quiet + dt];
    const calm = less.matches;
    const pushing = !said && !!options.danger && (held || alone);
    mood = said || (pushing ? "yes" : over || focus);
    const goal: [string, string] = gone
      ? ["", ""]
      : pushing || said === "yes"
        ? [`${done}.`, ""]
        : mood === "no"
          ? [no, `${what}.`]
          : [yes, mood ? `${what}.` : `${what}?`];
    let pace = said === "yes" ? 0.034 : 0.026;
    if (gone) pace = 0.05;
    if (calm) pace = 0;
    // The hold takes its time with reduced motion too, or a tap would be enough.
    if (!pushing) push = 0;
    else {
      push ||= (options.hold ?? 1300) / 1000 / keys();
      pace = push;
    }
    wait -= dt;
    // A slow device types more letters in one picture.
    for (let i = 0; i < 60 && wait <= 0 && at > 0.7; i++) {
      if (!key(goal)) {
        if (pushing) say("yes");
        if (said && !there) [there, since] = [true, 0];
        wait = 0;
        break;
      }
      wait += pace;
    }
    if (!said || !there) return false;
    if (said === "yes" && !calm && since > 1.15) gone = true;
    return since > (calm ? 0.7 : said === "no" ? 1.5 : 2.25);
  };

  const paint = (dt: number) => {
    const calm = less.matches;
    // Springs are worked out in small steps, so they stay calm on a slow device.
    const parts = Math.max(Math.ceil(dt / 0.009), 1);
    const d = dt / parts;
    const step = size * LEADING;
    // Each letter makes room for itself, so the line breathes when one comes or goes.
    lines.forEach((line, n) => {
      let x = 0;
      const total = line.length;
      line.forEach((one, i) => {
        const born = clamp((at - 0.1 - (i + n * 4) * 0.022) / 0.01);
        const to = one.dying ? 0 : born;
        if (calm) [one.open, one.v] = [to, 0];
        else {
          const [k, drag] = one.dying ? [900, 58] : [620, 27];
          for (let j = 0; j < parts; j++) {
            one.v += ((to - one.open) * k - one.v * drag) * d;
            one.open += one.v * d;
          }
        }
        const o = Math.max(one.open, 0);
        one.x = PAD + x;
        x += one.wide * o;
        // The letters that are next feel it coming.
        const fear = n === 1 && mood === "yes" && !calm ? clamp(1 - (total - i) / 14) : 0;
        const sx = one.x + Math.sin(at * 47 + i * 2.1) * fear * 1.3;
        const sy = PAD - 4 + n * step + Math.sin(at * 39 + i * 3.7) * fear * 1.6;
        const high = mix(one.dying ? 1.25 : 0.4, 1, Math.min(o, 1.2));
        const hot = n === 0 && mood === "yes";
        const tint = one.dying ? blend(0) : hot ? blend(i / Math.max(total - 1, 1)) : "";
        Object.assign(one.node.style, {
          transform: `translate(${sx}px, ${sy}px) scale(${Math.max(o, 0.001)}, ${high})`,
          transformOrigin: one.dying ? "0% 60%" : "0% 82%",
          opacity: `${clamp(o * 2.2)}`,
        });
        if (tint !== one.tint) one.node.style.color = one.tint = tint;
      });
      for (let i = line.length - 1; i >= 0; i--) {
        if (line[i].dying && line[i].open < 0.02) line.splice(i, 1)[0].node.remove();
      }
    });

    // The cursor stands behind the last letter of its line.
    const end = lines[row].at(-1);
    const tx = (end ? end.x + end.wide * Math.max(end.open, 0) : PAD) + size * 0.07;
    const ty = PAD - 4 + row * step;
    if (calm || at < 0.05 || options.paused) [cx, cy, vx, vy] = [tx, ty, 0, 0];
    else {
      for (let i = 0; i < parts; i++) {
        vx += ((tx - cx) * 1500 - vx * 62) * d;
        vy += ((ty - cy) * 900 - vy * 42) * d;
        [cx, cy] = [cx + vx * d, cy + vy * d];
      }
    }
    beat *= Math.exp(-dt * 16);
    const thick = Math.max(size * 0.1, 4);
    const blink = quiet > 0.45 && !calm ? clamp(Math.cos((quiet - 0.45) * 5.6) * 3 + 0.6) : 1;
    const tall = size * 0.88 * (1 - beat * 0.1) * clamp((at - 0.05) / 0.2);
    const [left, top] = [cx - beat * thick * 0.25, cy + size * 0.06 + (size * 0.88 - tall) / 2];
    const slant = clamp(-vx / 90, -16, 16);
    Object.assign(caret.style, {
      width: `${thick}px`,
      height: `${tall}px`,
      opacity: `${blink}`,
      transform: `translate(${left}px, ${top}px) skewX(${slant}deg) scaleX(${1 + beat * 0.55})`,
    });

    // When the sentence is gone, the dialog has nothing left to hold, and gets as small as its word.
    let [gw, gh] = [W, H];
    if (said === "yes" && !words[1]) {
      const long = words[0] ? width(words[0]) : 0;
      [gw, gh] = [long + PAD * 2 + thick + size * 0.08, size * LEADING + PAD * 2 - 10];
    }
    if (calm || !said) [w, h] = [gw, gh];
    else {
      for (let i = 0; i < parts; i++) {
        vw += ((gw - w) * 330 - vw * 25) * d;
        vh += ((gh - h) * 330 - vh * 25) * d;
        [w, h] = [w + vw * d, h + vh * d];
      }
    }
    below.style.opacity = `${said === "yes" ? clamp((h - H * 0.72) / (H * 0.28)) : 1}`;

    let [x, y, turn, scale, fade] = [0, 0, 0, 1, clamp(at / 0.16)];
    if (!said && !calm) scale = mix(0.93, 1, back(clamp(at / 0.42)));
    if (said && there) {
      const t = clamp((since - 0.08) / 0.85);
      const swing = calm ? 0 : Math.sin(t * Math.PI * 4) * (1 - t) ** 0.8;
      // A nod goes down twice, a head turns from side to side.
      if (said === "yes") y = Math.abs(swing) * 30;
      else [x, turn] = [swing * 26, swing * 1.5];
      const bye = clamp((since - (calm ? 0.5 : said === "no" ? 1.3 : 2.05)) / 0.2);
      [scale, fade] = [calm ? 1 : 1 - bye * (said === "yes" ? 0.5 : 0.07), 1 - bye];
    }
    Object.assign(box.style, {
      width: `${w}px`,
      height: `${h}px`,
      borderRadius: `${Math.min(34, h / 2)}px`,
      transform: `translate(-50%, -50%) translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scale})`,
      opacity: `${fade}`,
    });
    if (!options.inline) host.style.background = `rgb(0 0 0 / ${(dark ? 0.4 : 0.06) * fade})`;
  };

  const measure = () => {
    if (said) return;
    W = Math.min(host.clientWidth - (options.inline ? 0 : 32), 520);
    // The text below can only be measured at its real width.
    box.style.width = `${W}px`;
    const rest = PAD + 14 + below.offsetHeight;
    size = BIG;
    const longest = Math.max(...[yes, no, `${done}.`, `${what}?`].map(width));
    size = Math.min(BIG, (BIG * (W - PAD * 2 - 14)) / longest);
    // On a phone on its side, the buttons have to stay on the screen.
    if (!options.inline) {
      size = Math.min(size, Math.max((host.clientHeight - 24 - rest) / LEADING / 2, 24));
    }
    sheet.style.fontSize = `${size}px`;
    H = Math.round(rest + size * LEADING * 2);
    if (options.inline) host.style.height = `${H}px`;
    lines.forEach(fit);
  };

  let dark = false;
  const dress = () => {
    const [r, g, b] = rgb(getComputedStyle(host.parentElement!).color);
    dark = options.dark ?? r * 0.3 + g * 0.6 + b * 0.1 > 128;
    colors = (options.colors ?? HOT).map(rgb);
    const ink = dark ? "#FAFAFA" : "#141416";
    Object.assign(box.style, {
      background: dark ? "#1B1B1E" : "#FFFFFF",
      color: ink,
      boxShadow: "0 1px 2px rgb(0 0 0 / 0.05), 0 30px 70px -24px rgb(0 0 0 / 0.28)",
    });
    Object.assign(caret.style, {
      background: `linear-gradient(${blend(1)}, ${blend(0)})`,
      boxShadow: `0 6px 18px -4px rgb(${colors[0].join(" ")} / 0.53)`,
    });
    const text = tapped ? (options.hint ?? `Hold “${yes}” until the sentence is gone.`) : "";
    const line = text || options.detail || "";
    if (about.textContent !== line) about.textContent = line;
    about.style.display = line ? "" : "none";
    about.style.color = dark ? "#A1A1AA" : "#6B6B73";
    [buttons.no.textContent, buttons.yes.textContent] = [no, yes];
    if (options.danger) buttons.yes.ariaLabel = `${yes}, hold to confirm`;
    else buttons.yes.removeAttribute("aria-label");
    buttons.yes.style.touchAction = options.danger ? "none" : "manipulation";
    const paints = {
      no: dark ? ["#2A2A2E", "#343439", ink] : ["#F1F1F3", "#E8E8EB", ink],
      yes: dark ? ["#FAFAFA", "#E4E4E8", "#141416"] : ["#141416", "#2A2A2E", "#FFFFFF"],
    };
    for (const name of ["no", "yes"] as const) {
      const [rest, hover, color] = paints[name];
      const button = buttons[name];
      button.setAttribute("aria-disabled", String(!!said));
      Object.assign(button.style, {
        background: over === name && !said ? hover : rest,
        color,
        scale: pressed === name && !said ? "0.97" : "1",
        cursor: said ? "default" : "pointer",
        transition: less.matches ? "none" : "background-color 0.2s, scale 0.2s",
        outline: focus === name && !said ? `3px solid ${ink}` : "none",
      });
    }
  };

  const tick = (time: number) => {
    frame = 0;
    const dt = Math.min(last ? (time - last) / 1000 : 0.016, 0.25);
    last = time;
    const ended = move(dt);
    paint(Math.min(dt, 0.1));
    if (ended) finish();
    else wake();
  };
  const wake = () => {
    if (options.paused) last = 0;
    else if (!frame && !finished && !signal.aborted) frame = requestAnimationFrame(tick);
  };

  /** The button at this place. The place counts for a click that did not come from a person. */
  const hit = (event: MouseEvent): Answer => {
    for (const name of ["no", "yes"] as const) {
      if (event.isTrusted) {
        if (buttons[name].contains(event.target as Node)) return name;
        continue;
      }
      const r = buttons[name].getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      if (event.target === buttons[name]) return name;
      if (x > r.left && x < r.right && y > r.top && y < r.bottom) return name;
    }
    return "";
  };
  const letGo = () => {
    if (held && !said) tapped = true;
    held = false;
    pressed = "";
    dress();
  };
  const on = <K extends keyof HTMLElementEventMap>(
    type: K,
    run: (event: HTMLElementEventMap[K]) => void,
  ) => host.addEventListener(type, run, { signal });

  on("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const now = hit(event);
    if (now === over) return;
    over = now;
    dress();
  });
  on("pointerleave", () => {
    over = "";
    dress();
  });
  on("pointerdown", (event) => {
    outside = event.target === host;
    if (event.button || said) return;
    pressed = hit(event);
    if (pressed === "yes" && options.danger) {
      if (event.isTrusted) buttons.yes.setPointerCapture(event.pointerId);
      held = true;
    }
    dress();
  });
  on("pointerup", letGo);
  on("pointercancel", () => {
    held = false;
    pressed = "";
    dress();
  });
  on("click", (event) => {
    const target = hit(event);
    if (target === "no") say("no");
    else if (target === "yes") {
      if (!options.danger) say("yes");
      // A screen reader cannot hold, so its click does the holding by itself.
      else if (!event.detail) alone = true;
    } else if (event.target === host && event.isTrusted && outside && !options.inline) say("no");
  });
  on("contextmenu", (event) => {
    if (options.danger && hit(event) === "yes") event.preventDefault();
  });
  const isHold = (event: KeyboardEvent) =>
    options.danger && event.target === buttons.yes && (event.key === "Enter" || event.key === " ");
  on("keydown", (event) => {
    if (options.inline && event.key === "Escape") say("no");
    if (!isHold(event)) return;
    event.preventDefault();
    if (event.repeat || said) return;
    held = true;
    pressed = "yes";
    dress();
  });
  on("keyup", (event) => {
    if (!isHold(event)) return;
    event.preventDefault();
    letGo();
  });
  on("focusin", (event) => {
    const button = event.target as HTMLElement;
    const name = button === buttons.no ? "no" : button === buttons.yes ? "yes" : "";
    focus = name && button.matches(":focus-visible") ? name : "";
    dress();
  });
  const leave = () => {
    [focus, held, pressed] = ["", false, ""];
    dress();
  };
  // A press moves the focus from the dialog to the button. Only leaving a button lets go of it.
  on("focusout", (event) => event.target !== host && leave());
  addEventListener("blur", leave, { signal });
  // The page behind it stays where it is. Zooming still works.
  const still = (event: WheelEvent | TouchEvent) => {
    const zooms = "touches" in event ? event.touches.length > 1 : event.ctrlKey;
    if (!options.inline && !zooms && event.cancelable) event.preventDefault();
  };
  host.addEventListener("wheel", still, { signal, passive: false });
  host.addEventListener("touchmove", still, { signal, passive: false });
  // Escape is the harmless answer.
  on("cancel", (event) => {
    event.preventDefault();
    say("no");
  });
  // A browser can close it without asking, for example after a second Escape.
  on("close", () => {
    // This can come late, from the question before, when this one is already open.
    if (finished || host.open) return;
    say("no");
    finish();
  });

  // Nothing is chosen yet, and the first Tab goes to the harmless button.
  if (options.inline) host.setAttribute("open", "");
  else {
    if (!host.open) host.showModal();
    host.focus({ preventScroll: true });
  }
  status.textContent = "";
  host.dataset.state = "ask";
  host.ariaLabel = `${yes} ${what}?`;
  const face = `${FACE}font-family:${options.font ?? SERIF};`;
  sheet.style.cssText += face;
  twin.style.cssText = `white-space:pre;line-height:1;font-size:100px;letter-spacing:0;${face}`;
  dress();
  if (options.paused) at = 1;
  [...words[0]].forEach((one) => put(0, one, options.paused ? 1 : 0));
  [...words[1]].forEach((one) => put(1, one, options.paused ? 1 : 0));
  measure();
  paint(0);

  const again = () => {
    if (signal.aborted) return;
    known.clear();
    measure();
    if (options.paused) paint(0);
  };
  const eye = new ResizeObserver(again);
  eye.observe(host);
  eye.observe(below);
  // Web fonts can arrive late.
  const text = [yes, no, what, done, ".?"].join("");
  document.fonts?.load(`700 75px ${getComputedStyle(twin).fontFamily}`, text).then(again, again);
  host.addEventListener(
    "refresh",
    () => {
      dress();
      again();
      wake();
    },
    { signal },
  );
  wake();
  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    eye.disconnect();
    attic.remove();
    lines.flat().forEach((one) => one.node.remove());
    host.close();
  };
}

/* React */

const button: CSSProperties = {
  height: 58,
  minWidth: 0,
  margin: 0,
  padding: "0 16px",
  border: 0,
  borderRadius: 22,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  font: "inherit",
  fontSize: 18,
  fontWeight: 600,
  letterSpacing: "-0.01em",
  outline: "none",
  outlineOffset: 3,
  userSelect: "none",
  WebkitUserSelect: "none",
  WebkitTouchCallout: "none",
  WebkitTapHighlightColor: "transparent",
};

export function SentenceDialog({
  yes,
  no,
  what,
  done,
  detail,
  danger,
  hint,
  hold,
  colors,
  font,
  dark,
  inline,
  paused,
  onYes,
  onNo,
  onClose,
  className,
  style,
}: SentenceDialogOptions & { className?: string; style?: CSSProperties }) {
  const id = useId();
  const root = useRef<HTMLDialogElement>(null);
  // The dialog reads this as it goes, so new settings don't open it again.
  const live = useRef({} as SentenceDialogOptions);
  useEffect(() => {
    Object.assign(live.current, { yes, no, what, done, detail, danger, hint, hold, colors, font });
    Object.assign(live.current, { dark, inline, paused, onYes, onNo, onClose });
  });
  // Another sentence is another question.
  useEffect(
    () => mountSentenceDialog(root.current!, live.current),
    [yes, no, what, done, font, inline],
  );
  const palette = colors?.join();
  useEffect(() => {
    root.current!.dispatchEvent(new Event("refresh"));
  }, [detail, danger, hint, palette, dark, paused]);
  return (
    <dialog
      ref={root}
      data-slot="sentence-dialog"
      role="alertdialog"
      aria-describedby={id}
      tabIndex={-1}
      className={className}
      style={{
        position: inline ? "relative" : "fixed",
        inset: inline ? undefined : 0,
        width: "100%",
        maxWidth: inline ? 520 : "none",
        height: "100%",
        maxHeight: "none",
        margin: 0,
        padding: 0,
        border: 0,
        overflow: inline ? "visible" : "hidden",
        outline: "none",
        background: "none",
        textAlign: "left",
        letterSpacing: 0,
        ...style,
      }}
    >
      <div
        data-card=""
        style={{ position: "absolute", left: "50%", top: "50%", overflow: "hidden", opacity: 0 }}
      >
        <div
          data-line=""
          aria-hidden="true"
          style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}
        >
          <div data-cursor="" style={{ position: "absolute", left: 0, top: 0, borderRadius: 99 }} />
        </div>
        <div
          data-foot=""
          style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: 12 }}
        >
          <p
            id={id}
            aria-live="polite"
            style={{ margin: "0 0 28px", padding: "0 16px", fontSize: 17, lineHeight: 1.4 }}
          />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <button type="button" data-no="" style={button} />
            <button type="button" data-yes="" style={button} />
          </div>
        </div>
      </div>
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
    </dialog>
  );
}
