import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const MESSAGE = "This page doesn’t exist.";
const LINK = "Pull the zero open and walk home";
const SECONDS = 3;

export const notFoundTunnel: ComponentEntry = {
  slug: "not-found-tunnel",
  name: "Not found tunnel",
  description:
    "A 404 page where the zero is a tunnel. Pull it open and walk through five more zeros, each one a paper landscape at another hour of the night, until you’re home.",
  teaser: "Pull the zero open, and walk through the night to the homepage.",
  keywords:
    "error 404 page not found missing broken link paper cut layers parallax landscape night mountains drag zoom portal transition",
  kind: "interactive 404 page",
  group: "sites",
  about:
    "A full-screen “page not found” design for a website, with a way out that people want to try. Pull the zero sideways or press the link, and you’re walked back to the homepage. Put a picture of your homepage at the end, and the walk ends in it without a cut.",
  fits: [
    {
      where: "Portfolios and studio sites",
      how: "Show some craft on a page most people leave plain.",
    },
    {
      where: "Travel and outdoor sites",
      how: "A walk through mountains and forests fits the subject.",
    },
    { where: "Story and book sites", how: "Turn a lost page into a small journey." },
    { where: "Next.js apps", how: "Use it as the not-found page of the whole app." },
  ],
  controls: [
    { key: "message", label: "Message", type: "text", value: MESSAGE, maxLength: 40 },
    { key: "link", label: "Words on the link", type: "text", value: LINK, maxLength: 36 },
    {
      key: "seconds",
      label: "Seconds to walk home",
      type: "range",
      value: SECONDS,
      min: 2,
      max: 6,
      step: 0.1,
    },
  ],
  props: [
    { name: "href", default: "/", description: "Where home is." },
    {
      name: "home",
      description:
        "What people see through the zero. Give it your homepage, or a picture of it. Without this, it’s the word Home.",
    },
    {
      name: "onHome",
      description:
        "Called when people have arrived. Without this, the browser goes to href. Use it to go there with your router.",
    },
    { name: "message", default: MESSAGE, description: "The line at the bottom." },
    { name: "linkLabel", default: LINK, description: "The words on the link next to it." },
    {
      name: "duration",
      default: "3000",
      description: "How long the walk home takes, in milliseconds.",
    },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole screen. React only." },
    {
      name: "style",
      description: "Styles for the whole screen, such as its height or font. React only.",
    },
  ],
  notes: [
    "It’s made for a whole page. In Next.js, use it in app/not-found.tsx. Here it starts again when you arrive, so you stay on this page.",
    "Pull the zero to the side, or press the link. On a phone, swiping up and down still scrolls the page.",
    "Both links are real links. They work with a keyboard, and open in a new tab when people ask for that.",
    "What you give as home is only a picture during the walk. It can’t be clicked until the real page is there.",
    "It rests while it’s off the screen.",
    "Screen readers get the message and the links, and skip the drawing.",
    "With reduced motion turned on, there’s no walk. The page only gives way to home.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { NotFoundTunnel } from "@/components/ui/not-found-tunnel";

export default function NotFound() {
  return (
    <NotFoundTunnel
      href="/"${v.message === MESSAGE ? "" : `\n      message=${jsxAttribute(String(v.message))}`}${v.link === LINK ? "" : `\n      linkLabel=${jsxAttribute(String(v.link))}`}${v.seconds === SECONDS ? "" : `\n      duration={${Math.round(Number(v.seconds) * 1000)}}`}
    />
  );
}`,
    html: (v, source) => `<section id="not-found-tunnel">
  <h1>404. ${htmlText(String(v.message))}</h1>
  <div data-light aria-hidden="true" inert>
    <div data-home>
      <!-- Put a picture of your homepage here. -->
      <div data-word>Home</div>
    </div>
  </div>
  <a data-zero href="/" draggable="false" aria-label="Go back home"></a>
  <p>
    ${htmlText(String(v.message))}
    <a href="/">${htmlText(String(v.link))}</a>
  </p>
</section>

<style>
  body { margin: 0 }
  #not-found-tunnel { position: relative; box-sizing: border-box; width: 100%; height: 100vh; height: 100dvh; overflow: hidden; container-type: size; background: #0B0920; color: #EDEBE8; font-family: sans-serif }
  #not-found-tunnel h1 { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
  #not-found-tunnel [data-light] { position: absolute; inset: 0; overflow: hidden; background: linear-gradient(180deg, #FFE9C2, #FFC36B 45%, #FF9A3D) }
  #not-found-tunnel [data-home] { position: absolute; inset: 0; will-change: transform }
  #not-found-tunnel [data-word] { display: grid; place-items: center; height: 100%; color: #fff; font-size: min(24cqw, 44cqh); font-weight: 900; line-height: 1; letter-spacing: -0.05em }
  #not-found-tunnel [data-zero] { position: absolute; border-radius: 40px; outline: none; outline-offset: 6px; cursor: ew-resize; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
  #not-found-tunnel p { position: absolute; left: 0; right: 0; bottom: max(6cqh, 16px); margin: 0; padding: 0 24px; color: #C9C6C1; font-size: clamp(16px, 13px + 1cqw, 20px); font-weight: 500; line-height: 1.5; text-align: center; opacity: 0 }
  #not-found-tunnel p a { color: #FFFFFF; display: inline-block; font-weight: 600; text-decoration: underline 2px rgba(255, 255, 255, 0.35); text-underline-offset: 5px; outline: none; outline-offset: 4px }
</style>

<script type="module">
${source}

mountNotFoundTunnel(document.getElementById("not-found-tunnel"), {${v.seconds === SECONDS ? "" : `\n  duration: ${Math.round(Number(v.seconds) * 1000)},\n`}});
</script>`,
  },
};
