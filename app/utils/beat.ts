import { DRUMS, type Drum } from "./drums";

// A recorded loop. All times are in seconds from the start of it.
export interface Beat {
  length: number;
  hits: { drum: Drum; time: number }[];
}

// Times are stored in hundredths of a second as two base 36 digits, which is precise enough
// to keep the feel of a performance and puts the ceiling at just under 13 seconds.
const TICKS_PER_SECOND = 100;
const MIN_BEAT_SECONDS = 0.2;
export const MAX_BEAT_SECONDS = 12;
export const MAX_BEAT_HITS = 160;
// Far beyond what fingers can do, but keeps a made-up link from overwhelming the browser.
const MAX_HITS_PER_SECOND = 40;

const HASH_PREFIX = "#beat=";
// The length of the loop, followed by a drum number and a time for each hit.
const FORMAT = /^[0-9a-z]{2}(?:[0-7][0-9a-z]{2})+$/;

const encodeTime = (seconds: number) =>
  Math.round(seconds * TICKS_PER_SECOND)
    .toString(36)
    .padStart(2, "0");

const decodeTime = (digits: string) => parseInt(digits, 36) / TICKS_PER_SECOND;

export const isPlayable = ({ length, hits }: Beat) =>
  length >= MIN_BEAT_SECONDS &&
  length <= MAX_BEAT_SECONDS &&
  hits.length > 0 &&
  hits.length <= Math.min(MAX_BEAT_HITS, length * MAX_HITS_PER_SECOND);

// The whole beat goes in the link's hash, so there's nothing to store and the page stays static.
export const beatToHash = ({ length, hits }: Beat) =>
  HASH_PREFIX + encodeTime(length) + hits.map(({ drum, time }) => DRUMS.indexOf(drum) + encodeTime(time)).join("");

// Links can be mangled or made up, so anything that isn't a sensible beat comes back as null.
export function beatFromHash(hash: string): Beat | null {
  if (!hash.startsWith(HASH_PREFIX)) return null;

  const code = hash.slice(HASH_PREFIX.length);
  if (!FORMAT.test(code)) return null;

  const beat: Beat = {
    length: decodeTime(code.slice(0, 2)),
    hits: (code.slice(2).match(/.{3}/g) ?? []).map((hit) => ({
      drum: DRUMS[Number(hit[0])],
      time: decodeTime(hit.slice(1)),
    })),
  };

  // Rounding can put the very last hit right on the end of the loop, but not past it.
  return isPlayable(beat) && beat.hits.every(({ time }) => time <= beat.length) ? beat : null;
}
