import type { ComponentEntry } from "@/lib/components";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";
const KEEP = 4;
const CLIPS = `["Hawa Mahal Road, Jaipur", "#FF6A1F", "https://oddpixels.vercel.app"]`;

export const clipboardCartridges: ComponentEntry = {
  slug: "clipboard-cartridges",
  name: "Clipboard cartridges",
  description:
    "A clipboard you can touch. Everything people copy becomes a 3D cartridge with its first words on the label. Push one into the slot, and it clunks in, glows, and pastes its text where they were writing.",
  teaser: "Everything you copy becomes a cartridge. Push one in to paste it.",
  keywords:
    "clipboard history manager copy paste cut snippets cartridge cassette slot dock 3d three webgl drag and drop retro console textarea editor",
  kind: "clipboard history",
  group: "developers",
  about:
    "For editors and tools where people copy and paste a lot. It remembers the last few things they copied on your page, not only the newest. The orange cartridge is the newest one, and links and colors get a label of their own.",
  fits: [
    { where: "Editors and note apps", how: "Keep the last copies close to the text." },
    { where: "Developer tools", how: "Collect snippets, links and color codes." },
    { where: "Support and chat", how: "Push in answers that people send all day." },
    { where: "Forms and admin pages", how: "Carry several values from one place to another." },
  ],
  controls: [
    { key: "keep", label: "Cartridges", type: "range", value: KEEP, min: 2, max: 5, step: 1 },
  ],
  props: [
    {
      name: "clips",
      default: "[]",
      description: "What is in the rack, the newest first. Pass a new list to replace it.",
    },
    {
      name: "keep",
      default: "4",
      description:
        "How many cartridges there is room for, up to 6. In a narrow box, such as on a phone, it’s 3.",
    },
    {
      name: "onPaste",
      description:
        "Gets the text of a cartridge that was pushed in. Without it, the text goes to the last field that had the cursor, or to the first one inside.",
    },
    {
      name: "everywhere",
      default: "true",
      description: "Hears every copy and cut on the page. When false, only the ones inside it.",
    },
    {
      name: "sound",
      default: "true",
      description: "Small knocks and a clunk. They start after the first click.",
    },
    {
      name: "children",
      description:
        "Goes below the dock, such as a field to paste into. In HTML, use a data-below element.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "Passwords, one-time codes and card numbers never become a cartridge. To keep anything else out, put data-private on the element around it.",
    "The cartridges are only on the page. Nothing is saved or sent anywhere.",
    "It can’t see what people copied in other apps. They can paste it on the page, outside of a field, and it becomes a cartridge.",
    "Copy buttons that use a script aren’t heard. Add their text to clips yourself.",
    "In a rich text editor, use onPaste and insert the text with the editor’s own function.",
    "Click a cartridge or drag it to the slot. On a phone, tap it or pull it sideways.",
    "With a keyboard, Tab goes from cartridge to cartridge, and Enter pushes it in. Screen readers hear what was copied and pasted.",
    "With reduced motion turned on, cartridges are at their new place at once.",
    "Without 3D, the cartridges are plain buttons that work the same way.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { ClipboardCartridges } from "@/components/ui/clipboard-cartridges";

const clips = ${CLIPS};

export default function Example() {
  return (
    <ClipboardCartridges clips={clips}${Number(v.keep) === KEEP ? "" : ` keep={${v.keep}}`}>
      <textarea
        aria-label="Message"
        placeholder="Write here, then push a cartridge into the slot."
        style={{ display: "block", boxSizing: "border-box", width: "calc(100% - 32px)", margin: 16 }}
      />
    </ClipboardCartridges>
  );
}`,
    html: (v, source) => `<div id="clipboard-cartridges">
  <div data-below>
    <textarea aria-label="Message" placeholder="Write here, then push a cartridge into the slot."></textarea>
  </div>
</div>

<style>
  #clipboard-cartridges { position: relative; box-sizing: border-box; width: 100%; max-width: 760px; aspect-ratio: 7 / 5; overflow: hidden; background: #B9B7B4; color: #141210; font-family: sans-serif }
  #clipboard-cartridges textarea { display: block; box-sizing: border-box; width: calc(100% - 32px); margin: 16px; padding: 12px 16px; border: 0; border-radius: 14px; background: #FFFDFA; color: inherit; font: 16px/1.4 sans-serif; resize: none }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

mountClipboardCartridges(document.getElementById("clipboard-cartridges"), {
  clips: ${CLIPS},${Number(v.keep) === KEEP ? "" : `\n  keep: ${v.keep},`}
});
</script>`,
  },
};
