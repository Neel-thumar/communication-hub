import { speaker } from "../speaker";
import type { Note } from "./band-state";

/** Off until somebody switches it on. Then every message is really a note. */
let audio: AudioContext | null = null;
const BOOST = 5;

/** Call this from the click on the switch. */
export function soundOn() {
  if (typeof AudioContext === "undefined") return;
  audio ??= new AudioContext();
  void audio.resume();
}

/** A minor pentatonic, so one at a time always sounds like a tune. */
const scale = [220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];

export function playBeat(notes: readonly Note[]) {
  if (!audio) return;
  const loud = 0.09 / Math.sqrt(Math.max(1, notes.length));
  for (const n of notes) {
    if (n.from === "you") continue;
    const at = audio.currentTime + n.slot * 0.16;
    const voice = audio.createOscillator();
    const volume = audio.createGain();
    const octave = n.from === "reviewer" ? 0.5 : 1;
    // In a crowd nobody listens for the key any more.
    const off = notes.length > 2 ? 1 + ((n.id % 5) - 2) * 0.035 : 1;
    voice.type =
      n.from === "coder"
        ? "sawtooth"
        : n.from === "reviewer"
          ? "sine"
          : "triangle";
    voice.frequency.value =
      scale[Math.min(8, Math.max(0, n.pitch))]! * octave * off;
    const length = n.from === "tester" ? 0.18 : 0.5;
    const level =
      n.from === "coder"
        ? loud * 0.45
        : n.from === "reviewer"
          ? loud * 1.8
          : loud;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(level, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + length);
    voice.connect(volume).connect(speaker(audio, BOOST));
    voice.start(at);
    voice.stop(at + length);
  }
}
