import type { ComponentEntry } from "@/lib/components";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";

export const undoCrank: ComponentEntry = {
  slug: "undo-crank",
  name: "Undo crank",
  description:
    "Undo and redo as a 3D tape machine. Every edit is written on a piece of tape. Wind the crank back and your edits rewind, one click for each. Wind it forward and they come back.",
  teaser: "Wind the crank back, and your edits rewind one by one.",
  keywords:
    "undo redo history ctrl z versions timeline rewind revert edits text editor reel tape machine crank wheel hook useundo state time travel 3d three webgl",
  kind: "undo and redo control",
  group: "lists",
  about:
    "For editors where people try things out. You see what each step did before you go there: what came in has a plus, and what went out is crossed out. It comes with a small hook that remembers a text, and works with a history of your own too.",
  fits: [
    { where: "Text and note editors", how: "Go back to the sentence you had before." },
    { where: "Drawing and design tools", how: "Wind back through every change." },
    { where: "Forms and page builders", how: "See what was edited, and restore it." },
    { where: "Version history", how: "Roll through the saved versions of a file." },
  ],
  controls: [],
  props: [
    {
      name: "steps",
      required: true,
      description:
        "All edits, from the first to the last. Each has a label, and a kind: + for something new, - for something gone.",
    },
    { name: "index", required: true, description: "The edit where you are now." },
    { name: "onIndex", description: "Gets the edit to go to. Pass it back as index." },
    {
      name: "sound",
      default: "true",
      description: "One click for each edit. It starts after the first click or key.",
    },
    {
      name: "children",
      description: "Stays at the bottom, such as the text field. In HTML, use a data-more element.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "useUndo keeps the history of a text. It gives you value, steps, index, set, go and onKeyDown.",
    "In HTML, createUndo does the same: now, set, go, onKeyDown and listen.",
    "Letters that are typed one after another are one step, up to the next space. It remembers the last 200.",
    "With onKeyDown on your field, Ctrl Z and Ctrl Shift Z wind the crank too.",
    "Drag the crank around, or click it for one undo. Click a piece of the tape to go there.",
    "After a click on the machine, the wheel of the mouse winds it as well.",
    "When you edit after an undo, the edits after that point are gone, as in every editor.",
    "With a keyboard, Tab goes to the crank, and the arrow keys, Home and End wind it. Screen readers hear every edit.",
    "With reduced motion turned on, it’s at the right place at once.",
    "Without 3D, it’s two plain buttons, Undo and Redo.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: () => `"use client";

import { UndoCrank, useUndo } from "@/components/ui/undo-crank";

export default function Example() {
  const text = useUndo("Party on Friday");
  return (
    <UndoCrank steps={text.steps} index={text.index} onIndex={text.go}>
      <input
        aria-label="Invitation"
        value={text.value}
        onChange={(e) => text.set(e.target.value)}
        onKeyDown={text.onKeyDown}
        style={{ boxSizing: "border-box", width: "100%", height: 52, padding: "0 22px", border: 0, borderRadius: 26, fontSize: 18 }}
      />
    </UndoCrank>
  );
}`,
    html: (_, source) => `<div id="undo-crank">
  <div data-more><input aria-label="Invitation" value="Party on Friday"></div>
</div>

<style>
  #undo-crank { position: relative; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #B9B7B4; color: #141210; font-family: sans-serif }
  #undo-crank input { box-sizing: border-box; width: 100%; height: 52px; padding: 0 22px; border: 0; border-radius: 26px; font: 600 18px sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

const box = document.getElementById("undo-crank");
const field = box.querySelector("input");
const text = createUndo(field.value);
const options = {
  steps: text.now().steps,
  index: text.now().index,
  onIndex: text.go,
};
mountUndoCrank(box, options);

field.addEventListener("input", () => text.set(field.value));
field.addEventListener("keydown", text.onKeyDown);
text.listen(() => {
  const { value, steps, index } = text.now();
  if (field.value !== value) field.value = value;
  Object.assign(options, { steps, index });
  box.dispatchEvent(new Event("refresh"));
});
</script>`,
  },
};
