import type { Metadata } from "next";
import { Connect } from "@/components/site/connect";
import { Hero } from "@/components/site/hero";
import { LandingPages } from "@/components/site/landing-pages";
import { Shelf } from "@/components/site/shelf";
import { Sponsor } from "@/components/site/sponsor";
import { StructuredData } from "@/components/site/structured-data";
import { repoUrl, site } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return (
    <main>
      <StructuredData
        data={{
          "@type": "WebSite",
          name: site.name,
          url: site.url,
          description: site.description,
          author: { "@type": "Person", name: site.author, sameAs: [site.linkedin, repoUrl] },
        }}
      />
      <Hero />
      <Shelf />
      <LandingPages />
      <Connect />
      <Sponsor />
    </main>
  );
}
