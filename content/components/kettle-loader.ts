import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const LABEL = "Uploading your photos";

export const kettleLoader: ComponentEntry = {
  slug: "kettle-loader",
  name: "Kettle loader",
  description:
    "A loader for things worth waiting for. The steam writes the real percentage, and at 100 the kettle whistles and pours a glass of chai. It has sound, too.",
  teaser: "Steam writes the percentage. At 100 it whistles and pours the chai.",
  keywords:
    "loading progress bar percentage spinner upload export wait preloader kettle tea chai steam sound audio",
  kind: "loading animation with a percentage",
  group: "waiting",
  about:
    "A progress indicator for waits that take a while. It shows how far along the work is, tells people when it’s ready, and can also run without a number when you don’t know how long it will take.",
  fits: [
    { where: "File and photo uploads", how: "Show the real progress while people wait." },
    { where: "Exports and reports", how: "Keep someone company while a big file is made." },
    { where: "Food, café and recipe apps", how: "The kettle and the chai fit the subject." },
    { where: "AI and video tools", how: "Fill the wait while something is being made." },
  ],
  controls: [
    { key: "label", label: "Words under it", type: "text", value: LABEL, maxLength: 32 },
    {
      key: "seconds",
      label: "Seconds to boil",
      type: "range",
      value: 12,
      min: 4,
      max: 30,
      step: 1,
    },
  ],
  props: [
    {
      name: "progress",
      description:
        "From 0 to 1. Leave it out if you don’t know: it steams, but writes no number. In HTML, set data-progress.",
    },
    {
      name: "label",
      default: "Loading",
      description: "The words under the kettle while it heats up.",
    },
    { name: "doneLabel", default: "Ready", description: "The words once progress is 1." },
    {
      name: "error",
      default: "false",
      description: "Puts the flame out. In HTML, set data-error.",
    },
    {
      name: "errorLabel",
      default: "It didn’t work",
      description: "The words when the flame is out.",
    },
    {
      name: "pour",
      default: "true",
      description: "Pours a glass at the end. Without it, the whistle is the end.",
    },
    {
      name: "sound",
      default: "false",
      description: "Plays the boiling, the whistle and the pouring.",
    },
    {
      name: "onFinish",
      description: "Called after the last bit of animation. The moment to show what was loading.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the outer element. React only." },
    { name: "style", description: "Styles for the outer element. React only." },
  ],
  notes: [
    "It shows the progress you give it. It doesn’t load anything by itself.",
    "The end takes about five and a half seconds after progress reaches 1, or under two without the glass. Wait for onFinish before you take it away.",
    "Browsers only allow sound after a click, a tap or a key, so it stays quiet until then. Give people a way to turn it off.",
    "The sound is made in the browser, so there’s no audio file to load. It stops when the kettle is out of view or the tab is hidden.",
    "Set progress back to a lower number to start again.",
    "The steam is the colour of the text around it, and the number uses its font. The stove is grey when the text is light, and dark when it’s dark.",
    "It’s 360 pixels wide unless you set another width, and it shrinks to fit.",
    "Screen readers hear the words, and can read the percentage.",
    "With reduced motion turned on, only the number changes, and there’s no sound. It ends with a full glass.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { KettleLoader } from "@/components/ui/kettle-loader";

<KettleLoader
  progress={uploaded / total}
  label=${jsxAttribute(String(v.label))}
  doneLabel="Chai is ready"
  sound
  onFinish={() => {
    // Show what was loading.
  }}
/>`,
    html: (v, source) => `<div id="kettle-loader" data-progress="0">
  <div role="progressbar" aria-labelledby="kettle-loader-words" aria-valuemin="0" aria-valuemax="100">
    <canvas aria-hidden="true"></canvas>
  </div>
  <p id="kettle-loader-words" role="status">${htmlText(String(v.label))}</p>
</div>

<style>
  #kettle-loader { width: 360px; max-width: 100%; font: 600 22px/1.3 sans-serif; letter-spacing: -0.02em; text-align: center }
  #kettle-loader canvas { display: block; width: 100%; aspect-ratio: 440 / 470 }
  #kettle-loader p { min-height: 1.3em; margin: 8px 0 0 }
</style>

<script type="module">
${source}

const kettle = document.getElementById("kettle-loader");
mountKettleLoader(kettle, {
  label: ${JSON.stringify(v.label).replaceAll("<", "\\u003c")},
  doneLabel: "Chai is ready",
  sound: true,
  onFinish: () => {
    // Show what was loading.
  },
});

// Call this as it loads, with a number from 0 to 1.
function setProgress(progress) {
  kettle.dataset.progress = progress;
}
</script>`,
  },
};
