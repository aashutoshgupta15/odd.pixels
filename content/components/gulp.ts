import type { ComponentEntry } from "@/lib/components";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";

export const gulp: ComponentEntry = {
  slug: "gulp",
  name: "Gulp",
  description:
    "A file upload that is the word gulp, made of one rubber tube. Feed a file to the open end and it goes down as a lump. Where the lump is, is how much has been uploaded.",
  teaser: "Feed it a file. The lump in the tube is your progress bar.",
  keywords:
    "file upload uploader dropzone drop zone drag and drop progress bar percent cancel retry attachment attach files picker input loading eat swallow tube rubber snake 3d three webgl",
  kind: "file upload with progress",
  group: "waiting",
  about:
    "Waiting for an upload is dull, so this one is worth watching. Big files make big lumps, several go down at once, and a failed one is spat out for another try. The mouth turns away from files it can’t have, before you let go.",
  fits: [
    { where: "File sharing", how: "The one big thing on the page is where the file goes in." },
    { where: "Photo and video apps", how: "Turn a long upload into something to watch." },
    { where: "Support and feedback forms", how: "Take screenshots with a bit of fun." },
    { where: "Launch and campaign pages", how: "Collect entries from people who like to play." },
  ],
  controls: [
    { key: "limit", label: "Limit in MB", type: "range", value: 100, min: 10, max: 500, step: 10 },
  ],
  props: [
    {
      name: "onUpload",
      required: true,
      description:
        "Sends the file and returns a promise. It also gets { progress, signal }: call progress with 0 to 1, and stop when the signal says so.",
    },
    {
      name: "check",
      description:
        "Gives the reason to refuse a file, such as “is too big.”, or nothing. The name of the file goes in front.",
    },
    { name: "onDone", description: "Gets a file as soon as it’s uploaded." },
    {
      name: "samples",
      default: "none",
      description: "Files that lie there from the start: { name, size }. Read once.",
    },
    {
      name: "autoPlay",
      default: "false",
      description: "Eats the first sample by itself, once.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "It doesn’t know your server. onUpload does the sending, and file.file is the file itself.",
    "For progress, send with XMLHttpRequest. fetch can’t say how much of a file has left the browser.",
    "Drop files anywhere on it, press Choose files, or tap a card.",
    "Tap a lump to stop that upload. When onUpload fails, the message of the error is shown after the name.",
    "check decides what people see. Check the size and the kind of a file on your server too.",
    "Uploads go on while the component is out of view. The lump catches up when you’re back.",
    "In this demo nothing is uploaded, also not your own files. The song fails on its first try, to show how that looks.",
    "With a keyboard, Tab goes through the files: Enter uploads one, stops it, or tries it again. Screen readers hear what happens to each file.",
    "With reduced motion turned on, the lumps still move, because they are the progress. Everything else is calm.",
    "Without 3D, the files are plain buttons with their percentages.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { Gulp, type GulpOptions } from "@/components/ui/gulp";

const send: GulpOptions["onUpload"] = ({ file }, { progress, signal }) =>
  new Promise<void>((done, fail) => {
    const request = new XMLHttpRequest();
    request.upload.onprogress = (e) => progress(e.loaded / e.total);
    request.onload = () => (request.status < 300 ? done() : fail(new Error("was refused.")));
    request.onerror = () => fail(new Error("lost the connection."));
    signal.addEventListener("abort", () => request.abort());
    const form = new FormData();
    form.append("file", file!);
    request.open("POST", "/api/upload");
    request.send(form);
  });

export default function Example() {
  return (
    <Gulp
      onUpload={send}
      check={(file) => (file.size > ${v.limit}e6 ? "is too big. The limit is ${v.limit} MB." : null)}
      onDone={(file) => console.log(file.name)}
    />
  );
}`,
    html: (v, source) => `<div id="gulp"></div>

<style>
  #gulp { position: relative; isolation: isolate; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #FF9EBD; color: #5A0A12; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

const send = ({ file }, { progress, signal }) =>
  new Promise((done, fail) => {
    const request = new XMLHttpRequest();
    request.upload.onprogress = (e) => progress(e.loaded / e.total);
    request.onload = () => (request.status < 300 ? done() : fail(new Error("was refused.")));
    request.onerror = () => fail(new Error("lost the connection."));
    signal.addEventListener("abort", () => request.abort());
    const form = new FormData();
    form.append("file", file);
    request.open("POST", "/api/upload");
    request.send(form);
  });

const options = {
  onUpload: send,
  check: (file) => (file.size > ${v.limit}e6 ? "is too big. The limit is ${v.limit} MB." : null),
  onDone: (file) => console.log(file.name),
};
mountGulp(document.getElementById("gulp"), options);
</script>`,
  },
};
