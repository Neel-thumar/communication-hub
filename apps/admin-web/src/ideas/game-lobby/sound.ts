import { speaker } from "../speaker";

/** Plastic on plastic, made on the spot. Silent until somebody asks for it. */
let audio: AudioContext | null = null;
const BOOST = 2;

/** Call this from a click, or the browser keeps it quiet. */
export function wakeSound() {
  audio ??= new AudioContext();
  void audio.resume();
}

function noise(at: number, length: number, pitch: number, loud: number) {
  if (!audio) return;
  const buffer = audio.createBuffer(
    1,
    Math.ceil(audio.sampleRate * length),
    audio.sampleRate,
  );
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++)
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 6;
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = pitch;
  filter.Q.value = 1.8;
  const volume = audio.createGain();
  volume.gain.value = loud;
  source.connect(filter).connect(volume).connect(speaker(audio, BOOST));
  source.start(audio.currentTime + at);
}

/** A disc lands. The higher the pile, the higher the click. */
export function clack(row: number, after = 0.3) {
  noise(after, 0.09, 1300 + row * 170, 0.7);
  noise(after + 0.11, 0.05, 1500 + row * 170, 0.2);
}

export function crash() {
  noise(0.12, 0.6, 180, 1.4);
  for (let i = 0; i < 16; i++)
    noise(0.5 + Math.random() * 0.8, 0.07, 1000 + Math.random() * 1600, 0.4);
}
