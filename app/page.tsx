import { Connect } from "@/components/site/connect";
import { Hero } from "@/components/site/hero";
import { LandingPages } from "@/components/site/landing-pages";
import { Shelf } from "@/components/site/shelf";

export default function Home() {
  return (
    <main>
      <Hero />
      <Shelf />
      <LandingPages />
      <Connect />
    </main>
  );
}
