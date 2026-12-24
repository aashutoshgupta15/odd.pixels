<h1 align="center">Oddpixels</h1>

<p align="center">
  Original animated UI components for React and HTML, by Aashutosh Gupta.<br>
  Free and open source, for designers and developers.<br>
  <a href="https://oddpixels.vercel.app">See them all working</a>
</p>

<p align="center"><img src=".github/hero.png" alt="The Oddpixels opening screen: the name in large pixels, with one loose orange pixel" width="100%"></p>

## Components

Buttons, inputs, sliders, loaders and more. Every component has its own page, where you can watch it, try it and copy the code. [Browse the components](https://oddpixels.vercel.app/components)

New ones are added one at a time.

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
