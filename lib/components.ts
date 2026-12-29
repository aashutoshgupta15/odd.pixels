import { clipboardCartridges } from "@/content/components/clipboard-cartridges";
import { commitBlocks } from "@/content/components/commit-blocks";
import { commitMetro } from "@/content/components/commit-metro";
import { commitRangoli } from "@/content/components/commit-rangoli";
import { commitReceipt } from "@/content/components/commit-receipt";
import { commitSkyline } from "@/content/components/commit-skyline";
import { commitVinyl } from "@/content/components/commit-vinyl";
import { copyBloom } from "@/content/components/copy-bloom";
import { copycatButton } from "@/content/components/copycat-button";
import { dateStamp } from "@/content/components/date-stamp";
import { deployKey } from "@/content/components/deploy-key";
import { dropSearch } from "@/content/components/drop-search";
import { fishingSearch } from "@/content/components/fishing-search";
import { flagFuseBox } from "@/content/components/flag-fuse-box";
import { gulp } from "@/content/components/gulp";
import { holdToScribble } from "@/content/components/hold-to-scribble";
import { kettleLoader } from "@/content/components/kettle-loader";
import { lostMap404 } from "@/content/components/lost-map-404";
import { loud } from "@/content/components/loud";
import { missingOTabs } from "@/content/components/missing-o-tabs";
import { notFoundDrop } from "@/content/components/not-found-drop";
import { notFoundTunnel } from "@/content/components/not-found-tunnel";
import { offTheHook } from "@/content/components/off-the-hook";
import { otpPadlock } from "@/content/components/otp-padlock";
import { overUnderDrive } from "@/content/components/over-under-drive";
import { patchBay } from "@/content/components/patch-bay";
import { peekBall } from "@/content/components/peek-ball";
import { secondThoughts } from "@/content/components/second-thoughts";
import { sentenceDialog } from "@/content/components/sentence-dialog";
import { skidSparks } from "@/content/components/skid-sparks";
import { slideToPay } from "@/content/components/slide-to-pay";
import { spendMeter } from "@/content/components/spend-meter";
import { spotlightCard } from "@/content/components/spotlight-card";
import { stretchNumber } from "@/content/components/stretch-number";
import { sundialNumber } from "@/content/components/sundial-number";
import { tapeRange } from "@/content/components/tape-range";
import { ticketPunchCode } from "@/content/components/ticket-punch-code";
import { tightSchedule } from "@/content/components/tight-schedule";
import { tinCanNotice } from "@/content/components/tin-can-notice";
import { undoCrank } from "@/content/components/undo-crank";
import { undoOrGone } from "@/content/components/undo-or-gone";
import { uploadScale } from "@/content/components/upload-scale";
import { weak } from "@/content/components/weak";
import { wordsThatPoint } from "@/content/components/words-that-point";
import type { Values } from "@/lib/usage";

/** What people are making when they look for a component. The components page lists them in this order. */
export const groups = {
  shops: "A shop or a checkout",
  accounts: "Sign-in and accounts",
  lists: "Notes, tasks and lists",
  waiting: "Uploads, waiting and offline",
  developers: "Documentation and developer tools",
  sites: "A website or a portfolio",
};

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
  /** The plain name people search for, written as in the middle of a sentence. */
  kind: string;
  group: keyof typeof groups;
  /** What it does and when to use it, in the words people search with. */
  about: string;
  /** Kinds of apps and pages it suits, and what it does there. */
  fits: { where: string; how: string }[];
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
  fishingSearch,
  commitVinyl,
  commitSkyline,
  commitBlocks,
  commitReceipt,
  commitMetro,
  commitRangoli,
  copyBloom,
  stretchNumber,
  undoOrGone,
  sentenceDialog,
  notFoundTunnel,
  notFoundDrop,
  peekBall,
  dropSearch,
  missingOTabs,
  sundialNumber,
  skidSparks,
  wordsThatPoint,
  tightSchedule,
  clipboardCartridges,
  otpPadlock,
  deployKey,
  dateStamp,
  flagFuseBox,
  patchBay,
  spendMeter,
  offTheHook,
  undoCrank,
  uploadScale,
  overUnderDrive,
  loud,
  weak,
  gulp,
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
  return components.filter(({ name, description, teaser, keywords, kind, fits }) => {
    const places = fits.map((fit) => fit.where);
    const text = ` ${[name, description, teaser, keywords, kind, ...places].join(" ").toLowerCase()}`;
    return words.every((word) => new RegExp(`[^\\p{L}\\p{N}]${word}`, "u").test(text));
  });
}

export const getComponent = (slug: string) => components.find((c) => c.slug === slug);

/** Such as “Price range slider for React and HTML”. */
export const plainName = ({ kind }: ComponentEntry) =>
  `${kind[0].toUpperCase()}${kind.slice(1)} for React and HTML`;

export const defaultValues = (entry: ComponentEntry): Values =>
  Object.fromEntries(entry.controls.map((c) => [c.key, c.value]));
