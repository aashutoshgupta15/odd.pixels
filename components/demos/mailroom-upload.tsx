import { MailroomUpload } from "@/components/ui/mailroom-upload";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

/** Only pretends to send the file, so nothing leaves the visitor's device. */
async function pretendToSend(
  _: File,
  { onProgress, signal }: { onProgress: (share: number) => void; signal: AbortSignal },
) {
  for (let share = 0; share <= 1 && !signal.aborted; share += 0.02) {
    onProgress(share);
    await new Promise((done) => setTimeout(done, 90));
  }
}

const sample = () => new File([new Uint8Array(2_400_000)], "poster.pdf");

export function MailroomUploadDemo({ values, paused, pretend }: DemoProps) {
  return (
    <div className="paper" style={{ gridTemplateRows: "minmax(0, 1fr)" }}>
      <MailroomUpload
        title={String(values.title)}
        hint="Just for show. It stays on your device."
        maxSize={Number(values.max) * 1_000_000}
        onUpload={pretendToSend}
        pick={pretend ? sample : undefined}
        paused={paused}
        style={{
          width: "100%",
          height: "100%",
          padding: pretend ? 0 : "0 clamp(16px, 2vw, 28px) 16px",
          fontFamily: "var(--body)",
        }}
      />
    </div>
  );
}

/** Holds a file over the paper, lets go, and watches it all the way into the letterbox. */
export const playMailroomUpload: Play = async (hand) => {
  await hand.until((room) => !!room.querySelector("canvas"));
  await hand.move(0.27, 0.56, 1300);
  await hand.wait(700);
  await hand.press(120);
  await hand.move(0.5, 0.88, 1200);
  await hand.until((room) => room.dataset.phase === "done");
  await hand.wait(4200);
  hand.tap("[data-do=next]");
  await hand.wait(900);
};
