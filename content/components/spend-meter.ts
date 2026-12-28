import type { ComponentEntry } from "@/lib/components";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";

export const spendMeter: ComponentEntry = {
  slug: "spend-meter",
  name: "Spend meter",
  description:
    "A 3D electricity meter for what your API costs. One turn of the disc is one cent, so it spins as fast as you spend and starts to glow when that’s too fast. At the limit, the switch trips by itself.",
  teaser: "The disc spins as fast as you spend. At the limit, it cuts you off.",
  keywords:
    "api cost usage billing spend spending budget limit cap meter gauge counter dashboard tokens cloud ai credits electricity power kill switch money odometer 3d three webgl",
  kind: "usage and cost meter",
  group: "developers",
  about:
    "For costs that grow while nobody looks. A number on a dashboard doesn’t feel fast, but a spinning disc does. People see the total, the speed, and how long it takes until the limit, and can cut it off with one switch.",
  fits: [
    { where: "API and AI dashboards", how: "Show what the calls cost right now." },
    { where: "Cloud billing pages", how: "See a spike before the bill arrives." },
    { where: "Ad and campaign tools", how: "Watch the budget of the day run." },
    { where: "Energy apps", how: "Show the real thing: power, by the hour." },
  ],
  controls: [
    {
      key: "rate",
      label: "Spent in an hour",
      type: "range",
      value: 90,
      min: 0,
      max: 600,
      step: 30,
    },
    { key: "limit", label: "Limit", type: "range", value: 50, min: 48, max: 100, step: 1 },
  ],
  props: [
    {
      name: "spent",
      required: true,
      description: "The last total you know. It counts on by itself until you pass the next one.",
    },
    { name: "rate", required: true, description: "What is spent in an hour right now." },
    {
      name: "limit",
      default: "none",
      description: "The switch trips here. Without a limit, it never does.",
    },
    { name: "turn", default: "0.01", description: "What one turn of the disc costs." },
    { name: "currency", default: "$", description: "Stands before every amount." },
    {
      name: "onSwitch",
      description: "Gets true or false when the switch moves, and why: hand or limit.",
    },
    {
      name: "sound",
      default: "true",
      description: "Ticks, and the bang when it trips. They start after the first click or key.",
    },
    {
      name: "children",
      description:
        "Stays at the bottom, such as a button for the bill. In HTML, use a data-more element.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "It only shows and tells. Stop the spending on your server when onSwitch says false, and keep a hard limit there too.",
    "Between two totals it guesses from the rate. The next total you pass corrects it.",
    "After it has tripped, it won’t stay on until the limit is higher or the total is lower.",
    "It counts up to 9,999.99 and then starts again at 0, like a real one.",
    "With a keyboard, Tab goes to the switch, and Space or Enter flips it. Screen readers hear the total, and when it cuts off.",
    "With reduced motion turned on, the disc stands still and the numbers change once a second.",
    "Without 3D, it’s the total as text and a plain switch.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { SpendMeter } from "@/components/ui/spend-meter";

export default function Example() {
  return (
    <SpendMeter
      // The last total you know, and what is spent in an hour now.
      spent={46.8}
      rate={${v.rate}}
      limit={${v.limit}}
      onSwitch={(on) => fetch("/api/enabled", { method: "POST", body: String(on) })}
    />
  );
}`,
    html: (v, source) => `<div id="spend-meter"></div>

<style>
  #spend-meter { position: relative; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #B9B7B4; color: #141210; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

const box = document.getElementById("spend-meter");
const options = {
  // The last total you know, and what is spent in an hour now.
  spent: 46.8,
  rate: ${v.rate},
  limit: ${v.limit},
  onSwitch: (on) => fetch("/api/enabled", { method: "POST", body: String(on) }),
};
mountSpendMeter(box, options);

// When you know a new total, set it and send a "refresh" event:
// options.spent = 47.2;
// box.dispatchEvent(new Event("refresh"));
</script>`,
  },
};
