"use client";

import { useEffect, useState } from "react";
import { TinCanNotice } from "@/components/ui/tin-can-notice";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

export function TinCanNoticeDemo({ values, paused, pretend }: DemoProps) {
  const [online, setOnline] = useState(false);

  // On a card the connection soon goes again.
  useEffect(() => {
    if (!pretend || !online || paused) return;
    const timer = setTimeout(() => setOnline(false), 4800);
    return () => clearTimeout(timer);
  }, [pretend, online, paused]);

  const notice = (
    <TinCanNotice
      online={online}
      pending={online ? 0 : Number(values.pending)}
      retryLabel={String(values.retryLabel)}
      onRetry={() => new Promise((done) => setTimeout(done, 600)).then(() => setOnline(true))}
      stay={pretend ? Infinity : undefined}
      paused={paused}
      style={{ width: pretend ? "calc(100% - 48px)" : 600, fontFamily: "var(--display)" }}
    />
  );
  if (pretend) return <div className="paper">{notice}</div>;
  return (
    <div className="paper desk">
      <div>
        <div className="room">{notice}</div>
        <div className="switches">
          <button type="button" onClick={() => setOnline(!online)}>
            {online ? "Lose the connection" : "Get it back"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Plucks at the word, then presses the button and watches the notes go. */
export const playTinCanNotice: Play = async (hand) => {
  await hand.wait(1500);
  await hand.move(0.3, 0.36, 1500);
  await hand.move(0.72, 0.38, 1500);
  await hand.wait(300);
  await hand.move(0.5, 0.79, 900);
  await hand.wait(250);
  await hand.press(120);
  hand.tap("button");
  await hand.move(0.62, 0.94, 900);
  await hand.until((notice) => notice.dataset.online === "true");
  await hand.until((notice) => notice.dataset.online === "false");
  await hand.wait(1200);
};
