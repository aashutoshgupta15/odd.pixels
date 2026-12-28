import type { ComponentEntry } from "@/lib/components";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";
const CHANNELS = ["Mail", "Chat", "Calls", "Tasks", "Bank", "News"];
const list = (count: number) =>
  CHANNELS.slice(0, count)
    .map((name) => `"${name}"`)
    .join(", ");

export const offTheHook: ComponentEntry = {
  slug: "off-the-hook",
  name: "Off the hook",
  description:
    "Do not disturb, as a 3D telephone. Lift the receiver and it’s quiet: what you miss blinks on the keys. Put it back, the phone rings, and everything you missed is delivered.",
  teaser: "Lift the receiver for some peace. Hang up, and it all comes in.",
  keywords:
    "do not disturb dnd mute notifications notification center silent quiet focus mode snooze telephone phone receiver ring bell toast unread badge count inbox 3d three webgl",
  kind: "do not disturb switch",
  group: "accounts",
  about:
    "For apps that send a lot of notifications. A small moon icon is easy to forget, a receiver next to the phone isn’t. Nothing gets lost while it’s off: every channel counts what waits, and you can look at one without the others.",
  fits: [
    { where: "Chat and team apps", how: "Work for an hour without a message." },
    { where: "Mail and calendar", how: "Hold back alerts during a meeting." },
    { where: "Notification settings", how: "Turn a dull switch into something people remember." },
    { where: "Support tools", how: "Take a break from the queue and catch up after." },
  ],
  controls: [
    { key: "channels", label: "Channels", type: "range", value: 3, min: 3, max: 6, step: 1 },
  ],
  props: [
    { name: "channels", required: true, description: "Up to six names, one for each key." },
    {
      name: "items",
      required: true,
      description:
        "All notifications so far, each with an id, a channel and a text. Add new ones to the end.",
    },
    {
      name: "defaultMuted",
      default: "false",
      description: "Starts with the receiver off the hook.",
    },
    {
      name: "onMute",
      description: "Gets true when the receiver is lifted, and false when it’s back.",
    },
    {
      name: "onDeliver",
      description: "Gets the notifications that are shown now, such as to mark them as seen.",
    },
    {
      name: "sound",
      default: "true",
      description: "The bell and the receiver. They start after the first click or key.",
    },
    {
      name: "children",
      description:
        "Stays at the bottom, such as a button for the settings. In HTML, use a data-more element.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "It doesn’t send or stop any notifications. It shows the ones you give it, or holds them back.",
    "Click the receiver, or drag it off and back onto the hook.",
    "Press a blinking key to get only what came from there, also while the receiver is off.",
    "A notification counts by its id, so the same one is never shown twice.",
    "At most three cards show at once. Each one leaves after a few seconds.",
    "With a keyboard, Tab goes to the receiver and then to the keys. Enter lifts it, hangs up, or presses a key.",
    "With reduced motion turned on, the receiver is there at once and nothing rings or blinks.",
    "Without 3D, it’s a mute button and a button for each channel.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { useState } from "react";
import { OffTheHook, type HookNotice } from "@/components/ui/off-the-hook";

export default function Example() {
  // Add new notifications to the end of this list.
  const [items] = useState<HookNotice[]>([
    { id: 1, channel: "Mail", text: "Your parcel is on its way" },
  ]);
  return (
    <OffTheHook
      channels={[${list(Number(v.channels))}]}
      items={items}
      onMute={(muted) => localStorage.setItem("muted", String(muted))}
    />
  );
}`,
    html: (v, source) => `<div id="off-the-hook"></div>

<style>
  #off-the-hook { position: relative; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #B9B7B4; color: #141210; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

const box = document.getElementById("off-the-hook");
const options = {
  channels: [${list(Number(v.channels))}],
  items: [{ id: 1, channel: "Mail", text: "Your parcel is on its way" }],
  onMute: (muted) => localStorage.setItem("muted", String(muted)),
};
mountOffTheHook(box, options);

// When something new comes in, add it and send a "refresh" event:
// options.items = [...options.items, { id: 2, channel: "Chat", text: "Hello!" }];
// box.dispatchEvent(new Event("refresh"));
</script>`,
  },
};
