import type { ComponentEntry } from "@/lib/components";
import { jsxAttribute } from "@/lib/usage";

const SHOP = "acme/shop";
const CASHIER = "You";
const STAMP = "Shipped";

const script = (v: string | number) => JSON.stringify(v).replaceAll("<", "\\u003c");

export const commitReceipt: ComponentEntry = {
  slug: "commit-receipt",
  name: "Commit receipt",
  description:
    "A till that prints a receipt for your commits, line by line, and stops to think before the total. Pull the paper to tear it off, watch it get stamped, then save it as a picture.",
  teaser: "A till prints what you shipped. Pull the paper to tear it off.",
  keywords:
    "github git commits release changelog summary bill receipt printer paper tear till invoice total share image picture sound stamp",
  kind: "commit summary as a printed receipt",
  group: "developers",
  about:
    "A receipt printer for code. It lists the commits of a day, a sprint or a release with the lines they added and deleted, adds it all up and counts the late nights. Paper bends, tears at the edge and flutters down to be stamped, and people can save the receipt as a picture to share.",
  fits: [
    { where: "Release and changelog pages", how: "Hand people a receipt for what’s in it." },
    { where: "Developer tools", how: "Close a sprint or a deploy with something to share." },
    { where: "Developer portfolios", how: "Show the bill for your latest project." },
    { where: "Hackathon and team pages", how: "Print what everyone shipped in one night." },
  ],
  controls: [
    { key: "shop", label: "Name at the top", type: "text", value: SHOP, maxLength: 28 },
    { key: "cashier", label: "Served by", type: "text", value: CASHIER, maxLength: 18 },
    { key: "stamp", label: "Stamp", type: "text", value: STAMP, maxLength: 9 },
  ],
  props: [
    {
      name: "commits",
      required: true,
      description:
        "What to print, in that order. Each has a message, additions and deletions, and can have a sha and a date.",
    },
    {
      name: "shop",
      default: "your/repo",
      description: "The name at the top, for example the repository.",
    },
    { name: "cashier", description: "Who made it. Leave it out for no such line." },
    {
      name: "date",
      default: "now",
      description: "The date on the receipt. A different date prints it again.",
    },
    {
      name: "most",
      default: "6",
      description: "How many lines the commits get. The rest are added up on the last one.",
    },
    {
      name: "notes",
      default: "No refunds. Only reverts.",
      description: "A list with the last lines of the receipt.",
    },
    {
      name: "stamp",
      default: "SHIPPED",
      description: "The word of the stamp. Leave it empty for no stamp.",
    },
    { name: "onTear", description: "Called when the paper comes off." },
    {
      name: "onSave",
      description:
        "Gets the picture and a file name, for example to share it. Without it, the picture is downloaded.",
    },
    { name: "locale", default: "en", description: "The language of the dates and numbers." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "It starts to print once it’s in view. There’s a button to tear the paper too, so it works without dragging.",
    "Late nights are counted from dates that have their own offset, such as 2026-12-22T23:40:00+05:30. From ten in the evening to five in the morning is late.",
    "A message such as “fix(cart): stop charging twice” is printed as “Stop charging twice”.",
    "The receipt here is set in the typeface Departure Mono, which is free. Load it on your page, or it uses the device’s own monospaced typeface.",
    "The sound is off until someone turns it on. It’s made in the browser, so there’s no audio file to load.",
    "It’s up to 540 pixels wide, and a little shorter on a phone.",
    "In HTML, send it a refresh event after you change the options.",
    "With reduced motion turned on, the receipt is already printed, and the button tears it off at once.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { CommitReceipt } from "@/components/ui/commit-receipt";

const commits = [
  { message: "feat: add a gift note", additions: 184, deletions: 12, sha: "9f3c2ab" },
  { message: "fix: stop charging twice", additions: 9, deletions: 31 },
];

<CommitReceipt
  commits={commits}
  shop=${jsxAttribute(String(v.shop))}
  cashier=${jsxAttribute(String(v.cashier))}
  stamp=${jsxAttribute(String(v.stamp).toUpperCase())}
/>`,
    html: (v, source) => `<section id="commit-receipt" aria-label="Commit receipt">
  <p data-heading></p>
  <canvas aria-hidden="true"></canvas>
  <div data-bar>
    <div data-status role="status"></div>
    <button type="button" data-sound aria-label="Sound" aria-pressed="false">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor" /><path /></svg>
    </button>
    <button type="button" data-tear>Tear it off</button>
    <button type="button" data-again hidden>Print again</button>
    <button type="button" data-save hidden>Save picture</button>
  </div>
</section>

<style>
  #commit-receipt { position: relative; box-sizing: border-box; width: 540px; max-width: 100%; overflow: hidden; border-radius: 16px; background: #0D1117; color: #C5CED8; font: 500 15px/1.4 sans-serif; container-type: inline-size }
  #commit-receipt [data-heading] { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
  #commit-receipt canvas { display: block; width: 100%; height: clamp(570px, (100cqw - 479px) * 999, 640px); background: #1E8346; touch-action: pan-y; -webkit-user-select: none; user-select: none }
  #commit-receipt [data-bar] { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 14px 16px }
  #commit-receipt [data-status] { flex: 1 1 180px; padding-left: 4px }
  #commit-receipt button { flex: 1 0 auto; height: 44px; padding: 0 20px; border: 0; border-radius: 99px; outline: none; outline-offset: 2px; background: #21262D; color: #FFFFFF; font: inherit; font-weight: 700; white-space: nowrap; cursor: pointer }
  #commit-receipt [data-sound] { display: grid; flex: none; place-items: center; width: 44px; padding: 0 }
  #commit-receipt [data-save] { background: #238636 }
  #commit-receipt svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round }
</style>

<script type="module">
${source}

mountCommitReceipt(document.getElementById("commit-receipt"), {
  commits: [
    { message: "feat: add a gift note", additions: 184, deletions: 12, sha: "9f3c2ab" },
    { message: "fix: stop charging twice", additions: 9, deletions: 31 },
  ],
  shop: ${script(v.shop)},
  cashier: ${script(v.cashier)},
  stamp: ${script(String(v.stamp).toUpperCase())},
});
</script>`,
  },
};
