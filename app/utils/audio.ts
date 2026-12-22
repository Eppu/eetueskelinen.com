// The one audio context everything on the site plays through. Sounds are synthesized when
// they're needed, so there are no samples to download.

interface Audio {
  ctx: AudioContext;
  output: AudioNode;
  noise: AudioBuffer;
}

// How far above full volume sounds can add up to before the soft clipping runs out.
const HEADROOM = 4;

let audio: Audio | null = null;

export const softClipCurve = (drive: number) =>
  Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * drive));

// Call this from an interaction, since browsers don't allow sound before one.
export function getAudio(): Audio {
  audio ??= createAudio();
  if (audio.ctx.state !== "running") void audio.ctx.resume();
  return audio;
}

function createAudio(): Audio {
  const ctx = new AudioContext();

  // Several sounds at once would distort harshly, so round the peaks off instead. A
  // compressor could do this too, but it adds latency and swallows the very first sound.
  const softClip = ctx.createWaveShaper();
  softClip.curve = softClipCurve(HEADROOM);
  softClip.connect(ctx.destination);

  const output = ctx.createGain();
  output.gain.value = 1 / HEADROOM;
  output.connect(softClip);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  // On touch screens, putting a finger down doesn't count as an interaction but lifting it
  // does. Phones also pause audio when locked. Either way the next interaction gets it going.
  const unlock = () => {
    if (ctx.state !== "running") void ctx.resume();
  };
  ["pointerup", "touchend", "click", "keydown"].forEach((type) => window.addEventListener(type, unlock, true));

  return { ctx, output, noise };
}
