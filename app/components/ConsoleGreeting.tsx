"use client";

import { useEffect } from "react";
import type { PublicNowPlaying } from "../utils/spotify";

const GREETING_STYLE =
  "font-size: 50px; text-transform: uppercase; color: white; text-shadow: 2px 2px red, 4px 4px orange, 6px 6px yellow, 8px 8px green, 10px 10px blue, 12px 12px purple;";

const COW = String.raw`
        \   ^__^
         \  (oo)\_______
            (__)\       )\/\
                ||----w |
                ||     ||`;

const cowsay = (lines: string[]) => {
  const width = Math.max(...lines.map((line) => line.length));

  return [
    ` ${"_".repeat(width + 2)}`,
    ...lines.map((line) => `< ${line.padEnd(width)} >`),
    ` ${"-".repeat(width + 2)}`,
  ].join("\n");
};

const getNowPlayingLines = async (): Promise<string[]> => {
  try {
    const response = await fetch("/api/now-playing");
    if (!response.ok) return [];

    const nowPlaying = (await response.json()) as PublicNowPlaying;
    if (!("track" in nowPlaying)) return [];

    const { name, artists } = nowPlaying.track;
    const intro = nowPlaying.isPlaying ? "Right now I'm listening to" : "I last listened to";

    return ["", intro, `${name} by ${artists[0]}`];
  } catch {
    // The cow has plenty to say without Spotify.
    return [];
  }
};

// Effects run twice in development, but one cow is enough.
let hasGreeted = false;

// Says hello to anyone who opens the browser console.
export default function ConsoleGreeting() {
  useEffect(() => {
    if (hasGreeted) return;
    hasGreeted = true;

    getNowPlayingLines().then((nowPlayingLines) => {
      const bubble = cowsay([
        "Thanks for checking out my site!",
        "Feel free to drop me a line",
        "at hello@eetueskelinen.com",
        ...nowPlayingLines,
      ]);

      console.log("%c Hello, stranger", GREETING_STYLE);
      console.log(`%c\n${bubble}${COW}`, "font-family:monospace");
    });
  }, []);

  return null;
}
