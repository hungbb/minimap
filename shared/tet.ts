// Tết, the Vietnamese New Year: its dates, which the map and the server share. Tết follows the
// lunar calendar, so the dates come from a table, worked out for Vietnam's own time zone
// (UTC+7). That differs from the Chinese calendar in some years: in 2030 the new moon falls
// just before midnight in Hà Nội and just after it in Beijing. Every date here is a day key,
// YYYY-MM-DD, so whoever calls decides whose calendar day it is. It also holds the rules for
// the New Year wishes people hang on the mai tree, which the server and the browser share.

/**
 * Mùng 1 Tết, the first day of the lunar year, in Vietnam. Past the last one there is no Tết
 * look: a test fails a year before that, so someone adds the next years in time.
 */
export const TET_DAYS: readonly string[] = [
  '2027-02-06',
  '2028-01-26',
  '2029-02-13',
  '2030-02-02',
  '2031-01-23',
  '2032-02-11',
  '2033-01-31',
  '2034-02-19',
  '2035-02-08',
  '2036-01-28',
];

/** The look starts three weeks before Tết... */
export const DAYS_BEFORE_TET = 21;
/** ...and ends on Rằm tháng Giêng, the first full moon of the year. */
export const DAYS_AFTER_TET = 14;

/** One year's Tết season, inclusive at both ends, as day keys. */
export interface TetSeason {
  start: string;
  tet: string;
  end: string;
}

/** The day key `days` after `day` (before it, when negative). */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Every season in the table, earliest first. */
export const TET_SEASONS: readonly TetSeason[] = TET_DAYS.map((tet) => ({
  start: addDays(tet, -DAYS_BEFORE_TET),
  tet,
  end: addDays(tet, DAYS_AFTER_TET),
}));

/** The Tết season that `day` (YYYY-MM-DD) falls in, or null. */
export function tetSeasonOn(day: string): TetSeason | null {
  // Day keys sort as text, so plain comparisons work.
  return TET_SEASONS.find((season) => season.start <= day && day <= season.end) ?? null;
}

/** Fireworks go off after dark from a week before Tết... */
export const FIREWORK_DAYS_BEFORE = 7;
/** ...through mùng 3. The office is closed on Giao thừa itself, so one night alone would never show on the office TV. */
export const FIREWORK_DAYS_AFTER = 2;

/** Whether `day` (YYYY-MM-DD) is one of the fireworks days, Tết − 7 through mùng 3. */
export function fireworksOn(day: string): boolean {
  return TET_DAYS.some((tet) => addDays(tet, -FIREWORK_DAYS_BEFORE) <= day && day <= addDays(tet, FIREWORK_DAYS_AFTER));
}

// ---- Wishes ------------------------------------------------------------------------------------
// During the season each team member can hang one signed New Year wish on the mai tree. The
// server checks them with these rules, and the dialog can use the same ones before sending.

/** The longest wish, in characters. 150 keeps the bubble by the tree at two lines. */
export const MAX_WISH = 150;
/** The most wishes kept, whatever happens: one per member, and never more than this. */
export const MAX_WISHES = 500;

/** One wish, signed by its writer. `at` is when it was hung or last edited (an ISO instant). */
export interface TetWish {
  username: string;
  text: string;
  at: string;
}

/** What everyone sees, logged in or not (GET /api/tet and the `tet` live event). */
export interface TetView {
  /** This year's season while it lasts, by the team's calendar. */
  season: TetSeason | null;
  /** Whether wishes can be hung now: only during the season. */
  open: boolean;
  /** When closed, the day the next season opens (YYYY-MM-DD). Left out when the table has none. */
  opensOn?: string;
  /** The season's wishes, newest first. */
  wishes: TetWish[];
}

/** A wish broke a rule. The message says what to fix. The server turns it into a 400. */
export class WishRuleError extends Error {}

/**
 * The length of a wish as the rules count it: in code points, after cleanWish has put the text
 * in NFC form. NFC joins a letter and its accents into one code point wherever Unicode has one,
 * and every Vietnamese letter has one, so "ệ" counts once even when a keyboard typed it as e and
 * two combining marks. Counting grapheme clusters (Intl.Segmenter) would also count emoji such
 * as 👨‍👩‍👧 once, but its rules change between ICU versions, so a browser and the server could
 * disagree about the same text, and one cluster can hide hundreds of marks. Code points give the
 * same answer everywhere and keep a stored wish small. Don't use a text box's maxLength for this:
 * it counts UTF-16 units, so an emoji counts twice.
 */
export function wishLength(text: string): number {
  return [...text].length;
}

// Control characters (C0, DEL, C1), lone surrogates, and the bidi controls that could make the
// writer's name or the next wish read backwards. Spaces, tabs and line breaks are collapsed into
// single spaces before this check, so they are allowed.
const FORBIDDEN = /[\p{Cc}\p{Cs}‪-‮⁦-⁩]/u;

/** Text tidied as a wish is stored: NFC, trimmed, with line breaks and runs of spaces made single spaces. */
export function tidyWish(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** A wish as it is stored (tidyWish), or a WishRuleError saying what to fix. */
export function cleanWish(value: unknown): string {
  if (typeof value !== 'string') throw new WishRuleError('Write your wish as text.');
  const text = tidyWish(value);
  if (!text) throw new WishRuleError('Write a wish first.');
  if (FORBIDDEN.test(text)) throw new WishRuleError('Your wish has a hidden control character. Type it again without it.');
  if (wishLength(text) > MAX_WISH) throw new WishRuleError(`Your wish is too long. Keep it to ${MAX_WISH} characters.`);
  return text;
}

/** The first season that starts after `day`, or null when the table has none left. */
export function nextTetSeason(day: string): TetSeason | null {
  return TET_SEASONS.find((season) => season.start > day) ?? null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A day key in words, such as "16 Jan". The same in every browser, unlike toLocaleDateString. */
export function shortDay(day: string): string {
  return `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
}

/** When wishes open, from the next season's first day (TetView.opensOn), or that they're closed when there is none. */
export function opensText(opensOn: string | undefined): string {
  return opensOn ? `Wishes open on ${shortDay(opensOn)}.` : 'Wishes are closed for now.';
}

/** Why wishes can't be hung on `day`, which is outside the season: when they open next. */
export function closedText(day: string): string {
  return opensText(nextTetSeason(day)?.start);
}

/** Whether wishes are open on `day` (the team's calendar), and if not, when they open. */
export function wishSeason(day: string): Pick<TetView, 'season' | 'open' | 'opensOn'> {
  const season = tetSeasonOn(day);
  if (season) return { season, open: true };
  const next = nextTetSeason(day);
  return next ? { season: null, open: false, opensOn: next.start } : { season: null, open: false };
}

/** Newest first; a tie goes by username, so every map and the server agree on the order. */
export function newestFirst(a: TetWish, b: TetWish): number {
  if (a.at !== b.at) return a.at < b.at ? 1 : -1;
  return a.username < b.username ? -1 : a.username > b.username ? 1 : 0;
}
