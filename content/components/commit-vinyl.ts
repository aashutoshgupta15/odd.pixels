import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const ARTIST = "Your name";
const TITLE = "The year in commits";

const script = (v: string | number) => JSON.stringify(v).replaceAll("<", "\\u003c");

export const commitVinyl: ComponentEntry = {
  slug: "commit-vinyl",
  name: "Commit vinyl",
  description:
    "A year of contributions, pressed into a record that plays. One turn is a week, the months are the tracks, and every busy day is a note. Scratch it by hand, or play it to the end to see it turn gold.",
  teaser: "A year of work you can play. Every busy day is a note.",
  keywords:
    "github contributions graph calendar activity chart commits music player audio sound record turntable song visualization year review wrapped",
  kind: "GitHub contribution graph with music",
  group: "developers",
  about:
    "A contribution graph you can listen to. It turns a year of daily numbers into a record player, with a timeline to jump to any day, two speeds and a sound button. Use it for a year in review, with contributions from GitHub or with anything else you count every day.",
  fits: [
    { where: "Developer portfolios", how: "Let visitors play your year on GitHub." },
    { where: "Year in review pages", how: "End a look back with silver, gold or platinum." },
    { where: "Fitness and habit apps", how: "Turn a year of runs or lessons into a song." },
    { where: "Team and community pages", how: "Celebrate what everyone made together." },
  ],
  controls: [
    { key: "artist", label: "Name", type: "text", value: ARTIST, maxLength: 24 },
    { key: "title", label: "Title", type: "text", value: TITLE, maxLength: 28 },
    {
      key: "busy",
      label: "How busy the year was",
      type: "range",
      value: 6,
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
    { name: "artist", default: "You", description: "The name on the sleeve and on the label." },
    { name: "title", default: TITLE, description: "The title above it." },
    {
      name: "unit",
      default: "contribution, contributions",
      description: "What you count: the word for one, and the word for many.",
    },
    {
      name: "awards",
      default: "500, 1000, 5000",
      description: "The totals for silver, gold and platinum. The record turns at the end.",
    },
    { name: "onDay", description: "Called with the day each time the needle gets to a new one." },
    {
      name: "sound",
      default: "true",
      description: "Set it to false to start with the sound off. The button can still turn it on.",
    },
    { name: "locale", default: "en", description: "The language of the dates and numbers." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "It never plays by itself. The music starts when someone presses play, scratches the record or uses the timeline.",
    "The music is made in the browser, so there’s no audio file to load. It stops when the player is out of view or the tab is hidden.",
    "A whole year takes about a minute and a half, and a little over a minute at 45.",
    "The file also has fromGitHub, which turns the contributionCalendar of GitHub’s GraphQL API into days. Ask GitHub from your server, because it needs a token.",
    "On the timeline, the left and right arrow keys go by a day, up and down by a week, and Page Up and Page Down by a month.",
    "It’s up to 760 pixels wide. From 600 pixels, the sleeve and the track are beside the record.",
    "In React, keep days in state or useMemo, because a new list presses a new record.",
    "In HTML, send it a refresh event after you change the options.",
    "With reduced motion turned on, the record is already on the player. It only turns once someone plays it.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { CommitVinyl } from "@/components/ui/commit-vinyl";

// One entry for each day, oldest first.
const days = [
  { date: "2026-05-30", count: 4 },
  { date: "2026-05-31", count: 9 },
];

<CommitVinyl
  days={days}
  artist=${jsxAttribute(String(v.artist))}
  title=${jsxAttribute(String(v.title))}
/>`,
    html: (
      v,
      source,
    ) => `<section id="commit-vinyl" aria-label="${htmlText(`${v.title}, ${v.artist}`)}">
  <div data-stage>
    <canvas aria-hidden="true"></canvas>
    <div data-words></div>
  </div>
  <div data-bar>
    <button type="button" data-play aria-label="Play">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path /></svg>
    </button>
    <div role="slider" tabindex="0" aria-label="Day" aria-valuemin="1" aria-valuenow="1">
      <canvas aria-hidden="true"></canvas>
    </div>
    <div role="group" aria-label="Speed">
      <button type="button" data-speed="33" aria-label="33 turns a minute">33</button>
      <button type="button" data-speed="45" aria-label="45 turns a minute">45</button>
    </div>
    <button type="button" data-sound aria-label="Sound">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor" /><path /></svg>
    </button>
  </div>
</section>

<style>
  #commit-vinyl { position: relative; box-sizing: border-box; width: 760px; max-width: 100%; overflow: hidden; border-radius: 16px; background: #0D1117; color: #FFFFFF; font: 15px/1.4 sans-serif; -webkit-user-select: none; user-select: none }
  #commit-vinyl canvas { display: block; width: 100%; height: 100% }
  #commit-vinyl [data-stage] { position: relative; container-type: inline-size }
  #commit-vinyl [data-stage] canvas { height: clamp(clamp(290px, 84cqw, 350px), (100cqw - 599px) * 999, 430px); touch-action: pan-y }
  #commit-vinyl [data-words] { justify-content: space-between; gap: 16px; min-height: 53px; pointer-events: none }
  #commit-vinyl [data-bar] { display: flex; align-items: center; gap: 12px 16px; padding: 20px }
  #commit-vinyl [role="slider"] { flex: 1; min-width: 0; height: 84px; border-radius: 8px; outline: none; outline-offset: 4px; cursor: ew-resize; touch-action: pan-y }
  #commit-vinyl [role="group"] { display: flex; padding: 4px; border-radius: 99px; background: #21262D }
  #commit-vinyl button { display: grid; flex-shrink: 0; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 99px; outline: none; outline-offset: 2px; background: #21262D; color: #FFFFFF; font: inherit; font-weight: 700; cursor: pointer }
  #commit-vinyl [data-play] { width: 56px; height: 56px; background: #238636 }
  #commit-vinyl svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round }
  #commit-vinyl [data-play] svg { width: 28px; fill: currentColor; stroke: none }
</style>

<script type="module">
${source}

mountCommitVinyl(document.getElementById("commit-vinyl"), {
  // One entry for each day, oldest first.
  days: [
    { date: "2026-05-30", count: 4 },
    { date: "2026-05-31", count: 9 },
  ],
  artist: ${script(v.artist)},
  title: ${script(v.title)},
});
</script>`,
  },
};
