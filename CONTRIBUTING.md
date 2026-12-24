# Contributing to Oddpixels

Fixes, accessibility improvements and bug reports are welcome. For a new component, open an issue first, because Oddpixels releases original work one piece at a time.

## Set up

```bash
npm install
npm run dev
```

## Add a component

The example here is called `glow-badge`. Use the same kebab-case name everywhere.

1. **Write it** in `components/ui/glow-badge.tsx`. Start with the copyright header, and follow [CONVENTIONS.md](CONVENTIONS.md).
2. **Give it a demo** in `components/demos/glow-badge.tsx`, with a short play that shows it working on its card. Add both to the lists in `components/demos/index.tsx`.
3. **Describe it** in `content/components/glow-badge.ts`: name, description, search words, the plain name people search for, the apps it suits, settings, props, notes and code samples.
4. **Release it** by adding it to `components` in `lib/components.ts`. The order there is the order on the components page. The first page shows only the five in `featured`.
5. **Register it** in `registry.json`, with the same title and description. List every npm package it imports under `dependencies`.
6. **Build the registry** with `npm run registry:build`, and commit the change in `public/r`.
7. **Add it** to `CHANGELOG.md`. The README doesn’t list components.

Something unfinished stays on its own branch. Whatever is on `main` is released.

## Check it

```bash
npm run check
```

This checks formatting, lint, types and the registry, then builds the site. GitHub runs the same checks on every pull request. The registry check fails if a component is missing a part, or if its description, dependencies or built file are out of date.

Then try the component yourself:

- with a mouse, by touch, and with only the keyboard
- with reduced motion turned on
- at phone width
- in a plain page, using the HTML version

## Commit messages

Start with the kind of change: `feat: add glow badge`, `fix: keep the light inside the card`, `docs:`, `chore:`.

## Licence

By contributing, you confirm that the work is yours, and you agree to share it under the [MIT licence](LICENSE).
