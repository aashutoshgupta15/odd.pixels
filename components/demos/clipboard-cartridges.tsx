import type { DemoProps } from "@/components/demos";
import { ClipboardCartridges } from "@/components/ui/clipboard-cartridges";
import type { Play } from "@/lib/hand";

const clips = [
  "Hawa Mahal Road, Jaipur",
  "#FF6A1F",
  "https://oddpixels.vercel.app",
  "See you at half past six.",
  "Two teas, no sugar",
];

export function ClipboardCartridgesDemo({ values, paused, pretend }: DemoProps) {
  return (
    <ClipboardCartridges
      clips={clips}
      keep={Number(values.keep)}
      everywhere={!pretend}
      sound={!pretend}
      paused={paused}
      style={{ height: "100%", aspectRatio: "auto", fontFamily: "var(--body)" }}
    >
      <textarea
        aria-label="Message"
        placeholder="Write here, then push a cartridge into the slot."
        rows={2}
        spellCheck={false}
        style={{
          display: "block",
          boxSizing: "border-box",
          width: "calc(100% - 32px)",
          maxWidth: 560,
          margin: "0 auto 16px",
          padding: "12px 16px",
          border: 0,
          borderRadius: 14,
          background: "#FFFDFA",
          color: "#141210",
          font: "500 16px/1.4 var(--body)",
          letterSpacing: "normal",
          resize: "none",
        }}
      />
    </ClipboardCartridges>
  );
}

/** Pastes the newest cartridge, copies something else, and pastes that too. */
export const playClipboardCartridges: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  const field = root.querySelector("textarea")!;
  const texts = () =>
    [...root.querySelectorAll("[data-spots] button")].map((button) => button.textContent!);
  /** Goes to a cartridge and pushes it in. */
  const push = async (i: number) => {
    const all = root.getBoundingClientRect();
    const box = root.querySelectorAll("[data-spots] button")[i].getBoundingClientRect();
    const x = (box.left - all.left + box.width * 0.55) / all.width;
    await hand.move(x, (box.top - all.top + box.height * 0.5) / all.height, 900);
    await hand.wait(250);
    await hand.press(110);
  };
  await hand.wait(1700);
  await push(0);
  await hand.wait(2300);
  // the words that are not in the rack now are the next ones to be copied
  const next = clips.findLast((text) => !texts().includes(text)) ?? clips[0];
  const data = new DataTransfer();
  data.setData("text/plain", next);
  root.dispatchEvent(new ClipboardEvent("copy", { bubbles: true, clipboardData: data }));
  await hand.wait(1700);
  await push(0);
  await hand.wait(2600);
  await push(1);
  await hand.wait(2400);
  field.value = "";
  await hand.wait(500);
};
