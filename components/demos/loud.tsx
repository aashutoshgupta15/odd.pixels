"use client";

import { useEffect, useMemo, useState } from "react";
import type { DemoProps } from "@/components/demos";
import { type Listener, Loud } from "@/components/ui/loud";
import type { Play } from "@/lib/hand";
import { filled } from "./parts";

const BEAT = 60 / 112;

/** Four bars of a made-up tune, worked out sample by sample: drums, bass, chords and a few high notes. */
function makeTune(audio: BaseAudioContext) {
  const rate = audio.sampleRate;
  const length = Math.round(BEAT * 16 * rate);
  const tune = audio.createBuffer(1, length, rate);
  const out = tune.getChannelData(0);
  /** Adds a sound at a beat. It runs over the end into the start, because the tune goes round. */
  const add = (beat: number, seconds: number, wave: (t: number, i: number) => number) => {
    const start = Math.round(beat * BEAT * rate);
    for (let i = 0; i < seconds * rate; i++) out[(start + i) % length] += wave(i / rate, i);
  };
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const note = (n: number) => 440 * 2 ** ((n - 69) / 12);
  const sine = (hz: number, t: number) => Math.sin(2 * Math.PI * hz * t);
  for (let beat = 0; beat < 16; beat++) {
    add(
      beat,
      0.32,
      (t) => 0.9 * Math.sin(330 * Math.exp(-t * 26) * -0.24 + 330 * t) * Math.exp(-t * 11),
    );
    if (beat % 2)
      add(beat, 0.22, (t) => (noise() * 0.42 + sine(190, t) * 0.25) * Math.exp(-t * 19));
    for (const [off, loud] of [
      [0, 0.1],
      [0.5, 0.26],
      [0.75, 0.13],
    ]) {
      let before = 0;
      add(beat + off, 0.07, (t) => {
        const now = noise();
        const high = now - before;
        before = now;
        return high * loud * Math.exp(-t * 60);
      });
    }
  }
  const bars = [
    { bass: 33, chord: [57, 60, 64, 67] },
    { bass: 29, chord: [57, 60, 65, 69] },
    { bass: 36, chord: [55, 60, 64, 67] },
    { bass: 31, chord: [55, 59, 62, 69] },
  ];
  bars.forEach(({ bass, chord }, bar) => {
    for (const at of [0, 0.75, 1.5, 2.5, 3.25]) {
      const hz = note(bass);
      const tone = (t: number) =>
        sine(hz, t) + 0.5 * sine(hz * 2, t) + 0.3 * sine(hz * 3, t) + 0.2 * sine(hz * 5, t);
      add(bar * 4 + at, 0.34, (t) => 0.3 * tone(t) * Math.min(1, t * 200) * Math.exp(-t * 7));
    }
    for (const at of [0.5, 2, 3.5])
      for (const n of chord) {
        const hz = note(n);
        const tone = (t: number) => sine(hz, t) + 0.4 * sine(hz * 2, t) + 0.25 * sine(hz * 4, t);
        add(bar * 4 + at, 0.5, (t) => 0.075 * tone(t) * Math.min(1, t * 90) * Math.exp(-t * 6));
      }
    [0, 1.25, 2.75].forEach((at, i) => {
      const hz = note(chord[(i + bar) % 4] + 24);
      add(bar * 4 + at, 0.6, (t) => 0.11 * sine(hz + 5 * sine(5, t), t) * Math.exp(-t * 6));
    });
  });
  const top = out.reduce((most, n) => Math.max(most, Math.abs(n)), 0);
  for (let i = 0; i < length; i++) out[i] = Math.tanh((out[i] / top) * 1.6) * 0.8;
  return tune;
}

/** A player for the tune. It is made with the first click, because browsers want one before the first sound. */
function createPlayer() {
  const audio = new AudioContext();
  const source = audio.createBufferSource();
  const analyser = audio.createAnalyser();
  const gain = audio.createGain();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.6;
  gain.gain.value = 0;
  source.buffer = makeTune(audio);
  source.loop = true;
  // the plates hear it before the volume does its work
  source.connect(analyser).connect(gain).connect(audio.destination);
  source.start();
  return { audio, analyser, gain };
}

/** Something like that tune for a card, which has to be silent. */
function pretendTune(): Listener {
  return {
    frequencyBinCount: 512,
    context: { sampleRate: 48000 },
    getByteFrequencyData(data) {
      const beat = performance.now() / 1000 / BEAT;
      const hit = (every: number, off: number, fall: number) =>
        Math.exp(-((beat / every + off) % 1) * every * fall);
      const swing = 0.75 + 0.25 * Math.sin(beat * 0.8);
      const levels = [
        [150, hit(1, 0, 3.4)],
        [620, 0.85 * hit(1.5, 0.3, 2.6) * swing],
        [2700, 0.9 * hit(2, 0.5, 2.2)],
        [24000, 0.8 * hit(0.5, 0.5, 4.5) * swing],
      ];
      for (let i = 0; i < data.length; i++) {
        const [, level] = levels.find(([hz]) => i * (24000 / data.length) < hz)!;
        data[i] = 255 * (0.26 + 0.55 * level);
      }
    },
  };
}

export function LoudDemo({ values, paused, pretend }: DemoProps) {
  const start = Number(values.value);
  const [volume, setVolume] = useState(start);
  const [from, setFrom] = useState(start);
  const [playing, setPlaying] = useState(false);
  if (from !== start) {
    setFrom(start);
    setVolume(start);
  }
  const [player, setPlayer] = useState<ReturnType<typeof createPlayer>>();
  const play = (on: boolean) => {
    setPlaying(on);
    if (!on || player) return;
    try {
      setPlayer(createPlayer());
    } catch {
      // without sound it is still a volume control
    }
  };
  useEffect(() => {
    player?.gain.gain.setTargetAtTime(volume ** 2 * 0.8, player.audio.currentTime, 0.02);
  }, [player, volume]);
  useEffect(() => {
    if (playing && !paused) player?.audio.resume().catch(() => {});
    else player?.audio.suspend().catch(() => {});
  }, [player, playing, paused]);
  useEffect(() => () => void player?.audio.close().catch(() => {}), [player]);
  const silent = useMemo(() => (pretend ? pretendTune() : null), [pretend]);
  return (
    <Loud
      value={volume}
      onChange={setVolume}
      analyser={silent ?? player?.analyser}
      playing={!!pretend || playing}
      onPlay={pretend ? undefined : play}
      paused={paused}
      style={filled}
    />
  );
}

/** Pushes the word down, pulls it up until it is red, and slaps it silent and back. */
export const playLoud: Play = async (hand) => {
  await hand.until((root) => root.dataset.ready === "");
  await hand.wait(1600);
  await hand.move(0.62, 0.4, 1000);
  await hand.wait(300);
  await hand.drag(0.62, 0.56, 900);
  await hand.wait(1000);
  await hand.drag(0.6, 0.1, 1700);
  await hand.wait(2600);
  await hand.move(0.36, 0.36, 700);
  await hand.wait(200);
  await hand.press(110);
  await hand.wait(1900);
  await hand.press(110);
  await hand.wait(2000);
  await hand.drag(0.36, 0.54, 1000);
  await hand.move(0.86, 0.9, 900);
  await hand.wait(1400);
};
