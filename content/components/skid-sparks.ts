import type { ComponentEntry } from "@/lib/components";

const ROUGH = 100;

/** The same made-up hour for both kinds of code. */
const data = (rough: number, typed: boolean) => {
  const f = (force: number) => Number(((force * rough) / 100).toFixed(2));
  return `// One number for each minute. Use your own, or read them from a trip.
const kmh = Array.from({ length: 60 }, (_, i) => Math.round(55 + 45 * Math.sin(i / 7)));
const psi = kmh.map((_, i) => 33 - Math.max(0, i - 43) * 0.4);
const litres = kmh.map((_, i) => (i < 33 ? 24 : 58) - i * 0.3);
const rpm = kmh.map((v) => 1100 + v * 24);

const drive${typed ? ": Record<number, SkidEvent>" : ""} = {
  19: { kind: "brake", force: ${f(0.85)} },
  27: { kind: "speed", force: ${f(0.9)} },
  37: { kind: "drift", force: ${f(0.9)} },
  44: { kind: "hit", force: ${f(1)} },
};`;
};
const VIEWS = `[
  { name: "Tyres", shape: "wheel", values: psi, unit: "psi", min: 26, max: 34 },
  { name: "Fuel", shape: "tank", values: litres, unit: "litres", max: 55 },
  { name: "Engine", shape: "engine", values: rpm, unit: "rpm", max: 4200 },
  { name: "Trip", shape: "road", values: kmh, unit: "km/h" },
]`;

export const skidSparks: ComponentEntry = {
  slug: "skid-sparks",
  name: "Skid sparks",
  description:
    "One hour of driving, drawn as the sparks it threw. Every minute is a line, and the same sixty lines become a tyre, a tank, an engine and a road. Roll the tyre to any minute to see how hard it was driven.",
  teaser: "An hour of driving, minute by minute, as the sparks it threw.",
  keywords:
    "chart data visualization telemetry car vehicle driving trip tyre tire fuel engine rpm speed dashboard particles fire webgl tabs timeline fleet",
  kind: "data visualization",
  group: "sites",
  about:
    "A dark chart for data that comes minute by minute, with up to four pictures of the same hour. The marked minute stays the same when you change the tab, so people can see what the tyres, the fuel and the engine did at that moment.",
  fits: [
    { where: "Car and fleet apps", how: "Show a trip, and the moments that were hard on the car." },
    { where: "Racing and rally sites", how: "Let fans roll through a stage, minute by minute." },
    { where: "Insurance and driving schools", how: "Show where somebody braked hard." },
    { where: "Launch pages", how: "Tell the story of one drive." },
  ],
  controls: [
    {
      key: "rough",
      label: "How rough the drive was",
      type: "range",
      value: ROUGH,
      min: 0,
      max: 100,
      step: 5,
    },
  ],
  props: [
    {
      name: "views",
      required: true,
      description:
        "Up to four pictures. Each has a name, a shape (wheel, tank, engine or road), values with one number for each minute, and a unit. It can have a min and a max, a note for a minute, and for a road a path.",
    },
    {
      name: "time",
      required: true,
      description: "Gets a minute, counted from 0, and gives back the words for it, such as 8:49.",
    },
    {
      name: "events",
      description:
        "Gets a minute, and gives back what happened: a kind (brake, speed, drift or hit) and a force from 0 to 1. Minutes without one throw no sparks.",
    },
    {
      name: "speed",
      description: "How fast it went in each minute, in km/h. The road runs under the tyre at it.",
    },
    { name: "start", default: "0", description: "The minute that’s marked first." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "Keep it in a client component, because it takes functions.",
    "Give every view the same number of values. Sixty looks best.",
    "Without a height, it’s as tall as its width needs. With one, the picture fits itself in.",
    "A path for the road is an SVG path on a field of 480 by 330, such as M46 250 C46 100 90 50 170 60.",
    "Keep views and events outside your component, or in useMemo and useCallback, so nothing is worked out twice.",
    "On a phone, pull sideways to roll the tyre or to move the mark. Up and down still scrolls the page.",
    "With a keyboard, arrow keys go minute by minute, Page Up and Page Down ten, and Home and End go all the way.",
    "With reduced motion turned on, it’s a still picture without flying sparks. Without WebGL 2, it’s drawn with plain lines.",
    "On slow devices, the picture gets less sharp to stay smooth. It rests when it’s off screen.",
    "In HTML, send the outer element a refresh event after you change the options.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `"use client";

import { type SkidEvent, SkidSparks, type SkidView } from "@/components/ui/skid-sparks";

${data(Number(v.rough), true)}

const views: SkidView[] = ${VIEWS};

export default function Example() {
  return (
    <SkidSparks
      views={views}
      time={(i) => \`Minute ${"${i + 1}"}\`}
      events={(i) => drive[i]}
      speed={kmh}
      start={37}
      style={{ maxWidth: 560 }}
    />
  );
}`,
    html: (v, source) => `<div id="skid-sparks"></div>

<style>
  #skid-sparks { position: relative; box-sizing: border-box; width: 100%; max-width: 560px; overflow: hidden; background: #070506; color: #FFF6EA; font-family: sans-serif }
</style>

<script type="module">
${source}

${data(Number(v.rough), false)}

mountSkidSparks(document.getElementById("skid-sparks"), {
  views: ${VIEWS.replace(/\n/g, "\n  ")},
  time: (i) => \`Minute ${"${i + 1}"}\`,
  events: (i) => drive[i],
  speed: kmh,
  start: 37,
});
</script>`,
  },
};
