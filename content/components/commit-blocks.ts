import type { ComponentEntry } from "@/lib/components";

const BUSY = 6;

export const commitBlocks: ComponentEntry = {
  slug: "commit-blocks",
  name: "Commit blocks",
  description:
    "A year of contributions that falls into place, one week for every line. Then the tower tips over and becomes the contribution graph, and the longest streak lands last, in gold.",
  teaser: "A year of work falls into place. The longest streak lands last.",
  keywords:
    "github contributions graph calendar heatmap activity chart commits falling blocks game animation streak visualization year review wrapped sound",
  kind: "animated GitHub contribution graph",
  group: "developers",
  about:
    "A contribution graph with a grand entrance. The days of a year drop from above as blocks and build a tower, full weeks light up, and the tower falls on its side to become the familiar calendar. After that it’s a graph to use: look at any day, or click one to lift its whole streak. Use it with contributions from GitHub or with anything else you count every day.",
  fits: [
    { where: "Developer portfolios", how: "Build your year on GitHub in front of visitors." },
    { where: "Year in review pages", how: "Count up to the total and end on the best streak." },
    { where: "Habit and learning apps", how: "Make a long streak feel like it weighs something." },
    { where: "Team and community pages", how: "Show what everyone built together." },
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
      name: "animate",
      default: "true",
      description: "Set it to false to show the finished graph at once.",
    },
    { name: "onSelect", description: "Called with the day when someone clicks it." },
    { name: "onDone", description: "Called when the longest streak has landed." },
    { name: "locale", default: "en", description: "The language of the dates and numbers." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "The blocks start to fall once they’re in view. A whole year takes about 20 seconds. Hold anywhere on the board to drop them faster.",
    "The sound is off until someone turns it on. It’s made in the browser, so there’s no audio file to load.",
    "The file also has fromGitHub, which turns the contributionCalendar of GitHub’s GraphQL API into days. Ask GitHub from your server, because it needs a token.",
    "On the graph, the left and right arrow keys go by a week, and up and down by a day. Enter lifts the streak and Escape lets go of the day.",
    "It’s up to 820 pixels wide. From 560 pixels, there’s room for the total beside the tower.",
    "In React, keep days in state or useMemo, because a new list drops everything again.",
    "In HTML, send it a refresh event after you change the options.",
    "With reduced motion turned on, it shows the finished graph at once.",
    "It needs no other packages.",
  ],
  usage: {
    react: () => `import { CommitBlocks } from "@/components/ui/commit-blocks";

// One entry for each day, oldest first.
const days = [
  { date: "2026-05-30", count: 4 },
  { date: "2026-05-31", count: 9 },
];

<CommitBlocks days={days} />`,
    html: (_, source) => `<section id="commit-blocks" aria-label="Contributions">
  <div data-bar>
    <div data-title></div>
    <button type="button" data-sound aria-label="Sound" aria-pressed="false">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor" /><path /></svg>
    </button>
    <button type="button" data-again aria-label="Drop them again">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.300-5.200M5 4.500v4h4" /></svg>
    </button>
  </div>
  <div data-board>
    <canvas role="slider" tabindex="0" aria-label="Days of the year" aria-valuemin="1" aria-valuenow="1"></canvas>
    <div data-facts></div>
  </div>
</section>

<style>
  #commit-blocks { box-sizing: border-box; width: 820px; max-width: 100%; overflow: hidden; border-radius: 16px; background: #0D1117; color: #C5CED8; font: 15px/1.5 sans-serif; -webkit-user-select: none; user-select: none }
  #commit-blocks [data-bar] { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 14px 16px 14px 20px }
  #commit-blocks [data-title] { flex: 1; min-width: 0; color: #FFFFFF; font-size: 18px; font-weight: 700; line-height: 1.35 }
  #commit-blocks [data-board] { container-type: inline-size }
  #commit-blocks canvas { display: block; width: 100%; height: clamp(400px, (100cqw - 559px) * 999, 440px); outline: none; outline-offset: -2px; touch-action: manipulation }
  #commit-blocks [data-facts] { box-sizing: border-box; display: flex; flex-wrap: wrap; align-content: flex-start; gap: 4px 32px; min-height: clamp(58px, (560px - 100cqw) * 999, 86px); padding: 16px 20px }
  #commit-blocks button { display: grid; flex-shrink: 0; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; outline: none; outline-offset: 2px; background: #21262D; color: #FFFFFF; cursor: pointer }
  #commit-blocks svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round }
</style>

<script type="module">
${source}

mountCommitBlocks(document.getElementById("commit-blocks"), {
  // One entry for each day, oldest first.
  days: [
    { date: "2026-05-30", count: 4 },
    { date: "2026-05-31", count: 9 },
  ],
});
</script>`,
  },
};
