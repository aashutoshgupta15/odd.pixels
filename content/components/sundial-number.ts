import type { ComponentEntry } from "@/lib/components";
import { jsxAttribute } from "@/lib/usage";

const LABEL = "Battery";
const [VALUE, LOSS, DOUBT] = [64, 8, 6];

export const sundialNumber: ComponentEntry = {
  slug: "sundial-number",
  name: "Sundial number",
  description:
    "A number that stands in the sun, and its shadow is another number: what it will be later. Turn the shadow like on a sundial to look ahead. The further you go, the softer its edge, and when nothing is left, the light goes out.",
  teaser: "Its shadow is what the number will be later. Turn it to look ahead.",
  keywords:
    "forecast prediction future projection shadow sun dial battery percentage stat metric kpi counter dashboard widget slider time budget stock",
  kind: "forecast number",
  group: "sites",
  about:
    "A big number for dashboards and apps, with a forecast you can turn through instead of a chart. The marks around the dial show the whole forecast at a glance. You decide how it’s worked out, with a small function.",
  fits: [
    { where: "Battery and energy apps", how: "Show how much is left, and when it runs out." },
    { where: "Budgets and savings", how: "Show what’s left at the end of the month." },
    { where: "Shops and stock rooms", how: "See when an item will be sold out." },
    { where: "Tickets and bookings", how: "Show how fast the last seats go." },
  ],
  controls: [
    { key: "label", label: "Label", type: "text", value: LABEL, maxLength: 24 },
    { key: "value", label: "Number now", type: "range", value: VALUE, min: 1, max: 100, step: 1 },
    { key: "loss", label: "Lost each hour", type: "range", value: LOSS, min: 0, max: 20, step: 1 },
    { key: "doubt", label: "Doubt", type: "range", value: DOUBT, min: 0, max: 20, step: 1 },
  ],
  props: [
    { name: "label", required: true, description: "What the number is, such as Battery." },
    { name: "value", required: true, description: "What it is now: a whole number from 0 to 999." },
    {
      name: "forecast",
      required: true,
      description:
        "Gets a moment from 0 (now) to 1 (the end of the dial), and gives back the number at that moment.",
    },
    {
      name: "time",
      required: true,
      description:
        "Gets the same kind of moment, and gives back the words for it, such as 9:30 PM.",
    },
    {
      name: "empty",
      description: "What to say when nothing is left. Gets the first moment that it happens.",
    },
    { name: "unit", description: "A short sign behind the number, such as %." },
    { name: "max", default: "100", description: "The number that has the longest mark." },
    {
      name: "doubt",
      default: "0.06",
      description: "How soft the shadow gets at the end of the dial. 0 is sure.",
    },
    {
      name: "start",
      default: "0.6",
      description: "Where the shadow turns to when people first see it, from 0 to 1.",
    },
    {
      name: "color",
      default: "#2F8155",
      description: "The floor. White text goes on it. In HTML, set the background instead.",
    },
    {
      name: "shade, night",
      default: "#092819, #08130E",
      description: "The shadow, and the dark when nothing is left. Hex colors with six digits.",
    },
    {
      name: "children",
      description:
        "Goes below the dial, for something that changes the forecast, such as a switch. In HTML, use a data-foot element.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "Keep it in a client component, because it takes functions.",
    "It’s as wide as its place, and the dial fits itself into the box you give it.",
    "The digits use the extra bold weight of your page’s font.",
    "On a phone, pull sideways to turn the shadow. Up and down still scrolls the page.",
    "With a keyboard, arrow keys turn it one mark, Page Up and Page Down six, and Home and End go all the way.",
    "Screen readers hear the time and both numbers.",
    "With reduced motion turned on, it goes straight to each new place.",
    "In browsers without WebGL 2, the two numbers are plain text, and the dial still works.",
    "In HTML, send the outer element a refresh event after you change the options.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `"use client";

import { SundialNumber } from "@/components/ui/sundial-number";

// The dial shows the next ten hours.
const clock = (t: number) =>
  new Date(Date.now() + t * 10 * 3600000).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
const forecast = (t: number) => ${v.value} - ${Number(v.loss) * 10} * t;

export default function Example() {
  return (
    <SundialNumber
      label=${jsxAttribute(String(v.label))}
      unit="%"
      value={${v.value}}
      forecast={forecast}
      time={clock}
      empty={(t) => \`Off at ${"${clock(t)}"}\`}${v.doubt === DOUBT ? "" : `\n      doubt={${Number(v.doubt) / 100}}`}
    />
  );
}`,
    html: (v, source) => `<div id="sundial-number"></div>

<style>
  #sundial-number { position: relative; box-sizing: border-box; width: 100%; max-width: 560px; aspect-ratio: 1; overflow: hidden; background: #2F8155; color: #FFFFFF; font-family: sans-serif }
</style>

<script type="module">
${source}

// The dial shows the next ten hours.
const clock = (t) =>
  new Date(Date.now() + t * 10 * 3600000).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

mountSundialNumber(document.getElementById("sundial-number"), {
  label: ${JSON.stringify(String(v.label)).replace(/</g, "\\u003c")},
  unit: "%",
  value: ${v.value},
  forecast: (t) => ${v.value} - ${Number(v.loss) * 10} * t,
  time: clock,
  empty: (t) => \`Off at ${"${clock(t)}"}\`,${v.doubt === DOUBT ? "" : `\n  doubt: ${Number(v.doubt) / 100},`}
});
</script>`,
  },
};
