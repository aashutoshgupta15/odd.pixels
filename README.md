<h1 align="center">Oddpixels</h1>

<p align="center">
  Original animated UI components for React and HTML, by Aashutosh Gupta.<br>
  Free and open source, for designers and developers.<br>
  <a href="https://oddpixels.vercel.app">See them all working</a>
</p>

<p align="center"><img src=".github/hero.png" alt="The Oddpixels opening screen: the name in large pixels, with one loose orange pixel" width="100%"></p>

## Components

| Component                                                                      | Use it as                           | What it is                                                                                                                                                                             |
| ------------------------------------------------------------------------------ | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Spotlight card](https://oddpixels.vercel.app/components/spotlight-card)       | Hover reveal card                   | Two cards in one place. A light follows the pointer and shows what’s underneath, and a tap opens it fully.                                                                             |
| [Hold to scribble](https://oddpixels.vercel.app/components/hold-to-scribble)   | Hold to delete button               | A delete button drawn by a pencil. Hold it and the pencil scribbles it out, then turns round and rubs it off the page.                                                                 |
| [Lost map 404](https://oddpixels.vercel.app/components/lost-map-404)           | Animated 3D 404 page                | A page-not-found screen in 3D. A crumpled map opens, a town stands up around a big 404, and a small car drives home through the evening.                                               |
| [Copycat button](https://oddpixels.vercel.app/components/copycat-button)       | Copy to clipboard button            | A copy button with a cat on it. Press it and the cat reaches over, grabs a copy of your text and holds it up to show you.                                                              |
| [Slide to pay](https://oddpixels.vercel.app/components/slide-to-pay)           | Swipe to pay button                 | A payment slider with a coin in a paper bill. Punch the coin out, slide it into the slot, and a receipt prints when the payment goes through.                                          |
| [Ticket punch code](https://oddpixels.vercel.app/components/ticket-punch-code) | OTP input                           | An input for one-time codes. A press punches each digit out of a paper ticket. The right code tears off the stub, and a wrong one jams the press.                                      |
| [Second thoughts](https://oddpixels.vercel.app/components/second-thoughts)     | Undo delete list                    | A list where delete can be undone. A deleted note crumples into a ball and rolls from note to note towards a bin. Undo it, or catch it, before it drops in.                            |
| [Tape range](https://oddpixels.vercel.app/components/tape-range)               | Price range slider                  | A price or size filter made from a tailor’s tape. Roll the ends in to narrow the range, slide the middle to move it, or type on the tags. Every button on the cloth is a product.      |
| [Kettle loader](https://oddpixels.vercel.app/components/kettle-loader)         | Loading animation with a percentage | A loader for things worth waiting for. The steam writes the real percentage, and at 100 the kettle whistles and pours a glass of chai. It has sound, too.                              |
| [Tin can notice](https://oddpixels.vercel.app/components/tin-can-notice)       | Offline notification                | A notice for when the connection drops. The string between two tin cans writes “offline”. Back online, it snaps tight, and the changes that waited slide along it.                     |
| [Fishing search](https://oddpixels.vercel.app/components/fishing-search)       | Search box with autocomplete        | A search box in a boat. Every result is a fish of its own, and the hook hangs by the one that’s selected. Pick it to pull it out of the water. Find nothing, and up comes an old boot. |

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
