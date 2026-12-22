"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { startEngine } from "../utils/engine";

// Holding for longer than this counts as revving rather than just starting the engine.
const REV_AFTER_MS = 250;
const STALL_AFTER_MS = 12_000;
// How long riding off takes, depending on how far it is to the edge of the screen.
const RIDE_AWAY_MS = { min: 800, max: 1500, perPixel: 2.5 };
const PASS_BY_MS = 2600;
// How long the bike waits for someone to scroll to the footer before heading home.
const FOOTER_WAIT_MS = 10_000;

type Phase = "parked" | "idling" | "revving" | "riding";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Resolves to whether the element came into view in time.
const waitUntilVisible = (element: Element, timeout: number) =>
  new Promise<boolean>((resolve) => {
    const finish = (isVisible: boolean) => {
      clearTimeout(timer);
      observer.disconnect();
      resolve(isVisible);
    };
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && finish(true), { threshold: 0.2 });
    const timer = setTimeout(() => finish(false), timeout);
    observer.observe(element);
  });

interface Lane {
  // Where the wheels touch the ground, in page coordinates.
  ground: number;
  left: number;
  right: number;
  fontSize: number;
}

// Rides a bike across the page inside a lane that clips it, so that it never causes a
// horizontal scrollbar. The emoji faces left, so that's the only way it goes.
async function ride({ ground, left, right, fontSize }: Lane, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  const height = fontSize * 2;
  const lane = document.createElement("div");
  lane.setAttribute("aria-hidden", "true");
  Object.assign(lane.style, {
    position: "absolute",
    top: `${ground - height}px`,
    left: `${left}px`,
    width: `${right - left}px`,
    height: `${height}px`,
    overflow: "hidden",
    pointerEvents: "none",
  });

  const bike = document.createElement("span");
  bike.textContent = "🏍️";
  Object.assign(bike.style, {
    position: "absolute",
    right: "0",
    bottom: "0",
    fontSize: `${fontSize}px`,
    lineHeight: "1",
    transformOrigin: "85% 90%",
  });

  lane.append(bike);
  document.body.append(lane);

  try {
    await bike.animate(keyframes, { fill: "both", ...options }).finished;
  } finally {
    lane.remove();
  }
}

// Rendered as just the 🏍️ in the middle of a sentence. A press starts the engine, holding
// it revs, and letting go sends it down the road.
export default function Motorcycle() {
  const [phase, setPhase] = useState<Phase>("parked");
  const phaseRef = useRef<Phase>("parked");
  const button = useRef<HTMLButtonElement>(null);
  const engine = useRef<ReturnType<typeof startEngine> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const isMounted = useRef(false);

  // Kept in a ref as well, since a press and its release can land within one render.
  const goTo = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    isMounted.current = true;

    return () => {
      isMounted.current = false;
      clearTimeout(timer.current);
      engine.current?.stop();
      engine.current = null;
    };
  }, []);

  const rev = () => {
    goTo("revving");
    engine.current?.rev();
  };

  const press = () => {
    clearTimeout(timer.current);

    if (phaseRef.current === "parked") {
      engine.current = startEngine();
      goTo("idling");
      timer.current = setTimeout(rev, REV_AFTER_MS);
    } else if (phaseRef.current === "idling") {
      rev();
    }
  };

  const release = () => {
    if (phaseRef.current === "revving") {
      rideOff();
    } else if (phaseRef.current === "idling") {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        engine.current?.stop();
        engine.current = null;
        goTo("parked");
      }, STALL_AFTER_MS);
    }
  };

  const rideOff = async () => {
    if (!button.current) return;

    const home = button.current.getBoundingClientRect();
    const fontSize = parseFloat(getComputedStyle(button.current).fontSize);
    const duration = Math.min(Math.max(home.right * RIDE_AWAY_MS.perPixel, RIDE_AWAY_MS.min), RIDE_AWAY_MS.max);

    goTo("riding");
    engine.current?.rideAway(duration / 1000);
    engine.current = null;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      await wait(duration);
      if (isMounted.current) goTo("parked");
      return;
    }

    // Off along its own sentence, with a wheelie on the way.
    await ride(
      { ground: window.scrollY + (home.top + home.bottom + fontSize) / 2, left: 0, right: home.right, fontSize },
      [
        { transform: "translateX(0) rotate(0)", easing: "ease-in" },
        { transform: `translateX(${-home.right * 0.2}px) rotate(24deg)`, offset: 0.4, easing: "linear" },
        { transform: `translateX(${-home.right * 0.6}px) rotate(20deg)`, offset: 0.7, easing: "linear" },
        { transform: `translateX(${-home.right - fontSize}px) rotate(0)` },
      ],
      { duration }
    );

    const footer = document.querySelector("footer");
    if (isMounted.current && footer && (await waitUntilVisible(footer, FOOTER_WAIT_MS)) && isMounted.current) {
      const road = footer.getBoundingClientRect();
      startEngine().passBy(PASS_BY_MS / 1000);
      await ride(
        { ground: road.top + window.scrollY, left: road.left, right: road.right, fontSize: fontSize * 1.5 },
        [
          { transform: `translateX(${fontSize * 2}px)` },
          { transform: `translateX(${-road.width - fontSize * 2}px)` },
        ],
        { duration: PASS_BY_MS, easing: "linear" }
      );
    }

    if (!isMounted.current) return;
    goTo("parked");
    button.current?.animate([{ opacity: 0, transform: "translateX(2em)" }, {}], { duration: 500, easing: "ease-out" });
  };

  return (
    <button
      ref={button}
      type="button"
      aria-label="Start the motorcycle"
      className={`easter-egg inline-block select-none touch-none [-webkit-touch-callout:none] ${
        phase === "riding" ? "opacity-0" : ""
      }`}
      data-engine={phase}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        // Keeps the release coming here even if the pointer slides off the bike.
        event.currentTarget.setPointerCapture(event.pointerId);
        press();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        if (!event.repeat) press();
      }}
      onKeyUp={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        release();
      }}
      // Screen readers click without pressing or holding anything, so do it all for them.
      onClick={(event) => {
        if (event.detail !== 0) return;
        press();
        setTimeout(release, 1000);
      }}
    >
      🏍️
    </button>
  );
}
