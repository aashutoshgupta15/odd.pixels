// A pretend hand. It uses a live component the way a person would, so people can watch it work.

/** Everything a demo can ask the hand to do. Places are fractions of the demo's box. */
export interface Hand {
  move: (x: number, y: number, ms: number) => Promise<void>;
  /** Clicks a button inside the demo without going there, for one that isn't on show. */
  tap: (selector: string) => void;
  /** Presses for this long, then lets go. */
  press: (ms: number) => Promise<void>;
  /** Moves while pressing, holds on for a moment, then lets go. */
  drag: (x: number, y: number, ms: number) => Promise<void>;
  /** Types into the demo's input, this many milliseconds a letter. It never takes the focus. */
  type: (text: string, ms: number) => Promise<void>;
  wait: (ms: number) => Promise<void>;
  /** Waits for the component to be ready. */
  until: (ready: (component: HTMLElement) => boolean) => Promise<void>;
}

/** One round of a demo. It is repeated for as long as people are looking. */
export type Play = (hand: Hand) => Promise<void>;

/** Plays a demo in `box`, moving `cursor` along. Returns a function that stops it. */
export function playDemo(box: HTMLElement, cursor: HTMLElement, play: Play): () => void {
  const root = box.querySelector<HTMLElement>("[data-slot]")!;
  const at = { x: 0.9, y: 1.1 };
  let stopped = false;
  let pressed = false;
  let frame = 0;

  const place = () => {
    cursor.style.transform = `translate(${at.x * box.clientWidth}px, ${at.y * box.clientHeight}px)`;
  };
  const send = (type: string) => {
    const { left, top, width, height } = box.getBoundingClientRect();
    const where = { clientX: left + at.x * width, clientY: top + at.y * height };
    root.dispatchEvent(
      type === "click"
        ? new MouseEvent(type, { ...where, detail: 1 })
        : new PointerEvent(type, { ...where, button: 0 }),
    );
  };
  const hold = () => {
    pressed = true;
    cursor.dataset.pressed = "";
    send("pointerdown");
  };
  const release = () => {
    if (!pressed) return;
    pressed = false;
    delete cursor.dataset.pressed;
    send("pointerup");
  };

  /** Calls `tick` on every frame until it returns true. Never finishes once stopped. */
  const frames = (tick: (elapsed: number) => boolean) =>
    new Promise<void>((done) => {
      const start = performance.now();
      const step = () => {
        if (stopped) return;
        if (tick(performance.now() - start)) done();
        else frame = requestAnimationFrame(step);
      };
      step();
    });

  const hand: Hand = {
    move(x, y, ms) {
      const from = { ...at };
      return frames((elapsed) => {
        const t = Math.min(elapsed / ms, 1);
        const e = t * t * (3 - 2 * t);
        at.x = from.x + (x - from.x) * e;
        // A slight curve, because nobody moves in a straight line.
        at.y = from.y + (y - from.y) * e - Math.sin(e * Math.PI) * 0.04;
        place();
        send("pointermove");
        return t === 1;
      });
    },
    tap: (selector) => root.querySelector<HTMLButtonElement>(selector)?.click(),
    async press(ms) {
      hold();
      await hand.wait(ms);
      release();
      send("click");
    },
    async drag(x, y, ms) {
      hold();
      await hand.move(x, y, ms);
      await hand.wait(200);
      release();
    },
    async type(text, ms) {
      const input = root.querySelector("input")!;
      input.dispatchEvent(new FocusEvent("focus"));
      for (const letter of text) {
        input.value += letter;
        input.dispatchEvent(new InputEvent("input", { bubbles: true }));
        await hand.wait(ms);
      }
    },
    wait: (ms) => frames((elapsed) => elapsed >= ms),
    until: (ready) => frames(() => ready(root)),
  };

  place();
  (async () => {
    while (!stopped) await play(hand);
  })();

  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    release();
  };
}
