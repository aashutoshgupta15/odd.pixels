import { copycatButton } from "@/content/components/copycat-button";
import { holdToScribble } from "@/content/components/hold-to-scribble";
import { lostMap404 } from "@/content/components/lost-map-404";
import { slideToPay } from "@/content/components/slide-to-pay";
import { spotlightCard } from "@/content/components/spotlight-card";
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
  /** A shorter line for the card on the first page. */
  teaser: string;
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
];

export const getComponent = (slug: string) => components.find((c) => c.slug === slug);

export const defaultValues = (entry: ComponentEntry): Values =>
  Object.fromEntries(entry.controls.map((c) => [c.key, c.value]));
