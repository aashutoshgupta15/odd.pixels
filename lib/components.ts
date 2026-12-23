import { copycatButton } from "@/content/components/copycat-button";
import { holdToScribble } from "@/content/components/hold-to-scribble";
import { kettleLoader } from "@/content/components/kettle-loader";
import { lostMap404 } from "@/content/components/lost-map-404";
import { secondThoughts } from "@/content/components/second-thoughts";
import { slideToPay } from "@/content/components/slide-to-pay";
import { spotlightCard } from "@/content/components/spotlight-card";
import { tapeRange } from "@/content/components/tape-range";
import { ticketPunchCode } from "@/content/components/ticket-punch-code";
import { tinCanNotice } from "@/content/components/tin-can-notice";
import type { Values } from "@/lib/usage";

/** A setting people can change on the component page. */
export type Control = { key: string; label: string } & (
  | { type: "text"; value: string; maxLength: number }
  | { type: "range"; value: number; min: number; max: number; step: number }
);

export interface Prop {
  name: string;
  /** Leave out for an optional prop with no default. */
  default?: string;
  required?: boolean;
  description: string;
}

export interface ComponentEntry {
  /** Same as the file name in components/ui and the name in registry.json. */
  slug: string;
  name: string;
  /** One sentence saying what it is. Same text as in registry.json. */
  description: string;
  /** A shorter line for its card. */
  teaser: string;
  /** Other words people may search for, with spaces between them. */
  keywords: string;
  controls: Control[];
  props: Prop[];
  notes: string[];
  /** Code samples, written with the settings the person chose. */
  usage: {
    react: (values: Values) => string;
    /** `source` is the component without React, as plain JavaScript. */
    html: (values: Values, source: string) => string;
  };
}

/** Released components, in the order they appear on the site. */
export const components: ComponentEntry[] = [
  spotlightCard,
  holdToScribble,
  lostMap404,
  copycatButton,
  slideToPay,
  ticketPunchCode,
  secondThoughts,
  tapeRange,
  kettleLoader,
  tinCanNotice,
];

/** The ones shown on the first page. The last place there goes to a link to all of them. */
export const featured = [
  holdToScribble,
  lostMap404,
  copycatButton,
  ticketPunchCode,
  secondThoughts,
];

/** The components that have every word someone typed, or the start of it. */
export function findComponents(typed: string) {
  const words = typed.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return components.filter(({ name, description, teaser, keywords }) => {
    const text = ` ${[name, description, teaser, keywords].join(" ").toLowerCase()}`;
    return words.every((word) => new RegExp(`[^\\p{L}\\p{N}]${word}`, "u").test(text));
  });
}

export const getComponent = (slug: string) => components.find((c) => c.slug === slug);

export const defaultValues = (entry: ComponentEntry): Values =>
  Object.fromEntries(entry.controls.map((c) => [c.key, c.value]));
