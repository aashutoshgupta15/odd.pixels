import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const [YES, NO, WHAT, DONE, SECONDS] = ["Delete", "Keep", "this project", "Deleted", 1.3];

export const sentenceDialog: ComponentEntry = {
  slug: "sentence-dialog",
  name: "Sentence dialog",
  description:
    "A confirm dialog where the question is a sentence with a cursor in it, and the answer is an edit. Keep rewrites the verb. Hold Delete, and the sentence is deleted letter by letter.",
  teaser: "The question is a sentence. Hold Delete, and a cursor deletes it.",
  keywords:
    "confirm confirmation modal popup alert are you sure delete remove destructive hold to confirm typewriter typing text warning prompt",
  kind: "confirm dialog",
  group: "lists",
  about:
    "A dialog that asks before something can’t be taken back. Point at an answer and the sentence says what will happen. A dangerous answer has to be held, so nobody deletes a project with one quick click.",
  fits: [
    {
      where: "Project and file apps",
      how: "Ask before a project or a folder is deleted for good.",
    },
    { where: "Account settings", how: "Confirm closing an account or leaving a team." },
    { where: "Editors and forms", how: "Ask before unsaved changes are thrown away." },
    { where: "Subscriptions", how: "Confirm a cancellation, with a clear way back." },
  ],
  controls: [
    { key: "yes", label: "First verb", type: "text", value: YES, maxLength: 12 },
    { key: "no", label: "Other verb", type: "text", value: NO, maxLength: 12 },
    { key: "what", label: "What it’s about", type: "text", value: WHAT, maxLength: 24 },
    { key: "done", label: "When it’s done", type: "text", value: DONE, maxLength: 14 },
    {
      key: "seconds",
      label: "Seconds to hold",
      type: "range",
      value: SECONDS,
      min: 0.7,
      max: 3,
      step: 0.1,
    },
  ],
  props: [
    {
      name: "yes",
      required: true,
      description: "The verb of the question. It’s also on the button.",
    },
    { name: "no", required: true, description: "The other verb, for the harmless answer." },
    { name: "what", required: true, description: "What it’s about, such as “this project”." },
    {
      name: "done",
      required: true,
      description: "What the first verb turns into, such as “Deleted”.",
    },
    { name: "detail", description: "A line below the question." },
    {
      name: "danger",
      default: "false",
      description: "The first verb has to be held. Without this, one click is enough.",
    },
    {
      name: "hold",
      default: "1300",
      description: "How long to hold it, in milliseconds.",
    },
    {
      name: "hint",
      default: "Hold “Delete” until the sentence is gone.",
      description: "Takes the place of the detail when somebody only tapped a dangerous button.",
    },
    { name: "onYes", description: "Called when the first answer is certain. Do it here." },
    {
      name: "onNo",
      description: "Called for the other answer, for Escape, and for a click next to the dialog.",
    },
    {
      name: "onClose",
      description: "Called when everything is gone from the screen. Take the dialog away here.",
    },
    {
      name: "dark",
      description:
        "A dark or a light dialog. Without it, light text around the dialog makes it dark.",
    },
    {
      name: "colors",
      default: '["#FF2458", "#FF7A2B"]',
      description: "The two colours of the cursor and of the first verb.",
    },
    {
      name: "font",
      default: "Fraunces",
      description: "The typeface of the sentence, as a CSS font family.",
    },
    {
      name: "inline",
      default: "false",
      description: "Shows it in its own place on the page, and not on top of everything.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the dialog element. React only." },
    { name: "style", description: "Styles for the dialog element. React only." },
  ],
  notes: [
    "Here it’s shown inside the preview. On your page it opens in the middle of the screen, on top of everything, unless you set inline.",
    "It opens as soon as it’s on the page. Take it away in onClose, about two seconds after the answer.",
    "Let go too early and the sentence types itself back. A tap shows the hint.",
    "The sentence is set in the typeface Fraunces, which is free. Install @fontsource-variable/fraunces and import “@fontsource-variable/fraunces/full.css”, or it uses Georgia.",
    "Long sentences get smaller, so each half stays on one line.",
    "With a keyboard, the first Tab goes to the harmless answer. Hold Enter or Space on the other one. Escape is always the harmless answer.",
    "Screen readers can’t hold a button, so one click from them is enough. They hear the question, the detail and the answer.",
    "With reduced motion turned on, nothing bounces or shakes, but a dangerous answer still has to be held.",
    "It’s a real dialog element, so the page behind it can’t be reached or scrolled while it’s open.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { useState } from "react";
import { SentenceDialog } from "@/components/ui/sentence-dialog";

export function DeleteProject() {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button onClick={() => setAsking(true)}>${/[<>{}&]/.test(`${v.yes}${v.what}`) ? `{${JSON.stringify(`${v.yes} ${v.what}`)}}` : `${v.yes} ${v.what}`}</button>
      {asking && (
        <SentenceDialog
          yes=${jsxAttribute(String(v.yes))}
          no=${jsxAttribute(String(v.no))}
          what=${jsxAttribute(String(v.what))}
          done=${jsxAttribute(String(v.done))}
          detail="This can’t be undone."
          danger${v.seconds === SECONDS ? "" : `\n          hold={${Math.round(Number(v.seconds) * 1000)}}`}
          onYes={() => {
            // Delete it on your server here.
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}`,
    html: (
      v,
      source,
    ) => `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT,WONK@9..144,700,0..100,0..1&display=swap">

<button id="ask" type="button">${htmlText(`${v.yes} ${v.what}`)}</button>

<dialog id="sentence-dialog" role="alertdialog" aria-describedby="sentence-detail" tabindex="-1">
  <div data-card>
    <div data-line aria-hidden="true"><div data-cursor></div></div>
    <div data-foot>
      <p id="sentence-detail" aria-live="polite"></p>
      <div>
        <button type="button" data-no></button>
        <button type="button" data-yes></button>
      </div>
    </div>
  </div>
  <span role="status"></span>
</dialog>

<style>
  #sentence-dialog { position: fixed; inset: 0; width: 100%; max-width: none; height: 100%; max-height: none; margin: 0; padding: 0; border: 0; overflow: hidden; outline: none; background: none; font-family: sans-serif }
  #sentence-dialog [data-card] { position: absolute; left: 50%; top: 50%; overflow: hidden; opacity: 0 }
  #sentence-dialog [data-line] { position: absolute; left: 0; top: 0; pointer-events: none }
  #sentence-dialog [data-cursor] { position: absolute; left: 0; top: 0; border-radius: 99px }
  #sentence-dialog [data-foot] { position: absolute; left: 0; right: 0; bottom: 0; padding: 12px }
  #sentence-dialog [data-foot] > div { display: grid; grid-template-columns: 1fr 1fr; gap: 10px }
  #sentence-dialog p { margin: 0 0 28px; padding: 0 16px; font-size: 17px; line-height: 1.4 }
  #sentence-dialog button { height: 58px; min-width: 0; margin: 0; padding: 0 16px; border: 0; border-radius: 22px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: inherit; font-size: 18px; font-weight: 600; letter-spacing: -0.01em; outline: none; outline-offset: 3px; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
  #sentence-dialog [role="status"] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
</style>

<script type="module">
${source}

const dialog = document.getElementById("sentence-dialog");
document.getElementById("ask").addEventListener("click", () => {
  const stop = mountSentenceDialog(dialog, {
    yes: ${JSON.stringify(v.yes)},
    no: ${JSON.stringify(v.no)},
    what: ${JSON.stringify(v.what)},
    done: ${JSON.stringify(v.done)},
    detail: "This can’t be undone.",
    danger: true,${v.seconds === SECONDS ? "" : `\n    hold: ${Math.round(Number(v.seconds) * 1000)},`}
    onYes: () => console.log("Delete it here"),
    onClose: () => stop(),
  });
});
</script>`,
  },
};
