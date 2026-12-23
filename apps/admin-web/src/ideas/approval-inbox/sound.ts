import { speaker } from "../speaker";

/** Rubber on paper, made on the spot. Only ever after a click. */
let audio: AudioContext | null = null;
const BOOST = 1.4;

/** Call this from a click, or the browser keeps it quiet. */
function awake() {
  if (typeof AudioContext === "undefined") return null;
  audio ??= new AudioContext();
  void audio.resume();
  return audio;
}

function noise(
  at: AudioContext,
  after: number,
  long: number,
  pitch: number,
  loud: number,
) {
  const buffer = at.createBuffer(1, at.sampleRate * long, at.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++)
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = at.createBufferSource();
  const filter = at.createBiquadFilter();
  const volume = at.createGain();
  source.buffer = buffer;
  filter.type = "lowpass";
  filter.frequency.value = pitch;
  volume.gain.value = loud;
  source.connect(filter).connect(volume).connect(speaker(at, BOOST));
  source.start(at.currentTime + after);
}

/** `soft` is the potato. */
export function thump(after: number, soft: boolean) {
  const at = awake();
  if (!at) return;
  const start = at.currentTime + after;
  const drum = at.createOscillator();
  const volume = at.createGain();
  drum.frequency.setValueAtTime(soft ? 95 : 150, start);
  drum.frequency.exponentialRampToValueAtTime(soft ? 60 : 42, start + 0.12);
  volume.gain.setValueAtTime(0.0001, at.currentTime);
  volume.gain.setValueAtTime(soft ? 0.25 : 0.5, start);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
  drum.connect(volume).connect(speaker(at, BOOST));
  drum.start(start);
  drum.stop(start + 0.22);
  // The smack. Small laptop speakers can't play the deep part at all.
  const smack = at.createOscillator();
  const top = at.createGain();
  smack.type = "triangle";
  smack.frequency.setValueAtTime(soft ? 340 : 620, start);
  smack.frequency.exponentialRampToValueAtTime(soft ? 190 : 240, start + 0.08);
  top.gain.setValueAtTime(0.0001, at.currentTime);
  top.gain.setValueAtTime(soft ? 0.2 : 0.35, start);
  top.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
  smack.connect(top).connect(speaker(at, BOOST));
  smack.start(start);
  smack.stop(start + 0.12);
  noise(at, after, soft ? 0.14 : 0.09, soft ? 700 : 3200, soft ? 0.4 : 0.6);
}

export function rip(after: number) {
  const at = awake();
  if (!at) return;
  for (let i = 0; i < 9; i++)
    noise(at, after + i * 0.07, 0.09, i % 2 ? 2600 : 3600, 0.16);
}
