import { speaker } from "../speaker";

/** The orchestra, made on the spot. Plays only during a show you opened. */
let audio: AudioContext | null = null;
const BOOST = 5;

/** Call this from a click, or the browser keeps it quiet. */
export function wakeSound() {
  if (typeof AudioContext === "undefined") return;
  audio ??= new AudioContext();
  void audio.resume();
}

function tone(
  pitch: number,
  after: number,
  length: number,
  loud: number,
  type: OscillatorType = "triangle",
) {
  if (!audio) return;
  const at = audio.currentTime + after;
  const voice = audio.createOscillator();
  const volume = audio.createGain();
  voice.type = type;
  voice.frequency.value = pitch;
  volume.gain.setValueAtTime(0.0001, at);
  volume.gain.exponentialRampToValueAtTime(loud, at + 0.03);
  volume.gain.exponentialRampToValueAtTime(0.0001, at + length);
  voice.connect(volume).connect(speaker(audio, BOOST));
  voice.start(at);
  voice.stop(at + length);
}

export function fanfare() {
  [392, 392, 392, 523, 659, 784].forEach((p, i) =>
    tone(p, [0, 0.16, 0.32, 0.48, 0.8, 1.12][i]!, i > 2 ? 0.7 : 0.16, 0.07),
  );
  [262, 330, 392].forEach((p) => tone(p, 1.12, 1.1, 0.04));
}
/** Somebody in a box says go. */
export function chime() {
  tone(659, 0, 0.35, 0.07);
  tone(880, 0.12, 0.6, 0.07);
}

export function honk() {
  tone(147, 0, 0.9, 0.06, "sawtooth");
  tone(139, 0.05, 1.5, 0.05, "sawtooth");
}

export function applause(warm: boolean) {
  if (!audio) return;
  const seconds = warm ? 3.2 : 1.4;
  const buffer = audio.createBuffer(
    1,
    audio.sampleRate * seconds,
    audio.sampleRate,
  );
  const data = buffer.getChannelData(0);
  const claps = warm ? 420 : 40;
  const long = audio.sampleRate * 0.012;
  for (let i = 0; i < claps; i++) {
    const from = Math.floor(Math.random() * (data.length - long));
    const loud = 0.25 * (1 - from / data.length);
    for (let k = 0; k < long; k++)
      data[from + k]! += (Math.random() * 2 - 1) * loud * (1 - k / long);
  }
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1500;
  filter.Q.value = 0.6;
  source.buffer = buffer;
  source.connect(filter).connect(speaker(audio, BOOST));
  source.start();
}
