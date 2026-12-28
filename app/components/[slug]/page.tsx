import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PixelTitle } from "@/components/docs/pixel-title";
import { Reference } from "@/components/docs/reference";
import { Uses } from "@/components/docs/uses";
import { Workbench } from "@/components/docs/workbench";
import { Heart } from "@/components/site/heart";
import { StructuredData } from "@/components/site/structured-data";
import { components, getComponent, plainName } from "@/lib/components";
import { repoUrl, site } from "@/lib/site";
import { getSource } from "@/lib/source";
import "@/components/docs/docs.css";

type Props = { params: Promise<{ slug: string }> };

// Every page is built ahead of time. Anything else is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return components.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const entry = getComponent((await params).slug);
  if (!entry) return {};
  return {
    title: `${entry.name}: ${entry.kind} for React and HTML`,
    description: entry.description,
    alternates: { canonical: `/components/${entry.slug}` },
  };
}

export default async function ComponentPage({ params }: Props) {
  const entry = getComponent((await params).slug);
  if (!entry) notFound();

  const [source, license] = await Promise.all([
    getSource(entry.slug),
    readFile(path.join(process.cwd(), "LICENSE"), "utf8"),
  ]);
  const others = components.filter((c) => c !== entry);

  return (
    <main className="detail wrap">
      <StructuredData
        data={{
          "@type": "SoftwareSourceCode",
          name: entry.name,
          alternateName: plainName(entry),
          description: `${entry.description} ${entry.about}`,
          url: `${site.url}/components/${entry.slug}`,
          codeRepository: `${repoUrl}/blob/main/components/ui/${entry.slug}.tsx`,
          programmingLanguage: ["TypeScript", "JavaScript", "HTML"],
          runtimePlatform: "React",
          license: "https://opensource.org/license/mit",
          isAccessibleForFree: true,
          author: { "@type": "Person", name: site.author, sameAs: [site.linkedin] },
        }}
      />
      <header className="bar">
        <Link href="/components">All components</Link>
        <a href={repoUrl}>GitHub</a>
      </header>
      <PixelTitle>{entry.name}</PixelTitle>
      <p className="kind">{plainName(entry)}</p>
      <p className="lead">{entry.description}</p>
      <Heart slug={entry.slug} name={entry.name} words />
      <Workbench slug={entry.slug} source={source} />
      <Uses entry={entry} />
      <Reference entry={entry} />
      <section>
        <h2>Use it anywhere</h2>
        <p className="lead">
          Free under the MIT licence, for personal or paid work, as it is or changed. Keep the
          copyright line at the top of the code.
        </p>
        <details>
          <summary>Read the MIT licence</summary>
          <pre tabIndex={0}>{license.trim()}</pre>
        </details>
      </section>
      {others.length > 0 && (
        <nav className="others" aria-label="Other components">
          {others.map((c) => (
            <Link key={c.slug} href={`/components/${c.slug}`}>
              {c.name}
            </Link>
          ))}
        </nav>
      )}
    </main>
  );
}
