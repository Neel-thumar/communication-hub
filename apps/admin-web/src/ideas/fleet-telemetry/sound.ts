import { speaker } from "../speaker";

/** Horns, made on the spot. Silent until somebody asks for it. */
let audio: AudioContext | null = null;
const BOOST = 2.5;

/** Call this from a click, or the browser keeps it quiet. */
export function wakeSound() {
  audio ??= new AudioContext();
  void audio.resume();
}

function horn(pitch: number, length: number, loud: number, after = 0) {
  if (!audio) return;
  const at = audio.currentTime + after;
  const volume = audio.createGain();
  volume.gain.setValueAtTime(0, at);
  volume.gain.linearRampToValueAtTime(loud, at + 0.12);
  volume.gain.setValueAtTime(loud, at + length - 0.2);
  volume.gain.linearRampToValueAtTime(0, at + length);
  const muffle = audio.createBiquadFilter();
  muffle.type = "lowpass";
  muffle.frequency.value = pitch * 5;
  muffle.connect(volume).connect(speaker(audio, BOOST));
  // Two pipes that don't quite agree, like every real horn.
  for (const off of [1, 1.012]) {
    const pipe = audio.createOscillator();
    pipe.type = "sawtooth";
    pipe.frequency.setValueAtTime(pitch * off, at);
    pipe.frequency.linearRampToValueAtTime(pitch * off * 0.96, at + length);
    pipe.connect(muffle);
    pipe.start(at);
    pipe.stop(at + length);
  }
}

export const foghorn = () => {
  horn(82, 1.5, 0.12);
  horn(61, 0.9, 0.12, 1.4);
};
/** Small boats have small horns. */
export const answer = (place: number) => {
  const pitch = 150 + ((place * 53) % 260);
  horn(pitch, 0.35, 0.07);
  horn(pitch, 0.5, 0.07, 0.45);
};
