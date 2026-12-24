import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const LABEL = "Hold to delete";
const SECONDS = 1.7;

export const holdToDelete: ComponentEntry = {
  slug: "hold-to-delete",
  name: "Hold to delete",
  description:
    "A delete button that gets swallowed by a black hole. Hold it and it falls apart into thousands of grains, which race around your finger. Let go and they all fly back. Hold on and it blows up, and nothing is left.",
  teaser: "Hold it, and a black hole swallows the button. Let go, and it all flies back.",
  keywords:
    "button hold long press confirm remove trash destroy black hole space particles grains sand dust disintegrate explosion explode webgl shader",
  kind: "black hole delete button",
  group: "lists",
  about:
    "A press-and-hold button for things that can’t be undone. The longer people hold, the more of the button is gone, so they see what is about to happen and can still let go. It waits for your server too: if deleting fails, the grains come back as “Try again”.",
  fits: [
    {
      where: "Danger zones in settings",
      how: "Make closing an account feel as final as it is.",
    },
    { where: "Developer tools", how: "Guard the button that removes a project or a database." },
    { where: "Games and space apps", how: "Delete a save, a ship or a whole galaxy." },
    { where: "File and photo apps", how: "Empty the bin without an “Are you sure?” window." },
  ],
  controls: [
    { key: "label", label: "Words", type: "text", value: LABEL, maxLength: 18 },
    {
      key: "seconds",
      label: "Seconds to hold",
      type: "range",
      value: SECONDS,
      min: 0.7,
      max: 4,
      step: 0.1,
    },
  ],
  props: [
    {
      name: "onDelete",
      description:
        "Called when the button has been held long enough. If it returns a promise, the black hole waits for it. If the promise fails, the button comes back.",
    },
    {
      name: "onGone",
      description:
        "Called when the last grain has burned out. A good moment to take the item out of your list.",
    },
    {
      name: "label",
      default: LABEL,
      description: "The words on the button. In HTML, this is the span.",
    },
    { name: "hold", default: "1700", description: "How long to hold, in milliseconds." },
    {
      name: "resetAfter",
      description:
        "Brings the button back this many milliseconds after the explosion. Leave it out to keep the space empty.",
    },
    {
      name: "hints",
      default: "Keep holding, Press again to delete, Try again",
      description:
        "What it says after a short tap (hold), to screen readers (again) and after a failure (failed).",
    },
    {
      name: "doneLabel",
      default: "Deleted",
      description: "What screen readers hear once it’s gone.",
    },
    { name: "color", default: "#27272A", description: "The button. On a light page, try #E9E9EC." },
    { name: "ink", default: "#FAFAFA", description: "The words. On a light page, try #18181B." },
    { name: "disabled", description: "Turns the button off." },
    { name: "className", description: "Classes for the button. React only." },
    { name: "style", description: "Styles for the button, such as another font size. React only." },
  ],
  notes: [
    "Give it empty space, because the grains fly up to 240 pixels away. A container that hides its overflow will cut them off. They never make the page wider.",
    "Letting go early brings every grain back, and nothing is deleted.",
    "Hold Space or Enter to use it from the keyboard. Screen readers press once, then again to confirm.",
    "It’s drawn with WebGL, but only while something happens, so a page can have many of these buttons.",
    "With reduced motion turned on, or without WebGL, a red line fills up instead, and the button fades away.",
    "In HTML, send the button a refresh event after you change the options.",
    "It uses the font around it, and needs no other packages.",
  ],
  usage: {
    react: (v) => `import { HoldToDelete } from "@/components/ui/hold-to-delete";

<HoldToDelete${v.label === LABEL ? "" : `\n  label=${jsxAttribute(String(v.label))}`}${v.seconds === SECONDS ? "" : `\n  hold={${Math.round(Number(v.seconds) * 1000)}}`}
  onDelete={() => console.log("Deleted")}
/>`,
    html: (
      v,
      source,
    ) => `<button id="hold-to-delete" type="button"><span>${htmlText(String(v.label))}</span></button>

<style>
  #hold-to-delete { position: relative; box-sizing: border-box; margin: 240px; height: 64px; padding: 0 32px; border: 0; border-radius: 32px; outline: none; outline-offset: 4px; background: none; color: #FAFAFA; font: 600 20px/1 sans-serif; white-space: nowrap; cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
</style>

<script type="module">
${source}

mountHoldToDelete(document.getElementById("hold-to-delete"), {${v.seconds === SECONDS ? "" : `\n  hold: ${Math.round(Number(v.seconds) * 1000)},`}
  onDelete: () => console.log("Deleted"),
});
</script>`,
  },
};
