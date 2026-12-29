import type { ComponentType } from "react";
import type { Play } from "@/lib/hand";
import type { Values } from "@/lib/usage";
import { ClipboardCartridgesDemo, playClipboardCartridges } from "./clipboard-cartridges";
import { CommitBlocksDemo, playCommitBlocks } from "./commit-blocks";
import { CommitMetroDemo, playCommitMetro } from "./commit-metro";
import { CommitRangoliDemo, playCommitRangoli } from "./commit-rangoli";
import { CommitReceiptDemo, playCommitReceipt } from "./commit-receipt";
import { CommitSkylineDemo, playCommitSkyline } from "./commit-skyline";
import { CommitVinylDemo, playCommitVinyl } from "./commit-vinyl";
import { CopyBloomDemo, playCopyBloom } from "./copy-bloom";
import { CopycatButtonDemo, playCopycatButton } from "./copycat-button";
import { DateStampDemo, playDateStamp } from "./date-stamp";
import { DeployKeyDemo, playDeployKey } from "./deploy-key";
import { DropSearchDemo, playDropSearch } from "./drop-search";
import { FishingSearchDemo, playFishingSearch } from "./fishing-search";
import { FlagFuseBoxDemo, playFlagFuseBox } from "./flag-fuse-box";
import { GulpDemo, playGulp } from "./gulp";
import { HoldToScribbleDemo, playHoldToScribble } from "./hold-to-scribble";
import { KettleLoaderDemo, playKettleLoader } from "./kettle-loader";
import { LostMap404Demo, playLostMap404 } from "./lost-map-404";
import { LoudDemo, playLoud } from "./loud";
import { MissingOTabsDemo, playMissingOTabs } from "./missing-o-tabs";
import { NotFoundDropDemo, playNotFoundDrop } from "./not-found-drop";
import { NotFoundTunnelDemo, playNotFoundTunnel } from "./not-found-tunnel";
import { OffTheHookDemo, playOffTheHook } from "./off-the-hook";
import { OtpPadlockDemo, playOtpPadlock } from "./otp-padlock";
import { OverUnderDriveDemo, playOverUnderDrive } from "./over-under-drive";
import { PatchBayDemo, playPatchBay } from "./patch-bay";
import { PeekBallDemo, playPeekBall } from "./peek-ball";
import { SecondThoughtsDemo, playSecondThoughts } from "./second-thoughts";
import { playSentenceDialog, SentenceDialogDemo } from "./sentence-dialog";
import { playSkidSparks, SkidSparksDemo } from "./skid-sparks";
import { SlideToPayDemo, playSlideToPay } from "./slide-to-pay";
import { SpendMeterDemo, playSpendMeter } from "./spend-meter";
import { SpotlightCardDemo, playSpotlightCard } from "./spotlight-card";
import { playStretchNumber, StretchNumberDemo } from "./stretch-number";
import { playSundialNumber, SundialNumberDemo } from "./sundial-number";
import { playTapeRange, TapeRangeDemo } from "./tape-range";
import { TicketPunchCodeDemo, playTicketPunchCode } from "./ticket-punch-code";
import { playTightSchedule, TightScheduleDemo } from "./tight-schedule";
import { playTinCanNotice, TinCanNoticeDemo } from "./tin-can-notice";
import { UndoCrankDemo, playUndoCrank } from "./undo-crank";
import { playUndoOrGone, UndoOrGoneDemo } from "./undo-or-gone";
import { UploadScaleDemo, playUploadScale } from "./upload-scale";
import { WeakDemo, playWeak } from "./weak";
import { playWordsThatPoint, WordsThatPointDemo } from "./words-that-point";

export interface DemoProps {
  values: Values;
  /** Stops demos that move by themselves. The others only move when they are used. */
  paused?: boolean;
  /** On a card the demo plays by itself, so it mustn't touch the visitor's clipboard or make a sound. */
  pretend?: boolean;
}

/** One live demo for each component, by slug. */
export const demos: Record<string, ComponentType<DemoProps>> = {
  "spotlight-card": SpotlightCardDemo,
  "hold-to-scribble": HoldToScribbleDemo,
  "lost-map-404": LostMap404Demo,
  "not-found-tunnel": NotFoundTunnelDemo,
  "not-found-drop": NotFoundDropDemo,
  "peek-ball": PeekBallDemo,
  "drop-search": DropSearchDemo,
  "missing-o-tabs": MissingOTabsDemo,
  "sundial-number": SundialNumberDemo,
  "skid-sparks": SkidSparksDemo,
  "words-that-point": WordsThatPointDemo,
  "tight-schedule": TightScheduleDemo,
  "clipboard-cartridges": ClipboardCartridgesDemo,
  "otp-padlock": OtpPadlockDemo,
  "deploy-key": DeployKeyDemo,
  "date-stamp": DateStampDemo,
  "flag-fuse-box": FlagFuseBoxDemo,
  "patch-bay": PatchBayDemo,
  "spend-meter": SpendMeterDemo,
  "off-the-hook": OffTheHookDemo,
  "undo-crank": UndoCrankDemo,
  "upload-scale": UploadScaleDemo,
  "over-under-drive": OverUnderDriveDemo,
  loud: LoudDemo,
  weak: WeakDemo,
  gulp: GulpDemo,
  "copy-bloom": CopyBloomDemo,
  "copycat-button": CopycatButtonDemo,
  "sentence-dialog": SentenceDialogDemo,
  "slide-to-pay": SlideToPayDemo,
  "ticket-punch-code": TicketPunchCodeDemo,
  "second-thoughts": SecondThoughtsDemo,
  "stretch-number": StretchNumberDemo,
  "tape-range": TapeRangeDemo,
  "kettle-loader": KettleLoaderDemo,
  "tin-can-notice": TinCanNoticeDemo,
  "undo-or-gone": UndoOrGoneDemo,
  "fishing-search": FishingSearchDemo,
  "commit-blocks": CommitBlocksDemo,
  "commit-metro": CommitMetroDemo,
  "commit-rangoli": CommitRangoliDemo,
  "commit-receipt": CommitReceiptDemo,
  "commit-skyline": CommitSkylineDemo,
  "commit-vinyl": CommitVinylDemo,
};

/** How each demo plays by itself on its card, by slug. */
export const plays: Record<string, Play> = {
  "spotlight-card": playSpotlightCard,
  "hold-to-scribble": playHoldToScribble,
  "lost-map-404": playLostMap404,
  "not-found-tunnel": playNotFoundTunnel,
  "not-found-drop": playNotFoundDrop,
  "peek-ball": playPeekBall,
  "drop-search": playDropSearch,
  "missing-o-tabs": playMissingOTabs,
  "sundial-number": playSundialNumber,
  "skid-sparks": playSkidSparks,
  "words-that-point": playWordsThatPoint,
  "tight-schedule": playTightSchedule,
  "clipboard-cartridges": playClipboardCartridges,
  "otp-padlock": playOtpPadlock,
  "deploy-key": playDeployKey,
  "date-stamp": playDateStamp,
  "flag-fuse-box": playFlagFuseBox,
  "patch-bay": playPatchBay,
  "spend-meter": playSpendMeter,
  "off-the-hook": playOffTheHook,
  "undo-crank": playUndoCrank,
  "upload-scale": playUploadScale,
  "over-under-drive": playOverUnderDrive,
  loud: playLoud,
  weak: playWeak,
  gulp: playGulp,
  "copy-bloom": playCopyBloom,
  "copycat-button": playCopycatButton,
  "sentence-dialog": playSentenceDialog,
  "slide-to-pay": playSlideToPay,
  "ticket-punch-code": playTicketPunchCode,
  "second-thoughts": playSecondThoughts,
  "stretch-number": playStretchNumber,
  "tape-range": playTapeRange,
  "kettle-loader": playKettleLoader,
  "tin-can-notice": playTinCanNotice,
  "undo-or-gone": playUndoOrGone,
  "fishing-search": playFishingSearch,
  "commit-blocks": playCommitBlocks,
  "commit-metro": playCommitMetro,
  "commit-rangoli": playCommitRangoli,
  "commit-receipt": playCommitReceipt,
  "commit-skyline": playCommitSkyline,
  "commit-vinyl": playCommitVinyl,
};

export function Demo({ slug, ...props }: DemoProps & { slug: string }) {
  const Live = demos[slug];
  return (
    <div className="demo">
      <Live {...props} />
    </div>
  );
}
