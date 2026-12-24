import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Shantell_Sans, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { site } from "@/lib/site";
// Only for the receipt and the fogged window, so the browser loads them when they are needed.
import "@fontsource/departure-mono/latin-400.css";
import "@fontsource/gochi-hand/latin-400.css";
import "./globals.css";
import "@/components/site/site.css";

const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-display" });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });
// Only for the notes in one demo, so it loads when it is needed.
const hand = Shantell_Sans({ subsets: ["latin"], variable: "--font-hand", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.title, template: `%s | ${site.name}` },
  description: site.description,
  authors: [{ name: site.author, url: site.linkedin }],
  openGraph: { siteName: site.name, type: "website", locale: "en" },
  twitter: { card: "summary_large_image" },
  // Proves to Google Search Console who owns the site.
  verification: { google: "s-iWuZHz7YyezzB8pGFslsJjoJme_HHyEYwIjE0w3UU" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${display.variable} ${body.variable} ${mono.variable} ${hand.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
