import { TicketPunchCode } from "@/components/ui/ticket-punch-code";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

const CODE = "48205917";

export function TicketPunchCodeDemo({ values, paused, pretend }: DemoProps) {
  const length = Number(values.length);
  const code = CODE.slice(0, length);
  return (
    <div className="paper">
      <TicketPunchCode
        length={length}
        title={String(values.title)}
        hint={`Try ${code}. Any other code jams the press.`}
        // Only pretends to check. A real code is checked on a server.
        onVerify={async (typed) => {
          await new Promise((done) => setTimeout(done, 1200));
          return typed === code;
        }}
        resetAfter={pretend ? 3600 : 6000}
        paused={paused}
        style={{ width: "100%", maxWidth: pretend ? "100%" : 600, fontFamily: "var(--body)" }}
      />
    </div>
  );
}

/** Types a wrong code, jams the press, then gets it right and tears off the stub. */
export const playTicketPunchCode: Play = async (hand) => {
  await hand.move(0.2, 0.62, 1300);
  await hand.press(120);
  await hand.wait(400);
  await hand.type("482951", 230);
  await hand.move(0.66, 0.94, 1100);
  await hand.until((ticket) => ticket.dataset.phase === "jammed");
  await hand.until((ticket) => ticket.dataset.phase === "typing");
  await hand.wait(700);
  await hand.type(CODE.slice(0, 6), 230);
  await hand.until((ticket) => ticket.dataset.phase === "open");
  await hand.until((ticket) => ticket.dataset.phase === "typing");
  await hand.wait(1100);
};
