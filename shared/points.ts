// Reward points: the rules the server and the browser share. People earn points for the time
// they spend in a room during office hours on workdays, up to a daily cap, like pay by the hour.
// The admin sets what an hour in each room earns, and 0 means nothing. The day's points go into
// the balance by themselves when office hours end, so nobody has to do anything to get them.
// On a workday, someone who never checks in loses points. A balance never goes below zero. A day
// when nobody checks in at all costs nobody anything, so holidays and closures need no setup.

export interface RoomRate {
  /** An office's id, or `wfh`, `out` or `off`. */
  place: string;
  /** Points for each hour there. 0 means nothing. */
  perHour: number;
}

export interface PointsSettings {
  /** What an hour in each room earns, in map order. */
  rates: RoomRate[];
  /** Hours a day that can earn, at most. */
  dailyCapHours: number;
  /** Points lost on a workday without a check-in. */
  missPenalty: number;
  /** Office hours, HH:MM on the team's clock. Only time between them earns. */
  start: string;
  end: string;
  /** Days that earn and can cost points: 0 is Sunday, 6 is Saturday. */
  workdays: number[];
}

/** One person's line in a closed day. */
export interface DayLine {
  username: string;
  /** Added to the balance, when office hours ended or by a Christmas present. */
  earned: number;
  /** Points never claimed, only on days from when people had to claim them. A Christmas present moves them to `earned`. */
  lost?: number;
  penalty: number;
}

export interface DayRecord {
  day: string;
  lines: DayLine[];
}

/** A change the admin made by hand, with the reason everyone sees. */
export interface Adjustment {
  at: string;
  username: string;
  amount: number;
  reason: string;
}

/** What everyone may see. */
export interface PointsView {
  settings: PointsSettings;
  day: string;
  /** Everyone's balance, in no order of rank, with the points earned today that are added when office hours end. */
  board: { username: string; balance: number; pending: number }[];
  history: DayRecord[];
  adjustments: Adjustment[];
}

/** What only the person sees about their own day. */
export interface PointsMe {
  /** The room they are in now, while it earns. */
  earningIn: string | null;
  /** Minutes counted today so far in each room, before the cap. */
  minutes: { place: string; minutes: number }[];
  checkedIn: boolean;
}

export const DEFAULT_SETTINGS: PointsSettings = {
  rates: [],
  dailyCapHours: 8,
  missPenalty: 20,
  start: '07:00',
  end: '19:00',
  workdays: [1, 2, 3, 4, 5],
};

/** Rooms every map has besides its offices. People who haven't checked in are in no room. */
const FIXED_ROOMS = ['wfh', 'out', 'off'];
/** What rooms earn until the admin sets it: the first office most, other offices the same as Work from home. */
const MAIN_RATE = 10;
const HOME_RATE = 5;

export const MAX_PER_HOUR = 1000;
export const MAX_PENALTY = 10_000;
export const MAX_REASON = 80;
export const MAX_ADJUST = 100_000;
/** Closed days kept, and hand changes kept. Old ones are dropped to stay small. */
export const HISTORY_DAYS = 60;
export const MAX_ADJUSTMENTS = 100;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function minuteOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

const isWhole = (value: unknown, max: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;

/** Every room someone can check in to, in map order. */
function roomsOf(places: readonly string[]): string[] {
  return [...places, ...FIXED_ROOMS];
}

/** A rate for every room on the map: the one that was set, or else its default. */
export function roomRates(rates: readonly RoomRate[], places: readonly string[]): RoomRate[] {
  return roomsOf(places).map((place) => {
    const set = rates.find((r) => r.place === place);
    const usual = place === places[0] ? MAIN_RATE : place === 'wfh' || places.includes(place) ? HOME_RATE : 0;
    return { place, perHour: set?.perHour ?? usual };
  });
}

/** What an hour in a room earns. Nothing for no room, or one that is no longer on the map. */
export function rateOf(settings: Pick<PointsSettings, 'rates'>, place: string | null): number {
  return settings.rates.find((r) => r.place === place)?.perHour ?? 0;
}

/** Settings from a request or a file, or an error message for the first thing that is wrong. */
export function cleanSettings(value: unknown, places: readonly string[]): PointsSettings | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'Send the settings as an object.';
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v.rates)) return 'Set the points an hour for each room.';
  const rooms = roomsOf(places);
  const rates: RoomRate[] = [];
  for (const r of v.rates as (Partial<RoomRate> | null)[]) {
    const { place, perHour } = r ?? {};
    if (typeof place !== 'string' || !rooms.includes(place) || rates.some((x) => x.place === place)) return 'Set one rate for each room on the map.';
    if (!isWhole(perHour, MAX_PER_HOUR)) return `Points an hour must be a whole number from 0 to ${MAX_PER_HOUR}.`;
    rates.push({ place, perHour });
  }
  if (!isWhole(v.dailyCapHours, 24) || v.dailyCapHours === 0) return 'The daily cap must be 1 to 24 hours.';
  if (!isWhole(v.missPenalty, MAX_PENALTY)) return `The penalty must be a whole number from 0 to ${MAX_PENALTY}.`;
  if (typeof v.start !== 'string' || !TIME.test(v.start) || typeof v.end !== 'string' || !TIME.test(v.end)) {
    return 'Office hours must look like 08:00.';
  }
  if (minuteOf(v.end) <= minuteOf(v.start)) return 'Office hours must end after they start.';
  if (!Array.isArray(v.workdays) || !v.workdays.every((d) => isWhole(d, 6))) return 'Workdays must be numbers from 0 (Sunday) to 6.';
  return {
    rates: roomRates(rates, places),
    dailyCapHours: v.dailyCapHours,
    missPenalty: v.missPenalty,
    start: v.start,
    end: v.end,
    workdays: [...new Set(v.workdays as number[])].sort(),
  };
}

type Rates = Pick<PointsSettings, 'rates' | 'dailyCapHours'>;

/** Minutes counted on one day, by the room they were spent in. */
export type WorkedMinutes = ReadonlyMap<string, number>;

/**
 * Points for one day. The cap is on hours, not points, so a full day in a room earns exactly
 * that room's rate for each hour. Time in the best-paid rooms fills the cap first.
 */
export function pointsFor(worked: WorkedMinutes, settings: Rates): number {
  let left = settings.dailyCapHours * 60;
  let sum = 0;
  const byRate = [...worked].map(([place, minutes]) => ({ minutes, perHour: rateOf(settings, place) })).sort((a, b) => b.perHour - a.perHour);
  for (const { minutes, perHour } of byRate) {
    const counted = Math.min(minutes, left);
    sum += counted * perHour;
    left -= counted;
  }
  return Math.floor(sum / 60);
}

/** A balance after a change, never below zero. */
export function addPoints(balance: number, change: number): number {
  return Math.max(0, balance + change);
}

// ---- Time ---------------------------------------------------------------

const formats = new Map<string, Intl.DateTimeFormat>();

/** The wall clock of a time zone (or the computer's own): the date, the minute of the day and the weekday. */
export function wallClock(at: Date, timeZone?: string): { day: string; minute: number; weekday: number } {
  const key = timeZone ?? '';
  let format = formats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    });
    formats.set(key, format);
  }
  const parts = format.formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { day: `${get('year')}-${get('month')}-${get('day')}`, minute: Number(get('hour')) * 60 + Number(get('minute')), weekday };
}

const MINUTE = 60_000;

/**
 * The minutes between two instants that fall in office hours on a workday, by day. It walks
 * from one edge of office hours to the next, reading the wall clock again at each, so a day
 * with a clock change is off by at most that hour's change, and only at night.
 */
export function officeMinutes(
  from: Date,
  to: Date,
  settings: Pick<PointsSettings, 'start' | 'end' | 'workdays'>,
  timeZone?: string,
): Map<string, number> {
  const out = new Map<string, number>();
  const start = minuteOf(settings.start);
  const end = minuteOf(settings.end);
  let t = Math.floor(from.getTime() / MINUTE) * MINUTE;
  const stop = to.getTime();
  // A stay is at most a few days, but a broken clock must not loop forever.
  for (let steps = 0; t < stop && steps < 1000; steps++) {
    const { day, minute, weekday } = wallClock(new Date(t), timeZone);
    let next: number;
    if (!settings.workdays.includes(weekday) || minute >= end) next = t + (1440 - minute) * MINUTE;
    else if (minute < start) next = t + (start - minute) * MINUTE;
    else {
      next = Math.min(stop, t + (end - minute) * MINUTE);
      out.set(day, (out.get(day) ?? 0) + Math.round((next - Math.max(t, from.getTime())) / MINUTE));
    }
    t = Math.max(next, t + MINUTE);
  }
  return out;
}

function previousDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** The points day an instant belongs to: the date of the last morning reset (RESET_AT) before it. */
export function pointsDay(at: Date, resetAt: string, timeZone?: string): string {
  const { day, minute } = wallClock(at, timeZone);
  return minute < minuteOf(resetAt) ? previousDay(day) : day;
}

/** Whether office hours on a points day have ended, which is when its points go into the balances. */
export function officeHoursOver(at: Date, day: string, settings: Pick<PointsSettings, 'end'>, timeZone?: string): boolean {
  const clock = wallClock(at, timeZone);
  // After midnight and before the reset the date has moved on, but the points day has not.
  return clock.day > day || (clock.day === day && clock.minute >= minuteOf(settings.end));
}

export function isWorkday(day: string, settings: Pick<PointsSettings, 'workdays'>): boolean {
  return settings.workdays.includes(new Date(`${day}T12:00:00Z`).getUTCDay());
}

/** Points earned on a day and not in the balance yet. Never below zero, even after the cap is lowered. */
export function uncredited(worked: WorkedMinutes, credited: number, settings: Rates): number {
  return Math.max(0, pointsFor(worked, settings) - credited);
}

/**
 * A closed day, by person: the points added to their balance, and the penalty. Someone on the
 * day's list who never checked in on a workday loses the penalty, unless nobody checked in at
 * all that day.
 */
export function closeDay(
  day: string,
  roster: readonly string[],
  checkedIn: ReadonlySet<string>,
  credited: ReadonlyMap<string, number>,
  settings: PointsSettings,
): DayLine[] {
  const fines = isWorkday(day, settings) && checkedIn.size > 0 && settings.missPenalty > 0;
  const lines: DayLine[] = [];
  for (const username of new Set([...roster, ...credited.keys()])) {
    const earned = credited.get(username) ?? 0;
    const penalty = fines && roster.includes(username) && !checkedIn.has(username) ? settings.missPenalty : 0;
    if (earned || penalty) lines.push({ username, earned, penalty });
  }
  return lines;
}

// ---- Words --------------------------------------------------------------

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Workdays in words, like "Mon to Fri" or "Mon, Wed, Fri". */
export function workdaysText(days: readonly number[]): string {
  const sorted = [...days].sort();
  if (!sorted.length) return 'no days';
  const run = sorted.every((d, i) => i === 0 || d === sorted[i - 1]! + 1);
  if (run && sorted.length > 2) return `${DAY_NAMES[sorted[0]!]} to ${DAY_NAMES[sorted[sorted.length - 1]!]}`;
  return sorted.map((d) => DAY_NAMES[d]).join(', ');
}

export function pointsText(n: number): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'point' : 'points'}`;
}
