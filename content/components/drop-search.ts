import type { ComponentEntry } from "@/lib/components";
import { jsxAttribute } from "@/lib/usage";

const LABEL = "Search cities";

export const dropSearch: ComponentEntry = {
  slug: "drop-search",
  name: "Drop search",
  description:
    "A search box over a pool of floating words. Every letter you type makes a wave. What doesn’t fit sinks, and drops run onto everything that does, with the biggest on the best match.",
  teaser: "A pool full of words. Type, and drops land on everything that fits.",
  keywords:
    "search input autocomplete combobox typeahead filter index tags list water liquid drops lens waves webgl shader refraction typography",
  kind: "search box with autocomplete",
  group: "sites",
  about:
    "A full-width search for a list of short names, such as cities, topics or typefaces. Every name is on show before anyone types. Pick one, and rings carry all the others away until the drop fills the box, with your own text under the name.",
  fits: [
    { where: "Travel sites", how: "Pick a city, a country or a place to stay." },
    { where: "Magazines and blogs", how: "Look through every topic at once." },
    { where: "Music and events", how: "Find an artist in the whole line-up." },
    { where: "Portfolios", how: "Turn a list of clients or projects into a page." },
  ],
  controls: [
    { key: "label", label: "Label", type: "text", value: LABEL, maxLength: 22 },
    {
      key: "words",
      label: "Words in the pool",
      type: "range",
      value: 44,
      min: 8,
      max: 44,
      step: 4,
    },
  ],
  props: [
    {
      name: "items",
      description:
        "Everything that can be found, up to 255. Each has a label, and can have a hint, such as a country. A search looks in both. Add any other fields you need.",
    },
    { name: "onSelect", description: "Called with the item once its drop has filled the box." },
    {
      name: "page",
      description:
        "Gets the item, and returns what people see under its name then. It can hold links. React only.",
    },
    {
      name: "label",
      default: "Search",
      description: "The words in the empty search bar, and its name for screen readers.",
    },
    { name: "paper", default: "#0A2BDB", description: "The pool at the top." },
    { name: "light", default: "#0F86FF", description: "The pool at the bottom." },
    { name: "shade", default: "#020B4A", description: "The shadows in the water." },
    { name: "ink", default: "#FFFFFF", description: "The words." },
    { name: "hot", default: "#FFE24D", description: "The letters people typed." },
    { name: "paused", default: "false", description: "Holds the water still." },
    { name: "className", description: "Classes for the whole pool. React only." },
    {
      name: "style",
      description: "Styles for the whole pool, such as its height or font. React only.",
    },
  ],
  notes: [
    "The words use the heaviest weight of your page’s font. A font that goes up to 900 looks best.",
    "Give colors as six digits, such as #0A2BDB.",
    "The arrow keys go through the best seven matches, Enter opens one, and Escape clears the search or goes back.",
    "A search ignores accents, so “sao” finds São Paulo.",
    "With a finger, the first tap looks at a word and the second opens it. Swiping up and down scrolls the page.",
    "The water always moves a little, and rests while it’s off the screen. On a slow device it draws fewer pixels.",
    "Without WebGL 2, people get a plain list that gets shorter as they type.",
    "With reduced motion turned on, the water is still and drops appear in place.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { DropSearch } from "@/components/ui/drop-search";

const cities = [
  { label: "Tokyo", hint: "Japan", href: "/tokyo" },
  { label: "Toronto", hint: "Canada", href: "/toronto" },
  { label: "Mumbai", hint: "India", href: "/mumbai" },
];

export default function Example() {
  return (
    <DropSearch
      items={cities}
      label=${jsxAttribute(String(v.label))}
      page={(city) => <a href={city.href}>See {city.label}</a>}
      style={{ height: "100dvh" }}
    />
  );
}`,
    html: (v, source) => `<section id="drop-search">
  <!-- What people see under the word, once it is open. -->
  <div data-page></div>
</section>

<style>
  #drop-search { position: relative; box-sizing: border-box; width: 100%; height: 520px; overflow: hidden; container-type: size; background: linear-gradient(#0A2BDB, #0F86FF); color: #fff; font-family: sans-serif }
</style>

<script type="module">
${source}

const cities = [
  { label: "Tokyo", hint: "Japan", href: "/tokyo" },
  { label: "Toronto", hint: "Canada", href: "/toronto" },
  { label: "Mumbai", hint: "India", href: "/mumbai" },
];
const root = document.getElementById("drop-search");
const link = document.createElement("a");

mountDropSearch(root, {
  items: cities,
  label: ${JSON.stringify(String(v.label)).replaceAll("<", "\\u003c")},
  onOpen(i) {
    if (i === null) return link.remove();
    link.href = cities[i].href;
    link.textContent = "See " + cities[i].label;
    root.querySelector("[data-page]").append(link);
  },
});
</script>`,
  },
};
