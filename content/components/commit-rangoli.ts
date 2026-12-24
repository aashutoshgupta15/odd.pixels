import type { ComponentEntry } from "@/lib/components";

const BUSY = 6;

export const commitRangoli: ComponentEntry = {
  slug: "commit-rangoli",
  name: "Commit rangoli",
  description:
    "A year of contributions as a rangoli, poured from loose powder. Every ring is a month and every day has its own motif, which grows with what you did. Smudge it with a finger, change the colours, and see the lamps light up at the end.",
  teaser: "Your year, poured in coloured powder. Every ring is a month.",
  keywords:
    "github contributions graph calendar activity chart commits rangoli kolam mandala diwali festival diya lamps india radial circular pattern particles sand webgl year review",
  kind: "radial GitHub contribution graph",
  group: "developers",
  about:
    "A contribution graph made the way a rangoli is made. Hundreds of thousands of grains fall into place, one month around the other, and the busiest days get the richest petals. The powder is loose, so a finger leaves a trail that settles again, and twelve clay lamps light one another once it’s done.",
  fits: [
    { where: "Year in review pages", how: "End the year with something worth framing." },
    {
      where: "Developer portfolios",
      how: "Turn your year on GitHub into the artwork of the page.",
    },
    { where: "Festival greetings", how: "Send your team its own year for Diwali." },
    { where: "Habit and wellness apps", how: "Give a year of small days one calm picture." },
  ],
  controls: [
    {
      key: "busy",
      label: "How busy the year was",
      type: "range",
      value: BUSY,
      min: 1,
      max: 30,
      step: 1,
    },
  ],
  props: [
    {
      name: "days",
      required: true,
      description:
        "One entry for each day, oldest first, without gaps. Each has a date, such as 2026-05-31, and a count.",
    },
    {
      name: "title",
      default: "the total in the last year",
      description: "The heading. It can also be a function that gets the total and returns it.",
    },
    {
      name: "unit",
      default: "contribution, contributions",
      description: "What you count: the word for one, and the word for many.",
    },
    {
      name: "powder",
      default: "green",
      description: "The colours it starts with: green, festival or peacock.",
    },
    {
      name: "animate",
      default: "true",
      description: "Set it to false to show the finished rangoli at once.",
    },
    { name: "onDone", description: "Called when the last grain is in place." },
    { name: "locale", default: "en", description: "The language of the dates and numbers." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "The powder is poured once it’s in view, which takes about nine seconds. The lamp button skips to the end, and later turns the lamps off and on.",
    "It’s drawn with WebGL. A slow device gets fewer and larger grains, and a browser without WebGL shows a still picture.",
    "The file also has fromGitHub, which turns the contributionCalendar of GitHub’s GraphQL API into days. Ask GitHub from your server, because it needs a token.",
    "The left and right arrow keys go by a day, and up and down by thirty days. Home and End go to the first and the last day.",
    "It’s up to 600 pixels wide, and the board is always square.",
    "In React, keep days in state or useMemo, because a new list pours a new rangoli.",
    "In HTML, send it a refresh event after you change the options.",
    "With reduced motion turned on, it shows the finished rangoli at once, and the flames stand still.",
    "It needs no other packages.",
  ],
  usage: {
    react: () => `import { CommitRangoli } from "@/components/ui/commit-rangoli";

// One entry for each day, oldest first.
const days = [
  { date: "2026-05-30", count: 4 },
  { date: "2026-05-31", count: 9 },
];

<CommitRangoli days={days} />`,
    html: (_, source) => `<section id="commit-rangoli" aria-label="Contributions">
  <div data-bar>
    <div data-title></div>
    <button type="button" data-light aria-label="Light the lamps" aria-pressed="false">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c2.600 2.800 3.400 4.600 3.400 6.200a3.400 3.400 0 0 1-6.800 0C8.600 7.600 9.400 5.800 12 3z" /><path d="M3.500 14.500h17c-.6 3.800-4 6-8.500 6s-7.900-2.200-8.500-6z" /></svg>
    </button>
    <button type="button" data-again aria-label="Make it again">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.300-5.200M5 4.500v4h4" /></svg>
    </button>
  </div>
  <div data-board role="slider" tabindex="0" aria-label="Days of the year" aria-valuemin="1" aria-valuenow="1"></div>
  <div data-foot>
    <div data-facts></div>
    <div data-powders role="group" aria-label="Powder"></div>
  </div>
</section>

<style>
  #commit-rangoli { position: relative; box-sizing: border-box; width: 600px; max-width: 100%; overflow: hidden; border-radius: 16px; background: #0D1117; color: #C5CED8; font: 15px/1.4 sans-serif; -webkit-user-select: none; user-select: none }
  #commit-rangoli [data-bar] { display: flex; align-items: center; gap: 8px; padding: 14px 16px 14px 20px }
  #commit-rangoli [data-title] { flex: 1; min-width: 0; color: #FFFFFF; font-size: 18px; font-weight: 700 }
  #commit-rangoli [data-bar] button { display: grid; flex-shrink: 0; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; outline: none; outline-offset: 2px; background: #21262D; color: #FFFFFF; cursor: pointer }
  #commit-rangoli svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round }
  #commit-rangoli [data-board] { position: relative; aspect-ratio: 1; overflow: hidden; outline: none; outline-offset: -2px; background: #242B34; cursor: grab; touch-action: pan-y }
  #commit-rangoli [data-foot] { box-sizing: border-box; display: flex; align-items: center; gap: 16px; min-height: 76px; padding: 12px 20px }
  #commit-rangoli [data-facts] { flex: 1; min-width: 0 }
  #commit-rangoli [data-powders] { display: flex; gap: 4px }
</style>

<script type="module">
${source}

mountCommitRangoli(document.getElementById("commit-rangoli"), {
  // One entry for each day, oldest first.
  days: [
    { date: "2026-05-30", count: 4 },
    { date: "2026-05-31", count: 9 },
  ],
});
</script>`,
  },
};
