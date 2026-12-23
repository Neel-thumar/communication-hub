import { speaker } from "../speaker";
import type { Act } from "./show-state";

/** Dog noises, made on the spot. Silent until somebody switches them on. */
let audio: AudioContext | null = null;
const BOOST = 2.2;

/** Call this from a click, or the browser keeps it quiet. */
export function wakeSound() {
  audio ??= new AudioContext();
  void audio.resume();
}

function tone(
  wave: OscillatorType,
  at: number,
  long: number,
  from: number,
  to: number,
  loud: number,
) {
  if (!audio) return;
  const t = audio.currentTime + at;
  const voice = audio.createOscillator();
  const volume = audio.createGain();
  voice.type = wave;
  voice.frequency.setValueAtTime(from, t);
  voice.frequency.exponentialRampToValueAtTime(to, t + long);
  volume.gain.setValueAtTime(0.0001, t);
  volume.gain.exponentialRampToValueAtTime(loud, t + long * 0.15);
  volume.gain.exponentialRampToValueAtTime(0.0001, t + long);
  voice.connect(volume).connect(speaker(audio, BOOST));
  voice.start(t);
  voice.stop(t + long);
}

export function playSound(act: Act) {
  if (act === "bark")
    for (const at of [0.06, 0.48, 0.9]) {
      tone("sawtooth", at, 0.13, 420, 170, 0.11);
      tone("square", at, 0.09, 210, 120, 0.06);
    }
  if (act === "reverse")
    for (const at of [0, 0.4, 0.8, 1.2])
      tone("square", at, 0.2, 990, 985, 0.03);
  if (act === "bonk") {
    tone("sine", 0, 0.28, 190, 60, 0.4);
    tone("triangle", 0, 0.08, 900, 300, 0.12);
  }
  if (act === "crunch")
    for (const at of [0.17, 0.39]) tone("sawtooth", at, 0.06, 240, 60, 0.14);
  if (act === "yawn") {
    tone("triangle", 0.4, 0.55, 260, 620, 0.07);
    tone("triangle", 0.9, 0.75, 620, 180, 0.07);
  }
  if (act === "ouch") tone("sine", 0.22, 0.2, 500, 1500, 0.09);
}
