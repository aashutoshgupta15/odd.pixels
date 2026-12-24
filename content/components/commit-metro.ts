import type { ComponentEntry } from "@/lib/components";
import { jsxAttribute } from "@/lib/usage";

const REPO = "acme/shop";

const script = (v: string | number) => JSON.stringify(v).replaceAll("<", "\\u003c");

export const commitMetro: ComponentEntry = {
  slug: "commit-metro",
  name: "Commit metro",
  description:
    "The history of a repository as a metro map with a train on it. Branches are lines, commits are stations and merges are interchanges. Ride along, or call the train to any commit.",
  teaser: "Branches are lines, commits are stations. Get on the train.",
  keywords:
    "github git history log graph branches merges commits tree timeline subway underground tube map train network visualization svg",
  kind: "git history graph as a metro map",
  group: "developers",
  about:
    "A git graph people want to look at. It works out the lines from the parents of each commit, finds room for every name, and lets a train run through the history while a sign with small lamps announces the next stop. Drag the map, look at all of it at once, or open a station to read the commit.",
  fits: [
    { where: "Open source project pages", how: "Show newcomers how the project got here." },
    { where: "Release and changelog pages", how: "Mark the releases as zones on the map." },
    { where: "Developer tools", how: "Give branches and merges a view that’s easy to read." },
    { where: "Developer portfolios", how: "Take visitors for a ride through your project." },
  ],
  controls: [
    { key: "repo", label: "Name of the repository", type: "text", value: REPO, maxLength: 40 },
  ],
  props: [
    {
      name: "commits",
      required: true,
      description:
        "The history, in any order. Each has a sha, its parents and a message. It can also have an author, date, url, additions, deletions, a tag for a release, and the branch if that isn’t merged yet.",
    },
    { name: "repo", default: "your/repo", description: "The heading." },
    { name: "trunk", default: "main", description: "The name of the first line." },
    {
      name: "onSelect",
      description: "Called with the commit when someone opens its station.",
    },
    { name: "locale", default: "en", description: "The language of the dates and numbers." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "About 15 to 60 commits make a good map.",
    "The file also has fromGitHub, which turns the answer of GitHub’s GET /repos/{owner}/{repo}/commits into commits. For a branch that isn’t merged, add its own commits to the list and give them a branch name.",
    "The first parent of a commit is the line it stays on, and the second is the branch that was merged. Branches get their names from the merge messages.",
    "A branch that isn’t merged is still under construction, and is drawn that way.",
    "At a station, the arrow keys go along the line and over to the others. Home and End go to the first and the last commit, Enter opens the station and Escape closes it.",
    "It’s up to 820 pixels wide. On a phone, the lines are in one row that scrolls.",
    "In React, keep commits in state or useMemo, because a new list draws a new map.",
    "In HTML, send it a refresh event after you change the options.",
    "With reduced motion turned on, it starts with the whole map and the train waits for someone to start it.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { CommitMetro } from "@/components/ui/commit-metro";

const commits = [
  { sha: "1a2b3c4", parents: [], message: "First commit" },
  { sha: "2b3c4d5", parents: ["1a2b3c4"], message: "feat: add a cart" },
  { sha: "3c4d5e6", parents: ["1a2b3c4"], message: "docs: say what this is" },
  { sha: "4d5e6f7", parents: ["3c4d5e6", "2b3c4d5"], message: "Merge branch 'cart'" },
  { sha: "5e6f7a8", parents: ["4d5e6f7"], message: "Release", tag: "v1.0" },
];

<CommitMetro commits={commits} repo=${jsxAttribute(String(v.repo))} />`,
    html: (v, source) => `<section id="commit-metro" aria-label="Commit history">
  <div data-bar>
    <div data-repo></div>
    <button type="button" data-run aria-label="Start the train">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" /></svg>
    </button>
    <button type="button" data-map aria-label="Whole map" aria-pressed="true">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 3.500 6.200v13.600L9 17.600l6 2.400 5.500-2.200V4.200L15 6.400 9 4zM9 4v13.600M15 6.400V20" /></svg>
    </button>
  </div>
  <div data-sign>
    <canvas aria-hidden="true"></canvas>
    <span data-here></span>
  </div>
  <div data-board></div>
  <div data-lines role="group" aria-label="Lines"></div>
</section>

<style>
  #commit-metro { position: relative; box-sizing: border-box; width: 820px; max-width: 100%; overflow: hidden; border-radius: 16px; background: #0D1117; color: #FFFFFF; font: 500 15px/1.4 sans-serif }
  #commit-metro [data-bar] { display: flex; align-items: center; gap: 8px; padding: 14px 16px 12px 20px }
  #commit-metro [data-repo] { flex: 1; min-width: 0; overflow: hidden; font-size: 18px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap }
  #commit-metro [data-bar] button { display: grid; flex-shrink: 0; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; outline: none; outline-offset: 2px; background: #21262D; color: #FFFFFF; cursor: pointer }
  #commit-metro [data-bar] svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round }
  #commit-metro [data-sign] { margin: 0 16px 12px; padding: 8px 12px; border-radius: 8px; background: #07090C; box-shadow: inset 0 0 0 1px #2B323B }
  #commit-metro canvas { display: block; width: 100%; height: 45px }
  #commit-metro [data-here] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
  #commit-metro [data-board] { position: relative; height: 420px; overflow: hidden; background: #F4F1E9; cursor: grab; touch-action: pan-y; -webkit-user-select: none; user-select: none }
  #commit-metro [data-lines] { display: flex; gap: 8px; overflow-x: auto; padding: 12px 16px; scrollbar-width: none }
</style>

<script type="module">
${source}

mountCommitMetro(document.getElementById("commit-metro"), {
  repo: ${script(v.repo)},
  commits: [
    { sha: "1a2b3c4", parents: [], message: "First commit" },
    { sha: "2b3c4d5", parents: ["1a2b3c4"], message: "feat: add a cart" },
    { sha: "3c4d5e6", parents: ["1a2b3c4"], message: "docs: say what this is" },
    { sha: "4d5e6f7", parents: ["3c4d5e6", "2b3c4d5"], message: "Merge branch 'cart'" },
    { sha: "5e6f7a8", parents: ["4d5e6f7"], message: "Release", tag: "v1.0" },
  ],
});
</script>`,
  },
};
