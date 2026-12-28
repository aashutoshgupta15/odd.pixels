import type { ComponentEntry } from "@/lib/components";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";
const FLAGS: [string, string[]][] = [
  ["Login", []],
  ["Catalog", []],
  ["Cart", ["catalog"]],
  ["Payments", ["login"]],
  ["Checkout", ["cart", "payments"]],
  ["Orders", ["checkout"]],
  ["Reviews", ["login"]],
  ["Gifts", ["cart"]],
];
const list = (count: number, pad: string) =>
  FLAGS.slice(0, count)
    .map(([name, needs]) => {
      const more = needs.length ? `, needs: ${JSON.stringify(needs).replace(/,/g, ", ")}` : "";
      return `${pad}{ id: "${name.toLowerCase()}", name: "${name}"${more} },`;
    })
    .join("\n");

export const flagFuseBox: ComponentEntry = {
  slug: "flag-fuse-box",
  name: "Flag fuse box",
  description:
    "Feature flags as a 3D fuse box. A glowing cable runs from each flag to the ones that need it. Switch one off and everything that depends on it trips, with a spark. Switch it back on and they return.",
  teaser: "Switch one flag off, and every flag that needs it trips too.",
  keywords:
    "feature flags toggles switches fuse breaker box dependencies dependency graph rollout kill switch settings admin release electricity cable sparks 3d three webgl",
  kind: "feature flag panel",
  group: "developers",
  about:
    "For settings that depend on each other. Before people press, the flags that would go off with it shiver, so nobody turns off the checkout by accident. A flag that still needs another one won’t go on, and says which one is missing.",
  fits: [
    { where: "Feature flag dashboards", how: "See what else goes off before you switch a flag." },
    { where: "Admin settings", how: "Show which options only work with others." },
    { where: "Status and incident pages", how: "Show what a broken service takes down with it." },
    { where: "Smart home apps", how: "Switch rooms and the devices in them." },
  ],
  controls: [{ key: "flags", label: "Flags", type: "range", value: 6, min: 3, max: 8, step: 1 }],
  props: [
    {
      name: "flags",
      required: true,
      description:
        "The flags, each with an id, a name, and the ids that it needs. Up to eight fit well.",
    },
    {
      name: "defaultOff",
      default: "none",
      description: "The ids of the flags that start switched off.",
    },
    {
      name: "onChange",
      description:
        "Gets the ids of all flags that are on now, and a change: which flag was switched, if it’s on, and which others went with it.",
    },
    {
      name: "sound",
      default: "true",
      description: "Clicks and sparks. They start after the first click or key.",
    },
    {
      name: "children",
      description:
        "Stays at the bottom, such as a button to save. In HTML, use a data-more element.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "It keeps the switches itself and tells you every change. Save them where your flags live.",
    "A tripped flag comes back when the flags that it needs are on. One that somebody switched off stays off.",
    "When you pass other flags, the ones that were switched off stay off.",
    "Point at a flag to see which others would go with it. They shiver, and the words at the bottom count them.",
    "With a keyboard, Tab goes from flag to flag, and Space or Enter switches it. Screen readers hear what each one needs.",
    "With reduced motion turned on, nothing flows, shivers or sparks.",
    "Without 3D, the flags are plain switches with the same rules.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { FlagFuseBox } from "@/components/ui/flag-fuse-box";

const flags = [
${list(Number(v.flags), "  ")}
];

export default function Example() {
  return (
    <FlagFuseBox
      flags={flags}
      onChange={(on) => fetch("/api/flags", { method: "POST", body: JSON.stringify(on) })}
    />
  );
}`,
    html: (v, source) => `<div id="flag-fuse-box"></div>

<style>
  #flag-fuse-box { position: relative; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #B9B7B4; color: #141210; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

const box = document.getElementById("flag-fuse-box");
const options = {
  flags: [
${list(Number(v.flags), "    ")}
  ],
  onChange: (on) => fetch("/api/flags", { method: "POST", body: JSON.stringify(on) }),
};
mountFlagFuseBox(box, options);
</script>`,
  },
};
