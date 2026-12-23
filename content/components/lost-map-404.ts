import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const TITLE = "This page isn’t on the map";
const BANNER = "Page not found";
const DURATION = 10;
/** Keep the same as the version in package.json. */
const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";

export const lostMap404: ComponentEntry = {
  slug: "lost-map-404",
  name: "Lost map 404",
  description:
    "A page-not-found screen in 3D. A crumpled map opens, a town stands up around a big 404, and a small car drives home through the evening.",
  teaser: "A crumpled map opens into a town, and a small car finds the way home.",
  keywords: "error not found empty town car three webgl",
  kind: "animated 3D 404 page",
  group: "sites",
  about:
    "A full-screen “page not found” design for a website, made with three.js. It turns a dead end into a small scene to play with, and keeps a clear button back to your homepage.",
  fits: [
    {
      where: "Travel, map and delivery sites",
      how: "A lost map and a drive home fit the subject.",
    },
    {
      where: "Portfolios and studio sites",
      how: "Show some craft on a page most people leave plain.",
    },
    {
      where: "Online shops",
      how: "Lead people who followed an old product link back to the shop.",
    },
    { where: "Next.js apps", how: "Use it as the not-found page of the whole app." },
  ],
  controls: [
    { key: "title", label: "Title", type: "text", value: TITLE, maxLength: 40 },
    { key: "banner", label: "On the plane’s banner", type: "text", value: BANNER, maxLength: 24 },
    {
      key: "duration",
      label: "Seconds to drive home",
      type: "range",
      value: DURATION,
      min: 5,
      max: 20,
      step: 1,
    },
  ],
  props: [
    { name: "title", default: TITLE, description: "The heading. In HTML, this is the h1." },
    {
      name: "message",
      default: "Error 404. Don’t worry, we know the way home.",
      description: "The line under it. In HTML, this is the p.",
    },
    { name: "homeHref", default: "/", description: "Where the main button goes." },
    { name: "homeLabel", default: "Take me home", description: "The words on the main button." },
    {
      name: "replayLabel",
      default: "Drive again",
      description: "The words on the button that crumples the map and starts again.",
    },
    {
      name: "banner",
      default: BANNER,
      description:
        "What the plane pulls across the sky, up to 24 characters. It has the letters A to Z, numbers and . ! ? ' - in its pixel alphabet.",
    },
    { name: "duration", default: "10", description: "How long the drive home takes, in seconds." },
    { name: "paused", default: "false", description: "Holds everything still." },
    {
      name: "color",
      default: "#fc4c01",
      description:
        "The main button and the glow of the evening. In HTML, change the button in the CSS too. The map keeps its own colours.",
    },
    { name: "className", description: "Classes for the whole screen. React only." },
    {
      name: "style",
      description: "Styles for the whole screen, such as its height or font. React only.",
    },
  ],
  notes: [
    "It’s made for a whole page. In Next.js, use it in app/not-found.tsx.",
    "Move the pointer to look around, drag to turn the town, and click to throw paper.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view, so it doesn’t hold up the rest of the page.",
    "It rests while it’s off the screen, and draws a little less sharply on a slow device.",
    "Screen readers get the words and the buttons, and skip the scene.",
    "With reduced motion turned on, there’s one still picture of the town, with the car already home.",
    "Where 3D isn’t available, it shows the flat printed map.",
  ],
  usage: {
    react: (v) => `import { LostMap404 } from "@/components/ui/lost-map-404";

export default function NotFound() {
  return (
    <LostMap404${v.title === TITLE ? "" : `\n      title=${jsxAttribute(String(v.title))}`}${v.banner === BANNER ? "" : `\n      banner=${jsxAttribute(String(v.banner))}`}${v.duration === DURATION ? "" : `\n      duration={${v.duration}}`}
      homeHref="/"
    />
  );
}`,
    html: (v, source) => `<section id="lost-map-404">
  <div data-scene aria-hidden="true"></div>
  <header>
    <h1>${htmlText(String(v.title))}</h1>
    <p>Error 404. Don’t worry, we know the way home.</p>
  </header>
  <div>
    <a href="/">Take me home</a>
    <button type="button">Drive again</button>
  </div>
</section>

<style>
  body { margin: 0 }
  #lost-map-404 { position: relative; isolation: isolate; display: flex; flex-direction: column; align-items: center; justify-content: space-between; box-sizing: border-box; min-height: 100vh; min-height: 100dvh; padding: 28px 20px; overflow: hidden; background: #000; color: #eee; font: 16px/1.4 sans-serif; text-align: center; touch-action: pan-y; user-select: none; -webkit-user-select: none }
  #lost-map-404 > [data-scene] { position: absolute; inset: 0; z-index: -1 }
  #lost-map-404 > header { pointer-events: none }
  #lost-map-404 h1 { margin: 0; font-weight: 500; font-size: clamp(24px, 5vw, 52px); line-height: 1.05; letter-spacing: -0.025em }
  #lost-map-404 p { margin: 10px 0 0; opacity: 0.75 }
  #lost-map-404 a { display: inline-block; padding: 0 24px; background: #fc4c01; color: #000; line-height: 48px; text-decoration: none }
  #lost-map-404 button { padding: 0 16px; border: 0; background: none; color: inherit; font: inherit; line-height: 48px; text-decoration: underline; text-underline-offset: 5px; cursor: pointer }
  #lost-map-404 button[hidden] { display: none }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

mountLostMap404(document.getElementById("lost-map-404"), {
  banner: ${JSON.stringify(String(v.banner)).replace(/</g, "\\u003c")},
  duration: ${v.duration},
});
</script>`,
  },
};
