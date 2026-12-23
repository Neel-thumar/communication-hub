const speakers = new WeakMap<AudioContext, AudioNode>();

/**
 * What a page plays into instead of `audio.destination`: louder, with a
 * limiter so that many sounds at once don't crackle. `boost` counts only the
 * first time, so a page always uses the same one.
 */
export function speaker(audio: AudioContext, boost: number): AudioNode {
  let input = speakers.get(audio);
  if (!input) {
    const volume = audio.createGain();
    volume.gain.value = boost;
    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 4;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    volume.connect(limiter).connect(audio.destination);
    input = volume;
    speakers.set(audio, input);
  }
  return input;
}
