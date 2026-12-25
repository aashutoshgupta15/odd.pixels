import type { ComponentEntry } from "@/lib/components";

const AUTO = 3.4;
const PROJECTS = 8;

export const peekBall: ComponentEntry = {
  slug: "peek-ball",
  name: "Peek ball",
  description:
    "A gallery inside a glass ball. Roll it to look around, and tap a project to go inside. The glass is liquid: it splits into one bubble for each project, and flows together again.",
  teaser: "Your projects inside a glass ball. Roll it, tap it, or split it into bubbles.",
  keywords:
    "gallery portfolio image carousel slider showcase projects sphere glass bubble liquid lens fisheye webgl shader drag work case study",
  kind: "interactive image gallery",
  group: "sites",
  about:
    "An image gallery for a portfolio or a homepage. People roll the ball with a finger or a mouse, and it stops with one project in the middle. A tap goes inside, where the cover fills the box and there’s room for your own text and links.",
  fits: [
    { where: "Portfolios", how: "Let people find your projects by looking around." },
    { where: "Studios and agencies", how: "Open the homepage with your best work." },
    { where: "Music and film", how: "Show covers or posters people can go into." },
    { where: "Shops with a small collection", how: "Give each product its own picture and story." },
  ],
  controls: [
    {
      key: "projects",
      label: "Projects",
      type: "range",
      value: PROJECTS,
      min: 3,
      max: 8,
      step: 1,
    },
    {
      key: "auto",
      label: "Seconds until it rolls by itself",
      type: "range",
      value: AUTO,
      min: 0,
      max: 8,
      step: 0.2,
    },
  ],
  props: [
    {
      name: "items",
      description:
        "Your projects, up to 24. Each has a title, an image and a color such as #FFB300, and can have a note and a page. The page is what people read inside, and can hold links.",
    },
    { name: "label", default: "Projects", description: "What screen readers call the gallery." },
    {
      name: "auto",
      default: "3.4",
      description:
        "Seconds until it rolls on by itself. It stops for good once somebody touches it. 0 turns it off.",
    },
    { name: "onOpenItem", description: "Called with the project when people go into it." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole gallery. React only." },
    {
      name: "style",
      description: "Styles for the whole gallery, such as its height or font. React only.",
    },
  ],
  notes: [
    "Covers look best at 1200 by 800, with the important part in the middle.",
    "Pictures from another domain only show in the ball if that domain allows it (CORS). Until a picture is there, people see its color.",
    "Inside a project, pull the page down to come back out, or press the cross or Escape.",
    "On a phone, a finger on the ball rolls it, and a finger next to it scrolls the page.",
    "With a keyboard, the arrow keys roll the ball, Enter goes inside, and the arrow keys go to the next project from there.",
    "On a slow device it draws fewer pixels, to stay smooth. It rests while it’s off the screen.",
    "Without WebGL 2, people get a plain list of cards.",
    "With reduced motion turned on, nothing rolls or swells. Projects open and close at once.",
    "It needs no other packages.",
  ],
  usage: {
    react: (v) => `import { PeekBall } from "@/components/ui/peek-ball";

const projects = [
  { title: "Mango", note: "Juice bar app", image: "/mango.jpg", color: "#FFB300" },
  { title: "Night bus", note: "Late timetable", image: "/night-bus.jpg", color: "#5B6CFF" },
  {
    title: "Kite day",
    note: "Festival poster",
    image: "/kite-day.jpg",
    color: "#FF4F79",
    page: <a href="/kite-day">Read the whole story</a>,
  },
];

export default function Example() {
  return <PeekBall items={projects}${v.auto === AUTO ? "" : ` auto={${v.auto}}`} style={{ height: "100dvh" }} />;
}`,
    html: (v, source) => `<section id="peek-ball" aria-label="Projects">
  <div>
    <!-- One article for each project. The text in its div is what people read inside. -->
    <article data-color="#FFB300" data-note="Juice bar app">
      <img src="/mango.jpg" alt="" draggable="false">
      <div><h2>Mango</h2><p>Juice bar app</p></div>
    </article>
    <article data-color="#5B6CFF" data-note="Late timetable">
      <img src="/night-bus.jpg" alt="" draggable="false">
      <div><h2>Night bus</h2><p>Late timetable</p></div>
    </article>
    <article data-color="#FF4F79" data-note="Festival poster">
      <img src="/kite-day.jpg" alt="" draggable="false">
      <div><h2>Kite day</h2><p><a href="/kite-day">Read the whole story</a></p></div>
    </article>
  </div>
</section>

<style>
  #peek-ball { position: relative; box-sizing: border-box; width: 100%; height: 560px; overflow: hidden; container-type: size; background: #0A0810; color: #fff; font-family: sans-serif }
  #peek-ball > div:first-child { visibility: hidden }
</style>

<script type="module">
${source}

mountPeekBall(document.getElementById("peek-ball"), {${v.auto === AUTO ? "" : `\n  auto: ${v.auto},\n`}});
</script>`,
  },
};
