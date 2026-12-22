"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getAudio } from "../utils/audio";
import { beatFromHash, beatToHash, type Beat } from "../utils/beat";
import { playDrum, type Drum } from "../utils/drums";
import { useLooper, type LooperState } from "./useLooper";

const PADS: { drum: Drum; label: string; key: string }[] = [
  { drum: "kick", label: "Kick", key: "a" },
  { drum: "snare", label: "Snare", key: "s" },
  { drum: "hihat", label: "Hi-hat", key: "d" },
  { drum: "openHat", label: "Open hat", key: "f" },
  { drum: "highTom", label: "High tom", key: "g" },
  { drum: "floorTom", label: "Floor tom", key: "h" },
  { drum: "crash", label: "Crash", key: "j" },
  { drum: "cowbell", label: "Cowbell", key: "k" },
];

const LOOP_KEY = "l";

// Rendered as just the 🥁 in the middle of a sentence, until someone thinks to click it.
// Links with a beat in them open it right away.
export default function DrumKit() {
  const [isOpen, setIsOpen] = useState(false);
  const [sharedBeat, setSharedBeat] = useState<Beat | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const openSharedBeat = () => {
      const beat = beatFromHash(window.location.hash);
      if (!beat) return;
      setSharedBeat(beat);
      setIsOpen(true);
    };

    openSharedBeat();
    window.addEventListener("hashchange", openSharedBeat);
    return () => window.removeEventListener("hashchange", openSharedBeat);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    setSharedBeat(null);
    trigger.current?.focus({ preventScroll: true });
  }, []);

  const toggle = () => {
    if (isOpen) {
      close();
    } else {
      // Gets the audio going on this click, so that the first hit comes without a delay.
      getAudio();
      setIsOpen(true);
    }
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="Play the drums"
        aria-expanded={isOpen}
        onClick={toggle}
        className="easter-egg inline-block"
      >
        🥁
      </button>
      {/* The panel is portalled out because it can't be nested inside a paragraph. */}
      {isOpen &&
        createPortal(
          <DrumPads key={sharedBeat ? beatToHash(sharedBeat) : ""} sharedBeat={sharedBeat} onClose={close} />,
          document.body
        )}
    </>
  );
}

// Reacts to the pointer going down rather than to a click, so that things happen the moment
// they're touched. Enter, Space and screen readers click without any pointer involved.
const onPress = (action: () => void) => ({
  onPointerDown: (event: React.PointerEvent) => {
    if (event.button === 0) action();
  },
  onClick: (event: React.MouseEvent) => {
    if (event.detail === 0) action();
  },
});

function DrumPads({ sharedBeat, onClose }: { sharedBeat: Beat | null; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const pads = useRef<Partial<Record<Drum, HTMLButtonElement | null>>>({});

  const flash = useCallback((drum: Drum) => {
    pads.current[drum]?.animate([{ backgroundColor: "#9DFA05", color: "#0a0a0a" }, {}], {
      duration: 250,
      easing: "ease-out",
    });
  }, []);

  const looper = useLooper(sharedBeat, flash);
  const { state, beat, capture } = looper;

  const hit = useCallback(
    (drum: Drum) => {
      playDrum(drum);
      capture(drum);
      flash(drum);
    },
    [capture, flash]
  );

  // What the loop button and its key do next.
  const pressLoop = {
    empty: looper.arm,
    armed: looper.cancel,
    recording: looper.closeLoop,
    playing: looper.stop,
    stopped: looper.play,
  }[state];

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Leave browser shortcuts such as Cmd+F alone.
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "Escape") {
        onClose();
        return;
      }

      const key = event.key.toLowerCase();
      const pad = PADS.find((candidate) => candidate.key === key);
      if (!pad && key !== LOOP_KEY) return;

      event.preventDefault();
      if (event.repeat) return;

      if (pad) hit(pad.drum);
      else pressLoop();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hit, pressLoop, onClose]);

  return (
    <div
      ref={panel}
      role="region"
      aria-label="Drum kit"
      tabIndex={-1}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-neutral-800 bg-neutral-950 outline-none motion-safe:animate-rise-in"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-16 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex justify-between items-center gap-4 mb-2 text-neutral-400">
          <p role="status">
            <Hint state={state} isShared={beat !== null && beat === sharedBeat} />
          </p>
          <button
            type="button"
            onClick={onClose}
            className="py-2 pl-4 hover:text-yellowgreenselection transition duration-150 ease-in-out"
          >
            Close
          </button>
        </div>
        <div className="grid grid-cols-4 lg:grid-cols-8 gap-2 select-none">
          {PADS.map(({ drum, label, key }) => (
            <button
              key={drum}
              ref={(element) => {
                pads.current[drum] = element;
              }}
              type="button"
              {...onPress(() => hit(drum))}
              className="h-20 rounded-lg bg-neutral-900 outline outline-1 outline-zinc-800 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-yellowgreen touch-none flex flex-col items-center justify-center gap-1 text-sm md:text-base"
            >
              {label}
              <Key name={key} />
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3 select-none">
          <button type="button" {...onPress(pressLoop)} className={`${loopButtonClasses} min-w-28 border-yellowgreen`}>
            {state === "recording" && (
              <span className="w-2 h-2 rounded-full bg-red-500 motion-safe:animate-pulse" aria-hidden="true" />
            )}
            {LOOP_LABELS[state]}
            <Key name={LOOP_KEY} />
          </button>
          {beat && (
            <>
              <CopyBeatLink beat={beat} />
              <button type="button" onClick={looper.arm} className={`${loopButtonClasses} border-neutral-700`}>
                Record new
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const loopButtonClasses =
  "h-10 px-3 md:px-4 inline-flex items-center justify-center gap-2 border rounded-full text-sm touch-manipulation hover:bg-neutral-800 focus-visible:outline-yellowgreen transition-colors duration-150";

const LOOP_LABELS: Record<LooperState, string> = {
  empty: "Record a beat",
  armed: "Cancel",
  recording: "Close the loop",
  playing: "Stop",
  stopped: "Play",
};

function Hint({ state, isShared }: { state: LooperState; isShared: boolean }) {
  if (state === "armed") return "Recording starts on your first hit.";
  if (state === "recording") return "Close the loop on the beat.";
  if (isShared) return "Someone sent you a beat!";
  if (state !== "empty") return "Nice one. Send it to someone?";

  return (
    <>
      <span className="[@media(hover:none)]:hidden">Play with your keyboard, or click the pads.</span>
      <span className="hidden [@media(hover:none)]:inline">Tap the pads to play.</span>
    </>
  );
}

// The keyboard shortcut for a button, left out on touch screens.
function Key({ name }: { name: string }) {
  return (
    <kbd className="font-sans text-xs uppercase opacity-50 [@media(hover:none)]:hidden" aria-hidden="true">
      {name}
    </kbd>
  );
}

function CopyBeatLink({ beat }: { beat: Beat }) {
  const [label, setLabel] = useState("Copy link");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  const copy = async () => {
    const hash = beatToHash(beat);

    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}${hash}`);
      setLabel("Copied!");
    } catch {
      // Some browsers don't allow it. Leave the link where people can copy it themselves.
      window.history.replaceState(window.history.state, "", hash);
      setLabel("It's in the address bar");
    }

    clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setLabel("Copy link"), 2500);
  };

  return (
    <button type="button" onClick={copy} className={`${loopButtonClasses} border-neutral-700`}>
      {label}
    </button>
  );
}
