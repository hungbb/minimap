// The animations sold in the shop: how long each plays, and when a character plays its own on
// the map. Both maps use the same times, so 2D and 3D play together. Nothing here touches the
// browser, so it can be tested on its own.

/** How long each animation lasts, in milliseconds. */
export const EMOTE_MS: Record<string, number> = {
  cough: 1900,
  sick: 2800,
  vomit: 2700,
  sing: 3100,
  dance: 2500,
  transform: 3300,
};

/** A character plays its animation once in each stretch of this long. */
export const EMOTE_EVERY_MS = 40_000;

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Which turn a person is on at a time. Their animation plays each time this number goes up.
 * Everyone's turns start at a different moment, set by their username, so the office doesn't
 * all dance at once.
 */
export function emoteTurn(username: string, nowMs: number): number {
  return Math.floor((nowMs + (hash(username) % EMOTE_EVERY_MS)) / EMOTE_EVERY_MS);
}

/** How long until a person's next turn, in milliseconds. */
export function untilNextTurn(username: string, nowMs: number): number {
  return EMOTE_EVERY_MS - ((nowMs + (hash(username) % EMOTE_EVERY_MS)) % EMOTE_EVERY_MS);
}

/** How far through an animation it is, from 0 to 1, or null once it is over. */
export function emoteProgress(anim: string, startedMs: number, nowMs: number): number | null {
  const length = EMOTE_MS[anim];
  if (!length || nowMs < startedMs) return null;
  const t = (nowMs - startedMs) / length;
  return t < 1 ? t : null;
}

/** For "transform": whether the character is a cat at this point of the animation. */
export function isTransformed(progress: number): boolean {
  return progress > 0.13 && progress < 0.86;
}
