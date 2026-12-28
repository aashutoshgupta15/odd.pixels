import type { DemoProps } from "@/components/demos";
import { OtpPadlock } from "@/components/ui/otp-padlock";
import type { Play } from "@/lib/hand";

const CODE = "73046215";

export function OtpPadlockDemo({ values, paused, pretend }: DemoProps) {
  const length = Number(values.length);
  const code = CODE.slice(0, length);
  return (
    <OtpPadlock
      length={length}
      // Only pretends to check. A real code is checked on a server.
      onComplete={async (typed) => {
        await new Promise((done) => setTimeout(done, 500));
        return typed === code;
      }}
      sound={!pretend}
      paused={paused}
      style={{ height: "100%", aspectRatio: "auto", fontFamily: "var(--body)" }}
    >
      <button
        type="button"
        onClick={(e) => {
          // the same as a paste from the keyboard, but without the visitor's clipboard
          const data = new DataTransfer();
          data.setData("text/plain", code);
          e.currentTarget.dispatchEvent(
            new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }),
          );
        }}
        style={{
          height: 48,
          padding: "0 clamp(16px, 9px + 2vw, 24px)",
          border: 0,
          borderRadius: 24,
          background: "#141210",
          color: "#FFFFFF",
          font: "600 17px/1 var(--body)",
          letterSpacing: "normal",
          cursor: "pointer",
        }}
      >
        {pretend ? "Paste" : `Paste ${code}`}
      </button>
    </OtpPadlock>
  );
}

/** Types a wrong code and rattles the lock, then pastes the right one and pops it open. */
export const playOtpPadlock: Play = async (hand) => {
  let root!: HTMLElement;
  await hand.until((one) => {
    root = one;
    return one.dataset.ready === "";
  });
  const says = (text: string) => () =>
    !!root.querySelector("[role=status]")!.textContent!.startsWith(text);
  await hand.wait(900);
  await hand.move(0.3, 0.5, 900);
  await hand.type("730469", 260);
  await hand.until(says("Wrong"));
  const all = root.getBoundingClientRect();
  const box = root.querySelector("[data-more] button")!.getBoundingClientRect();
  const [x, y] = [box.left - all.left + box.width * 0.6, box.top - all.top + box.height * 0.6];
  await hand.wait(900);
  await hand.move(x / all.width, y / all.height, 1000);
  // the wrong numbers go first
  await hand.until(
    () => !/\d/.test(root.querySelector("input")!.getAttribute("aria-description")!),
  );
  await hand.wait(500);
  hand.tap("[data-more] button");
  await hand.until(() => root.dataset.open === "");
  await hand.wait(1500);
  await hand.move(0.5, 0.45, 900);
  await hand.wait(700);
  await hand.press(110);
  await hand.wait(2400);
};
