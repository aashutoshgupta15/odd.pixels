import { components, plainName } from "@/lib/components";
import { installCommand, repoUrl, site } from "@/lib/site";

export const dynamic = "force-static";

/** The whole library as plain text, for AI assistants and coding tools. */
export function GET() {
  const list = components.map((entry) =>
    [
      `## [${entry.name}](${site.url}/components/${entry.slug}): ${plainName(entry)}`,
      entry.description,
      entry.about,
      entry.fits.map(({ where, how }) => `- ${where}: ${how}`).join("\n"),
      `Install: \`${installCommand(entry.slug)}\``,
      `Code: ${repoUrl}/blob/main/components/ui/${entry.slug}.tsx`,
    ].join("\n\n"),
  );
  const intro = `# ${site.name}\n\n> ${site.description}\n\nMIT licence. Every component comes as one React file and as plain HTML.`;
  return new Response(`${[intro, ...list].join("\n\n")}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
