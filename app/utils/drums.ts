import { getAudio } from "./audio";

// The order matters: shared beats refer to drums by their position here.
export const DRUMS = ["kick", "snare", "hihat", "openHat", "highTom", "floorTom", "crash", "cowbell"] as const;

export type Drum = (typeof DRUMS)[number];

// Exponential ramps can't reach zero, so fade to something inaudible instead.
const SILENCE = 0.0001;

// Clashing square waves are what give synthesized cymbals their metallic ring.
const CYMBAL_FREQUENCIES = [2050, 3042, 3690, 5228, 5404, 8003];

let ringingOpenHat: GainNode | null = null;

// Plays a drum right away, or at a given time on the audio context's clock.
export function playDrum(drum: Drum, time?: number) {
  const { ctx, output, noise } = getAudio();
  const at = time ?? ctx.currentTime;

  // A gain that starts at `level` and dies away over `decay` seconds.
  const envelope = (level: number, decay: number, destination: AudioNode = output) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(SILENCE, at + decay);
    gain.connect(destination);
    return gain;
  };

  const filter = (type: BiquadFilterType, frequency: number, destination: AudioNode) => {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.connect(destination);
    return node;
  };

  const tone = (type: OscillatorType, frequency: number, duration: number, destination: AudioNode) => {
    const oscillator = ctx.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    oscillator.connect(destination);
    oscillator.start(at);
    oscillator.stop(at + duration);
    return oscillator;
  };

  const hiss = (duration: number, destination: AudioNode) => {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.connect(destination);
    // Starting at a random point keeps fast repeats from sounding identical.
    source.start(at, Math.random() * 0.4);
    source.stop(at + duration);
  };

  // A drum skin: a sine whose pitch drops quickly after the hit.
  const skin = (from: number, to: number, drop: number, level: number, decay: number) => {
    const oscillator = tone("sine", from, decay, envelope(level, decay));
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + drop);
  };

  const cymbal = (level: number, decay: number, cutoff: number, destination?: AudioNode) => {
    const highpass = filter("highpass", cutoff, envelope(level, decay, destination));
    const metal = ctx.createGain();
    metal.gain.value = 0.15;
    metal.connect(highpass);
    CYMBAL_FREQUENCIES.forEach((frequency) => tone("square", frequency, decay, metal));
    hiss(decay, highpass);
  };

  switch (drum) {
    case "kick":
      skin(150, 48, 0.12, 1, 0.45);
      hiss(0.02, filter("lowpass", 3000, envelope(0.3, 0.02)));
      break;
    case "snare":
      skin(240, 170, 0.05, 0.5, 0.15);
      hiss(0.22, filter("highpass", 1500, envelope(0.6, 0.22)));
      break;
    case "hihat":
      // Closing the hi-hat cuts off an open one that is still ringing.
      ringingOpenHat?.gain.setTargetAtTime(0, at, 0.01);
      ringingOpenHat = null;
      cymbal(0.25, 0.06, 7000);
      break;
    case "openHat":
      ringingOpenHat = ctx.createGain();
      ringingOpenHat.connect(output);
      cymbal(0.25, 0.45, 7000, ringingOpenHat);
      break;
    case "highTom":
      skin(260, 160, 0.15, 0.8, 0.35);
      break;
    case "floorTom":
      skin(140, 80, 0.18, 0.9, 0.55);
      break;
    case "crash":
      cymbal(0.3, 1.5, 4000);
      break;
    case "cowbell": {
      const bandpass = filter("bandpass", 2640, envelope(0.7, 0.35));
      tone("square", 540, 0.35, bandpass);
      tone("square", 800, 0.35, bandpass);
      break;
    }
  }
}
