<h1 align="center">Oddpixels</h1>

<p align="center">
  Original interface components, interactions and other experiments by Aashutosh Gupta.<br>
  Free and open source, for designers and developers.
</p>

<p align="center"><img src=".github/hero.png" alt="The Oddpixels opening screen: the name in large pixels, with one loose orange pixel" width="100%"></p>

## Components

| Component                                                | What it is                                                                                                                                                                        |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Spotlight card](components/ui/spotlight-card.tsx)       | Two cards in one place. A light follows the pointer and shows what’s underneath, and a tap opens it fully.                                                                        |
| [Hold to scribble](components/ui/hold-to-scribble.tsx)   | A delete button drawn by a pencil. Hold it and the pencil scribbles it out, then turns round and rubs it off the page.                                                            |
| [Lost map 404](components/ui/lost-map-404.tsx)           | A page-not-found screen in 3D. A crumpled map opens, a town stands up around a big 404, and a small car drives home through the evening.                                          |
| [Copycat button](components/ui/copycat-button.tsx)       | A copy button with a cat on it. Press it and the cat reaches over, grabs a copy of your text and holds it up to show you.                                                         |
| [Slide to pay](components/ui/slide-to-pay.tsx)           | A payment slider with a coin in a paper bill. Punch the coin out, slide it into the slot, and a receipt prints when the payment goes through.                                     |
| [Ticket punch code](components/ui/ticket-punch-code.tsx) | An input for one-time codes. A press punches each digit out of a paper ticket. The right code tears off the stub, and a wrong one jams the press.                                 |
| [Second thoughts](components/ui/second-thoughts.tsx)     | A list where delete can be undone. A deleted note crumples into a ball and rolls from note to note towards a bin. Undo it, or catch it, before it drops in.                       |
| [Tape range](components/ui/tape-range.tsx)               | A price or size filter made from a tailor’s tape. Roll the ends in to narrow the range, slide the middle to move it, or type on the tags. Every button on the cloth is a product. |
| [Kettle loader](components/ui/kettle-loader.tsx)         | A loader for things worth waiting for. The steam writes the real percentage, and at 100 the kettle whistles and pours a glass of chai. It has sound, too.                         |
| [Tin can notice](components/ui/tin-can-notice.tsx)       | A notice for when the connection drops. The string between two tin cans writes “offline”. Back online, it snaps tight, and the changes that waited slide along it.                |

More will follow, one at a time.

## Use a component

Install it with the shadcn CLI, in a React project that has a `components.json`:

```bash
npx shadcn@latest add aashutoshgupta15/odd.pixels/spotlight-card
```

Or copy the file from [`components/ui`](components/ui) into your project. Each component is one file. Its page on the site also gives you a plain HTML version.

```tsx
import { SpotlightCard } from "@/components/ui/spotlight-card";

<SpotlightCard under="Well, you looked." style={{ fontSize: 32 }}>
  Nothing to see here.
</SpotlightCard>;
```

## Run the site

You need Node 20.9 or newer.

```bash
npm install
npm run dev
```

Then open [localhost:3000](http://localhost:3000).

## How the project is arranged

```
app/                    pages of the site
  components/           every component, with a search box
  components/[slug]/    the page every component gets
components/
  ui/                   the components people install, one file each
  demos/                a live demo for each component
  docs/                 parts of a component page
  site/                 parts of the first page and the components page
content/components/     the words, settings and code samples for each component
lib/                    shared code, including the list of released components
registry.json           what the shadcn CLI can install
public/r/               built from registry.json, don't edit by hand
scripts/                the check that keeps all of this in agreement
```

The file in `components/ui` is the only copy of a component's code. The preview, the install command and both versions on its page come from it.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) for how to report a problem or add a component, and [CONVENTIONS.md](CONVENTIONS.md) for how things are written here.

## Licence

[MIT](LICENSE), for personal and paid work. Keep the copyright line at the top of the code.
