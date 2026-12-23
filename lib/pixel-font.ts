// Pixel letters, five wide and seven tall. Each character is one row, read as five bits.
const GLYPHS: Record<string, string> = {
  A: "erhvhhh",
  B: "ujhuhju",
  C: "fogggof",
  D: "ujhhhju",
  E: "vgguggv",
  F: "vgguggg",
  G: "fogjhpf",
  H: "hhhvhhh",
  I: "s88888s",
  J: "7111hre",
  K: "hjmsmjh",
  L: "ggggggv",
  M: "hrvlhhh",
  N: "hptnjhh",
  O: "erhhhre",
  P: "ujhuggg",
  Q: "erhhlrf",
  R: "ujhukih",
  S: "foge13u",
  T: "v444444",
  U: "hhhhhre",
  V: "hhhrae4",
  W: "hhhlvrh",
  X: "hre4erh",
  Y: "hre4444",
  Z: "v364cov",
  0: "erjlpre",
  1: "8o8888s",
  2: "u31eogv",
  3: "u31e13u",
  4: "iiiv222",
  5: "vgu313u",
  6: "foguhre",
  7: "v136444",
  8: "ehhehhe",
  9: "erhf13u",
  ".": "000000g",
  ",": "000008g",
  ":": "00g0g00",
  "!": "ggggg0g",
  "?": "u316404",
  "'": "gg00000",
  "-": "000s000",
  "+": "044v440",
  "&": "cik8lid",
  '"': "kk00000",
  "/": "13248og",
};

export interface Pixel {
  x: number;
  y: number;
}

export function glyph(char: string): { width: number; cells: Pixel[] } {
  const rows = GLYPHS[char];
  if (!rows) return { width: 3, cells: [] };
  const cells: Pixel[] = [];
  [...rows].forEach((row, y) => {
    for (let x = 0; x < 5; x++) if ((parseInt(row, 32) >> (4 - x)) & 1) cells.push({ x, y });
  });
  return { width: Math.max(...cells.map((c) => c.x)) + 1, cells };
}

/** An SVG path that spells one word in pixel letters, and how wide it is. */
export function pixelWord(text: string): { width: number; path: string } {
  let x = 0;
  let path = "";
  for (const char of text.toUpperCase()) {
    const { width, cells } = glyph(char);
    for (const c of cells) path += `M${x + c.x} ${c.y}h.92v.92h-.92z`;
    x += width + 1;
  }
  return { width: x - 1, path };
}
