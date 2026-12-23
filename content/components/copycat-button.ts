import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const VALUE = "#FC4C01";
const SHOW = 1.9;

export const copycatButton: ComponentEntry = {
  slug: "copycat-button",
  name: "Copycat button",
  description:
    "A copy button with a cat on it. Press it and the cat reaches over, grabs a copy of your text and holds it up to show you.",
  teaser: "A cat grabs a copy of your text, and holds it up to show you.",
  keywords: "clipboard code snippet share animal",
  kind: "copy to clipboard button",
  group: "developers",
  about:
    "A click-to-copy button for short pieces of text, such as a code, a link or a colour. It shows the text, puts it on the clipboard, and makes it plain that the copy worked.",
  fits: [
    {
      where: "Documentation and developer tools",
      how: "Copy an install command, a key or a line of code.",
    },
    { where: "Colour and design tools", how: "Copy a hex code from a palette or a style guide." },
    { where: "Shops and offers", how: "Copy a discount code before checkout." },
    {
      where: "Invite and share screens",
      how: "Copy a referral code or a link to send to a friend.",
    },
  ],
  controls: [
    { key: "value", label: "Text to copy", type: "text", value: VALUE, maxLength: 16 },
    {
      key: "show",
      label: "Seconds to show it off",
      type: "range",
      value: SHOW,
      min: 1,
      max: 5,
      step: 0.1,
    },
  ],
  props: [
    {
      name: "value",
      required: true,
      description: "What lands on the clipboard. In HTML, leave it out to copy the button’s text.",
    },
    {
      name: "label",
      default: "the value",
      description:
        "What the button shows, if that’s different from the value. In HTML, this is the code element.",
    },
    { name: "onCopied", description: "Runs after each copy, and gives you the value." },
    {
      name: "resetAfter",
      default: "1900",
      description: "How long the cat shows off the copy, in milliseconds.",
    },
    {
      name: "lines",
      default: "Copied!, Copied again!…",
      description: "What the cat says, as a list with one line for each copy.",
    },
    {
      name: "sorry",
      default: "Oops, couldn’t copy",
      description: "What the cat says when copying didn’t work.",
    },
    {
      name: "copy",
      description:
        "Does the copying instead of the clipboard, such as copying an image. Return false if it didn’t work.",
    },
    { name: "paused", default: "false", description: "Holds the cat still." },
    { name: "disabled", description: "Turns the button off." },
    { name: "className", description: "Classes for the button. React only." },
    {
      name: "style",
      description: "Styles for the button. Font size scales all of it, cat included. React only.",
    },
  ],
  notes: [
    "Keep the text short, because the button is as wide as its text plus the cat. For something long, show a short label and put the full text in value.",
    "The tail hangs below the button and the bubble can reach past its left side, so leave some empty space around it.",
    "The row follows the colour of the text: it’s dark when the text is light, and light when the text is dark.",
    "If copying isn’t allowed, the cat drops the paper and says so.",
    "Space and Enter work from the keyboard. Screen readers hear what the cat says.",
    "With reduced motion turned on, the cat sits still, and the copy appears in its paws at once.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { CopycatButton } from "@/components/ui/copycat-button";

<CopycatButton
  value=${jsxAttribute(String(v.value))}${v.show === SHOW ? "" : `\n  resetAfter={${Math.round(Number(v.show) * 1000)}}`}
  onCopied={(value) => console.log("Copied", value)}
/>`,
    html: (
      v,
      source,
    ) => `<button id="copycat-button" type="button" aria-label="Copy ${htmlText(String(v.value))}">
  <code>${htmlText(String(v.value))}</code>
  <canvas aria-hidden="true"></canvas>
</button>
<span id="copycat-status" role="status"></span>

<style>
  #copycat-button { position: relative; display: inline-flex; align-items: center; box-sizing: border-box; margin: 24px 24px 72px; height: 9.2222em; padding: 4.5556em 10.3333em 0 1.7778em; border: 0; background: none; color: inherit; font: 18px/1 sans-serif; white-space: nowrap; outline: none; cursor: pointer; touch-action: manipulation; user-select: none; -webkit-user-select: none }
  #copycat-button > code { font-size: inherit; font-weight: 500; opacity: 0 }
  #copycat-button > canvas { position: absolute; max-width: none; pointer-events: none }
  #copycat-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
</style>

<script type="module">
${source}

mountCopycatButton(document.getElementById("copycat-button"), {${v.show === SHOW ? "" : `\n  resetAfter: ${Math.round(Number(v.show) * 1000)},`}
  onCopied: (value) => console.log("Copied", value),
});
</script>`,
  },
};
