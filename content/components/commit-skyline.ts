import type { ComponentEntry } from "@/lib/components";

const ONE = "contribution";
const MANY = "contributions";

const inUnits = (one: string | number, many: string | number) => one === ONE && many === MANY;

export const commitSkyline: ComponentEntry = {
  slug: "commit-skyline",
  name: "Commit skyline",
  description:
    "A year of contributions as a city at night. Every week is a building and every day is a floor. The more you did, the taller the floor and the brighter its window. Switch to the last month or week, or turn off the lights.",
  teaser: "Every week is a building, and every day is a window. The busy ones shine.",
  keywords:
    "github contributions graph calendar heatmap activity chart streak commits stats data visualization city night buildings profile",
  kind: "GitHub contribution graph",
  group: "developers",
  about:
    "A contribution graph, also called an activity calendar or a heatmap, drawn as a skyline. It shows a year, a month or a week of daily numbers, with the total, the longest streak and the busiest day. Use it with contributions from GitHub, or with anything else you count every day.",
  fits: [
    { where: "Developer portfolios", how: "Show a year of work on GitHub." },
    { where: "Documentation and project pages", how: "Show that a project is alive." },
    { where: "Fitness and habit apps", how: "Turn workouts, pages or lessons into a city." },
    { where: "Team dashboards", how: "Look back on a year, a month or a week." },
  ],
  controls: [
    {
      key: "busy",
      label: "How busy the year was",
      type: "range",
      value: 6,
      min: 1,
      max: 20,
      step: 1,
    },
    { key: "one", label: "Name for one", type: "text", value: ONE, maxLength: 18 },
    { key: "many", label: "Name for many", type: "text", value: MANY, maxLength: 18 },
  ],
  props: [
    {
      name: "days",
      required: true,
      description:
        "One entry for each day, oldest first, without gaps. Each has a date, such as 2026-05-31, and a count.",
    },
    { name: "defaultRange", default: "year", description: "Where it starts: year, month or week." },
    {
      name: "range",
      description: "Sets the range yourself. Use it together with onRangeChange.",
    },
    {
      name: "onRangeChange",
      description: "Called with year, month or week when someone switches.",
    },
    { name: "onDayClick", description: "Called with the day someone picks. Open that day here." },
    {
      name: "unit",
      default: "contribution, contributions",
      description: "What you count: the word for one, and the word for many.",
    },
    {
      name: "title",
      default: "“… contributions in the last year”",
      description: "Gets the total and the range, and returns the words at the top.",
    },
    {
      name: "ranges",
      default: "Year, Month, Week",
      description: "The words on the three buttons. React only.",
    },
    { name: "locale", default: "en", description: "The language of the dates and numbers." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "The file also has fromGitHub, which turns the contributionCalendar of GitHub’s GraphQL API into days. Ask GitHub from your server, because it needs a token.",
    "In a year every window is a day. In a month or a week, every lit window is one contribution, or a few of them on very busy days.",
    "The busiest week or day gets the tower with the searchlight.",
    "The left and right arrow keys go from building to building, up and down go from day to day, and Enter picks a day.",
    "It’s up to 860 pixels wide and about 660 pixels high. On a phone, people swipe through the city.",
    "In React, keep days in state or useMemo, because a new list builds a new city.",
    "In HTML, send it a refresh event after you change the options.",
    "With reduced motion turned on, the finished city is there at once, and nothing moves.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { CommitSkyline } from "@/components/ui/commit-skyline";

// One entry for each day, oldest first.
const days = [
  { date: "2026-05-30", count: 4 },
  { date: "2026-05-31", count: 9 },
];

<CommitSkyline
  days={days}${inUnits(v.one, v.many) ? "" : `\n  unit={[${JSON.stringify(v.one)}, ${JSON.stringify(v.many)}]}`}
  onDayClick={(day) => {
    // Open the day.
  }}
/>`,
    html: (v, source) => `<section id="commit-skyline" aria-labelledby="commit-skyline-title">
  <div data-top>
    <p id="commit-skyline-title" data-title></p>
    <div role="radiogroup" aria-label="Time">
      <label><input type="radio" name="skyline-range" value="year" checked />Year</label>
      <label><input type="radio" name="skyline-range" value="month" />Month</label>
      <label><input type="radio" name="skyline-range" value="week" />Week</label>
    </div>
    <button type="button" data-lights aria-label="City lights" aria-pressed="true">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v8M7 6.6a7.6 7.6 0 1 0 10 0" /></svg>
    </button>
  </div>
  <div data-road>
    <div role="slider" tabindex="0" aria-label="Days" aria-valuenow="0">
      <canvas aria-hidden="true"></canvas>
      <div data-tip aria-hidden="true"><span></span><i></i></div>
    </div>
  </div>
  <div data-facts></div>
</section>

<style>
  #commit-skyline { position: relative; box-sizing: border-box; width: 860px; max-width: 100%; overflow: hidden; border-radius: 16px; background: #0D1117; box-shadow: 0 0 0 1px #30363D; color: #F0F6FC; font: 15.5px/1.5 sans-serif }
  #commit-skyline [data-top] { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 10px; padding: 18px clamp(20px, 3%, 26px) 16px }
  #commit-skyline [data-title] { flex: 999 1 240px; min-height: 28px; margin: 0; font-size: 21px; font-weight: 700; line-height: 28px; letter-spacing: -0.015em; text-wrap: balance }
  #commit-skyline [role="radiogroup"] { display: flex; flex: 1 1 200px; padding: 4px; border-radius: 10px; background: #1B222B }
  #commit-skyline label { position: relative; display: grid; flex: 1; place-items: center; min-height: 36px; padding: 0 8px; border-radius: 7px; color: #B6C2CD; font-size: 15px; font-weight: 600 }
  #commit-skyline label:has(:checked) { background: #238636; color: #FFFFFF }
  #commit-skyline input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer }
  #commit-skyline button { display: grid; place-items: center; width: 44px; height: 44px; margin-right: -8px; padding: 0; border: 0; border-radius: 8px; background: none; color: #9BFFA8; cursor: pointer }
  #commit-skyline svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round }
  #commit-skyline [data-road] { position: relative; height: 530px; overflow: auto hidden; overscroll-behavior-x: contain; scrollbar-width: none }
  #commit-skyline [role="slider"] { position: relative; width: max-content; outline: none }
  #commit-skyline canvas { display: block; height: 530px }
  #commit-skyline [data-tip] { position: absolute; left: 0; top: 0; visibility: hidden; padding: 6px 12px; border-radius: 8px; background: #FFFFFF; box-shadow: 0 6px 18px #000A; color: #0D1117; font-size: 15px; font-weight: 600; line-height: 20px; box-sizing: border-box; width: max-content; text-align: center; pointer-events: none }
  #commit-skyline i { position: absolute; top: 100%; margin-left: -6px; border: 6px solid transparent; border-top-color: #FFFFFF; border-bottom-width: 0 }
  #commit-skyline [data-facts] { display: flex; flex-wrap: wrap; gap: 4px 36px; min-height: 24px; padding: 16px clamp(20px, 3%, 26px); color: #B6C2CD }
</style>

<script type="module">
${source}

mountCommitSkyline(document.getElementById("commit-skyline"), {
  // One entry for each day, oldest first.
  days: [
    { date: "2026-05-30", count: 4 },
    { date: "2026-05-31", count: 9 },
  ],${inUnits(v.one, v.many) ? "" : `\n  unit: ${JSON.stringify([v.one, v.many]).replaceAll("<", "\\u003c")},`}
  onDayClick: (day) => {
    // Open the day.
  },
});
</script>`,
  },
};
