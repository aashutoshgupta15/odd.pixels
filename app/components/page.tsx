import type { Metadata } from "next";
import Link from "next/link";
import { PixelTitle } from "@/components/docs/pixel-title";
import { Library } from "@/components/site/library";
import { repoUrl, site } from "@/lib/site";
import "@/components/docs/docs.css";

export const metadata: Metadata = {
  title: "Components",
  description: `Every interface component by ${site.author}. Free, with the code to copy.`,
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
    </main>
  );
}
