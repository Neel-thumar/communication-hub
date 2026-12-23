import { speaker } from "../speaker";

/** A wooden turntable and a small counter bell, made on the spot. */
let audio: AudioContext | null = null;
const BOOST = 4;

/** Call this from a click, or the browser keeps it quiet. */
export function wakeSound() {
  if (typeof AudioContext === "undefined") return;
  audio ??= new AudioContext();
  void audio.resume();
}

function tone(
  pitch: number,
  length: number,
  loud: number,
  type: OscillatorType,
  slide = 1,
) {
  if (!audio) return;
  const at = audio.currentTime;
  const voice = audio.createOscillator();
  const volume = audio.createGain();
  voice.type = type;
  voice.frequency.setValueAtTime(pitch, at);
  voice.frequency.exponentialRampToValueAtTime(pitch * slide, at + length);
  volume.gain.setValueAtTime(loud, at);
  volume.gain.exponentialRampToValueAtTime(0.0001, at + length);
  voice.connect(volume).connect(speaker(audio, BOOST));
  voice.start(at);
  voice.stop(at + length);
}

/** One tooth of the wheel. */
export const click = () => tone(190, 0.05, 0.05, "square", 0.5);
export const thump = () => tone(95, 0.22, 0.16, "sine", 0.5);
export const ding = () => {
  tone(1568, 0.7, 0.05, "sine");
  tone(2637, 0.4, 0.02, "sine");
};
