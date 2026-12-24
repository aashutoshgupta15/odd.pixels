"use client";

import { useEffect, useState } from "react";
import { UndoOrGone } from "@/components/ui/undo-or-gone";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

const FILES = ["Holiday photos", "Old logo", "Invoice 42", "Draft 7"];

export function UndoOrGoneDemo(props: DemoProps) {
  return props.pretend ? <Card {...props} /> : <Page {...props} />;
}

/** On a card, something new is deleted each time the last notice has closed. */
function Card({ paused }: DemoProps) {
  const [file, setFile] = useState(0);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!closed || paused) return;
    const timer = setTimeout(() => {
      setFile((now) => (now + 1) % FILES.length);
      setClosed(false);
    }, 700);
    return () => clearTimeout(timer);
  }, [closed, paused]);
  return (
    <div className="paper">
      <UndoOrGone
        item={FILES[file]}
        duration={5000}
        shortcut={false}
        onClose={() => setClosed(true)}
        paused={paused}
        style={{ width: "calc(100% - 48px)", fontFamily: "var(--body)" }}
      />
    </div>
  );
}

function Page({ values, paused }: DemoProps) {
  const [file, setFile] = useState<"here" | "notice" | "gone">("here");
  const [kept, setKept] = useState(true);
  const item = String(values.item);
  return (
    <div className="paper desk">
      <div>
        <div className="room">
          {file === "notice" ? (
            <UndoOrGone
              item={item}
              duration={Number(values.seconds) * 1000}
              onUndo={() => setKept(true)}
              onExpire={() => setKept(false)}
              onClose={() => setFile(kept ? "here" : "gone")}
              paused={paused}
              style={{ width: "calc(100% - 40px)", margin: "0 auto", fontFamily: "var(--body)" }}
            />
          ) : (
            <p style={{ overflowWrap: "anywhere" }}>
              {file === "here" ? item : `${item} is gone for good.`}
            </p>
          )}
        </div>
        <div className="switches">
          <button
            type="button"
            disabled={file === "notice"}
            onClick={() => setFile(file === "here" ? "notice" : "here")}
          >
            {file === "gone" ? "Start again" : "Delete it"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Undoes the first one while it still can, then lets the next one go. */
export const playUndoOrGone: Play = async (hand) => {
  await hand.until((notice) => notice.dataset.state === "run");
  await hand.wait(1700);
  await hand.move(0.74, 0.62, 900);
  await hand.wait(1100);
  await hand.press(120);
  await hand.move(0.82, 0.92, 800);
  await hand.until((notice) => notice.dataset.state === "in");
  await hand.until((notice) => notice.dataset.state === "closed");
  await hand.wait(300);
};
