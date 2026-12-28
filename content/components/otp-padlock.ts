import type { ComponentEntry } from "@/lib/components";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";
const LENGTH = 6;

const VERIFY = `// Ask your server. Return true if the code is right.
    const answer = await fetch("/api/verify", { method: "POST", body: code });
    if (answer.status >= 500) throw new Error("Could not check the code");
    return answer.ok;`;

export const otpPadlock: ComponentEntry = {
  slug: "otp-padlock",
  name: "OTP padlock",
  description:
    "A field for a one-time code, as number wheels on a 3D padlock. Paste the code and the wheels spin into place one by one. The right code pops the shackle, and a wrong one rattles the lock.",
  teaser: "Your code spins the wheels of a padlock. The right one pops it open.",
  keywords:
    "otp padlock combination lock number wheels dial shackle unlock security 3d three webgl one-time code pin passcode verification verify login sign in 2fa two-factor vault safe private",
  kind: "OTP input",
  group: "accounts",
  about:
    "For the moment when a code unlocks something: an account, a vault, a private page. People type or paste the code, let the phone fill it in, or roll the wheels by hand like on a real lock.",
  fits: [
    { where: "Two-factor sign-in", how: "Ask for the code from an app or a message." },
    { where: "Password managers and vaults", how: "Unlock what is private with a PIN." },
    { where: "Private pages and early access", how: "Let people in with a code you gave them." },
    { where: "Games and escape rooms", how: "Hide a code, and let people try it by hand." },
  ],
  controls: [
    { key: "length", label: "Numbers", type: "range", value: LENGTH, min: 4, max: 8, step: 1 },
  ],
  props: [
    {
      name: "onComplete",
      required: true,
      description:
        "Gets the code once every wheel has a number. Return true, or a promise of true, to open the lock. Throw if it couldn’t be checked.",
    },
    { name: "onOpen", description: "Called when the shackle is up." },
    {
      name: "length",
      default: String(LENGTH),
      description: "How many numbers the code has, from 4 to 8. A new length starts again.",
    },
    {
      name: "sound",
      default: "true",
      description: "Clicks, a rattle and a clunk. They start after the first click or key.",
    },
    {
      name: "children",
      description:
        "Stays at the bottom until the lock is open, such as a “Send again” button. In HTML, use a data-more element.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "It doesn’t send or check codes. Do both on your server, and limit how often people can try.",
    "It’s one real input, so pasting works, and phones can offer the code from a message.",
    "With a keyboard, left and right go from wheel to wheel, and up and down turn one. After that, it checks by itself, or at once with Enter.",
    "A finger on a wheel turns it. Anywhere else, it scrolls the page.",
    "After a wrong code the wheels go back to their dots, and people can try again.",
    "Press the open lock, or “Lock again”, to close it.",
    "Screen readers hear how many numbers are in, that the code is checked, and whether it worked.",
    "With reduced motion turned on, wheels and shackle are at their new place at once.",
    "Without 3D, it’s a plain field that works the same way.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { OtpPadlock } from "@/components/ui/otp-padlock";

export default function Example() {
  return (
    <OtpPadlock${Number(v.length) === LENGTH ? "" : `\n      length={${v.length}}`}
      onComplete={async (code) => {
        ${VERIFY.replaceAll("\n", "\n    ")}
      }}
      onOpen={() => location.assign("/home")}
    />
  );
}`,
    html: (v, source) => `<div id="otp-padlock"></div>

<style>
  #otp-padlock { position: relative; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #B9B7B4; color: #141210; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

mountOtpPadlock(document.getElementById("otp-padlock"), {${Number(v.length) === LENGTH ? "" : `\n  length: ${v.length},`}
  onComplete: async (code) => {
    ${VERIFY}
  },
  onOpen: () => location.assign("/home"),
});
</script>`,
  },
};
