// Tết wishes in the browser. The calls the wishes dialog makes (hang or edit my wish, take it
// down, the admin's take-down), and the pure rules both maps use, so they agree: which wishes
// hang as cards on the mai tree, in which spots, and which wish the bubble by the tree shows.

import { cleanWish, newestFirst, WishRuleError, type TetView, type TetWish } from '../../shared/tet.ts';
import { api, errorText } from './api.ts';
import { MAI_CARD_SPOTS } from './tetLook.ts';

type Request = <T>(method: string, url: string, body?: unknown, headers?: Record<string, string>) => Promise<T>;

/** What a call gave back, or what went wrong, in words to show. Calls never throw. */
export type WishOutcome<T> = { ok: true; value: T } | { ok: false; error: string };

async function attempt<T>(call: () => Promise<T>): Promise<WishOutcome<T>> {
  try {
    return { ok: true, value: await call() };
  } catch (err) {
    return { ok: false, error: errorText(err) };
  }
}

/**
 * Hangs my wish, or replaces the one I hung. The text is checked here first with the server's
 * own rules, so a mistake is explained without a round trip. Gives back the wish as stored.
 */
export function hangWish(token: string, text: string, request: Request = api): Promise<WishOutcome<TetWish>> {
  let clean: string;
  try {
    clean = cleanWish(text);
  } catch (err) {
    if (err instanceof WishRuleError) return Promise.resolve({ ok: false, error: err.message });
    throw err;
  }
  return attempt(() => request<TetWish>('PUT', '/api/tet/wish', { text: clean }, { Authorization: `Bearer ${token}` }));
}

/** Takes my wish down. Gives back whether there was one. */
export function takeDownWish(token: string, request: Request = api): Promise<WishOutcome<boolean>> {
  return attempt(async () => (await request<{ removed: boolean }>('DELETE', '/api/tet/wish', undefined, { Authorization: `Bearer ${token}` })).removed);
}

/** The admin takes anyone's wish down, for moderation. Gives back whether there was one. */
export function adminTakeDownWish(password: string, username: string, request: Request = api): Promise<WishOutcome<boolean>> {
  const url = `/api/tet/wish/${encodeURIComponent(username)}`;
  return attempt(async () => (await request<{ removed: boolean }>('DELETE', url, undefined, { 'x-admin-password': password })).removed);
}

/** The view with a wish the server confirmed, so the dialog shows it before the live update comes. */
export function withWish(view: TetView, wish: TetWish): TetView {
  return { ...view, wishes: [wish, ...view.wishes.filter((w) => w.username !== wish.username)].sort(newestFirst) };
}

/** The view without someone's wish, once the server has taken it down. */
export function withoutWish(view: TetView, username: string): TetView {
  return { ...view, wishes: view.wishes.filter((w) => w.username !== username) };
}

// ---- Cards on the tree -------------------------------------------------------------------------

/** At most this many cards hang on the tree, one per spot in its drawing. The dialog lists the rest. */
export const MAX_CARDS = MAI_CARD_SPOTS.length;

/** A wish hanging on the tree, at MAI_CARD_SPOTS[spot] (MAI_CARD_SPOTS_3D in 3D). */
export interface WishCard extends TetWish {
  spot: number;
}

/**
 * The cards to draw: the newest wishes, newest first, each in a spot on the tree. Pass the cards
 * drawn last time, so a card keeps its spot when someone edits theirs or another wish comes or
 * goes: only a wish that wasn't drawn before takes a spot, the first one free. With no cards
 * before, the newest wish takes the first spot, and so on. Work it out once for both maps, so
 * they hang the same cards in the same spots.
 */
export function wishCards(wishes: readonly TetWish[], previous: readonly WishCard[] = [], max = MAX_CARDS): WishCard[] {
  const shown = [...wishes].sort(newestFirst).slice(0, max);
  const names = new Set(shown.map((w) => w.username));
  const kept = new Map<string, number>();
  const taken = new Set<number>();
  for (const card of previous) {
    if (!names.has(card.username) || kept.has(card.username) || taken.has(card.spot) || card.spot >= max) continue;
    kept.set(card.username, card.spot);
    taken.add(card.spot);
  }
  let free = 0;
  return shown.map((wish) => {
    let spot = kept.get(wish.username);
    if (spot === undefined) {
      while (taken.has(free)) free++;
      spot = free;
      taken.add(spot);
    }
    return { ...wish, spot };
  });
}

// ---- The bubble by the tree --------------------------------------------------------------------

/** How long the bubble shows each wish. */
export const BUBBLE_MS = 8000;

/** What the bubble shows, and who comes next. Keep the last one and pass it back to bubbleAt. */
export interface Bubble {
  /** Whose wish is showing. */
  username: string;
  /** When it started showing (ms). */
  since: number;
  /** Who shows after it, in order. */
  next: string[];
  /** The newest `at` already taken in, to spot wishes that are new or edited since. */
  seen: string;
}

/**
 * What the bubble shows at `now`, from what it showed before (null at first). Each wish shows for
 * `every` ms, newest first, round and round. A new or edited wish goes to the front of the line,
 * so it shows next; if it's the one showing, its new words get a full turn. A wish taken down
 * gives way at once. Null when there are no wishes, which hides the bubble. Call it when the
 * wishes change and when the turn ends (`since + every`). It gives back the same object when
 * nothing changed, so React can skip a render.
 */
export function bubbleAt(wishes: readonly TetWish[], bubble: Bubble | null, now: number, every = BUBBLE_MS): Bubble | null {
  if (!wishes.length) return null;
  const order = [...wishes].sort(newestFirst);
  if (!bubble) return { username: order[0]!.username, since: now, next: order.slice(1).map((w) => w.username), seen: order[0]!.at };

  const names = new Set(order.map((w) => w.username));
  const current = names.has(bubble.username) ? bubble.username : null;
  const fresh = order.filter((w) => w.at > bubble.seen);
  const ahead = fresh.map((w) => w.username).filter((name) => name !== current);
  let next = [...ahead, ...bubble.next.filter((name) => names.has(name) && name !== current && !ahead.includes(name))];
  const seen = fresh[0]?.at ?? bubble.seen;
  const since = fresh.some((w) => w.username === current) ? now : bubble.since;

  if (current && now - since < every) {
    if (!fresh.length && next.length === bubble.next.length) return bubble;
    return { username: current, since, next, seen };
  }
  // The turn is over, or the wish was taken down: the next in line, or round again from the newest.
  if (!next.length) {
    // A new round from the newest. The wish that just showed waits till its end, so it never shows twice in a row.
    next = order.map((w) => w.username);
    if (next.length > 1 && next[0] === current) next.push(next.shift()!);
  }
  const [username, ...rest] = next;
  return { username: username!, since: now, next: rest, seen };
}

/** The wish the bubble shows, or null to hide it. */
export function bubbleWish(wishes: readonly TetWish[], bubble: Bubble | null): TetWish | null {
  return (bubble && wishes.find((w) => w.username === bubble.username)) ?? null;
}
