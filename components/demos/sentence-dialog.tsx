"use client";

import { useEffect, useState } from "react";
import { SentenceDialog } from "@/components/ui/sentence-dialog";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

const DETAIL = "This can’t be undone.";
const THINGS = ["this project", "this photo", "this draft"];
const TYPE = { fontFamily: "var(--body)", fontWeight: 400 };

export function SentenceDialogDemo(props: DemoProps) {
  return props.pretend ? <Card {...props} /> : <Page {...props} />;
}

/** On a card it stays in its place, and asks about something else once it has gone. */
function Card({ paused }: DemoProps) {
  const [ask, setAsk] = useState(0);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!closed || paused) return;
    const timer = setTimeout(() => {
      setAsk((now) => (now + 1) % THINGS.length);
      setClosed(false);
    }, 600);
    return () => clearTimeout(timer);
  }, [closed, paused]);
  return (
    <div className="paper desk small">
      <SentenceDialog
        yes="Delete"
        no="Keep"
        what={THINGS[ask]}
        done="Deleted"
        detail={DETAIL}
        danger
        inline
        paused={paused}
        onClose={() => setClosed(true)}
        style={TYPE}
      />
    </div>
  );
}

/** On its page it stays in the preview too, so it scrolls along with the page. */
function Page({ values, paused }: DemoProps) {
  const [open, setOpen] = useState(true);
  const [answer, setAnswer] = useState("");
  const [yes, no, what, done] = [values.yes, values.no, values.what, values.done].map(String);
  return (
    <div className="paper desk">
      <div>
        <div className="room">
          {open ? (
            <SentenceDialog
              yes={yes}
              no={no}
              what={what}
              done={done}
              detail={DETAIL}
              danger
              hold={Number(values.seconds) * 1000}
              inline
              paused={paused}
              onYes={() => setAnswer(`${done}.`)}
              onNo={() => setAnswer("Still here.")}
              onClose={() => setOpen(false)}
              style={{ ...TYPE, width: "calc(100% - 24px)" }}
            />
          ) : (
            <p style={{ overflowWrap: "anywhere" }}>{answer}</p>
          )}
        </div>
        <div className="switches">
          <button type="button" disabled={open} onClick={() => setOpen(true)}>
            Ask again
          </button>
        </div>
      </div>
    </div>
  );
}

/** Thinks about keeping it, then holds Delete until the sentence is gone. The next one it keeps. */
export const playSentenceDialog: Play = async (hand) => {
  const asks = (dialog: HTMLElement) => dialog.dataset.state === "ask";
  const closed = (dialog: HTMLElement) => dialog.dataset.state === "closed";
  await hand.until(asks);
  await hand.wait(1300);
  await hand.move(0.28, 0.81, 1000);
  await hand.wait(1100);
  await hand.move(0.72, 0.81, 700);
  await hand.wait(900);
  await hand.press(1700);
  await hand.move(0.8, 0.94, 900);
  await hand.until(closed);
  await hand.until(asks);
  await hand.wait(1100);
  await hand.move(0.72, 0.81, 700);
  await hand.press(700);
  await hand.wait(700);
  await hand.move(0.28, 0.81, 800);
  await hand.wait(600);
  await hand.press(120);
  await hand.until(closed);
};
