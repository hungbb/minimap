// Christmas presents dropped on the map: the rules the server and the browser share. All
// December the server drops boxes at random times. Opening one gives every reward
// point the person has earned but never received (today's, and past days' they never claimed),
// plus a bonus. Each person can open one box a Christmas.

/** What a box gives on top of the points its opener has earned but not received yet. */
export const PRESENT_BONUS = 100;
/** The most boxes waiting on the map at once. */
export const MAX_BOXES = 5;
/** While enough people still need one, at least this many are always waiting, so nobody finds an empty map. */
export const MIN_BOXES = 3;
/** Extra boxes, up to MAX_BOXES, drop this many minutes apart, at random. */
export const MIN_GAP_MINUTES = 5;
export const MAX_GAP_MINUTES = 20;

/** What everyone sees, logged in or not (GET /api/present and the `present` live event). */
export interface PresentView {
  /** Whether presents are dropping now: December, by the team's calendar. */
  open: boolean;
  /** The ids of the boxes waiting on the map, oldest first. */
  boxes: string[];
  /** Who has opened their present this Christmas. */
  opened: string[];
}

/** The reply to opening a box (POST /api/present/open). */
export interface PresentOpened {
  /** Everything that went into the balance: `waiting` and the bonus. */
  points: number;
  /** The part they had earned but never received: today's points, and past days' they never claimed. */
  waiting: number;
  view: PresentView;
}

/** The Christmas that `day` (YYYY-MM-DD) belongs to, as its year, or '' outside December. */
export function presentSeason(day: string): string {
  return day.slice(5, 7) === '12' ? day.slice(0, 4) : '';
}

/** A whole number from `min` to `max`, both included. `random` gives 0 up to, but not, 1. */
export function between(min: number, max: number, random: () => number): number {
  return min + Math.floor(random() * (max - min + 1));
}
