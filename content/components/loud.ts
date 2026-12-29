import type { ComponentEntry } from "@/lib/components";

const THREE = "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js";

export const loud: ComponentEntry = {
  slug: "loud",
  name: "Loud",
  description:
    "A volume control that is the word LOUD, stacked from loose plates. Push it into the floor to turn it down, pull it up until it runs hot, and slap it to mute. The plates jump to your music.",
  teaser: "The volume is a word. Push it down, pull it up, or slap it silent.",
  keywords:
    "volume slider control sound audio music player mute unmute loudness level equalizer equaliser visualizer visualiser spectrum analyser speaker range knob fader 3d three webgl",
  kind: "volume control",
  group: "sites",
  about:
    "For players where sound is the point. The height of the word is the volume, so you see it from across the room, and the colour warns you before your ears do. Give it the sound, and each letter listens to a part of it: L to the bass, D to the hiss.",
  fits: [
    { where: "Music and radio apps", how: "The main volume on the page of a song." },
    { where: "Artist and label sites", how: "A first screen that people play with." },
    { where: "Video players and games", how: "The volume in the sound settings." },
    { where: "Sound tools", how: "A level that people can read at a glance." },
  ],
  controls: [
    { key: "value", label: "Volume", type: "range", value: 0.6, min: 0, max: 1, step: 0.05 },
  ],
  props: [
    { name: "value", required: true, description: "The volume, from 0 to 1." },
    { name: "onChange", description: "Gets the volume that somebody set, from 0 to 1." },
    {
      name: "analyser",
      description:
        "An AnalyserNode with your sound. The plates and the floor move to it. Connect it before the gain.",
    },
    { name: "playing", description: "If the sound plays. It changes the button." },
    {
      name: "onPlay",
      description: "Play or pause was pressed. Without it, there is no such button.",
    },
    { name: "label", default: "Volume", description: "What screen readers call it." },
    { name: "paused", default: "false", description: "Holds everything still." },
    { name: "className", description: "Classes for the whole box. React only." },
    { name: "style", description: "Styles for the whole box, such as its height. React only." },
  ],
  notes: [
    "It doesn’t play or change any sound by itself. Set the volume of your player in onChange.",
    "Set your gain to the volume times itself. Ears work that way, and the quiet half gets easier to set.",
    "A tap mutes it. The next tap brings back the volume from before.",
    "Without an analyser it’s a volume control that stands still, and the floor shows only how you move it.",
    "The tune in this demo is made up by the page. It starts when you press play.",
    "On a phone, drag the word up and down. Beside the word, your finger scrolls the page.",
    "With a keyboard, the arrow keys set the volume in steps of 5, and M or Space mutes. Screen readers hear a slider.",
    "With reduced motion turned on, it doesn’t jump to the sound.",
    "Without 3D, it’s a plain slider with the same number.",
    "It needs one package, three, for the 3D. That’s loaded only when the component comes into view.",
  ],
  usage: {
    react: (v) => `"use client";

import { useRef, useState } from "react";
import { Loud } from "@/components/ui/loud";

export default function Example() {
  const player = useRef<HTMLAudioElement>(null);
  const sound = useRef<{ audio: AudioContext; gain: GainNode }>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [volume, setVolume] = useState(${v.value});
  const [playing, setPlaying] = useState(false);

  const change = (volume: number) => {
    setVolume(volume);
    if (sound.current) sound.current.gain.gain.value = volume ** 2;
  };
  const play = (on: boolean) => {
    if (!sound.current) {
      // the sound goes to the plates first, then through the volume
      const audio = new AudioContext();
      const listener = audio.createAnalyser();
      const gain = audio.createGain();
      gain.gain.value = volume ** 2;
      const source = audio.createMediaElementSource(player.current!);
      source.connect(listener).connect(gain).connect(audio.destination);
      sound.current = { audio, gain };
      setAnalyser(listener);
    }
    sound.current.audio.resume();
    if (on) player.current!.play();
    else player.current!.pause();
    setPlaying(on);
  };

  return (
    <>
      <audio ref={player} src="/song.mp3" loop />
      <Loud value={volume} onChange={change} analyser={analyser} playing={playing} onPlay={play} />
    </>
  );
}`,
    html: (v, source) => `<div id="loud"></div>
<audio id="song" src="song.mp3" loop></audio>

<style>
  #loud { position: relative; isolation: isolate; box-sizing: border-box; width: 100%; max-width: 900px; aspect-ratio: 7 / 5; overflow: hidden; background: #2A48F5; color: #FFF4DC; font-family: sans-serif }
</style>

<script type="importmap">
{ "imports": { "three": "${THREE}" } }
</script>

<script type="module">
${source}

const box = document.getElementById("loud");
const song = document.getElementById("song");
let audio, gain;
/** Changes the options, and shows it. */
const set = (change) => {
  Object.assign(options, change);
  box.dispatchEvent(new Event("refresh"));
};
const options = {
  value: ${v.value},
  onChange: (value) => {
    if (gain) gain.gain.value = value ** 2;
    set({ value });
  },
  playing: false,
  onPlay: (playing) => {
    if (!audio) {
      // the sound goes to the plates first, then through the volume
      audio = new AudioContext();
      gain = audio.createGain();
      gain.gain.value = options.value ** 2;
      options.analyser = audio.createAnalyser();
      const source = audio.createMediaElementSource(song);
      source.connect(options.analyser).connect(gain).connect(audio.destination);
    }
    audio.resume();
    if (playing) song.play();
    else song.pause();
    set({ playing });
  },
};
mountLoud(box, options);
</script>`,
  },
};
