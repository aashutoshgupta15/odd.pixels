import type { ComponentEntry } from "@/lib/components";
import { jsxAttribute } from "@/lib/usage";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";

export const weak: ComponentEntry = {
  slug: "weak",
  name: "Weak",
  description:
    "A password field that shows how strong the password is with a heavy ball. The ball lies on the word: WEAK is jelly and gives way, OKAY is rubber, and STRONG is steel. Lift the ball and drop it to feel it.",
  teaser: "A heavy ball lies on your password. Weak is jelly, strong is steel.",
  keywords:
    "password strength meter field input sign up signup register account security strong weak checker indicator show hide reveal validation form zxcvbn jelly steel ball physics 3d three webgl",
  kind: "password strength field",
  group: "accounts",
  about:
    "Strength bars are easy to ignore. Here, a weak password can’t carry the ball, and everybody understands that without reading a rule. Below the field, it says in plain words how long the password would hold, and the one thing that would help most.",
  fits: [
    { where: "Sign-up pages", how: "Get people to a better password without a list of rules." },
    { where: "Reset password pages", how: "Make a dull step the one that people remember." },
    { where: "Password managers", how: "Show how strong a new password is." },
    { where: "Security lessons", how: "Let people feel why longer is stronger." },
  ],
  controls: [
    { key: "label", label: "Label", type: "text", value: "New password", maxLength: 24 },
    {
      key: "speed",
      label: "Guesses a second, as zeros after a 1",
      type: "range",
      value: 5,
      min: 1,
      max: 11,
      step: 1,
    },
  ],
  props: [
    { name: "value", required: true, description: "The password." },
    { name: "onChange", description: "Gets the password as somebody types it." },
    {
      name: "rate",
      default: "rateIt",
      description:
        "Says how strong a password is: { bits, hint }. From 42 bits it’s okay, from 60 it’s strong.",
    },
    {
      name: "speed",
      default: "100000",
      description: "How many guesses a second it should hold up against, for the time below it.",
    },
    { name: "label", default: "Password", description: "The label of the field." },
    { name: "name", default: "password", description: "The name of the field in a form." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "The password stays in the browser. The component doesn’t send, save or log it, and neither does this demo.",
    "rateIt is a simple estimate. It knows a few dozen common words, rows like 1234, repeats and years. For real accounts, bring a checker with a big list of leaked passwords, and check on your server too.",
    "With zxcvbn, for example, bits is guesses_log10 times 3.32, and hint is its first suggestion.",
    "Pull at a letter, too. Jelly stretches, steel doesn’t.",
    "It works in a form, and password managers know that the password is a new one.",
    "On a phone, a finger on the ball or a letter moves it, and beside them it scrolls the page.",
    "Everything you need works with a keyboard. The ball is only there to play with. Screen readers hear the strength, the time and the hint.",
    "With reduced motion turned on, the word changes at once and nothing wobbles.",
    "Without 3D, it’s a field with the word in plain letters.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { useState } from "react";
import { Weak } from "@/components/ui/weak";

export default function Example() {
  const [password, setPassword] = useState("");
  return (
    <Weak
      value={password}
      onChange={setPassword}
      speed={1e${v.speed}}
      label=${jsxAttribute(String(v.label))}
    />
  );
}`,
    html: (v, source) => `<div id="weak"></div>

<style>
  #weak { position: relative; isolation: isolate; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #C5EE3C; color: #10190A; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

const box = document.getElementById("weak");
const options = {
  value: "",
  onChange: (value) => {
    options.value = value;
    box.dispatchEvent(new Event("refresh"));
  },
  speed: 1e${v.speed},
  label: ${JSON.stringify(v.label).replaceAll("<", "\\u003c")},
};
mountWeak(box, options);
</script>`,
  },
};
