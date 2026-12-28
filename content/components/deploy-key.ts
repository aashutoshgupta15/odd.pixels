import type { ComponentEntry } from "@/lib/components";
import { jsxAttribute } from "@/lib/usage";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";
const DONE = "You are live.";
const NAMES = ["Lint", "Types", "Tests", "Build", "Size", "Docs"];
/** The checks of the example, in the middle of a run. */
const list = (count: number, pad: string) =>
  NAMES.slice(0, count)
    .map((name, i) => {
      const state = ["passed", "running"][i] ?? "waiting";
      return `${pad}{ name: "${name}", state: "${state}" },`;
    })
    .join("\n");

export const deployKey: ComponentEntry = {
  slug: "deploy-key",
  name: "Deploy key",
  description:
    "A deploy button that is a real key. A 3D machine cuts one tooth into it for every check that passes. With all its teeth, the key turns the lock and you are live. Before that, it goes in, but it won’t turn.",
  teaser: "Every passed check cuts a tooth. The finished key turns, and you’re live.",
  keywords:
    "deploy button ci cd pipeline status checks build release ship launch progress steps key lock grinder sparks 3d three webgl tests lint retry github actions",
  kind: "deploy button",
  group: "developers",
  about:
    "For the step where several things have to be right before one button works. People see what passed, what runs and what failed, and why they can’t deploy yet. A failed check is a red key that they press to run it again.",
  fits: [
    { where: "CI and deploy pages", how: "Show the checks of a release, and the button for it." },
    { where: "Launch checklists", how: "Cut a tooth for every task that is done." },
    { where: "Setup and onboarding", how: "Let the last step work when all the others are done." },
    { where: "Publishing tools", how: "Go live after spelling, links and images are checked." },
  ],
  controls: [
    { key: "checks", label: "Checks", type: "range", value: 4, min: 3, max: 6, step: 1 },
    { key: "done", label: "Words at the end", type: "text", value: DONE, maxLength: 28 },
  ],
  props: [
    {
      name: "checks",
      required: true,
      description:
        "One to eight checks, each with a name and a state: waiting, running, passed or failed. Pass a new list when something changes.",
    },
    { name: "onDeploy", description: "Called when the key has turned." },
    { name: "onRetry", description: "Gets the name of a failed check that somebody pressed." },
    { name: "done", default: DONE, description: "What it says when the key has turned." },
    {
      name: "sound",
      default: "true",
      description: "The grinder, the caps and the lock. They start after the first click or key.",
    },
    {
      name: "children",
      description:
        "Stays at the bottom, such as a button for a new run. In HTML, use a data-more element.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "It doesn’t run any checks. It shows the states you give it, and tells you when to deploy.",
    "Check on your server too that everything passed. The key is only the picture of it.",
    "Click the key, or drag it into the lock.",
    "When a check that had passed goes back to another state, the machine takes a new blank key.",
    "Short names fit best on the caps. Longer ones get smaller letters.",
    "With a keyboard, Tab goes from check to check and then to the key. Enter presses it. Screen readers hear every state.",
    "With reduced motion turned on, there are no sparks, and a tooth is there at once.",
    "Without 3D, the checks and the key are plain buttons.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { DeployKey, type DeployCheck } from "@/components/ui/deploy-key";

// Take these from the place that runs your checks.
const checks: DeployCheck[] = [
${list(Number(v.checks), "  ")}
];

export default function Example() {
  return (
    <DeployKey
      checks={checks}${v.done === DONE ? "" : `\n      done=${jsxAttribute(String(v.done))}`}
      onRetry={(name) => fetch(\`/api/checks/\${name}\`, { method: "POST" })}
      onDeploy={() => fetch("/api/deploy", { method: "POST" })}
    />
  );
}`,
    html: (v, source) => `<div id="deploy-key"></div>

<style>
  #deploy-key { position: relative; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #B9B7B4; color: #141210; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

const box = document.getElementById("deploy-key");
const options = {
  // Take these from the place that runs your checks.
  checks: [
${list(Number(v.checks), "    ")}
  ],${v.done === DONE ? "" : `\n  done: ${JSON.stringify(v.done)},`}
  onRetry: (name) => fetch("/api/checks/" + name, { method: "POST" }),
  onDeploy: () => fetch("/api/deploy", { method: "POST" }),
};
mountDeployKey(box, options);

// When a check changes, set the new list and send a "refresh" event:
// options.checks = [...];
// box.dispatchEvent(new Event("refresh"));
</script>`,
  },
};
