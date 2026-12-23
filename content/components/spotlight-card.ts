import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute, jsxText } from "@/lib/usage";

const RADIUS = 104;

export const spotlightCard: ComponentEntry = {
  slug: "spotlight-card",
  name: "Spotlight card",
  description:
    "Two cards in one place. A light follows the pointer and shows what’s underneath, and a tap opens it fully.",
  teaser: "A light finds the card underneath, and a tap opens it.",
  keywords: "hover reveal light cursor flashlight mask",
  kind: "hover reveal card",
  group: "sites",
  about:
    "A card with a second message hidden under the first. The pointer works like a flashlight: it uncovers a circle of what’s underneath, and a click or tap reveals the rest. Use it when you want people to stop, look and find something.",
  fits: [
    { where: "Portfolios", how: "Show the finished work on top and the sketch under it." },
    {
      where: "Product and launch pages",
      how: "Ask a question on the card, and let the light find the answer.",
    },
    {
      where: "Event and invitation pages",
      how: "Hide a date, a name or a code for people to find.",
    },
    { where: "Quizzes and flashcards", how: "Put the question on top and the answer underneath." },
  ],
  controls: [
    { key: "front", label: "On top", type: "text", value: "Nothing to see here.", maxLength: 40 },
    { key: "under", label: "Underneath", type: "text", value: "Well, you looked.", maxLength: 40 },
    {
      key: "radius",
      label: "Light size",
      type: "range",
      value: RADIUS,
      min: 50,
      max: 220,
      step: 2,
    },
  ],
  props: [
    {
      name: "children",
      required: true,
      description: "What everyone sees first. In HTML, this is the first span.",
    },
    {
      name: "under",
      required: true,
      description: "What the light finds. In HTML, this is the second span.",
    },
    {
      name: "radius",
      default: "104",
      description: "Size of the light while someone is looking, in pixels.",
    },
    { name: "restRadius", default: "38", description: "Size of the light while it waits." },
    { name: "onToggle", description: "Runs when the card opens or closes, and tells you which." },
    { name: "className", description: "Classes for the card. React only." },
    {
      name: "style",
      description: "Styles for the card, such as its height or font size. React only.",
    },
  ],
  notes: [
    "The card is a button, so fill it with text and images. Don’t put links or other buttons inside.",
    "Keep the two messages at different heights, so the light never mixes their words.",
    "Don’t hide anything essential underneath, because some people won’t look.",
    "A press or the Enter key opens the whole card. Screen readers hear only the side that’s showing.",
    "With reduced motion turned on, the light moves and opens at once.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { SpotlightCard } from "@/components/ui/spotlight-card";

<SpotlightCard${v.radius === RADIUS ? "" : `\n  radius={${v.radius}}`}
  under=${jsxAttribute(String(v.under))}
  style={{ fontSize: 32 }}
>
  ${jsxText(String(v.front))}
</SpotlightCard>`,
    html: (v, source) => `<button id="spotlight-card" type="button">
  <span>${htmlText(String(v.front))}</span>
  <span>${htmlText(String(v.under))}</span>
</button>

<style>
  #spotlight-card { position: relative; display: grid; width: 100%; height: 400px; padding: 0; overflow: hidden; border: 1px solid #212121; background: #101010; color: #eee; font: 32px/1.1 sans-serif; cursor: pointer }
  #spotlight-card > span { grid-area: 1 / 1; display: grid; place-items: center; padding: 0 24px 90px }
  #spotlight-card > span + span { padding: 170px 24px 0; background: #eee; color: #000; clip-path: circle(0) }
</style>

<script type="module">
${source}

mountSpotlightCard(document.getElementById("spotlight-card")${v.radius === RADIUS ? "" : `, { radius: ${v.radius} }`});
</script>`,
  },
};
