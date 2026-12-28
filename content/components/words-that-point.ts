import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const TEXT =
  "Push the [pedal], the [chain] turns the [back wheel]. The [brake] stops the [front wheel]. Ring the [bell], then let the [bike] [go|!].";

export const wordsThatPoint: ComponentEntry = {
  slug: "words-that-point",
  name: "Words that point",
  description:
    "A sentence and its drawing, made of the same threads. The underline of a word runs out of the text, finds its way between the other words, and draws the thing the word stands for. Point at a word, and its part moves.",
  teaser: "The underlines run out of the text and draw what it’s about.",
  keywords:
    "illustration interactive text diagram annotation explainer hover highlight thread yarn string line drawing bicycle bike canvas typography storytelling",
  kind: "interactive illustration",
  group: "sites",
  about:
    "For a short text that explains how something works. Words and picture answer each other, so nobody has to look for the part you mean. It comes with a bicycle whose parts really work, and you can give it a drawing of your own.",
  fits: [
    { where: "Product pages", how: "Name the parts of a product, and show each one." },
    { where: "Explainers and lessons", how: "Teach how a machine works in one sentence." },
    { where: "Hero sections", how: "Open with a line that draws its own picture." },
    { where: "Museums and magazines", how: "Tell a small story that people can touch." },
  ],
  controls: [{ key: "text", label: "Text", type: "text", value: TEXT, maxLength: 180 }],
  props: [
    {
      name: "text",
      required: true,
      description:
        "The sentence. [pedal] is a part of the drawing, [this|pedal] is another word for it, and [go|!] lets the drawing ride away. In HTML, it’s the text of the first paragraph.",
    },
    {
      name: "drawing",
      required: true,
      description:
        "The picture. Use bicycle, which comes with it, or your own: a width, a height, its parts as colored lines, and a step function that moves them.",
    },
    {
      name: "paper",
      default: "#F6F7F9",
      description: "The color behind everything. In HTML, set the same background. Six digits.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "The bicycle has these parts: back wheel, front wheel, bike, chain, pedal, brake and bell. Only the ones in your text are drawn.",
    "It also works the other way round. Point at a part, and its word lights up.",
    "Three to five lines of text look best. Leave some space between the lines, because the threads run there.",
    "Without a height, it’s as tall as its text and drawing need. With one, the drawing fits itself in.",
    "On a phone, tap a word or a part, and tap it again to let go.",
    "With a keyboard, Tab goes from word to word. Screen readers hear a normal sentence with buttons.",
    "With reduced motion turned on, the drawing is there at once, words only light up their part, and nothing rides away.",
    "It rests when it’s off screen. It needs no other packages.",
  ],
  usage: {
    react: (v) => `"use client";

import { bicycle, WordsThatPoint } from "@/components/ui/words-that-point";

export default function Example() {
  return (
    <WordsThatPoint
      text=${jsxAttribute(String(v.text))}
      drawing={bicycle}
      style={{ maxWidth: 640 }}
    />
  );
}`,
    html: (v, source) => `<div id="words-that-point">
  <p>${htmlText(String(v.text))}</p>
</div>

<style>
  #words-that-point { position: relative; box-sizing: border-box; width: 100%; max-width: 640px; overflow: hidden; background: #F6F7F9; color: #1C1B2E; font-family: sans-serif }
</style>

<script type="module">
${source}

mountWordsThatPoint(document.getElementById("words-that-point"), { drawing: bicycle });
</script>`,
  },
};
