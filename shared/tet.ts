// Tết, the Vietnamese New Year: its dates, which the map and the server share. Tết follows the
// lunar calendar, so the dates come from a table, worked out for Vietnam's own time zone
// (UTC+7). That differs from the Chinese calendar in some years: in 2030 the new moon falls
// just before midnight in Hà Nội and just after it in Beijing. Every date here is a day key,
// YYYY-MM-DD, so whoever calls decides whose calendar day it is.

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
