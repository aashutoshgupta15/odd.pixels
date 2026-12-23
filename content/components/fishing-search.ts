import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const LABEL = "Search dishes";
const HINT = "Try a shorter word, or check the spelling.";

export const fishingSearch: ComponentEntry = {
  slug: "fishing-search",
  name: "Fishing search",
  description:
    "A search box in a boat. Every result is a fish of its own, and the hook hangs by the one that’s selected. Pick it to pull it out of the water. Find nothing, and up comes an old boot.",
  teaser: "Every result is a fish. Pick one to land it, or pull up an old boot.",
  keywords:
    "search input autocomplete combobox typeahead suggestions find filter results list command empty state fish boat",
  kind: "search box with autocomplete",
  group: "shops",
  about:
    "An autocomplete search input, also called a combobox. It shows the five best matches while someone types, works with the arrow keys and Enter, and has its own screen for no results. Search a list you already have, or show results from your server.",
  fits: [
    { where: "Food and recipe apps", how: "Find a dish on a long menu." },
    { where: "Online shops", how: "Look up a product by its name or by a detail." },
    { where: "Travel sites", how: "Pick a city, a stop or a place to stay." },
    { where: "Games and sites for children", how: "Make looking for something part of the fun." },
  ],
  controls: [
    { key: "label", label: "Label", type: "text", value: LABEL, maxLength: 22 },
    { key: "emptyHint", label: "Tip under the boot", type: "text", value: HINT, maxLength: 60 },
  ],
  props: [
    {
      name: "label",
      required: true,
      description:
        "What people search for. Read by screen readers, and shown while the input is empty.",
    },
    {
      name: "items",
      required: true,
      description:
        "Everything that can be found. Each has an id, a title and, if you like, a detail.",
    },
    { name: "onSelect", description: "Called with the item someone picks." },
    {
      name: "onQueryChange",
      description: "Called with the text on every change. The moment to ask your server.",
    },
    {
      name: "filter",
      description:
        "Your own matching: gets an item and the text in small letters. Set it to false when items already are the results. Without it, every word has to be in the title or the detail.",
    },
    {
      name: "loading",
      default: "false",
      description: "Keeps the hook moving while your server is looking.",
    },
    {
      name: "emptyText",
      default: "Nothing bites on “…”",
      description: "Gets the text and returns the words when nothing is found.",
    },
    { name: "emptyHint", default: HINT, description: "The smaller words under them." },
    { name: "defaultQuery", description: "What is in the input at the start. React only." },
    {
      name: "placeholder",
      description: "Shown while the input is empty, instead of the label. React only.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "It shows the first five results, so put the best ones first.",
    "A fish is drawn from its title. The same title always gives the same fish.",
    "Arrow keys move the hook, Enter lands the fish, and Escape empties the input.",
    "It’s up to 620 pixels wide and always 556 pixels high. It works from about 300 pixels wide.",
    "In HTML, send it a refresh event after you change the items or loading.",
    "The words use the font of the element around them. A bold one looks best.",
    "Screen readers hear how many results there are, and which one is selected.",
    "With reduced motion turned on, the fish are simply there, and nothing swims or splashes.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { FishingSearch } from "@/components/ui/fishing-search";

const dishes = [
  { id: "samosa", title: "Samosa", detail: "Two, with green chutney" },
  { id: "pav-bhaji", title: "Pav bhaji", detail: "Extra butter" },
];

<FishingSearch
  label=${jsxAttribute(String(v.label))}
  items={dishes}${v.emptyHint === HINT ? "" : `\n  emptyHint=${jsxAttribute(String(v.emptyHint))}`}
  onSelect={(dish) => {
    // Open the dish.
  }}
/>`,
    html: (v, source) => {
      const label = htmlText(String(v.label));
      return `<div id="fishing-search">
  <canvas aria-hidden="true"></canvas>
  <div data-deck>
    <input type="text" role="combobox" aria-label="${label}" aria-autocomplete="list" aria-expanded="false" aria-controls="fishing-search-list" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="${label}" />
    <button type="button" aria-label="Clear">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" /></svg>
    </button>
  </div>
  <ul id="fishing-search-list" role="listbox" aria-label="${label}"></ul>
  <div data-empty>
    <p></p>
    <p></p>
  </div>
  <span role="status"></span>
</div>

<style>
  #fishing-search { position: relative; width: 620px; max-width: 100%; height: 556px; overflow: hidden; color: #24102E; font: 600 19px/1.3 sans-serif; letter-spacing: -0.01em }
  #fishing-search canvas { position: absolute; left: 0; top: 0; width: 100%; height: 100% }
  #fishing-search [data-deck] { position: absolute; left: 52px; right: 124px; top: 88px; height: 48px; transform-origin: 50% 30px }
  #fishing-search input { box-sizing: border-box; width: 100%; height: 100%; margin: 0; padding: 0 44px 0 14px; border: 2px solid #24102E; border-radius: 12px; outline: none; background: #FFF3D9; color: inherit; font: inherit }
  #fishing-search button { position: absolute; right: 0; top: 0; display: none; place-items: center; width: 44px; height: 100%; padding: 0; border: 0; border-radius: 12px; background: none; color: inherit; cursor: pointer }
  #fishing-search svg { width: 16px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round }
  #fishing-search ul { position: absolute; left: 12px; right: 12px; top: 178px; margin: 0; padding: 0; list-style: none }
  #fishing-search [data-empty] { position: absolute; left: 28px; top: 190px; display: none; width: min(56%, 250px) }
  #fishing-search p { margin: 0; font-size: 21px; font-weight: 800; overflow-wrap: anywhere }
  #fishing-search p + p { margin-top: 6px; font-size: 16px; font-weight: 600; line-height: 1.5 }
  #fishing-search [role="status"] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
</style>

<script type="module">
${source}

mountFishingSearch(document.getElementById("fishing-search"), {
  items: [
    { id: "samosa", title: "Samosa", detail: "Two, with green chutney" },
    { id: "pav-bhaji", title: "Pav bhaji", detail: "Extra butter" },
  ],${v.emptyHint === HINT ? "" : `\n  emptyHint: ${JSON.stringify(v.emptyHint).replaceAll("<", "\\u003c")},`}
  onSelect: (dish) => {
    // Open the dish.
  },
});
</script>`;
    },
  },
};
