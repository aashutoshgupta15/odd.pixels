import type { ComponentEntry } from "@/lib/components";

const [START, HOURS] = [9, 9];
const DAY = `const home = { id: "hotel", name: "Hotel", x: 90, y: 330 };
const stops = [
  { id: "museum", name: "Museum", x: 215, y: 85, stay: 90 },
  { id: "lake", name: "Lake", x: 470, y: 120, stay: 45 },
  { id: "lunch", name: "Lunch", x: 465, y: 305, stay: 60 },
  { id: "market", name: "Market", x: 320, y: 235, stay: 40 },
  { id: "tower", name: "Tower", x: 75, y: 165, stay: 30 },
  { id: "garden", name: "Garden", x: 340, y: 118, stay: 60 },
];`;

export const tightSchedule: ComponentEntry = {
  slug: "tight-schedule",
  name: "Tight schedule",
  description:
    "A day plan as a rubber band on a pegboard. Every stop is a peg, and the band runs from home around all of them and back. Pull it over a stop to add it. The fuller the day, the thinner the band, and when it’s too much, it snaps.",
  teaser: "A day as a rubber band. Too many stops, and it snaps.",
  keywords:
    "schedule planner day plan itinerary trip travel route map stops calendar time budget rubber band pegboard drag and drop elastic physics timeline",
  kind: "day planner",
  group: "sites",
  about:
    "For planning a day with stops in different places. People feel how full the day is before they read a number, and it works out every arrival time while they pull. A bigger peg is a longer stay.",
  fits: [
    { where: "Travel and trip planners", how: "Plan a day in a city, from the hotel and back." },
    { where: "Events and festivals", how: "Pick the stages that fit into one afternoon." },
    { where: "Deliveries and house visits", how: "See if one more address fits in." },
    { where: "Museums and theme parks", how: "Let visitors put a tour together." },
  ],
  controls: [
    { key: "start", label: "Starts at", type: "range", value: START, min: 5, max: 12, step: 1 },
    { key: "hours", label: "Hours", type: "range", value: HOURS, min: 5, max: 12, step: 1 },
  ],
  props: [
    {
      name: "start, end",
      required: true,
      description: "When the day begins and ends, in minutes after midnight. 9 AM is 9 * 60.",
    },
    {
      name: "home",
      required: true,
      description:
        "Where the day begins and ends: an id, a name, and its place on a board of 560 by 420.",
    },
    {
      name: "stops",
      required: true,
      description: "All the places to choose from, like home, each with a stay in minutes.",
    },
    {
      name: "route",
      default: "[]",
      description:
        "The ids of the stops that are in the plan, in order. Pass a new list to change it from outside.",
    },
    { name: "onChange", description: "Gets the new route when a stop is added or dropped." },
    {
      name: "pace",
      default: "0.2",
      description: "Minutes on the way for one step on the board. The ways are straight lines.",
    },
    {
      name: "label",
      default: "Back at the hotel",
      description: "The words above the time. They use the name of your home place.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "Keep home and stops outside your component, or in a memo, so they aren’t new on every render.",
    "Tapping a stop puts it where it costs the least time. Pulling the band over it lets you choose the order.",
    "When the band snaps, the plan stays as it was, and the stop says how many minutes were missing.",
    "It fits itself into the box you give it. In a wide one, the words move next to the board.",
    "On a phone, a finger on the band pulls it, and everywhere else it scrolls the page.",
    "With a keyboard, Tab goes from stop to stop, and Enter adds or drops it.",
    "Screen readers hear every stop with its minutes, and what each change did to the day.",
    "With reduced motion turned on, the band is at its new place at once, and nothing trembles or falls.",
    "In HTML, send the outer element a refresh event after you change the options.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `"use client";

import { TightSchedule } from "@/components/ui/tight-schedule";

// Places on a board of 560 by 420. A stay is in minutes.
${DAY}
const route = ["museum", "lake", "lunch"];

export default function Example() {
  return (
    <TightSchedule
      start={${v.start} * 60}
      end={${Number(v.start) + Number(v.hours)} * 60}
      home={home}
      stops={stops}
      route={route}
      onChange={(route) => console.log(route)}
      style={{ maxWidth: 560 }}
    />
  );
}`,
    html: (v, source) => `<div id="tight-schedule"></div>

<style>
  #tight-schedule { position: relative; box-sizing: border-box; width: 100%; max-width: 560px; overflow: hidden; background: #FFC4D6; color: #2A0F1C; font-family: sans-serif }
</style>

<script type="module">
${source}

// Places on a board of 560 by 420. A stay is in minutes.
${DAY}

mountTightSchedule(document.getElementById("tight-schedule"), {
  start: ${v.start} * 60,
  end: ${Number(v.start) + Number(v.hours)} * 60,
  home,
  stops,
  route: ["museum", "lake", "lunch"],
  onChange: (route) => console.log(route),
});
</script>`,
  },
};
