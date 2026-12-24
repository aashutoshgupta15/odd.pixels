import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const LABEL = "Volume";
const [MAX, STEP] = [100, 1];

export const stretchNumber: ComponentEntry = {
  slug: "stretch-number",
  name: "Stretch number",
  description:
    "A slider without a track and without a handle: the number is the slider. Take it and stretch it. The digits get wider and bend into each other, and glow when you pull too far.",
  teaser: "The number is the slider. Take it by its side and stretch it.",
  keywords:
    "range input value volume amount quantity digits typography variable width morph elastic rubber spring drag control settings",
  kind: "number slider",
  group: "sites",
  about:
    "A slider for one whole number, such as a volume, an amount or a number of people. The number itself shows how much it is by how wide it gets, so there’s nothing else to read.",
  fits: [
    { where: "Music and video apps", how: "Set the volume or the speed." },
    { where: "Donation and tip pages", how: "Let people choose an amount, and feel it grow." },
    { where: "Booking and order forms", how: "Pick a number of guests, seats or pieces." },
    { where: "Price calculators", how: "Set the size of a team, and show the price below it." },
  ],
  controls: [
    { key: "label", label: "Label", type: "text", value: LABEL, maxLength: 24 },
    {
      key: "max",
      label: "Highest number",
      type: "range",
      value: MAX,
      min: 50,
      max: 2000,
      step: 50,
    },
    { key: "step", label: "Step", type: "range", value: STEP, min: 1, max: 10, step: 1 },
  ],
  props: [
    {
      name: "label",
      required: true,
      description:
        "What the number is for. Shown above it, and read by screen readers. In HTML, this is the first element.",
    },
    { name: "min", default: "0", description: "The lowest number, 0 or more." },
    { name: "max", default: "100", description: "The highest number." },
    { name: "step", default: "1", description: "The number moves in steps of this size." },
    { name: "defaultValue", default: "min", description: "The number it starts with." },
    {
      name: "value",
      description:
        "Sets the number from outside. Change it in onValueChange, or the number stays where it is.",
    },
    { name: "onValueChange", description: "Called with the new number each time it changes." },
    {
      name: "glow",
      default: "#FF4A1C",
      description: "The colour it glows in when it’s pulled past the end.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "It only takes whole numbers from 0 on, without a minus or a decimal point.",
    "It takes the colour of the text around it, on a light or a dark page.",
    "It’s as wide as its place, up to 640 pixels. Leave some space on the right, because the number can be pulled past its end. It never makes the page wider.",
    "The digits are drawn, so they always look the same. Only the label uses your font.",
    "On a phone, pull sideways to change the number. Up and down still scrolls the page.",
    "With a keyboard, arrow keys move it one step, Page Up and Page Down a tenth, and Home and End go all the way.",
    "With reduced motion turned on, the number goes straight to its new width.",
    "In HTML, send the outer element a refresh event after you change the options.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { StretchNumber } from "@/components/ui/stretch-number";

<StretchNumber
  label=${jsxAttribute(String(v.label))}${v.max === MAX ? "" : `\n  max={${v.max}}`}${v.step === STEP ? "" : `\n  step={${v.step}}`}
  defaultValue={42}
  onValueChange={(value) => console.log(value)}
/>`,
    html: (v, source) => `<div id="stretch-number">
  <p id="stretch-number-label">${htmlText(String(v.label))}</p>
  <div role="slider" tabindex="0" aria-labelledby="stretch-number-label"></div>
</div>

<style>
  #stretch-number { max-width: 640px; margin: 40px }
  #stretch-number p { margin: 0 0 28px; font: 500 17px/1.5 sans-serif; letter-spacing: -0.01em }
  #stretch-number [role="slider"] { position: relative; height: 210px; border-radius: 8px; outline: none; outline-offset: 10px; cursor: ew-resize; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
</style>

<script type="module">
${source}

mountStretchNumber(document.getElementById("stretch-number"), {${v.max === MAX ? "" : `\n  max: ${v.max},`}${v.step === STEP ? "" : `\n  step: ${v.step},`}
  defaultValue: 42,
  onValueChange: (value) => console.log(value),
});
</script>`,
  },
};
