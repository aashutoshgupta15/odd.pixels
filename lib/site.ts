export const site = {
  name: "Oddpixels",
  author: "Aashutosh Gupta",
  url: "https://oddpixels.vercel.app",
  title: "Oddpixels: free animated UI components for React and HTML",
  description:
    "Original animated UI components by Aashutosh Gupta, for designers and developers. Buttons, inputs, sliders, loaders and a 404 page. Free, with the code to copy.",
  /** The GitHub repository. The shadcn CLI installs components straight from it. */
  repo: "aashutoshgupta15/odd.pixels",
  linkedin: "https://www.linkedin.com/in/aashutosh-gupta-link",
};

export const repoUrl = `https://github.com/${site.repo}`;

export const installCommand = (slug: string) => `npx shadcn@latest add ${site.repo}/${slug}`;
