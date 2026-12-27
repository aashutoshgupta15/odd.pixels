import type { ComponentEntry } from "@/lib/components";
import { htmlText } from "@/lib/usage";

const WORDS = "Home, Menu, Story, Shop";
const COLORS = ["#F4EFE6", "#FFC83D", "#2F5BFF", "#FF9EC4"];

/** The words people typed, as tabs with a color each. */
const tabsOf = (words: string) => {
  const labels = words
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean);
  return (labels.length ? labels.slice(0, 6) : ["Home"]).map((label, i) => ({
    label,
    color: COLORS[i % 4],
    ink: i % 4 === 2 ? "#FFFFFF" : "",
  }));
};

export const missingOTabs: ComponentEntry = {
  slug: "missing-o-tabs",
  name: "Missing o tabs",
  description:
    "Tabs with one marble, and the marble is the letter o. Pick a tab, and it runs over the other words like over piano keys and falls into the hole in the new one, while the new page comes down in stripes.",
  teaser: "One marble is the o in every tab. Pick a word, and it runs there and falls in.",
  keywords:
    "tabs navigation menu nav bar tablist header pages sections switch marble ball bounce letters typography transition playful",
  kind: "animated tabs",
  group: "sites",
  about:
    "A row of tabs for a few short words, set in very big type, with a page of its own color under each. The marble can also be picked up and dropped into a word. It comes with Marbled, big type for your pages where every o is a marble that falls into place.",
  fits: [
    { where: "Small shops and cafés", how: "Put the menu, the story and the hours on one page." },
    { where: "Portfolios", how: "Switch between work, about and contact." },
    { where: "Events and festivals", how: "Give each day or stage its own color." },
    { where: "Sites for children", how: "Make moving around part of the fun." },
  ],
  controls: [
    {
      key: "words",
      label: "Tabs, with commas between them",
      type: "text",
      value: WORDS,
      maxLength: 44,
    },
  ],
  props: [
    {
      name: "tabs",
      description:
        "Your tabs. Each has a label, a page and a color such as #F4EFE6, and can have an ink, the color of the type on it.",
    },
    { name: "marble", default: "#FF3A1D", description: "The color of the marble. Any CSS color." },
    { name: "start", default: "0", description: "Which tab is open first, counted from 0." },
    { name: "onChange", description: "Called with the place of the tab that opens." },
    {
      name: "label",
      default: "Pages",
      description: "What the row of tabs is called for screen readers.",
    },
    { name: "paused", default: "false", description: "Holds the marble still." },
    { name: "className", description: "Classes for the whole box. React only." },
    {
      name: "style",
      description: "Styles for the whole box, such as its height or font. React only.",
    },
  ],
  notes: [
    "Three to five short words work best. The type gets as big as the row allows, up to 104 pixels.",
    "The marble takes the place of the first o in a word. A word without one gets it as its full stop.",
    "It uses the heaviest weight of your page’s font. A font that goes up to 900 looks best.",
    "Marbled takes plain text. In HTML, add data-marbled to a heading for the same type. Screen readers get the normal words.",
    "Pick another tab while the marble is on its way, and it hurries up and goes there next.",
    "With a keyboard, the arrow keys go through the tabs, and Enter opens one.",
    "A page that’s longer than the box scrolls under the tabs.",
    "With reduced motion turned on, pages change at once and nothing falls.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { Marbled, MissingOTabs } from "@/components/ui/missing-o-tabs";

const tabs = [
${tabsOf(String(v.words))
  .map(
    ({ label, color, ink }) => `  {
    label: ${JSON.stringify(label)},
    color: "${color}",${ink && `\n    ink: "${ink}",`}
    page: (
      <h2 style={{ margin: "0 5cqw", fontSize: "9cqw", fontWeight: 900, lineHeight: 1 }}>
        <Marbled>Good to know</Marbled>
      </h2>
    ),
  },`,
  )
  .join("\n")}
];

export default function Example() {
  return <MissingOTabs tabs={tabs} style={{ height: "100dvh" }} />;
}`,
    html: (v, source) => `<section id="missing-o-tabs">
  <!-- One page for each tab. Add data-marbled to a heading to turn its o’s into marbles. -->
${tabsOf(String(v.words))
  .map(
    ({ label, color, ink }) =>
      `  <div data-page data-label="${htmlText(label)}" data-color="${color}"${ink && ` data-ink="${ink}"`}>
    <h2 data-marbled>Good to know</h2>
  </div>`,
  )
  .join("\n")}
</section>

<style>
  #missing-o-tabs { --marble: #FF3A1D; position: relative; box-sizing: border-box; width: 100%; height: 460px; overflow: hidden; container-type: size; font-family: sans-serif }
  #missing-o-tabs [data-page]:not(:first-child) { visibility: hidden }
  #missing-o-tabs h2 { margin: 0 5cqw; font-size: 9cqw; font-weight: 900; line-height: 1 }
</style>

<script type="module">
${source}

mountMissingOTabs(document.getElementById("missing-o-tabs"));
</script>`,
  },
};
