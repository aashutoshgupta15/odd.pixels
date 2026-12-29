"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Demo, plays } from "@/components/demos";
import { Heart } from "@/components/site/heart";
import { UsedMark } from "@/components/site/used";
import { type ComponentEntry, defaultValues } from "@/lib/components";
import { playDemo } from "@/lib/hand";

/**
 * A component on the first page or in the full list. It plays by itself, and the whole card opens its page.
 * A new `take` starts the demo again from the beginning.
 */
export function Showcase({
  entry,
  paused,
  take,
}: {
  entry: ComponentEntry;
  paused: boolean;
  take: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  // Each round of playing starts with a fresh component.
  const [round, setRound] = useState(0);
  const [seen, setSeen] = useState(false);
  // Far away, there is no component at all. A browser only has room for a few 3D pictures at once.
  const [near, setNear] = useState(true);

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver(
      (entries) => {
        // a busy page can report leaving and coming back at once: the last one counts
        const { isIntersecting } = entries.at(-1)!;
        if (calm.matches) return;
        setSeen(isIntersecting);
        if (isIntersecting) setRound((n) => n + 1);
      },
      { threshold: 0.5 },
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => setNear(entries.at(-1)!.isIntersecting),
      {
        rootMargin: "300px 0px",
      },
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  // The size of the card, as plain numbers. Demos taller than a card use them to shrink, because
  // Safari can't work out that scale in CSS.
  useEffect(() => {
    const card = box.current!;
    const observer = new ResizeObserver(() => {
      card.style.setProperty("--wide", String(card.clientWidth));
      card.style.setProperty("--tall", String(card.clientHeight));
    });
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  const playing = seen && !paused;
  useEffect(() => {
    if (playing) return playDemo(box.current!, cursor.current!, plays[entry.slug]);
  }, [playing, round, take, entry.slug]);

  return (
    <li className="showcase">
      <div className="screen" ref={box} inert>
        {near || seen ? (
          <Demo
            key={`${round}-${take}`}
            slug={entry.slug}
            values={defaultValues(entry)}
            paused={!playing}
            pretend
          />
        ) : (
          // it takes the same room, so that the page doesn't jump
          <div className="demo" />
        )}
        <span className="cursor" ref={cursor} hidden={!playing}>
          <svg viewBox="0 0 9 13" shapeRendering="crispEdges">
            <path d="M0 0h1v1h-1zM0 1h2v1h-2zM0 2h1v1h-1zM2 2h1v1h-1zM0 3h1v1h-1zM3 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1zM0 5h1v1h-1zM5 5h1v1h-1zM0 6h1v1h-1zM6 6h1v1h-1zM0 7h1v1h-1zM7 7h1v1h-1zM0 8h1v1h-1zM4 8h5v1h-5zM0 9h1v1h-1zM2 9h1v1h-1zM4 9h1v1h-1zM0 10h2v1h-2zM3 10h1v1h-1zM5 10h1v1h-1zM0 11h1v1h-1zM3 11h1v1h-1zM5 11h1v1h-1zM4 12h2v1h-2z" />
            <path
              fill="#eee"
              d="M1 2h1v1h-1zM1 3h2v1h-2zM1 4h3v1h-3zM1 5h4v1h-4zM1 6h5v1h-5zM1 7h6v1h-6zM1 8h3v1h-3zM1 9h1v1h-1zM3 9h1v1h-1zM4 10h1v1h-1zM4 11h1v1h-1z"
            />
          </svg>
        </span>
      </div>
      <div className="name">
        <h3>
          <Link href={`/components/${entry.slug}`}>{entry.name}</Link>
          <svg viewBox="0 0 7 7" aria-hidden="true">
            <path d="M1 0h6v6h-1v-4h-1v1h-1v1h-1v1h-1v1h-1v1h-1v-1h1v-1h1v-1h1v-1h1v-1h1v-1h-4z" />
          </svg>
        </h3>
        <UsedMark slug={entry.slug} />
        <Heart slug={entry.slug} name={entry.name} />
      </div>
      <p>{entry.teaser}</p>
    </li>
  );
}
