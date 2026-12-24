import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const ITEM = "Holiday photos";
const SECONDS = 7;

export const undoOrGone: ComponentEntry = {
  slug: "undo-or-gone",
  name: "Undo or gone",
  description:
    "An undo notice where two words share one line. Every second, GONE pushes a little and UNDO gets thinner. The size of UNDO is the time you have left.",
  teaser: "GONE pushes UNDO off the line, a little every second. Press it while you can.",
  keywords:
    "toast snackbar delete remove restore countdown timer notification message trash typography text letters variable width push cmd z",
  kind: "undo toast",
  group: "lists",
  about:
    "A notice for after something is deleted, with time to change your mind. The button is the timer: it’s big while there’s plenty of time and gone when it’s too late, so there’s no small bar or number to watch.",
  fits: [
    { where: "Mail and messages", how: "Undo a deleted chat, or a mail that was just sent." },
    { where: "Photo and file apps", how: "Bring back an album before it’s really gone." },
    { where: "Task and note apps", how: "Skip the “Are you sure?” window, and offer this after." },
    { where: "Admin pages", how: "Give people a moment before a record is removed." },
  ],
  controls: [
    { key: "item", label: "What was deleted", type: "text", value: ITEM, maxLength: 32 },
    {
      key: "seconds",
      label: "Seconds to undo",
      type: "range",
      value: SECONDS,
      min: 3,
      max: 15,
      step: 1,
    },
  ],
  props: [
    {
      name: "item",
      required: true,
      description:
        "The name of what was removed. Another name starts the notice again. In HTML, this is the data-item element.",
    },
    {
      name: "duration",
      default: "7000",
      description: "How long people can undo it, in milliseconds.",
    },
    { name: "onUndo", description: "Called when it’s undone. Put the item back here." },
    {
      name: "onExpire",
      description: "Called when the time is up. Really delete the item here.",
    },
    {
      name: "onClose",
      description: "Called when the last movement is over. Take the notice off the page here.",
    },
    {
      name: "shortcut",
      default: "true",
      description: "⌘Z and Ctrl Z undo it as well, except while someone is typing.",
    },
    {
      name: "pale",
      default: "#34343A",
      description:
        "The colour of GONE while it pushes. With dark text around it, the default is #D4D4DA.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "Hide the item at once, but only delete it in onExpire. If the page is closed before that, nothing has been deleted.",
    "While the mouse, a finger or the keyboard focus is on UNDO, the time stands still. It also waits while the tab is in the background.",
    "If something else is removed in the meantime, delete the first item for good yourself, and pass the new name.",
    "The two words are drawn and always in English. The name above them uses your font.",
    "It takes the colour of the text around it, on a light or a dark page.",
    "It’s as wide as its place, up to 520 pixels, and 180 pixels high.",
    "Screen readers hear what was deleted, and whether it was restored.",
    "With reduced motion turned on, the letters change width without swinging or leaning.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { UndoOrGone } from "@/components/ui/undo-or-gone";

// removed is what was just deleted, or null.
{removed && (
  <UndoOrGone
    item=${v.item === ITEM ? "{removed.name}" : jsxAttribute(String(v.item))}${v.seconds === SECONDS ? "" : `\n    duration={${Number(v.seconds) * 1000}}`}
    onUndo={() => restore(removed)}
    onExpire={() => deleteForGood(removed)}
    onClose={() => setRemoved(null)}
  />
)}`,
    html: (v, source) => `<div id="undo-or-gone">
  <span role="status"></span>
  <div data-item aria-hidden="true">${htmlText(String(v.item))}</div>
  <button type="button"></button>
</div>

<style>
  #undo-or-gone { position: relative; max-width: 520px; margin: 40px }
  #undo-or-gone [role="status"] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
  #undo-or-gone [data-item] { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 600 18px/44px sans-serif; letter-spacing: -0.01em }
  #undo-or-gone button { position: relative; display: block; width: 100%; height: 124px; margin: 12px 0 0; padding: 0; border: 0; border-radius: 8px; outline: none; outline-offset: 10px; background: none; color: inherit; touch-action: manipulation; -webkit-tap-highlight-color: transparent }
</style>

<script type="module">
${source}

const notice = document.getElementById("undo-or-gone");
const stop = mountUndoOrGone(notice, {${v.seconds === SECONDS ? "" : `\n  duration: ${Number(v.seconds) * 1000},`}
  onUndo: () => console.log("Put it back"),
  onExpire: () => console.log("Delete it for good"),
  onClose: () => {
    stop();
    notice.remove();
  },
});
</script>`,
  },
};
