"use client";

import Link from "next/link";
import { usePause } from "@/components/site/pause";
import { Showcase } from "@/components/site/showcase";
import { featured } from "@/lib/components";

/** A few components, playing by themselves, on the first page. */
export function Shelf() {
  const { paused, take, button } = usePause();
  return (
    <section className="shelf" id="components">
      <div className="wrap">
        <div className="head">
          <h2>Components</h2>
          <div>
            <p>
              <strong>You hadn’t thought of building it this way.</strong> Watch a few here, then
              open one to try it and copy the code. It’s free, for personal or paid work, and yours
              to change.
            </p>
            {button}
          </div>
        </div>
        <ul className="grid short">
          {featured.map((entry) => (
            <Showcase key={entry.slug} entry={entry} paused={paused} take={take} />
          ))}
          <li className="all">
            <Link href="/components">
              <svg viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
                <path d="M1 0h6v6h-1v-4h-1v1h-1v1h-1v1h-1v1h-1v-1h1v-1h1v-1h1v-1h1v-1h-4z" />
                <rect y="6" width="1" height="1" />
              </svg>
              View all components
            </Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
