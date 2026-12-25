import type { ComponentEntry } from "@/lib/components";
import { htmlText, jsxAttribute } from "@/lib/usage";

const MESSAGE = "This page doesn’t exist.";
const LINK = "Pull the zero down and drop home";
const SECONDS = 2.2;

export const notFoundDrop: ComponentEntry = {
  slug: "not-found-drop",
  name: "Not found drop",
  description:
    "A 404 page where you’re on floor 404 and home is on floor 0. Pull the zero down until it’s longer than the page, and fall through it, floor by floor, to the homepage.",
  teaser: "You’re on floor 404. Pull the zero down, and fall home to floor 0.",
  keywords:
    "error 404 page not found missing broken link retro seventies stripes ribbon elevator floor falling drag counter transition colourful",
  kind: "interactive retro 404 page",
  group: "sites",
  about:
    "A full-screen “page not found” design for a website, drawn as one striped ribbon like the big wall paintings of the seventies. Pull the zero down or press the link, and you fall back to the homepage. Put a picture of your homepage at the end, and the fall ends in it without a cut.",
  fits: [
    {
      where: "Music, event and festival sites",
      how: "Bold stripes and a fast fall suit a loud brand.",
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
    { key: "message", label: "Message", type: "text", value: MESSAGE, maxLength: 40 },
    { key: "link", label: "Words on the link", type: "text", value: LINK, maxLength: 36 },
    {
      key: "seconds",
      label: "Seconds to fall home",
      type: "range",
      value: SECONDS,
      min: 1.5,
      max: 5,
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
      default: "2150",
      description: "How long the fall home takes, in milliseconds.",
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
    "Pull the zero down, or press the link. On a phone, a finger on the zero pulls it, and a finger next to it scrolls the page.",
    "Both links are real links. They work with a keyboard, and open in a new tab when people ask for that.",
    "What you give as home is only a picture during the fall. It can’t be clicked until the real page is there.",
    "It rests while it’s off the screen.",
    "Screen readers get the message and the links, and skip the drawing.",
    "With reduced motion turned on, there’s no fall. The page only gives way to home.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { NotFoundDrop } from "@/components/ui/not-found-drop";

export default function NotFound() {
  return (
    <NotFoundDrop
      href="/"${v.message === MESSAGE ? "" : `\n      message=${jsxAttribute(String(v.message))}`}${v.link === LINK ? "" : `\n      linkLabel=${jsxAttribute(String(v.link))}`}${v.seconds === SECONDS ? "" : `\n      duration={${Math.round(Number(v.seconds) * 1000)}}`}
    />
  );
}`,
    html: (v, source) => `<section id="not-found-drop">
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
  #not-found-drop { position: relative; box-sizing: border-box; width: 100%; height: 100vh; height: 100dvh; overflow: hidden; container-type: size; background: #FFEFD6; color: #2B1145; font-family: sans-serif }
  #not-found-drop h1 { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
  #not-found-drop [data-light] { position: absolute; inset: 0; overflow: hidden; background: #2B5BFF }
  #not-found-drop [data-home] { position: absolute; inset: 0; will-change: transform }
  #not-found-drop [data-word] { display: grid; place-items: center; height: 100%; color: #fff; font-size: min(24cqw, 44cqh); font-weight: 900; line-height: 1; letter-spacing: -0.05em }
  #not-found-drop [data-zero] { position: absolute; border-radius: 40px; outline: none; outline-offset: 6px; cursor: ns-resize; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent }
  #not-found-drop p { position: absolute; left: 0; right: 0; bottom: max(6cqh, 16px); margin: 0; padding: 0 24px; color: #6B4A6E; font-size: clamp(16px, 13px + 1cqw, 20px); font-weight: 500; line-height: 1.5; text-align: center; opacity: 0 }
  #not-found-drop p a { color: #2B1145; display: inline-block; font-weight: 600; text-decoration: underline 2px rgba(0, 0, 0, 0.35); text-underline-offset: 5px; outline: none; outline-offset: 4px }
</style>

<script type="module">
${source}

mountNotFoundDrop(document.getElementById("not-found-drop"), {${v.seconds === SECONDS ? "" : `\n  duration: ${Math.round(Number(v.seconds) * 1000)},\n`}});
</script>`,
  },
};
