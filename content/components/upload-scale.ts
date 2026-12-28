import type { ComponentEntry } from "@/lib/components";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";

export const uploadScale: ComponentEntry = {
  slug: "upload-scale",
  name: "Upload scale",
  description:
    "A file upload that weighs. Every file lands on a 3D scale as a block, as big as it is heavy, and the needle swings to the total. Over the limit, the tray tips and the last file slides off.",
  teaser: "Files land as blocks on a scale. Too heavy, and the last one slides off.",
  keywords:
    "file upload dropzone drop zone drag and drop size limit max mb attachment attach files picker input scale weight weigh balance kitchen needle dial 3d three webgl",
  kind: "file upload drop zone",
  group: "waiting",
  about:
    "For uploads with a size limit. Instead of an error after the upload, people see how much room is left while they add files, and which file was too much. Blocks are easy to take off again with one click.",
  fits: [
    { where: "Mail attachments", how: "Show how close the files are to the limit." },
    { where: "Support forms", how: "Let people add photos up to a total size." },
    { where: "Job applications", how: "Collect a CV and a portfolio that aren’t too big." },
    { where: "File sharing", how: "Weigh a parcel of files before it goes out." },
  ],
  controls: [
    { key: "limit", label: "Limit in MB", type: "range", value: 25, min: 5, max: 100, step: 5 },
  ],
  props: [
    { name: "limit", default: "25", description: "The most it carries, in MB." },
    { name: "defaultFiles", default: "none", description: "Files that are on it at first." },
    { name: "onChange", description: "Gets the files that are on the tray, after every change." },
    { name: "onReject", description: "Gets a file that was too much, or not of the right kind." },
    {
      name: "accept",
      default: "every kind",
      description: "The kinds it takes, as for a file input, such as image/*,.pdf.",
    },
    {
      name: "sound",
      default: "true",
      description: "Thuds, as deep as the file is heavy. They start after the first click or key.",
    },
    {
      name: "children",
      description:
        "Stays at the bottom, such as the button that sends the files. In HTML, use a data-more element.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "It doesn’t upload anything. Send the files from onChange when the form is sent, and check their size on your server too.",
    "Drop files anywhere on it, or use the button.",
    "Files are weighed one after another, so people see which one was too much.",
    "Click a block to take the file off again.",
    "accept also counts for files that are dropped, not only for the button.",
    "To empty it after sending, give it a new key in React, or mount it again in HTML.",
    "With a keyboard, Tab goes from block to block, and Enter takes one off. Screen readers hear the total and every file that was too much.",
    "With reduced motion turned on, files are on the tray at once, and one that’s too much disappears.",
    "Without 3D, the files are plain buttons with the same rules.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { useState } from "react";
import { UploadScale } from "@/components/ui/upload-scale";

export default function Example() {
  const [files, setFiles] = useState<File[]>([]);
  const send = () => {
    const form = new FormData();
    for (const file of files) form.append("files", file);
    return fetch("/api/upload", { method: "POST", body: form });
  };
  return (
    <UploadScale limit={${v.limit}} onChange={setFiles}>
      <button type="button" onClick={send} disabled={!files.length}>
        Send
      </button>
    </UploadScale>
  );
}`,
    html: (v, source) => `<div id="upload-scale"></div>

<style>
  #upload-scale { position: relative; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #B9B7B4; color: #141210; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

const box = document.getElementById("upload-scale");
const options = {
  limit: ${v.limit},
  onChange: (files) => console.log(files),
};
mountUploadScale(box, options);
</script>`,
  },
};
