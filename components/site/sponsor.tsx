"use client";

import { useEffect, useRef, useState } from "react";
import { HEART, playSponsorCode } from "@/lib/sponsor-code";
import { site } from "@/lib/site";
import { upiLink } from "@/lib/upi";

/** A small thank-you link at the very end of the first page. It opens a code to scan. */
export function Sponsor() {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    dialog.current!.showModal();
    return playSponsorCode(canvas.current!);
  }, [open]);

  return (
    <aside className="sponsor" id="sponsor" aria-label="Sponsor">
      <div className="wrap">
        <p>Everything here is free to use. If it helped you, you can help pay for the next one.</p>
        <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <svg viewBox="0 0 7 6" aria-hidden="true">
            {HEART.flatMap((row, y) =>
              [...row].map(
                (dot, x) =>
                  dot === "#" && (
                    <rect
                      key={`${x} ${y}`}
                      x={x + 0.04}
                      y={y + 0.04}
                      width="0.92"
                      height="0.92"
                      style={{ transitionDelay: `${(5 - y) * 45}ms` }}
                    />
                  ),
              ),
            )}
          </svg>
          <span>Sponsor {site.name}</span>
        </button>
      </div>
      {open && (
        <dialog ref={dialog} aria-labelledby="sponsor-title" onClose={() => setOpen(false)}>
          <div className="wrap">
            <button type="button" className="close" onClick={() => dialog.current!.close()}>
              Close
            </button>
            <div className="code">
              <canvas ref={canvas} role="img" aria-label={`UPI code that pays ${site.author}`} />
            </div>
            <div className="say">
              <h2 id="sponsor-title">Thank you</h2>
              <p>
                Scan the code with any UPI app and choose the amount yourself. Your app should show
                the name {site.author} before you pay.
              </p>
              <p className="here">
                On this phone? <a href={upiLink()}>Open your UPI app</a>, or take a screenshot and
                pick it in the app’s scanner.
              </p>
            </div>
          </div>
        </dialog>
      )}
    </aside>
  );
}
