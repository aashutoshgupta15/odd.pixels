import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const LABEL = "Hold to delete";
const DURATION = 1.8;

export const holdToScribble: ComponentEntry = {
  slug: "hold-to-scribble",
  name: "Hold to scribble",
  description:
    "A delete button drawn by a pencil. Hold it and the pencil scribbles it out, then turns round and rubs it off the page.",
  teaser: "A pencil draws this delete button. Hold it down, and it gets rubbed out.",
  keywords: "button hold press confirm remove trash bin eraser",
  kind: "hold to delete button",
  group: "lists",
  about:
    "A press-and-hold button for actions people shouldn’t take by accident. It asks for a second or two of holding instead of opening an “Are you sure?” window, and letting go early cancels it.",
  fits: [
    { where: "Notes and to-do apps", how: "Delete a note without a pop-up in the way." },
    {
      where: "Account settings",
      how: "Make people hold before they close an account or remove a device.",
    },
    {
      where: "Dashboards and admin panels",
      how: "Guard the buttons that remove a project, a file or a member.",
    },
    {
      where: "Drawing, journal and children’s apps",
      how: "The pencil and the eraser suit anything made by hand.",
    },
  ],
  controls: [
    { key: "label", label: "Words", type: "text", value: LABEL, maxLength: 18 },
    {
      key: "duration",
      label: "Seconds to hold",
      type: "range",
      value: DURATION,
      min: 0.6,
      max: 4,
      step: 0.2,
    },
  ],
  props: [
    { name: "onDelete", description: "Runs once, when the button has been held long enough." },
    {
      name: "label",
      default: LABEL,
      description: "The words on the button. In HTML, this is the span.",
    },
    { name: "duration", default: "1.8", description: "How long to hold, in seconds." },
    {
      name: "resetAfter",
      description:
        "Draws a fresh button after this many milliseconds. Leave it out to stay deleted.",
    },
    {
      name: "drawIn",
      default: "true",
      description: "Lets the pencil draw the button when it first comes into view.",
    },
    {
      name: "doneLabel",
      default: "Deleted",
      description: "What screen readers call the button once it’s gone.",
    },
    { name: "color", default: "#fc4c01", description: "The button, the ring and the tick." },
    {
      name: "ink",
      default: "#eeeeee",
      description: "The bin, the words and the scribble. On a light page, make it dark.",
    },
    { name: "disabled", description: "Turns the button off." },
    { name: "className", description: "Classes for the button. React only." },
    {
      name: "style",
      description:
        "Styles for the button. Font size scales all of it, pencil included. React only.",
    },
  ],
  notes: [
    "Give it empty space on every side, because the pencil moves outside the button. A container that hides its overflow will cut the pencil off.",
    "Letting go early undoes the scribble, and nothing is deleted.",
    "Hold Space or Enter to use it from the keyboard. Screen readers press once, then again to confirm.",
    "It uses the font around it. A handwriting font suits it well.",
    "With reduced motion turned on, there’s no pencil: the button fades while it’s held, and a tick takes its place.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { HoldToScribble } from "@/components/ui/hold-to-scribble";

<HoldToScribble${v.label === LABEL ? "" : `\n  label=${jsxAttribute(String(v.label))}`}${v.duration === DURATION ? "" : `\n  duration={${v.duration}}`}
  onDelete={() => console.log("Deleted")}
  style={{ fontSize: 28 }}
/>`,
    html: (v, source) => `<button id="hold-to-scribble" type="button">
  <span>${htmlText(String(v.label))}</span>
  <canvas aria-hidden="true"></canvas>
</button>

<style>
  #hold-to-scribble { position: relative; margin: 100px; height: 2.2em; padding: 0 0.95em 0 2.25em; border: 0; border-radius: 0.66em; background: none; font: 28px/1 sans-serif; white-space: nowrap; cursor: pointer; touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none }
  #hold-to-scribble > span { opacity: 0 }
  #hold-to-scribble > canvas { position: absolute; width: 0; height: 0; max-width: none; pointer-events: none }
</style>

<script type="module">
${source}

mountHoldToScribble(document.getElementById("hold-to-scribble"), {${v.duration === DURATION ? "" : `\n  duration: ${v.duration},`}
  onDelete: () => console.log("Deleted"),
});
</script>`,
  },
};
