import { speaker } from "../speaker";

/** Ward noises, made on the spot. Silent until somebody switches them on. */
let audio: AudioContext | null = null;
const BOOST = 2.5;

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
  volume.gain.exponentialRampToValueAtTime(loud, t + long * 0.08);
  volume.gain.exponentialRampToValueAtTime(0.0001, t + long);
  voice.connect(volume).connect(speaker(audio, BOOST));
  voice.start(t);
  voice.stop(t + long);
}

export function playSound(what: "bell" | "eat" | "dropped" | "sing") {
  // Her foot, then the bell under it.
  if (what === "bell") {
    tone("sine", 0.2, 0.12, 140, 60, 0.3);
    tone("sine", 0.24, 1.1, 2093, 2088, 0.12);
    tone("sine", 0.24, 0.6, 5274, 5260, 0.04);
  }
  if (what === "eat")
    for (const at of [0.35, 0.6, 0.85])
      tone("sawtooth", at, 0.07, 260, 70, 0.1);
  if (what === "dropped") {
    tone("triangle", 0.45, 0.15, 300, 80, 0.3);
    for (const at of [0.45, 0.53, 0.61, 0.69])
      tone("sine", at, 0.09, 1760, 1700, 0.07);
  }
  // Mi, mi, miii. A drive has only so much voice.
  if (what === "sing") {
    tone("triangle", 0.05, 0.22, 392, 396, 0.14);
    tone("triangle", 0.32, 0.22, 494, 498, 0.14);
    tone("triangle", 0.6, 0.75, 587, 598, 0.16);
  }
}
