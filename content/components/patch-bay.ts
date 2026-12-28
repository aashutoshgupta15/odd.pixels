import type { ComponentEntry } from "@/lib/components";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";
const APPS = ["Mail", "Chat", "Calendar", "Drive", "Tasks", "Notes", "Forms", "Design"];
const list = (count: number, pad: string) =>
  APPS.slice(0, count)
    .map((name) => {
      const more = name === "Drive" ? ", expired: true" : "";
      return `${pad}{ id: "${name.toLowerCase()}", name: "${name}"${more} },`;
    })
    .join("\n");

export const patchBay: ComponentEntry = {
  slug: "patch-bay",
  name: "Patch bay",
  description:
    "Connect apps with real cables, on a 3D patch bay. Pull a cable from one app to another, or click both. When a login has expired, its plugs hang half out and flicker until someone signs in again.",
  teaser: "Pull a cable from one app to another. Expired logins hang half out.",
  keywords:
    "integrations connections connected apps connect accounts cable plug socket switchboard wires links automation workflow oauth login expired reconnect settings drag drop 3d three webgl",
  kind: "integrations panel",
  group: "accounts",
  about:
    "For the page where people connect their apps. A cable shows at a glance what talks to what, and an expired login looks like what it is: a plug that has come loose. Push it and your sign-in opens.",
  fits: [
    { where: "Integration settings", how: "Connect mail, chat and calendar with each other." },
    { where: "Automation tools", how: "Choose which app sends its events to which." },
    { where: "Account pages", how: "Show which logins have expired, and renew them." },
    { where: "Music and studio apps", how: "Route instruments, effects and speakers." },
  ],
  controls: [{ key: "apps", label: "Apps", type: "range", value: 6, min: 5, max: 8, step: 1 }],
  props: [
    {
      name: "apps",
      required: true,
      description:
        "The apps, each with an id, a name, and expired when its login has run out. Up to eight fit well.",
    },
    {
      name: "links",
      required: true,
      description: "Which apps are connected: a list of pairs of ids.",
    },
    {
      name: "onLinks",
      description:
        "Gets the new list when somebody plugs or unplugs a cable. Pass it back as links.",
    },
    {
      name: "onSignIn",
      description:
        "Gets the id of an app whose loose plug was pushed. Set expired to false when the login works again.",
    },
    {
      name: "sound",
      default: "true",
      description: "Plugs and sockets. They start after the first click or key.",
    },
    {
      name: "children",
      description:
        "Stays at the bottom, such as a button to add an app. In HTML, use a data-more element.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "It doesn’t connect anything itself. It shows your list and tells you what people want to change.",
    "Every app has two sockets, so it can have two cables at once.",
    "Drag from app to app, or click one and then the other. Clicking two connected apps takes their cable away.",
    "Pull a plug out and let go to disconnect. Escape drops the cable in your hand.",
    "If you don’t pass the new list back, the cables go back to how they were.",
    "On a phone, tap one app and then the other. Dragging a tile scrolls the page, and a plug can still be pulled.",
    "With a keyboard, Tab goes from app to app, and Enter takes a cable and plugs it in. Screen readers hear what each app is connected to.",
    "With reduced motion turned on, cables hang still and don’t flicker.",
    "Without 3D, the apps are plain buttons with the same rules.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { useState } from "react";
import { PatchBay, type PatchLink } from "@/components/ui/patch-bay";

const apps = [
${list(Number(v.apps), "  ")}
];

export default function Example() {
  const [links, setLinks] = useState<PatchLink[]>([
    ["mail", "calendar"],
    ["drive", "tasks"],
  ]);
  return (
    <PatchBay
      apps={apps}
      links={links}
      onLinks={setLinks}
      onSignIn={(app) => window.open(\`/login/\${app}\`)}
    />
  );
}`,
    html: (v, source) => `<div id="patch-bay"></div>

<style>
  #patch-bay { position: relative; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #B9B7B4; color: #141210; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

const box = document.getElementById("patch-bay");
const options = {
  apps: [
${list(Number(v.apps), "    ")}
  ],
  links: [
    ["mail", "calendar"],
    ["drive", "tasks"],
  ],
  onLinks: (links) => {
    options.links = links;
    box.dispatchEvent(new Event("refresh"));
  },
  onSignIn: (app) => window.open("/login/" + app),
};
mountPatchBay(box, options);

// When a login works again, change it and send a "refresh" event:
// options.apps = options.apps.map((app) => ({ ...app, expired: false }));
// box.dispatchEvent(new Event("refresh"));
</script>`,
  },
};
