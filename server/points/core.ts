// Reward points' API: everyone sees the board, logged-in people see their own day, and the admin
// sets the rules and makes changes by hand. It keeps its own data (data/points.json on Node.js,
// the `points` key on Cloudflare).
//
// The core never tells a feature who moved, so the hosts call observe() whenever the team's
// state changes and tick() with their other timed changes. Each compares where people are with
// the stays it keeps. A stay in a room that earns starts when someone arrives and is counted when
// they leave, or when the day closes. Time still running is added when the board is shown, so
// nothing has to be saved every minute, and a sleeping Durable Object catches up when it wakes.
//
// The day's points go into the balances when office hours end. That needs no timer of its own:
// step() adds them on the first look after that time, and what has been added is kept in
// `credited`, so nothing is added twice.
//
// There is no office network check. On Cloudflare the server only sees each person's public
// address, and with everyone, in the office or at home, going out through the company VPN, that
// address is the same for all of them, so it can't tell the office from home.

import {
  addPoints,
  cleanSettings,
  closeDay,
  DEFAULT_SETTINGS,
  HISTORY_DAYS,
  MAX_ADJUST,
  MAX_ADJUSTMENTS,
  MAX_REASON,
  minuteOf,
  officeHoursOver,
  officeMinutes,
  pointsDay,
  pointsText,
  rateOf,
  roomRates,
  uncredited,
  type Adjustment,
  type DayLine,
  type DayRecord,
  type PointsMe,
  type PointsSettings,
  type PointsView,
  type WorkedMinutes,
} from '../../shared/points.ts';
import {
  ApiError,
  backupError,
  errorResponse,
  jsonResponse,
  type ApiRequest,
  type ApiResponse,
  type Team,
  type TeamFeature,
} from '../core.ts';

interface Stay {
  /** From when it is still to be counted, as an ISO instant. */
  since: string;
  /** The room, as each earns at its own rate. */
  place: string;
}

/** How it is stored: lists of pairs, as a username such as `__proto__` breaks a plain object. */
export interface PointsData {
  settings: PointsSettings;
  balances: [string, number][];
  /** The open day, YYYY-MM-DD on the team's calendar. Empty before the first day. */
  day: string;
  /** Who was on the team when the day opened. Only they can lose points for it. */
  roster: string[];
  checkedIn: string[];
  /** Minutes of finished stays in the open day, for each person by room. */
  minutes: [string, [string, number][]][];
  /** Points from the open day that are already in the balances. */
  credited: [string, number][];
  stays: [string, Stay][];
  /** Closed days, newest first. */
  history: DayRecord[];
  /** Hand changes, newest first. */
  adjustments: Adjustment[];
}

interface State {
  settings: PointsSettings;
  balances: Map<string, number>;
  day: string;
  roster: string[];
  checkedIn: Set<string>;
  minutes: Map<string, Map<string, number>>;
  credited: Map<string, number>;
  stays: Map<string, Stay>;
  history: DayRecord[];
  adjustments: Adjustment[];
}

export interface PointsOptions {
  saved: Partial<PointsData> | null;
  save: (data: PointsData) => void | Promise<void>;
  team: Team;
  /** Tells open maps about a new board. */
  onChange?: (view: PointsView) => void;
  now?: () => Date;
  /** Which day and hour it is depends on where the team is. Left out, the computer's own time zone is used. */
  timeZone?: string;
}

/** History and hand changes sent to every map; the page asks for the rest. */
const VIEW_DAYS = 7;
const VIEW_ADJUSTMENTS = 20;

function fresh(): State {
  return {
    settings: { ...DEFAULT_SETTINGS },
    balances: new Map(),
    day: '',
    roster: [],
    checkedIn: new Set(),
    minutes: new Map(),
    credited: new Map(),
    stays: new Map(),
    history: [],
    adjustments: [],
  };
}

function clone(s: State): State {
  return {
    ...s,
    balances: new Map(s.balances),
    roster: [...s.roster],
    checkedIn: new Set(s.checkedIn),
    minutes: new Map([...s.minutes].map(([name, rooms]) => [name, new Map(rooms)])),
    credited: new Map(s.credited),
    stays: new Map([...s.stays].map(([name, stay]) => [name, { ...stay }])),
    history: [...s.history],
    adjustments: [...s.adjustments],
  };
}

function toStored(s: State): PointsData {
  return {
    settings: s.settings,
    balances: [...s.balances],
    day: s.day,
    roster: s.roster,
    checkedIn: [...s.checkedIn],
    minutes: [...s.minutes].map(([name, rooms]) => [name, [...rooms]]),
    credited: [...s.credited],
    stays: [...s.stays],
    history: s.history,
    adjustments: s.adjustments,
  };
}

// ---- Reading what was stored or restored -----------------------------------------

const isDay = (v: unknown): v is string => typeof v === 'string' && (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v));
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isInstant = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));

function pairs<T>(value: unknown, ok: (v: unknown) => v is T, known: (name: string) => boolean): Map<string, T> | null {
  if (!Array.isArray(value)) return null;
  const out = new Map<string, T>();
  for (const pair of value) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || !known(pair[0]) || !ok(pair[1])) return null;
    out.set(pair[0], pair[1]);
  }
  return out;
}

const isStay = (v: unknown): v is Stay => typeof v === 'object' && v !== null && isInstant((v as Stay).since) && typeof (v as Stay).place === 'string';
const isRooms = (v: unknown): v is [string, number][] => pairs(v, isCount, () => true) !== null;

/**
 * Brings data from when one rate applied to the chosen offices, and Work from home earned a share
 * of it, to a rate for each room. Offices that weren't chosen now earn the same as Work from home.
 */
function upgrade(v: Record<string, unknown>, places: readonly string[]): Record<string, unknown> {
  const settings = v.settings as Record<string, unknown> | null | undefined;
  if (typeof settings !== 'object' || settings === null || settings.rates !== undefined) return v;
  const { perHour = 10, wfhPercent = 50, offices, ...rest } = settings;
  const chosen = Array.isArray(offices) ? places.filter((id) => offices.includes(id)) : [];
  const earning = chosen.length ? chosen : places.slice(0, 1);
  const home = Math.round((Number(perHour) * Number(wfhPercent)) / 100);
  const rates = [
    ...places.map((place) => ({ place, perHour: earning.includes(place) ? perHour : home })),
    { place: 'wfh', perHour: home },
  ];
  // Which of the chosen offices someone was in wasn't kept, but they all earned the same.
  const office = earning[0] ?? '';
  const minutes = new Map<unknown, [string, unknown][]>();
  for (const [place, list] of [[office, v.minutes], ['wfh', v.homeMinutes]] as const) {
    if (!Array.isArray(list)) continue;
    for (const [name, count] of list.filter(Array.isArray)) minutes.set(name, [...(minutes.get(name) ?? []), [place, count]]);
  }
  const stays = Array.isArray(v.stays)
    ? v.stays.map((pair) => (Array.isArray(pair) ? [pair[0], { since: pair[1]?.since, place: pair[1]?.home ? 'wfh' : office }] : pair))
    : v.stays;
  return { ...v, settings: { ...rest, rates }, minutes: [...minutes], stays };
}

function isLine(v: unknown, known: (name: string) => boolean): v is DayLine {
  const l = v as DayLine;
  return typeof v === 'object' && v !== null && typeof l.username === 'string' && known(l.username) && isCount(l.earned) && (l.lost === undefined || isCount(l.lost)) && isCount(l.penalty);
}

/** Points data from a file or a backup, or a message saying what is wrong with it. */
function parse(value: unknown, places: readonly string[], known: (name: string) => boolean): State | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'is not valid.';
  const v = upgrade(value as Record<string, unknown>, places);
  const rooms = roomRates([], places).map((r) => r.place);
  // Rates for offices removed from the map since are dropped from the settings, not treated as damage, and
  // settings added since start at their defaults.
  const rawSettings = typeof v.settings === 'object' && v.settings !== null ? { ...DEFAULT_SETTINGS, ...(v.settings as Record<string, unknown>) } : null;
  const settings = rawSettings
    ? cleanSettings({ ...rawSettings, rates: Array.isArray(rawSettings.rates) ? rawSettings.rates.filter((r) => rooms.includes(r?.place)) : rawSettings.rates }, places)
    : 'Settings are missing.';
  if (typeof settings === 'string') return `has broken settings: ${settings}`;
  const balances = pairs(v.balances, isCount, known);
  const minutes = pairs(v.minutes, isRooms, known);
  // It was called `claimed` when people had to claim their points.
  const credited = pairs(v.credited ?? v.claimed ?? [], isCount, known);
  const stays = pairs(v.stays, isStay, known);
  if (!balances || !minutes || !credited || !stays) return 'has balances or stays for someone who is not on the team.';
  if (!isDay(v.day)) return 'has a broken day.';
  const names = (list: unknown) => Array.isArray(list) && list.every((n) => typeof n === 'string' && known(n));
  if (!names(v.roster) || !names(v.checkedIn)) return 'has a day for someone who is not on the team.';
  const history = v.history;
  if (!Array.isArray(history) || !history.every((d) => isDay(d?.day) && Array.isArray(d.lines) && d.lines.every((l: unknown) => isLine(l, known)))) {
    return 'has a broken history.';
  }
  const adjustments = v.adjustments;
  const isAdjustment = (a: Adjustment) =>
    isInstant(a?.at) && typeof a.username === 'string' && known(a.username) && Number.isInteger(a.amount) && typeof a.reason === 'string' && a.reason.length <= MAX_REASON;
  if (!Array.isArray(adjustments) || !adjustments.every(isAdjustment)) return 'has broken changes made by hand.';
  return {
    settings,
    balances,
    day: v.day,
    roster: [...new Set(v.roster as string[])],
    checkedIn: new Set(v.checkedIn as string[]),
    minutes: new Map([...minutes].map(([name, list]) => [name, new Map(list)])),
    credited,
    stays,
    history: (history as DayRecord[]).slice(0, HISTORY_DAYS),
    adjustments: (adjustments as Adjustment[]).slice(0, MAX_ADJUSTMENTS),
  };
}

// ---- Counting ---------------------------------------------------------------------

/** Counts every stay up to `at` onto the open day. */
function settle(s: State, at: Date, timeZone: string | undefined, only?: string): void {
  for (const [username, stay] of s.stays) {
    if (only !== undefined && username !== only) continue;
    const from = new Date(stay.since);
    if (from >= at) continue;
    // Only the open day counts: the morning reset clears everyone's place, so a stay never
    // reaches the next day, even when nobody looked until later.
    const minutes = officeMinutes(from, at, s.settings, timeZone).get(s.day) ?? 0;
    if (minutes) {
      const rooms = s.minutes.get(username) ?? new Map<string, number>();
      rooms.set(stay.place, (rooms.get(stay.place) ?? 0) + minutes);
      s.minutes.set(username, rooms);
    }
    stay.since = at.toISOString();
  }
}

/** Minutes counted in the open day so far for each person, with stays still running. */
function minutesNow(s: State, at: Date, timeZone?: string): Map<string, WorkedMinutes> {
  const copy = clone(s);
  settle(copy, at, timeZone);
  return copy.minutes;
}

const NO_MINUTES: WorkedMinutes = new Map();

/**
 * Adds the open day's points that aren't in the balances yet. Stays are left running, so doing
 * this again after office hours changes nothing and needs no save.
 */
function credit(s: State, at: Date, timeZone?: string, only?: string): void {
  for (const [username, worked] of minutesNow(s, at, timeZone)) {
    if (only !== undefined && username !== only) continue;
    const before = s.credited.get(username) ?? 0;
    const amount = uncredited(worked, before, s.settings);
    if (!amount) continue;
    s.balances.set(username, (s.balances.get(username) ?? 0) + amount);
    s.credited.set(username, before + amount);
  }
}

/** Adds what someone never claimed on past days to their balance, and marks it as added. Gives how much. */
function creditMissed(s: State, username: string): number {
  let missed = 0;
  // New lines, not changed ones: the old ones come back if the save fails.
  s.history = s.history.map((d) => ({
    day: d.day,
    lines: d.lines.map((l) => {
      if (l.username !== username || !l.lost) return l;
      missed += l.lost;
      return { username, earned: l.earned + l.lost, penalty: l.penalty };
    }),
  }));
  if (missed) s.balances.set(username, (s.balances.get(username) ?? 0) + missed);
  return missed;
}

/** Files a closed day. Its points are already in the balances, so only penalties move them. */
function record(s: State, day: string, lines: DayLine[]): void {
  for (const line of lines) if (line.penalty) s.balances.set(line.username, addPoints(s.balances.get(line.username) ?? 0, -line.penalty));
  if (lines.length) s.history = [{ day, lines }, ...s.history.filter((d) => d.day !== day)].slice(0, HISTORY_DAYS);
}

/**
 * Brings the state up to `at`: closes the open day once the morning reset passes, starts and
 * ends stays from where people are, notes who checked in today, and adds the day's points to the
 * balances once office hours have ended. Pure: it changes and returns a copy.
 */
function step(
  prev: State,
  at: Date,
  team: { members: string[]; places: string[]; whereabouts: ReturnType<Team['whereabouts']>; resetAt: string },
  timeZone?: string,
): State {
  const s = clone(prev);
  const today = pointsDay(at, team.resetAt, timeZone);
  if (s.day !== today) {
    if (s.day) {
      // For a server that was off, or an object that slept, since before office hours ended.
      credit(s, at, timeZone);
      record(s, s.day, closeDay(s.day, s.roster, s.checkedIn, s.credited, s.settings));
    }
    // The first day after setup has no roster, so nobody loses points for it.
    s.roster = s.day ? [...team.members] : [];
    s.day = today;
    s.checkedIn = new Set();
    s.minutes = new Map();
    s.credited = new Map();
    s.stays = new Map();
  }

  const members = new Set(team.members);
  s.settings = { ...s.settings, rates: roomRates(s.settings.rates, team.places) };
  for (const username of [...s.stays.keys()]) {
    if (!members.has(username)) s.stays.delete(username);
  }
  for (const { username, place, updatedAt } of team.whereabouts) {
    const earns = rateOf(s.settings, place) > 0;
    const stay = s.stays.get(username);
    // Moving to another room ends one stay and starts another, as rooms earn differently.
    if (stay && (!earns || stay.place !== place)) {
      settle(s, at, timeZone, username);
      s.stays.delete(username);
    }
    if (place !== null && earns && !s.stays.has(username)) s.stays.set(username, { since: at.toISOString(), place });
    // Any place set today counts as a check-in: Work from home, Out of Office and Off too.
    if (place !== null && updatedAt && pointsDay(new Date(updatedAt), team.resetAt, timeZone) === s.day) s.checkedIn.add(username);
  }
  if (officeHoursOver(at, s.day, s.settings, timeZone)) credit(s, at, timeZone);
  return s;
}

// ---- The feature ------------------------------------------------------------------

export function createPoints({ saved, save: store, team, onChange = () => {}, now = () => new Date(), timeZone }: PointsOptions) {
  const known = (name: string) => team.members().includes(name);
  let state: State = (() => {
    if (!saved) return fresh();
    // People are checked against the team on restores; a file on disk may be older than a deletion.
    const parsed = parse(saved, team.places(), () => true);
    if (typeof parsed === 'string') {
      console.error(`The points file ${parsed} Starting again.`);
      return fresh();
    }
    return parsed;
  })();
  let writing: Promise<unknown> = Promise.resolve();
  let lastBoard = '';

  function teamNow() {
    return { members: team.members(), places: team.places(), whereabouts: team.whereabouts(), resetAt: team.resetAt() };
  }

  function save(): void | Promise<void> {
    return store(toStored(state));
  }

  function view(): PointsView {
    const at = now();
    const current = step(state, at, teamNow(), timeZone);
    const minutes = minutesNow(current, at, timeZone);
    const settings = current.settings;
    const board = team
      .members()
      .map((username) => ({
        username,
        balance: current.balances.get(username) ?? 0,
        pending: uncredited(minutes.get(username) ?? NO_MINUTES, current.credited.get(username) ?? 0, settings),
      }));
    return {
      settings,
      day: current.day,
      board,
      history: current.history.slice(0, VIEW_DAYS),
      adjustments: current.adjustments.slice(0, VIEW_ADJUSTMENTS),
    };
  }

  function me(username: string): PointsMe {
    const at = now();
    const current = step(state, at, teamNow(), timeZone);
    const worked = minutesNow(current, at, timeZone).get(username) ?? NO_MINUTES;
    return {
      earningIn: current.stays.get(username)?.place ?? null,
      minutes: [...worked].map(([place, minutes]) => ({ place, minutes })),
      checkedIn: current.checkedIn.has(username),
    };
  }

  function announce(): void {
    const next = view();
    const board = JSON.stringify(next);
    if (board === lastBoard) return;
    lastBoard = board;
    onChange(next);
  }

  // Changes go one at a time, and a reply only says a change is stored once it is. A change
  // that fails, or fails to save, is undone. Each change starts by catching up with the team as
  // it was when the change was asked for, so a change waiting behind a slow save still counts a
  // stay up to the moment someone left, not the moment its turn came.
  function change<T>(task: (s: State) => T): Promise<T> {
    const at = now();
    const seen = teamNow();
    const run = writing.then(async () => {
      const before = state;
      try {
        state = step(state, at, seen, timeZone);
        const result = task(state);
        await store(toStored(state));
        announce();
        return result;
      } catch (err) {
        state = before;
        throw err;
      }
    });
    writing = run.catch(() => {});
    return run;
  }

  /** Catches up with where people are. Saves only when something changed. Never throws. */
  function observe(): Promise<void> {
    const next = step(state, now(), teamNow(), timeZone);
    if (JSON.stringify(toStored(next)) === JSON.stringify(toStored(state))) {
      // Time running in the office still moves the board.
      announce();
      return Promise.resolve();
    }
    return change(() => {}).catch((err) => console.error(err));
  }

  /**
   * Takes points out of someone's balance, for the shop. Resolves once it is stored, and throws
   * when they have too few, leaving the balance alone.
   */
  function spend(username: string, amount: number): Promise<void> {
    return change((s) => {
      const balance = s.balances.get(username) ?? 0;
      if (amount > balance) throw new ApiError(409, `You need ${pointsText(amount - balance)} more. Time in the office earns points.`);
      s.balances.set(username, balance - amount);
    });
  }

  /** Gives points back when what they paid for could not be handed over. */
  function refund(username: string, amount: number): Promise<void> {
    return change((s) => {
      s.balances.set(username, (s.balances.get(username) ?? 0) + amount);
    });
  }

  /**
   * A Christmas present: puts every point someone has earned but never received into their
   * balance, and adds a bonus. That is what they earned today, without waiting for office hours
   * to end, and what they never claimed on past days, from when people had to claim. Both then
   * count as received, so nothing is paid twice. Resolves with how many there were, once stored.
   */
  function creditWithBonus(username: string, bonus: number): Promise<number> {
    return change((s) => {
      const before = s.credited.get(username) ?? 0;
      credit(s, now(), timeZone, username);
      const missed = creditMissed(s, username);
      s.balances.set(username, (s.balances.get(username) ?? 0) + bonus);
      return (s.credited.get(username) ?? 0) - before + missed;
    });
  }

  /**
   * Adds the points these people never claimed on past days, for those who opened a present
   * before presents paid them. With nothing owed it does nothing, so it can run often.
   */
  async function payMissed(usernames: readonly string[]): Promise<void> {
    const names = new Set(usernames);
    if (!state.history.some((d) => d.lines.some((l) => l.lost && names.has(l.username)))) return;
    await change((s) => {
      for (const username of names) creditMissed(s, username);
    });
  }

  async function route(req: ApiRequest): Promise<ApiResponse> {
    const action = `${req.method} ${req.url.pathname}`;

    if (action === 'GET /api/points') return jsonResponse(200, view());

    if (action === 'GET /api/points/me') {
      const { username } = team.player(req);
      return jsonResponse(200, me(username));
    }

    if (action === 'GET /api/points/admin') {
      team.requireAdmin(req);
      return jsonResponse(200, { settings: view().settings });
    }

    if (action === 'PATCH /api/points/admin') {
      team.requireAdmin(req);
      const settings = cleanSettings(await req.readJson(), team.places());
      if (typeof settings === 'string') throw new ApiError(400, settings);
      // A day runs from one morning reset to the next, so office hours after the reset keep a
      // day's office time on one date.
      if (minuteOf(settings.start) < minuteOf(team.resetAt())) {
        throw new ApiError(400, `Office hours must start at or after the morning reset (${team.resetAt()}).`);
      }
      await change((s) => {
        // Time so far counts under the old rules.
        settle(s, now(), timeZone);
        s.settings = settings;
      });
      // Stays in rooms that no longer earn end, and rooms that now earn start stays.
      await observe();
      return jsonResponse(200, { settings: state.settings });
    }

    if (action === 'POST /api/points/admin/adjust') {
      team.requireAdmin(req);
      const { username, amount, reason } = await req.readJson();
      if (typeof username !== 'string' || !known(username)) throw new ApiError(400, 'Pick someone on the team.');
      if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount as number) > MAX_ADJUST) {
        throw new ApiError(400, `Enter a whole number of points from -${MAX_ADJUST} to ${MAX_ADJUST}, not 0.`);
      }
      const text = typeof reason === 'string' ? reason.trim().replace(/\s+/g, ' ') : '';
      if (!text || text.length > MAX_REASON) throw new ApiError(400, `Give a reason of 1 to ${MAX_REASON} characters.`);
      await change((s) => {
        s.balances.set(username, addPoints(s.balances.get(username) ?? 0, amount as number));
        s.adjustments = [{ at: now().toISOString(), username, amount: amount as number, reason: text }, ...s.adjustments].slice(0, MAX_ADJUSTMENTS);
      });
      return jsonResponse(200, view());
    }

    throw new ApiError(404, 'Not found.');
  }

  /** Answers the points requests, or returns null for anything else. Never throws. */
  async function handle(req: ApiRequest): Promise<ApiResponse | null> {
    const { pathname } = req.url;
    if (pathname !== '/api/points' && !pathname.startsWith('/api/points/')) return null;
    try {
      return await route(req);
    } catch (err) {
      return errorResponse(err);
    }
  }

  const feature: TeamFeature = {
    key: 'points',
    // Caught up first, so points due since the last save are in it.
    backup: () => toStored(step(state, now(), teamNow(), timeZone)),
    checkBackup(value, usernames) {
      // Backups from before points start everyone at zero.
      const next = value === undefined ? fresh() : parse(value, team.places(), (name) => usernames.has(name));
      if (typeof next === 'string') throw backupError(`its reward points ${next}`);
      return () =>
        change((s) => {
          Object.assign(s, next);
        }).then(() => {});
    },
    forget: (usernames) =>
      change((s) => {
        const gone = new Set(usernames);
        for (const name of gone) {
          s.balances.delete(name);
          s.minutes.delete(name);
          s.credited.delete(name);
          s.stays.delete(name);
          s.checkedIn.delete(name);
        }
        s.roster = s.roster.filter((name) => !gone.has(name));
        s.history = s.history
          .map((d) => ({ day: d.day, lines: d.lines.filter((l) => !gone.has(l.username)) }))
          .filter((d) => d.lines.length);
        s.adjustments = s.adjustments.filter((a) => !gone.has(a.username));
      }),
  };

  return { handle, save, view, observe, tick: observe, spend, refund, creditWithBonus, payMissed, feature };
}

export type Points = ReturnType<typeof createPoints>;
