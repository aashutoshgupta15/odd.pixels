import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const LABEL = "Swipe to wake the town";
const DONE = "Good morning";
/** Words as they are written in a script on a page. */
const script = (v: string | number) => JSON.stringify(v).replaceAll("<", "\\u003c");

export const swipeToMorning: ComponentEntry = {
  slug: "swipe-to-morning",
  name: "Swipe to morning",
  description:
    "A swipe slider that is a fogged window on a winter night. Pull the squeegee across and time moves with it, until the sun is up over the town. You can also draw in the fog with a finger.",
  teaser: "Wipe the fog off a window, and it turns from night to morning.",
  keywords:
    "swipe slide to unlock start confirm slider button range fog foggy window glass squeegee wipe rain drops snow winter christmas night day sunrise wake alarm onboarding welcome webgl",
  kind: "swipe to unlock slider",
  group: "sites",
  about:
    "A slide-to-confirm control for a good start. The words are written into the fog, and the squeegee shows what to do with them. How far people pull is how late it is: northern lights and snow at one end, birds and a warm sky at the other. Let go early, and the fog comes back.",
  fits: [
    {
      where: "Welcome screens",
      how: "Let people open an app for the first time by wiping it clear.",
    },
    {
      where: "Alarm and sleep apps",
      how: "Swipe to stop the alarm and see the morning come up.",
    },
    { where: "Journals and habit apps", how: "Start the day with one calm movement." },
    { where: "Winter and holiday pages", how: "Hide a greeting or an offer behind the fog." },
  ],
  controls: [
    { key: "label", label: "Words in the fog", type: "text", value: LABEL, maxLength: 28 },
    { key: "doneLabel", label: "Words in the morning", type: "text", value: DONE, maxLength: 20 },
  ],
  props: [
    { name: "onWake", description: "Called when the squeegee is all the way across." },
    {
      name: "label",
      default: LABEL,
      description: "Written into the fog, and read out by screen readers.",
    },
    { name: "doneLabel", default: DONE, description: "Shown on the clear glass." },
    {
      name: "resetAfter",
      description:
        "Fogs the glass up again after this many milliseconds. Leave it out to keep it clear.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element, such as its width. React only." },
  ],
  notes: [
    "It’s up to 640 pixels wide and always 146 high. In a narrow space, the handle gets shorter and the words go on two or three lines.",
    "The arrow keys move the squeegee a little, Page Up and Page Down move it further, and Enter, Space or End goes all the way.",
    "Load the free font Gochi Hand to get the same handwriting. Without it, the window uses Comic Sans or another handwriting font.",
    "It’s drawn with WebGL. A browser without it shows the town and the fog, but no drops.",
    "Leave a little room around it, because the squeegee can stick out of the frame.",
    "With reduced motion turned on, nothing moves by itself: no snow, no birds and no writing hand.",
    "In HTML, send it a refresh event after you change the options.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { SwipeToMorning } from "@/components/ui/swipe-to-morning";

<SwipeToMorning${v.label === LABEL ? "" : `\n  label=${jsxAttribute(String(v.label))}`}${v.doneLabel === DONE ? "" : `\n  doneLabel=${jsxAttribute(String(v.doneLabel))}`}
  onWake={() => console.log("Good morning")}
/>`,
    html: (v, source) => `<div id="swipe-to-morning">
  <div role="slider" tabindex="0" aria-label="${htmlText(String(v.label))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div>
</div>

<style>
  #swipe-to-morning { box-sizing: border-box; width: 100%; max-width: 640px; margin: 40px auto; padding: 9px; border-radius: 73px; background: linear-gradient(#FFFFFF, #EFEBE2 45%, #D3CCBE); box-shadow: 0 1px 0 #FFF inset, 0 -2px 3px rgba(120,104,78,.35) inset, 0 2px 3px rgba(40,34,24,.25), 0 22px 40px -14px rgba(40,34,24,.5); font-family: sans-serif }
  #swipe-to-morning > div { position: relative; height: 128px; border-radius: 64px; outline: none; outline-offset: 13px; background: #C9D6E0; box-shadow: 0 2px 5px rgba(30,30,40,.55), 0 0 0 1px rgba(90,76,54,.35); touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
</style>

<script type="module">
${source}

mountSwipeToMorning(document.getElementById("swipe-to-morning"), {
  label: ${script(v.label)},
  doneLabel: ${script(v.doneLabel)},
  onWake: () => console.log("Good morning"),
});
</script>`,
  },
};
