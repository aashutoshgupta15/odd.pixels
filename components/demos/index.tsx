import type { ComponentType } from "react";
import type { Play } from "@/lib/hand";
import type { Values } from "@/lib/usage";
import { CopycatButtonDemo, playCopycatButton } from "./copycat-button";
import { HoldToScribbleDemo, playHoldToScribble } from "./hold-to-scribble";
import { LostMap404Demo, playLostMap404 } from "./lost-map-404";
import { MailroomUploadDemo, playMailroomUpload } from "./mailroom-upload";
import { SlideToPayDemo, playSlideToPay } from "./slide-to-pay";
import { SpotlightCardDemo, playSpotlightCard } from "./spotlight-card";
import { TicketPunchCodeDemo, playTicketPunchCode } from "./ticket-punch-code";

export interface DemoProps {
  values: Values;
  /** Stops demos that move by themselves. The others only move when they are used. */
  paused?: boolean;
  /** On the first page the demo plays by itself, so it mustn't touch the visitor's clipboard. */
  pretend?: boolean;
}

/** One live demo for each component, by slug. */
export const demos: Record<string, ComponentType<DemoProps>> = {
  "spotlight-card": SpotlightCardDemo,
  "hold-to-scribble": HoldToScribbleDemo,
  "lost-map-404": LostMap404Demo,
  "copycat-button": CopycatButtonDemo,
  "slide-to-pay": SlideToPayDemo,
  "mailroom-upload": MailroomUploadDemo,
  "ticket-punch-code": TicketPunchCodeDemo,
};

/** How each demo plays by itself on the first page, by slug. */
export const plays: Record<string, Play> = {
  "spotlight-card": playSpotlightCard,
  "hold-to-scribble": playHoldToScribble,
  "lost-map-404": playLostMap404,
  "copycat-button": playCopycatButton,
  "slide-to-pay": playSlideToPay,
  "mailroom-upload": playMailroomUpload,
  "ticket-punch-code": playTicketPunchCode,
};

export function Demo({ slug, ...props }: DemoProps & { slug: string }) {
  const Live = demos[slug];
  return (
    <div className="demo">
      <Live {...props} />
    </div>
  );
}
