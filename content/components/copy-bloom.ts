import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const TEXT = "npm run dev";
const DONE = "Copied";
const SHOW = 1.7;

export const copyBloom: ComponentEntry = {
  slug: "copy-bloom",
  name: "Copy bloom",
  description:
    "A copy button that copies itself. Press it and it divides into 2, 4, 8 and 16 blue buttons, which open like a flower, spiral into one drop, and turn into a tick.",
  teaser: "Press it, and the button copies itself until it’s a flower. Then it’s a tick.",
  keywords:
    "clipboard code snippet share duplicate multiply divide split cell petals liquid gooey metaballs blob morph success check webgl shader",
  kind: "animated copy button",
  group: "developers",
  about:
    "A click-to-copy button for commands, links and codes. It shows what copying means by doing it to itself, and ends on a clear “Copied”, so nobody has to press twice to be sure.",
  fits: [
    { where: "Home pages of developer tools", how: "Copy the install command under the headline." },
    { where: "Invite and referral pages", how: "Copy the link people send to their friends." },
    { where: "Shops and offers", how: "Copy a discount code before checkout." },
    { where: "Payment and account pages", how: "Copy an address, a reference or a key." },
  ],
  controls: [
    { key: "text", label: "Text to copy", type: "text", value: TEXT, maxLength: 24 },
    { key: "doneLabel", label: "When it’s copied", type: "text", value: DONE, maxLength: 16 },
    {
      key: "show",
      label: "Seconds to show the tick",
      type: "range",
      value: SHOW,
      min: 1,
      max: 5,
      step: 0.1,
    },
  ],
  props: [
    {
      name: "text",
      required: true,
      description: "What lands on the clipboard. In HTML, leave it out to copy the button’s text.",
    },
    {
      name: "label",
      default: "the text",
      description:
        "What the button shows, if that’s different from the text. In HTML, this is the span.",
    },
    { name: "doneLabel", default: DONE, description: "What it says next to the tick." },
    {
      name: "failLabel",
      default: "Couldn’t copy",
      description: "What it says when copying didn’t work.",
    },
    { name: "onCopied", description: "Runs after each copy, and gives you the text." },
    {
      name: "copy",
      description:
        "Does the copying instead of the clipboard, such as copying an image. Return false if it didn’t work.",
    },
    {
      name: "resetAfter",
      default: "1700",
      description: "How long the tick stays, in milliseconds.",
    },
    { name: "color", default: "#27272A", description: "The button. On a light page, try #E9E9EC." },
    { name: "ink", default: "#FAFAFA", description: "The words. On a light page, try #18181B." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "disabled", description: "Turns the button off." },
    { name: "className", description: "Classes for the button. React only." },
    { name: "style", description: "Styles for the button, such as another font. React only." },
  ],
  notes: [
    "Give it empty space, because the flower opens up to 150 pixels above and below the button. A container that hides its overflow will cut it off. It never makes the page wider.",
    "In a narrow place, long text gets a little smaller and is then cut short on the button. All of it is still copied.",
    "If copying isn’t allowed, the button shakes its head and says so.",
    "Space and Enter work from the keyboard. Screen readers hear whether it was copied.",
    "It’s drawn with WebGL, but only while the flower is open, so a page can have many of these buttons.",
    "With reduced motion turned on, or without WebGL, the button just turns into the tick.",
    "In HTML, send the button a refresh event after you change the options.",
    "It uses the font around it, and needs no other packages.",
  ],
  usage: {
    react: (v) => `import { CopyBloom } from "@/components/ui/copy-bloom";

<CopyBloom
  text=${jsxAttribute(String(v.text))}${v.doneLabel === DONE ? "" : `\n  doneLabel=${jsxAttribute(String(v.doneLabel))}`}${v.show === SHOW ? "" : `\n  resetAfter={${Math.round(Number(v.show) * 1000)}}`}
  onCopied={(text) => console.log("Copied", text)}
/>`,
    html: (
      v,
      source,
    ) => `<button id="copy-bloom" type="button"><span>${htmlText(String(v.text))}</span></button>

<style>
  #copy-bloom { position: relative; box-sizing: border-box; margin: 150px 110px; max-width: 100%; height: 64px; padding: 0; border: 0; border-radius: 32px; outline: none; outline-offset: 4px; background: none; color: #FAFAFA; font: 600 20px/1 sans-serif; white-space: nowrap; cursor: pointer; touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent }
</style>

<script type="module">
${source}

mountCopyBloom(document.getElementById("copy-bloom"), {${v.doneLabel === DONE ? "" : `\n  doneLabel: ${JSON.stringify(String(v.doneLabel)).replace(/</g, "\\u003c")},`}${v.show === SHOW ? "" : `\n  resetAfter: ${Math.round(Number(v.show) * 1000)},`}
  onCopied: (text) => console.log("Copied", text),
});
</script>`,
  },
};
