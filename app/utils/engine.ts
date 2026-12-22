import { getAudio, softClipCurve } from "./audio";

// How many times a second the engine fires, which is what we hear as its pitch.
const IDLE = 34;
const REDLINE = 165;

// Turns the whole engine up or down. It drones on, so it needs far less than a drum hit does.
const LOUDNESS = 0.1;

// A motorcycle engine: two rough oscillators and some exhaust noise that puffs in time
// with them, pushed through distortion and a filter that opens up with the throttle.
export function startEngine() {
  const { ctx, output, noise } = getAudio();

  const pan = ctx.createStereoPanner();
  const loudness = ctx.createGain();
  loudness.gain.value = LOUDNESS;
  pan.connect(loudness).connect(output);

  const volume = ctx.createGain();
  volume.gain.value = 0;
  volume.connect(pan);

  const muffler = ctx.createBiquadFilter();
  muffler.type = "lowpass";
  muffler.frequency.value = 500;
  muffler.connect(volume);

  const grit = ctx.createWaveShaper();
  grit.curve = softClipCurve(3);
  grit.connect(muffler);

  const firing = ctx.createOscillator();
  firing.type = "sawtooth";
  firing.frequency.value = IDLE / 2;
  firing.connect(grit);

  // Every other stroke is a bit stronger, which gives the idle its uneven thump.
  const stroke = ctx.createOscillator();
  stroke.type = "square";
  stroke.frequency.value = IDLE / 4;
  const strokeLevel = ctx.createGain();
  strokeLevel.gain.value = 0.4;
  stroke.connect(strokeLevel).connect(grit);

  const exhaust = ctx.createBufferSource();
  exhaust.buffer = noise;
  exhaust.loop = true;
  const puffs = ctx.createGain();
  puffs.gain.value = 0.15;
  const puffDepth = ctx.createGain();
  puffDepth.gain.value = 0.25;
  firing.connect(puffDepth).connect(puffs.gain);
  exhaust.connect(puffs).connect(grit);

  const sources = [firing, stroke, exhaust];
  sources.forEach((source) => source.start());

  // Moves towards a new engine speed, taking roughly `ease` seconds to get most of the way.
  const setSpeed = (speed: number, ease: number, at = ctx.currentTime) => {
    firing.frequency.setTargetAtTime(speed, at, ease);
    stroke.frequency.setTargetAtTime(speed / 2, at, ease);
    muffler.frequency.setTargetAtTime(400 + speed * 14, at, ease);
  };

  const fadeOutAndStop = (at: number, ease: number) => {
    volume.gain.setTargetAtTime(0, at, ease);
    sources.forEach((source) => source.stop(at + ease * 8));
  };

  setSpeed(IDLE, 0.12);
  volume.gain.setTargetAtTime(0.28, ctx.currentTime, 0.08);

  return {
    rev() {
      setSpeed(REDLINE, 0.45);
      volume.gain.setTargetAtTime(0.45, ctx.currentTime, 0.2);
    },
    // Accelerates off to the left through a few gears.
    rideAway(seconds: number) {
      const now = ctx.currentTime;
      const gear = seconds / 2;
      for (let i = 0; i < 4; i++) {
        setSpeed(75 + i * 12, 0.04, now + i * gear);
        setSpeed(REDLINE, gear * 0.6, now + i * gear + 0.12);
      }
      pan.pan.linearRampToValueAtTime(0, now);
      pan.pan.linearRampToValueAtTime(-0.9, now + seconds);
      fadeOutAndStop(now + seconds * 0.6, seconds * 0.4);
    },
    // Goes past from right to left, with the pitch dropping as it passes.
    passBy(seconds: number) {
      const now = ctx.currentTime;
      volume.gain.cancelScheduledValues(now);
      volume.gain.setValueAtTime(0, now);
      volume.gain.linearRampToValueAtTime(0.4, now + seconds / 2);
      setSpeed(REDLINE, 0.01, now);
      setSpeed(REDLINE * 0.82, seconds * 0.08, now + seconds / 2);
      pan.pan.setValueAtTime(0.9, now);
      pan.pan.linearRampToValueAtTime(-0.9, now + seconds);
      fadeOutAndStop(now + seconds / 2, seconds * 0.2);
    },
    stop() {
      setSpeed(12, 0.15);
      fadeOutAndStop(ctx.currentTime, 0.12);
    },
  };
}
