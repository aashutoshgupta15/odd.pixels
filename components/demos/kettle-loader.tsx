"use client";

import { useEffect, useState } from "react";
import { KettleLoader } from "@/components/ui/kettle-loader";
import type { DemoProps } from "@/components/demos";
import type { Play } from "@/lib/hand";

/** How often the made-up upload moves on, in milliseconds. */
const BEAT = 250;

export function KettleLoaderDemo({ values, paused, pretend }: DemoProps) {
  const seconds = pretend ? 9 : Number(values.seconds);
  // On a card it is already under way.
  const first = pretend ? 0.4 : 0;
  const [progress, setProgress] = useState(first);
  const [error, setError] = useState(false);
  const [sound, setSound] = useState(false);
  const [finished, setFinished] = useState(false);
  const restart = () => {
    setProgress(first);
    setError(false);
    setFinished(false);
  };

  const loading = !paused && !error && progress < 1;
  useEffect(() => {
    if (!loading) return;
    // Real uploads come in bits, too.
    const timer = setInterval(() => {
      setProgress((now) =>
        Math.min(now + ((0.3 + Math.random() * 1.4) * BEAT) / 1000 / seconds, 1),
      );
    }, BEAT);
    return () => clearInterval(timer);
  }, [loading, seconds]);
  // On a card it starts again by itself.
  useEffect(() => {
    if (!pretend || !finished || paused) return;
    const timer = setTimeout(restart, 2600);
    return () => clearTimeout(timer);
  });

  const kettle = (
    <KettleLoader
      progress={progress}
      label={String(values.label)}
      doneLabel="Chai is ready"
      error={error}
      errorLabel="The gas ran out"
      sound={sound && !pretend}
      onFinish={() => setFinished(true)}
      paused={paused}
      style={{ width: pretend ? 440 : 360, margin: "0 auto", fontFamily: "var(--display)" }}
    />
  );
  if (pretend) return <div className="paper desk small">{kettle}</div>;
  return (
    <div className="paper desk">
      <div>
        {kettle}
        <div className="switches">
          <button type="button" aria-pressed={sound} onClick={() => setSound(!sound)}>
            {sound ? "Sound is on" : "Turn on the sound"}
          </button>
          <button type="button" onClick={restart}>
            Boil it again
          </button>
          <button type="button" disabled={error || progress >= 1} onClick={() => setError(true)}>
            Cut the gas
          </button>
        </div>
      </div>
    </div>
  );
}

/** It boils by itself, so the hand only gets out of the way. */
export const playKettleLoader: Play = async (hand) => {
  await hand.move(0.9, 0.86, 1400);
  await hand.wait(60000);
};
