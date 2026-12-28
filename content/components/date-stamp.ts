import type { ComponentEntry } from "@/lib/components";
import { jsxAttribute } from "@/lib/usage";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";
const TITLE = "Delivery date";

export const dateStamp: ComponentEntry = {
  slug: "date-stamp",
  name: "Date stamp",
  description:
    "A date picker made from a 3D rubber stamp. Roll the bands for day, month and year, press the knob, and it prints the date on a sheet of paper, in ink that is never quite even.",
  teaser: "Roll the bands, press the knob, and it prints your date.",
  keywords:
    "date picker calendar datepicker day month year wheel rubber stamp ink print paper office booking appointment delivery form field input 3d three webgl",
  kind: "date picker",
  group: "shops",
  about:
    "For forms that ask for one date that matters. People roll the bands like on an office stamp, and the print on the paper shows that the date is set. The bands know the calendar, so there is no 31 February.",
  fits: [
    { where: "Checkout and delivery", how: "Pick the day when the parcel should come." },
    { where: "Appointments and bookings", how: "Choose one day, and see it on paper." },
    { where: "Contracts and invoices", how: "Date a document like in an office." },
    { where: "Invitations and events", how: "Set the day of the party." },
  ],
  controls: [
    { key: "title", label: "Words on the paper", type: "text", value: TITLE, maxLength: 28 },
  ],
  props: [
    {
      name: "title",
      default: "Date",
      description: "What the date is for. It stands on the paper, and screen readers hear it.",
    },
    {
      name: "defaultValue",
      default: "today",
      description: "The date on the bands at the start, such as 2026-12-28.",
    },
    {
      name: "onChange",
      description: "Gets the date when it is printed, such as 2026-12-28.",
    },
    {
      name: "years",
      default: "[this year - 2, this year + 9]",
      description: "The first and the last year on the band.",
    },
    {
      name: "sound",
      default: "true",
      description: "Ticks, and the thud of the stamp. They start after the first click or key.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "The date counts when it’s printed, not while the bands roll.",
    "Drag a band, or click the line above or below. After a click on a band, the wheel of the mouse rolls it too.",
    "When a month is too short for the day, the day rolls back by itself.",
    "In a tall box, such as on a phone, the paper is in front of the stamp.",
    "With a keyboard, up and down roll a band by one, Page Up and Page Down by five, and Enter prints.",
    "To limit the days, check the date in onChange. It only knows the first and the last year.",
    "The names of the months are in English. They’re at the top of the calendar part of the file.",
    "With reduced motion turned on, the print is there without the flight.",
    "Without 3D, it’s the date field of the browser.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { DateStamp } from "@/components/ui/date-stamp";

export default function Example() {
  return (
    <DateStamp
      title=${jsxAttribute(String(v.title))}
      defaultValue="2026-12-28"
      onChange={(date) => console.log(date)}
    />
  );
}`,
    html: (v, source) => `<div id="date-stamp"></div>

<style>
  #date-stamp { position: relative; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #B9B7B4; color: #141210; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

mountDateStamp(document.getElementById("date-stamp"), {
  title: ${JSON.stringify(v.title)},
  defaultValue: "2026-12-28",
  onChange: (date) => console.log(date),
});
</script>`,
  },
};
