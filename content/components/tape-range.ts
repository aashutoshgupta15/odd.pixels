import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const LABEL = "Price";
const MAX = 5000;

const TAG = (label: string, end: string) => `  <label data-tag>
    <i aria-hidden="true"></i>
    <span>${end}</span>
    <input type="text" inputmode="decimal" autocomplete="off" aria-label="${label}, ${end.toLowerCase()}, type a number" />
  </label>`;

export const tapeRange: ComponentEntry = {
  slug: "tape-range",
  name: "Tape range",
  description:
    "A price or size filter made from a tailor’s tape. Roll the ends in to narrow the range, slide the middle to move it, or type on the tags. Every button on the cloth is a product.",
  teaser: "Filter prices with a tailor’s tape. Roll it in, slide it, let it snap back.",
  keywords:
    "range slider price filter size min max minimum maximum dual double two handles histogram shop store products measure tailor form input",
  kind: "price range slider",
  group: "shops",
  about:
    "A range slider with two handles, for choosing a lowest and a highest value. Buttons on the cloth work like a small histogram: they show where the products are, and the count changes as the range does.",
  fits: [
    { where: "Online shops", how: "Filter products by lowest and highest price." },
    {
      where: "Fashion and tailoring sites",
      how: "Filter by size, length or waist, on a tape that fits the subject.",
    },
    { where: "Travel and property search", how: "Set a budget for a room, a flight or a rent." },
    { where: "Dashboards and reports", how: "Pick the part of a set of numbers to look at." },
  ],
  controls: [
    { key: "label", label: "Label", type: "text", value: LABEL, maxLength: 24 },
    {
      key: "max",
      label: "Highest price",
      type: "range",
      value: MAX,
      min: 1000,
      max: 10000,
      step: 1000,
    },
  ],
  props: [
    {
      name: "label",
      required: true,
      description: "What the range is about. Shown on the cloth, and read by screen readers.",
    },
    {
      name: "max",
      required: true,
      description: "The highest value. In HTML, this is max on both sliders.",
    },
    {
      name: "min",
      default: "0",
      description: "The lowest value. In HTML, this is min on both sliders.",
    },
    {
      name: "step",
      default: "1",
      description:
        "The range moves in steps of this size. It should fit a whole number of times between min and max.",
    },
    {
      name: "defaultValue",
      default: "[min, max]",
      description: "Where the two ends start. In HTML, this is value on the sliders.",
    },
    {
      name: "value",
      description:
        "Moves the tape when it changes. In HTML, set data-value to two numbers with a space between them.",
    },
    { name: "onValueChange", description: "Called with [from, to] on every move." },
    {
      name: "onValueCommit",
      description:
        "Called with [from, to] once the hand lets go, or a number is typed. The moment to ask your server.",
    },
    {
      name: "items",
      description:
        "The price or size of every product. They become the buttons and the count. Leave it out for a plain cloth.",
    },
    {
      name: "summary",
      default: "“1 item”, “2 items”",
      description: "Gets the count and returns the words under the label.",
    },
    {
      name: "format",
      description: "Gets a number and returns how it’s written on a tag, such as “$1,200”.",
    },
    {
      name: "name",
      description:
        "Sends the range with a form, as name-min and name-max. In HTML, name the sliders yourself.",
    },
    { name: "cloth", default: "#0E5A4E", description: "The colour of the cloth." },
    { name: "tape", default: "#FFC93C", description: "The colour of the tape." },
    {
      name: "back",
      default: "#F2543D",
      description: "The back of the tape, seen where it rolls up.",
    },
    { name: "buttons", description: "A list of colours for the buttons." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "It only picks the range. Filter your list, or ask your server, in onValueCommit.",
    "Each column of buttons is a part of the range. With many products, one button stands for a few of them, but the count is always exact.",
    "Drag near an end to roll it in. Drag the middle to move both ends together.",
    "The two ends can meet, but never cross.",
    "It’s up to 720 pixels wide and always 420 pixels high, and it works from about 280 pixels wide.",
    "The numbers use the font of the element around them, so a bold one looks best.",
    "With a keyboard, each end is a real slider: arrow keys move it, and Home and End go all the way. The tags take a typed number.",
    "With reduced motion turned on, the tape goes straight to where it should be, without ripples or swinging tags.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { TapeRange } from "@/components/ui/tape-range";

const prices = [450, 1200, 1250, 1900, 2400, 3100];

<TapeRange
  label=${jsxAttribute(String(v.label))}
  max={${v.max}}
  step={50}
  defaultValue={[${Number(v.max) * 0.2}, ${Number(v.max) * 0.7}]}
  items={prices}
  format={(price) => \`$\${price.toLocaleString("en-US")}\`}
  onValueCommit={([from, to]) => {
    // Show the products between these two prices.
  }}
/>`,
    html: (v, source) => {
      const label = htmlText(String(v.label));
      const slider = (end: string, share: number) =>
        `  <input type="range" min="0" max="${v.max}" step="50" value="${Number(v.max) * share}" aria-label="${label}, ${end}" />`;
      return `<div id="tape-range" role="group" aria-label="${label}">
  <canvas aria-hidden="true"></canvas>
  <div data-words>
    <div>${label}</div>
    <div data-count role="status"></div>
  </div>
  <button type="button" data-reset disabled>Reset</button>
${slider("from", 0.2)}
${slider("to", 0.7)}
  <div data-grip></div>
${TAG(label, "From")}
${TAG(label, "To")}
</div>

<style>
  #tape-range { position: relative; width: 720px; max-width: 100%; height: 420px; color: #FFF3DC; font: 500 17px/1.4 sans-serif; letter-spacing: -0.01em; user-select: none; -webkit-user-select: none }
  #tape-range canvas { position: absolute; left: 0; top: 0; width: 100%; height: 100% }
  #tape-range [data-words] { position: absolute; left: 28px; top: 24px; right: 124px; font-variant-numeric: tabular-nums }
  #tape-range [data-words] > :first-child { font-size: 30px; font-weight: 700; line-height: 36px; letter-spacing: -0.03em }
  #tape-range [data-reset] { position: absolute; right: 20px; top: 20px; min-height: 44px; padding: 0 12px; border: 0; border-radius: 8px; background: none; color: inherit; font: inherit; font-weight: 700; text-decoration: underline 2px; text-underline-offset: 4px; opacity: 0; transition: opacity 0.15s; cursor: pointer }
  #tape-range [type="range"] { position: absolute; left: 48px; right: 48px; top: 254px; margin: 0; opacity: 0; pointer-events: none }
  #tape-range [data-grip] { position: absolute; left: 0; right: 0; top: 224px; height: 90px; cursor: grab; touch-action: pan-y }
  #tape-range [data-tag] { position: absolute; left: 0; top: 0; box-sizing: border-box; width: 124px; height: 68px; padding-top: 17px; border-radius: 16px 16px 5px 5px; background: #FFF3DC; box-shadow: 0 5px 8px -2px rgba(0, 20, 18, 0.6); color: #3A1420; text-align: center; transform-origin: 50% 11px; cursor: text }
  #tape-range i { position: absolute; left: 50%; top: 6px; box-sizing: border-box; width: 10px; height: 10px; margin-left: -5px; border: 2px solid #C88A2A; border-radius: 50%; background: #0B463D }
  #tape-range span { display: block; font-size: 14px; line-height: 16px }
  #tape-range [type="text"] { box-sizing: border-box; width: 100%; margin: 0; padding: 0 4px; border: 0; outline: none; background: none; color: inherit; font: 700 23px/28px sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.03em; text-align: center }
</style>

<script type="module">
${source}

mountTapeRange(document.getElementById("tape-range"), {
  items: [450, 1200, 1250, 1900, 2400, 3100],
  format: (price) => \`$\${price.toLocaleString("en-US")}\`,
  onValueCommit: ([from, to]) => {
    // Show the products between these two prices.
  },
});
</script>`;
    },
  },
};
