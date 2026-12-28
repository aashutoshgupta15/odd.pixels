import type { ComponentEntry } from "@/lib/components";
import { jsxAttribute } from "@/lib/usage";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";

export const overUnderDrive: ComponentEntry = {
  slug: "over-under-drive",
  name: "Over under drive",
  description:
    "A turn card you can drive. A dark 3D city from the driver’s seat, where the road splits into two heights. Drag the map to drive, and flick up or down to change to the other road.",
  teaser: "Two roads, one above the other. Drive the map, and flick to change roads.",
  keywords:
    "navigation map turn by turn directions gps route driving car flyover overpass bridge level elevated road junction split city night maps travel trip eta arrival 3d three webgl",
  kind: "navigation turn card",
  group: "sites",
  about:
    "Flat maps are at their worst where one road runs above another. This card shows the split from the driver’s seat: the line runs over the number or under it, and the light changes with your road. Up high you get the sky, down below you get lamps and a dark deck over your head.",
  fits: [
    { where: "Navigation apps", how: "Show which of two stacked roads to take." },
    { where: "Car and bike dashboards", how: "A turn that is clear at a glance, day or night." },
    { where: "Taxi and delivery apps", how: "Tell drivers when they are on the wrong level." },
    {
      where: "Product pages for maps",
      how: "Let visitors drive through a feature instead of reading about it.",
    },
  ],
  controls: [
    { key: "over", label: "Road above", type: "text", value: "Harbour flyover", maxLength: 22 },
    { key: "under", label: "Road below", type: "text", value: "Station Road", maxLength: 22 },
  ],
  props: [
    {
      name: "distance",
      required: true,
      description: "Metres to the split. It goes below 0 after it, from 500 down to -220.",
    },
    { name: "take", required: true, description: "The road of the route: over or under." },
    {
      name: "level",
      description:
        "The road that the phone thinks you’re on, after the split. Leave it out while it doesn’t know.",
    },
    { name: "over", default: "Flyover", description: "The name of the road above." },
    { name: "under", default: "Road below", description: "The name of the road below." },
    { name: "rise", default: "6", description: "How high the road above is, in metres." },
    {
      name: "trip",
      description: "The arrival time, the minutes and the kilometres that are left.",
    },
    {
      name: "onDistance",
      description:
        "Gets the new distance when somebody drives. Without it, nobody can move the map.",
    },
    { name: "onTake", description: "Gets the road that was chosen before the split." },
    { name: "onLevel", description: "Gets the road that somebody changed to after the split." },
    { name: "autoPlay", default: "false", description: "Drives once when it appears." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "It doesn’t find routes or read GPS. Give it the distance to the split, and the road to take.",
    "For a real trip, leave out onDistance, onTake and onLevel. Then it only shows, and nobody can move it by accident.",
    "guessLevel helps to find out which road you’re on. A phone feels a climb as less air pressure, so it compares the pressure at the split with the pressure now.",
    "When level isn’t the road of the route, it says so and shows the way on that road.",
    "The city is the same every time, and it isn’t a real place. Only the names of the two roads are yours.",
    "On a phone, drag sideways to drive. Up and down scrolls the page, unless your finger is on the arrow.",
    "With a keyboard, the left and right arrow keys drive on the bar, and up and down change roads. Screen readers hear every instruction.",
    "With reduced motion turned on, nothing moves by itself.",
    "Without 3D, the instruction and the bar still work.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { useState } from "react";
import { type Level, OverUnderDrive } from "@/components/ui/over-under-drive";

export default function Example() {
  const [distance, setDistance] = useState(440);
  const [take, setTake] = useState<Level>("under");
  const [level, setLevel] = useState<Level>();
  return (
    <OverUnderDrive
      distance={distance}
      onDistance={setDistance}
      take={take}
      onTake={setTake}
      level={level}
      onLevel={setLevel}
      over=${jsxAttribute(String(v.over))}
      under=${jsxAttribute(String(v.under))}
      trip={{ arrival: "18:24", minutes: 12, km: 5.4 }}
    />
  );
}`,
    html: (v, source) => `<div id="over-under-drive"></div>

<style>
  #over-under-drive { position: relative; isolation: isolate; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #10151F; color: #FFFFFF; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

const box = document.getElementById("over-under-drive");
/** Changes the options, and shows it. */
const set = (change) => {
  Object.assign(options, change);
  box.dispatchEvent(new Event("refresh"));
};
const options = {
  distance: 440,
  take: "under",
  over: ${JSON.stringify(v.over).replaceAll("<", "\\u003c")},
  under: ${JSON.stringify(v.under).replaceAll("<", "\\u003c")},
  trip: { arrival: "18:24", minutes: 12, km: 5.4 },
  onDistance: (distance) => set({ distance }),
  onTake: (take) => set({ take }),
  onLevel: (level) => set({ level }),
};
mountOverUnderDrive(box, options);
</script>`,
  },
};
