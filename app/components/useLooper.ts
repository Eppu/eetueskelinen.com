"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getAudio } from "../utils/audio";
import { isPlayable, MAX_BEAT_HITS, MAX_BEAT_SECONDS, type Beat } from "../utils/beat";
import { playDrum, type Drum } from "../utils/drums";

// Timers aren't precise enough for music, so a frequent one queues up hits slightly ahead
// of time and leaves the exact timing to the audio clock.
const SCHEDULE_EVERY_MS = 25;
const SCHEDULE_AHEAD_SECONDS = 0.1;

export type LooperState = "empty" | "armed" | "recording" | "playing" | "stopped";

// Works like a looper pedal: arm it, and recording starts from the first hit. Press again
// on the beat to close the loop, and it starts playing right away.
export function useLooper(initial: Beat | null, onPlayHit: (drum: Drum) => void) {
  const [state, setState] = useState<LooperState>(initial ? "stopped" : "empty");
  const [beat, setBeat] = useState(initial);

  const recording = useRef<{ startedAt: number; hits: Beat["hits"] } | null>(null);
  const recordingLimit = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const discardRecording = useCallback(() => {
    clearTimeout(recordingLimit.current);
    recording.current = null;
  }, []);

  const arm = useCallback(() => {
    discardRecording();
    setBeat(null);
    setState("armed");
  }, [discardRecording]);

  const cancel = useCallback(() => {
    discardRecording();
    setState("empty");
  }, [discardRecording]);

  const closeLoop = useCallback(() => {
    if (!recording.current) return;

    const { startedAt, hits } = recording.current;
    const length = Math.min((performance.now() - startedAt) / 1000, MAX_BEAT_SECONDS);
    const next = { length, hits };
    discardRecording();

    if (isPlayable(next)) {
      setBeat(next);
      setState("playing");
    } else {
      setState("empty");
    }
  }, [discardRecording]);

  // Call for every hit the visitor plays, so it's captured if we're recording.
  const capture = useCallback(
    (drum: Drum) => {
      const now = performance.now();

      if (state === "armed" && !recording.current) {
        recording.current = { startedAt: now, hits: [] };
        recordingLimit.current = setTimeout(closeLoop, MAX_BEAT_SECONDS * 1000);
        setState("recording");
      }

      if (!recording.current) return;

      recording.current.hits.push({ drum, time: (now - recording.current.startedAt) / 1000 });
      if (recording.current.hits.length >= MAX_BEAT_HITS) closeLoop();
    },
    [state, closeLoop]
  );

  const play = useCallback(() => setState("playing"), []);
  const stop = useCallback(() => setState("stopped"), []);

  useEffect(() => {
    if (state !== "playing" || !beat) return;

    const { ctx } = getAudio();
    const hits = [...beat.hits].sort((a, b) => a.time - b.time);
    const flashes = new Set<ReturnType<typeof setTimeout>>();
    let loopStart = ctx.currentTime + 0.02;
    let next = 0;

    const schedule = () => {
      while (loopStart + hits[next].time < ctx.currentTime + SCHEDULE_AHEAD_SECONDS) {
        const { drum, time } = hits[next];
        const at = loopStart + time;
        playDrum(drum, at);

        const flash = setTimeout(
          () => {
            flashes.delete(flash);
            onPlayHit(drum);
          },
          (at - ctx.currentTime) * 1000
        );
        flashes.add(flash);

        next += 1;
        if (next === hits.length) {
          next = 0;
          loopStart += beat.length;
        }
      }
    };

    schedule();
    const interval = setInterval(schedule, SCHEDULE_EVERY_MS);

    // Timers slow to a crawl in background tabs, which would make the beat stumble.
    const onVisibilityChange = () => {
      if (document.hidden) setState("stopped");
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearInterval(interval);
      flashes.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [state, beat, onPlayHit]);

  useEffect(() => discardRecording, [discardRecording]);

  return { state, beat, arm, cancel, closeLoop, capture, play, stop };
}
