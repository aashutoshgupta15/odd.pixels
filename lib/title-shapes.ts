// The things that the squares of a page title turn into, drawn square by square.

import type { ComponentEntry } from "@/lib/components";

/**
 * w is white, o is orange and g is grey. A capital letter is the part that moves by itself.
 * A drawing has to have fewer squares than the title.
 */
export interface Shape {
  rows: string[];
  /** Moves a square, `t` seconds after the drawing is done. `far` is the way from the middle. */
  move: (t: number, square: Square) => Partial<Spot>;
  /** Typing one of these in the search box brings the drawing. */
  words?: string[];
  /** The components it stands for. */
  slugs?: string[];
}
export interface Spot {
  /** Added to its place, in squares. */
  x: number;
  y: number;
}
export interface Square {
  /** Counted from the middle of the drawing. */
  x: number;
  y: number;
  moves: boolean;
}

const { sin, cos, abs, max, min, PI } = Math;
/** A move that comes round every `every` seconds: 0, up to 1, and back to 0 within `long`. */
const beat = (t: number, every: number, long: number) => {
  const part = (t % every) / long;
  return part < 1 ? sin(part * PI) : 0;
};
const spin = (angle: number, { x, y }: Square) => ({
  x: x * cos(angle) - y * sin(angle) - x,
  y: x * sin(angle) + y * cos(angle) - y,
});

export const shapes = {
  padlock: {
    rows: [
      "....WWWWW....",
      "...WWWWWWW...",
      "..WWW...WWW..",
      "..WW.....WW..",
      "..WW.....WW..",
      "..WW.....WW..",
      "ooooooooooooo",
      "ooooooooooooo",
      "oooooo.oooooo",
      "ooooo...ooooo",
      "ooooo...ooooo",
      "oooooo.oooooo",
      "oooooo.oooooo",
      "ooooooooooooo",
      "ooooooooooooo",
    ],
    move: (t, { moves }) => (moves ? { y: -3 * min(beat(t, 1.6, 1.1) * 2, 1) } : {}),
    words: ["otp", "padlock", "lock", "code", "password", "login", "sign", "secure"],
    slugs: ["otp-padlock", "ticket-punch-code", "weak"],
  },
  coin: {
    rows: [
      "......ooooo......",
      "....ooooooooo....",
      "...ooo.....ooo...",
      "..oo.........oo..",
      ".oo..wwwwwww..oo.",
      ".oo......ww...oo.",
      "oo...wwwwwww...oo",
      "oo.......ww....oo",
      "oo...wwwww.....oo",
      "oo....ww.......oo",
      "oo.....ww......oo",
      ".oo.....ww....oo.",
      ".oo......ww...oo.",
      "..oo.........oo..",
      "...ooo.....ooo...",
      "....ooooooooo....",
      "......ooooo......",
    ],
    move: (t, { x }) => ({ x: x * cos(t * 3.4) - x }),
    words: [
      "coin",
      "pay",
      "payment",
      "payments",
      "checkout",
      "price",
      "money",
      "cost",
      "buy",
      "shop",
    ],
    slugs: ["slide-to-pay", "spend-meter", "tape-range"],
  },
  telephone: {
    rows: [
      "..WWWWWWWWWWWWW..",
      ".WWWWWWWWWWWWWWW.",
      "WWWW.........WWWW",
      "WWWW.........WWWW",
      ".WW...........WW.",
      "......ooooo......",
      "....ooooooooo....",
      "...oooo...oooo...",
      "...ooo..w..ooo...",
      "..oooo.www.oooo..",
      "..oooo..w..oooo..",
      "..ooooo...ooooo..",
      "..ooooooooooooo..",
    ],
    move: (t, square) => {
      if (!square.moves) return {};
      const ring = beat(t, 1.3, 0.8);
      return { x: sin(t * 47) * ring * 0.5, y: -2 * ring + sin(t * 40 + square.x) * ring * 0.4 };
    },
    words: ["telephone", "phone", "call", "ring", "notification", "notifications", "chat"],
    slugs: ["off-the-hook", "tin-can-notice"],
  },
  cat: {
    rows: [
      "oo...........oo",
      "ooo.........ooo",
      "oooo.......oooo",
      "ooooooooooooooo",
      "ooooooooooooooo",
      "ooo..WooooW..oo",
      "ooo..WooooW..oo",
      "ooooooooooooooo",
      "oooooowwwoooooo",
      "ooooowwwwwooooo",
      ".ooooowwwooooo.",
      "..ooooooooooo..",
      "...ooooooooo...",
    ],
    move: (t, square) => {
      const tilt = spin(sin(t * 2.6) * 0.16, square);
      return square.moves ? { x: tilt.x + sin(t * 1.7) * 0.9, y: tilt.y } : tilt;
    },
    words: ["cat", "copy", "copycat", "clipboard"],
    slugs: ["copycat-button", "copy-bloom", "clipboard-cartridges"],
  },
  pencil: {
    rows: [
      "............OOOOO",
      "...........OOOOO.",
      "..........WWOOO..",
      ".........WWWWO...",
      "........WWWWW....",
      ".......WWWWW.....",
      "......WWWWW......",
      ".....WWWWW.......",
      "....WWWWW........",
      "...GWWWW.........",
      "...GGWW..........",
      "...GGG...........",
      ".................",
      ".................",
      ".................",
      ".....oo.ooo.ooo.o",
    ],
    move: (t, { moves }) => (moves ? { x: sin(t * 9) * 1.6, y: -abs(cos(t * 9)) * 0.7 } : {}),
    words: ["pencil", "draw", "write", "scribble"],
    slugs: ["hold-to-scribble", "words-that-point", "sentence-dialog"],
  },
  key: {
    rows: [
      "..ooooo............",
      ".ooooooo...........",
      "ooo...ooo..........",
      "oo.....oooooooooooo",
      "oo.....oooooooooooo",
      "oo.....oooooooooooo",
      "ooo...ooo....ww.ww.",
      ".ooooooo.....ww.ww.",
      "..ooooo......ww....",
    ],
    move: (t, { y }) => {
      const turn = beat(t, 1.7, 1.2);
      return { x: turn * 1.5, y: y * cos(turn * PI) - y };
    },
    words: ["key", "deploy", "release", "api", "switch"],
    slugs: ["deploy-key", "flag-fuse-box"],
  },
  car: {
    rows: [
      "......WWWWWWW......",
      ".....WW..W..WW.....",
      "....WW...W...WW....",
      ".OOOOOOOOOOOOOOOO..",
      "OOOOOOOOOOOOOOOOOOO",
      "OOOOOOOOOOOOOOOOOOW",
      "OO....OOOOOO....OOO",
      "...ggg......ggg....",
      "...g.g......g.g....",
      "...ggg......ggg....",
    ],
    move: (t, { x, moves }) => ({
      x: sin(t * 1.5) * 2,
      y: moves ? sin(t * 11) * 0.22 + sin(t * 5.3 + x * 0.12) * 0.35 : 0,
    }),
    words: ["car", "drive", "map", "navigation", "road"],
    slugs: ["over-under-drive", "skid-sparks", "commit-metro"],
  },
  fish: {
    rows: [
      ".......ooooo.......",
      "....ooooooooo....oo",
      "..oooooooooooo..ooo",
      ".ooo.ooowoooooooooo",
      "oooooooowwoooooooo.",
      ".ooooooowoooooooooo",
      "..oooooooooooo..ooo",
      "....ooooooooo....oo",
      ".......ooooo.......",
    ],
    move: (t, { x }) => ({
      x: sin(t * 1.4) * 1.2,
      y: sin(t * 7 - x * 0.35) * (0.3 + max(x + 4, 0) * 0.12),
    }),
    words: ["fish", "fishing", "search", "find"],
    slugs: ["fishing-search", "drop-search"],
  },
  kettle: {
    rows: [
      "...G...G...G.....",
      "....G...G...G....",
      "...G...G...G.....",
      ".................",
      "......ooo........",
      "....wwwwwww......",
      "...wwwwwwwww...ww",
      ".wwwwwwwwwwwwwww.",
      "w.wwwwwwwwwwwww..",
      "w.wwwwwwwwwwww...",
      "w.wwwwwwwwwww....",
      ".wwwwwwwwwwww....",
      "...wwwwwwwww.....",
      ".................",
      "..ooo.ooo.ooo....",
    ],
    move: (t, { x, y, moves }) =>
      moves
        ? { x: sin(t * 5 + y) * 0.9, y: -((t * 3 + x * 0.37 + 9) % 3) }
        : { x: sin(t * 38) * 0.12 },
    words: ["kettle", "tea", "chai", "loading", "loader"],
    slugs: ["kettle-loader"],
  },
  bin: {
    rows: [
      ".....WWWWW.....",
      ".....W...W.....",
      "WWWWWWWWWWWWWWW",
      "...............",
      ".ooooooooooooo.",
      ".oo.oo.o.oo.oo.",
      ".oo.oo.o.oo.oo.",
      ".oo.oo.o.oo.oo.",
      ".oo.oo.o.oo.oo.",
      ".oo.oo.o.oo.oo.",
      ".oo.oo.o.oo.oo.",
      ".oo.oo.o.oo.oo.",
      ".oo.oo.o.oo.oo.",
      "..ooooooooooo..",
    ],
    move: (t, { x, moves }) => {
      const open = beat(t, 1.8, 1.2);
      return moves ? { y: -open * (2 + (x + 7) * 0.32), x: -open * 0.6 } : {};
    },
    words: ["bin", "delete", "remove", "trash", "undo"],
    slugs: ["second-thoughts", "undo-or-gone", "undo-crank"],
  },
  record: {
    rows: [
      ".....ggggg.....",
      "...wwggggggg...",
      "..www.ggg..gg..",
      ".wwwww...gg.gg.",
      ".wwww..o..gg.g.",
      "gg.w.ooooo.g.gg",
      "ggg..oo.oo..ggg",
      "ggg.oo...oo.ggg",
      "ggg..oo.oo..ggg",
      "gg.g.ooooo.w.gg",
      ".g.gg..o..wwww.",
      ".gg.gg...wwwww.",
      "..gg..ggg.www..",
      "...gggggggww...",
      ".....ggggg.....",
    ],
    move: (t, square) => spin(t * 2.6, square),
    words: ["record", "music", "vinyl", "sound", "volume"],
    slugs: ["commit-vinyl", "loud"],
  },
  calendar: {
    rows: [
      "...w.......w...",
      "...w.......w...",
      "ooooooooooooooo",
      "ooooooooooooooo",
      "ooooooooooooooo",
      "w.............w",
      "w.ww.ww.ww.ww.w",
      "w.............w",
      "w.ww.ww.OO.ww.w",
      "w.......OO....w",
      "w.ww.ww.ww.ww.w",
      "w.............w",
      "wwwwwwwwwwwwwww",
    ],
    move: (t, { moves, y }) =>
      moves ? { y: -beat(t, 0.9, 0.5) * 1.1 } : { x: sin(t * 3 + y * 0.4) * 0.14 },
    words: ["calendar", "date", "day", "schedule", "time"],
    slugs: [
      "date-stamp",
      "tight-schedule",
      "sundial-number",
      "commit-blocks",
      "commit-receipt",
      "commit-rangoli",
      "commit-skyline",
    ],
  },
  lost: {
    rows: [
      "w..w..OOO..w..w",
      "w..w.OO.OO.w..w",
      "w..w.O...O.w..w",
      "wwww.O...O.wwww",
      "...w.O...O....w",
      "...w.OO.OO....w",
      "...w..OOO.....w",
    ],
    move: (t, { x, moves }) => {
      const hop = beat(t, 1.1, 0.7);
      return moves ? { x: x * hop * 0.12, y: -hop * 4 } : {};
    },
    words: ["404", "lost", "error"],
    slugs: ["lost-map-404", "not-found-tunnel", "not-found-drop"],
  },
  upload: {
    rows: [
      ".......O.......",
      "......OOO......",
      ".....OOOOO.....",
      "....OOOOOOO....",
      "...OOOOOOOOO...",
      "......OOO......",
      "......OOO......",
      "......OOO......",
      "......OOO......",
      "...............",
      "ww...........ww",
      "ww...........ww",
      "ww...........ww",
      "wwwwwwwwwwwwwww",
      "wwwwwwwwwwwwwww",
    ],
    move: (t, { moves }) => (moves ? { y: -beat(t, 1.1, 0.9) * 2.4 } : {}),
    words: ["upload", "file", "files", "drop"],
    slugs: ["upload-scale", "gulp"],
  },
  question: {
    rows: [
      "..ooooooo..",
      ".ooooooooo.",
      "ooo.....ooo",
      "ooo.....ooo",
      "........ooo",
      ".......ooo.",
      "......ooo..",
      ".....ooo...",
      "....ooo....",
      "....ooo....",
      "...........",
      "....WWW....",
      "....WWW....",
    ],
    move: (t, { moves }) => (moves ? { y: -beat(t, 0.9, 0.6) * 1.2 } : { x: sin(t * 2.4) * 0.6 }),
  },
} satisfies Record<string, Shape>;

export type ShapeName = keyof typeof shapes;

/** The drawing for a search: one that is asked for by name, or the best one for what was found. */
export function shapeFor(typed: string, found: ComponentEntry[]): ShapeName | null {
  const typedWords = typed.toLowerCase().split(/\s+/).filter(Boolean);
  if (!typedWords.length) return null;
  if (!found.length) return "question";
  const list = Object.entries(shapes) as [ShapeName, Shape][];
  for (const word of typedWords) {
    // A few letters are enough: "paym" is already a coin.
    const named =
      word.length > 2 && list.find(([, shape]) => shape.words?.some((w) => w.startsWith(word)));
    if (named) return named[0];
  }
  for (const { slug } of found) {
    const drawn = list.find(([, shape]) => shape.slugs?.includes(slug));
    if (drawn) return drawn[0];
  }
  return null;
}
