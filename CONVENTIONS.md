# Conventions

## Component files

- One file per component in `components/ui`, in kebab-case, with a named export in PascalCase.
- Start with `"use client"` if it uses state, effects or events, then the copyright header:

  ```ts
  // Glow badge from Oddpixels
  // Copyright (c) 2026 Your Name. MIT License: https://opensource.org/license/mit
  ```

- Put the behaviour in a plain `mountGlowBadge(element, options)` function that returns a cleanup function. Then write the line `/* React */`, and the React component under it. Everything above that line becomes the HTML version, so it can't use React, and a package it needs is loaded with `await import()` when the component comes into view.
- Accept `className` and `style`, and put `data-slot="glow-badge"` on the root element.
- Add a package only when the component truly needs it.
- Stop every timer, animation frame and listener in the cleanup function.

## Accessibility

- Everything works with a keyboard and by touch.
- Respect `prefers-reduced-motion`.
- Decoration is hidden from screen readers. Meaning isn't.

## Look

- Black, minimal, with plenty of empty space. Orange is an accent.
- Colours and fonts are the variables in `app/globals.css`. A component file uses plain values instead, because it has to work in other projects.

## Words

- Short, plain sentences.
- `description` says what the component is, in one or two sentences. It is the same in `content/components` and `registry.json`.
- `kind`, `about` and `fits` use the words people search with, such as “price range slider”. Say only what the component really does.
- `notes` hold what someone needs to know before using it.
- Every number matches the code.
