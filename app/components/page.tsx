import type { Metadata } from "next";
import Link from "next/link";
import { PixelTitle } from "@/components/docs/pixel-title";
import { Groups } from "@/components/site/groups";
import { Library } from "@/components/site/library";
import { repoUrl, site } from "@/lib/site";
import "@/components/docs/docs.css";

export const metadata: Metadata = {
  title: "Animated UI components for React and HTML",
  description: `Every UI component by ${site.author}, sorted by what you’re making: shops, sign-in, lists, uploads and websites. Free, with the code to copy.`,
  alternates: { canonical: "/components" },
};

export default function ComponentsPage() {
  return (
    <main className="wrap index">
      <header className="bar">
        <Link href="/">Back to Oddpixels</Link>
        <a href={repoUrl}>GitHub</a>
      </header>
      <PixelTitle>Components</PixelTitle>
      <p className="lead">
        For designers and developers. Watch each one here, then open it to try it and copy the code.
      </p>
      <Library />
      <Groups />
    </main>
  );
}
