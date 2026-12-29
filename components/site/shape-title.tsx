"use client";

import { type ReactNode, type Ref, useEffect, useRef } from "react";
import { PixelTitle } from "@/components/docs/pixel-title";
import { mountShapeWord, type ShapeWord } from "@/lib/shape-word";
import type { ShapeName } from "@/lib/title-shapes";

/**
 * A page title, whose squares turn into things from the library by themselves. While someone is `searching`, they
 * turn into `shape` and stay that way.
 */
export function ShapeTitle({
  title,
  shape,
  searching,
  paused,
  stand,
  children,
}: {
  /** One word. */
  title: string;
  shape: ShapeName | null;
  searching: boolean;
  paused: boolean;
  /** The room beside the title, or on top of it on a small screen. */
  stand: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const show = useRef<ShapeWord>(undefined);

  useEffect(() => {
    const find = <T extends Element>(what: string) => box.current!.querySelector<T>(what)!;
    show.current = mountShapeWord(find("canvas"), find("h1 svg"), find(".stand"), title);
    return () => show.current?.stop();
  }, [title]);
  useEffect(() => show.current?.hold(shape, searching), [shape, searching]);
  useEffect(() => show.current?.pause(paused), [paused]);

  return (
    <div className="shapes" ref={box}>
      <canvas aria-hidden="true" />
      <div className="stand" ref={stand} />
      <PixelTitle>{title}</PixelTitle>
      {children}
    </div>
  );
}
