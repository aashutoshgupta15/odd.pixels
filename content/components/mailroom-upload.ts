import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const TITLE = "Drop a file to post it";
const MAX = 10;
/** Keep the same as the version in package.json. */
const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0";

/** Sends the file and reports how far it is, which fetch can’t do. */
const send = (
  types: boolean,
) => `const send = (file${types ? ": File" : ""}, { onProgress, signal }${types ? ": { onProgress: (share: number) => void; signal: AbortSignal }" : ""}) =>
  new Promise${types ? "<void>" : ""}((done, fail) => {
    const request = new XMLHttpRequest();
    request.upload.onprogress = (e) => onProgress(e.loaded / e.total);
    request.onload = () =>
      request.status < 400 ? done() : fail(new Error("The server didn’t take it."));
    request.onerror = () => fail(new Error("The connection dropped."));
    signal.addEventListener("abort", () => request.abort());
    request.open("POST", "/api/upload");
    request.send(file);
  });`;

export const mailroomUpload: ComponentEntry = {
  slug: "mailroom-upload",
  name: "Mailroom upload",
  description:
    "A file upload in 3D. Your file is wrapped in brown paper, weighed, stamped and carried to a letterbox, and it comes back if something goes wrong.",
  teaser: "Your file is wrapped, weighed, stamped and posted.",
  keywords: "file drop dropzone drag progress parcel mail letterbox 3d three input form",
  controls: [
    { key: "title", label: "Words before a file", type: "text", value: TITLE, maxLength: 32 },
    {
      key: "max",
      label: "Largest file, in MB",
      type: "range",
      value: MAX,
      min: 1,
      max: 50,
      step: 1,
    },
  ],
  props: [
    {
      name: "onUpload",
      required: true,
      description:
        "Sends the file. It gets the file, onProgress to call with a number from 0 to 1, and a signal that says when someone cancels. Reject if it fails, and the error’s message is shown.",
    },
    {
      name: "onDone",
      description: "Runs when the parcel is in the letterbox, and gives you the file.",
    },
    {
      name: "accept",
      description:
        "Which files it takes, such as image/*,.pdf. It works like on a file input, and dropped files are checked too.",
    },
    { name: "maxSize", description: "The largest file it takes, in bytes." },
    {
      name: "title",
      default: TITLE,
      description: "The words before there is a file. In HTML, this is the data-title element.",
    },
    {
      name: "hint",
      description:
        "A smaller line under the title, such as what kinds of files you take. In HTML, this is the data-note element.",
    },
    {
      name: "pick",
      description:
        "Gets a file some other way than the browser’s own window, such as from your media library.",
    },
    {
      name: "paused",
      default: "false",
      description: "Holds the scene still. An upload carries on.",
    },
    { name: "color", default: "#fc4c01", description: "The main button. React only." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element, such as its width. React only." },
  ],
  notes: [
    "It doesn’t send anything by itself. Do that in onUpload, and check the file again on your server.",
    "The preview above only pretends. The file you choose stays on your device.",
    "It takes one file at a time. A photo is printed on the page and on its own postage stamp.",
    "If the upload fails, the parcel comes back marked Return to sender, with buttons to send it again or bin it.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view, so it doesn’t hold up the rest of the page.",
    "Everything works from the keyboard with the buttons. Screen readers hear each step, and can read the percentage.",
    "With reduced motion turned on, it skips the wrapping, the stamps and the paper plane. The parcel still moves, because that’s the progress.",
    "Where 3D isn’t available, the words and the buttons still do the whole job.",
  ],
  usage: {
    react: (v) => `"use client";

import { MailroomUpload } from "@/components/ui/mailroom-upload";

${send(true)}

export function Upload() {
  return (
    <MailroomUpload${v.title === TITLE ? "" : `\n      title=${jsxAttribute(String(v.title))}`}
      maxSize={${v.max} * 1_000_000}
      onUpload={send}
      onDone={(file) => console.log("Posted", file.name)}
    />
  );
}`,
    html: (v, source) => `<div id="mailroom-upload" tabindex="-1">
  <div data-scene aria-hidden="true"></div>
  <div>
    <div>
      <div data-title>${htmlText(String(v.title))}</div>
      <div data-note></div>
    </div>
    <button type="button" data-do="choose">Choose a file</button>
    <button type="button" data-do="cancel" hidden>Cancel</button>
    <button type="button" data-do="bin" hidden>Bin it</button>
    <button type="button" data-do="again" hidden>Send again</button>
    <button type="button" data-do="next" hidden>Send another</button>
  </div>
  <div role="progressbar" aria-valuemin="0" aria-valuemax="100" hidden></div>
  <span role="status"></span>
  <input type="file" hidden>
</div>

<style>
  #mailroom-upload { position: relative; box-sizing: border-box; width: 680px; max-width: 100%; font: 16px/1.4 sans-serif; outline: none }
  #mailroom-upload > [data-scene] { position: relative; aspect-ratio: 16 / 9 }
  #mailroom-upload > [data-scene] + div { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 56px }
  #mailroom-upload > [data-scene] + div > div { flex: 1 1 160px; min-width: 0 }
  #mailroom-upload [data-title] { overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap }
  #mailroom-upload [data-note] { font-variant-numeric: tabular-nums; opacity: 0.8 }
  #mailroom-upload button { padding: 0 20px; border: 0; background: #fc4c01; color: #000; font: inherit; font-weight: 500; line-height: 44px; cursor: pointer }
  #mailroom-upload button:is([data-do="cancel"], [data-do="bin"]) { padding: 0 12px; background: none; color: inherit; text-decoration: underline; text-underline-offset: 5px }
  #mailroom-upload > :is([role="status"], [role="progressbar"]) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
  #mailroom-upload [hidden] { display: none }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}/build/three.module.js", "three/examples/": "${THREE}/examples/" } }
</script>

<script type="module">
${source}

${send(false)}

mountMailroomUpload(document.getElementById("mailroom-upload"), {
  maxSize: ${v.max} * 1_000_000,
  onUpload: send,
  onDone: (file) => console.log("Posted", file.name),
});
</script>`,
  },
};
