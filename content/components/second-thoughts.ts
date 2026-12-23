import type { ComponentEntry } from "@/lib/components";
import { jsxAttribute } from "@/lib/usage";

const HINT = "Delete a note. You can still change your mind.";
const SECONDS = 7;

const NOTE = (id: string, title: string, detail: string) => `    <li data-note="${id}">
      <div><p data-word>${title}</p><p data-word>${detail}</p></div>
      <button type="button" data-delete aria-label="Delete ${title}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10.3 11v5M13.7 11v5" /></svg>
      </button>
    </li>`;

export const secondThoughts: ComponentEntry = {
  slug: "second-thoughts",
  name: "Second thoughts",
  description:
    "A list where delete can be undone. A deleted note crumples into a ball and rolls from note to note towards a bin. Undo it, or catch it, before it drops in.",
  teaser: "Deleted notes roll towards the bin. Catch one to get it back.",
  keywords: "undo delete remove list todo tasks notes trash bin toast restore",
  kind: "undo delete list",
  group: "lists",
  about:
    "A list with a delete button on every row and time to undo. The item isn’t gone at once: people see it on its way to the bin and can bring it back, so you don’t need a window that asks them to confirm.",
  fits: [
    { where: "To-do and note apps", how: "Let people clear a task and change their mind." },
    {
      where: "Inboxes and messages",
      how: "Delete a message now, with a few seconds to get it back.",
    },
    {
      where: "Shopping lists and carts",
      how: "Take an item out, and put it back if that was a mistake.",
    },
    {
      where: "File and photo managers",
      how: "Show what’s about to be removed before it really is.",
    },
  ],
  controls: [
    {
      key: "seconds",
      label: "Seconds to undo",
      type: "range",
      value: SECONDS,
      min: 4,
      max: 15,
      step: 1,
    },
    { key: "hint", label: "Words on the bar", type: "text", value: HINT, maxLength: 48 },
  ],
  props: [
    {
      name: "notes",
      required: true,
      description:
        "The list. Each note has an id, a title and, if you like, a detail. React only: the HTML version reads the list on the page.",
    },
    {
      name: "onDelete",
      required: true,
      description:
        "Called when a ball drops into the bin. Delete the note for real here, and take it out of the list. React gets the note, HTML its id.",
    },
    { name: "onUndo", description: "Called when a note is put back, the same way as onDelete." },
    {
      name: "duration",
      default: String(SECONDS * 1000),
      description: "About how long a ball takes to reach the bin, in milliseconds.",
    },
    {
      name: "hint",
      default: HINT,
      description: "The words on the bar when nothing is on its way to the bin.",
    },
    {
      name: "emptyMessage",
      default: "Nothing left.",
      description: "The words on the bar when there are no notes.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "Nothing is deleted until onDelete is called. If someone leaves the page while a ball is still rolling, the note stays.",
    "Grab a ball and let go to put the note back, or drop it into the bin to delete it sooner.",
    "Several notes can roll at once. Undo brings back the last one first.",
    "A note that has been crumpled keeps its creases.",
    "Leave about 60 pixels free above it, because a ball can bounce over the first note.",
    "Notes are written in Shantell Sans if your page loads that font, and in a rounded system font if it doesn’t.",
    "The bar and the bin follow the colour of the text: they’re grey when the text is light, and dark purple when it’s dark.",
    "With a keyboard, deleting a note moves you to Undo, and undoing takes you back to the note. Screen readers hear both.",
    "With reduced motion turned on, nothing rolls. The ball waits over the bin until the time is up.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { useState } from "react";
import { SecondThoughts } from "@/components/ui/second-thoughts";

export function Notes() {
  const [notes, setNotes] = useState([
    { id: "1", title: "Make the logo bigger", detail: "Third time this week" },
    { id: "2", title: "Learn to centre a div", detail: "By Friday" },
  ]);
  return (
    <SecondThoughts
      notes={notes}${v.seconds === SECONDS ? "" : `\n      duration={${Number(v.seconds) * 1000}}`}${v.hint === HINT ? "" : `\n      hint=${jsxAttribute(String(v.hint))}`}
      onDelete={(note) => {
        // Delete it on your server here too.
        setNotes((now) => now.filter((one) => one.id !== note.id));
      }}
    />
  );
}`,
    html: (v, source) => `<div id="second-thoughts" tabindex="-1">
  <ul>
${NOTE("1", "Make the logo bigger", "Third time this week")}
${NOTE("2", "Learn to centre a div", "By Friday")}
  </ul>
  <div data-bar>
    <p></p>
    <button type="button" data-undo hidden>Undo</button>
  </div>
  <canvas aria-hidden="true"></canvas>
  <span role="status"></span>
</div>

<style>
  #second-thoughts { position: relative; width: 600px; max-width: 100%; min-height: 360px; margin-top: 60px; container-type: inline-size; overflow-x: clip; font: 500 17px/1.4 sans-serif; outline: none }
  #second-thoughts ul { margin: 0; padding: 0; list-style: none }
  #second-thoughts :is(li, [data-bar]) { position: absolute; left: 0; top: 0; display: flex; align-items: center; gap: min(12px, 2cqi); box-sizing: border-box; width: calc(100% - 68px); height: 64px; will-change: transform }
  #second-thoughts li { padding: 0 6px 0 clamp(28px, 23px + 1.5cqi, 32px); background-repeat: no-repeat; font-family: "Shantell Sans", ui-rounded, system-ui, sans-serif; filter: drop-shadow(0 3px 4px rgba(33, 16, 50, 0.2)) }
  #second-thoughts li > div, #second-thoughts [data-bar] p { flex: 1; min-width: 0 }
  #second-thoughts p { overflow: hidden; margin: 0; text-overflow: ellipsis; white-space: nowrap }
  #second-thoughts [data-word] { font-size: clamp(17px, 14px + 1cqi, 20px); font-weight: 700; line-height: 24px; letter-spacing: -0.03em }
  #second-thoughts [data-word] + [data-word] { font-size: clamp(14px, 12.8px + 0.37cqi, 15px); font-weight: 500; line-height: 20px; letter-spacing: -0.02em; opacity: 0.85 }
  #second-thoughts [data-delete] { display: grid; place-items: center; flex: none; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer }
  #second-thoughts [data-delete]:hover { background: rgba(0, 0, 0, 0.08) }
  #second-thoughts svg { width: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round }
  #second-thoughts [data-bar] { padding: 0 10px 0 20px; border-radius: 16px; transition: background-color 0.3s, color 0.3s }
  #second-thoughts [data-undo] { flex: none; min-height: 44px; padding: 0 clamp(14px, 11px + 1.5cqi, 20px); border: 0; border-radius: 12px; font: inherit; font-weight: 700; cursor: pointer }
  #second-thoughts canvas { position: absolute; left: 0; top: -60px; width: 100%; pointer-events: none }
  #second-thoughts [role="status"] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
  #second-thoughts [hidden] { display: none }
</style>

<script type="module">
${source}

const list = document.getElementById("second-thoughts");
mountSecondThoughts(list, {${v.seconds === SECONDS ? "" : `\n  duration: ${Number(v.seconds) * 1000},`}${v.hint === HINT ? "" : `\n  hint: ${JSON.stringify(v.hint)},`}
  onDelete: (id) => {
    // Delete it on your server here too.
    list.querySelector(\`[data-note="\${id}"]\`).remove();
  },
});
</script>`,
  },
};
