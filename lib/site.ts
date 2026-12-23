export const site = {
  name: "Oddpixels",
  author: "Aashutosh Gupta",
  description:
    "Interfaces, interactions and other experiments by Aashutosh Gupta. Free, with the code to copy.",
  /** The GitHub repository. The shadcn CLI installs components straight from it. */
  repo: "aashutoshgupta15/odd.pixels",
  linkedin: "https://www.linkedin.com/in/aashutosh-gupta-link",
};

export const repoUrl = `https://github.com/${site.repo}`;

export const installCommand = (slug: string) => `npx shadcn@latest add ${site.repo}/${slug}`;
