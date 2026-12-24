// Christmas presents on the map: the API. All December boxes drop at random times, and each
// logged-in member can open one of them a Christmas. It adds every reward point they
// have earned but never received to their balance, plus a bonus. The server decides when boxes drop, so a browser can't. It keeps its own data
// (data/present.json on Node.js, the `present` key on Cloudflare).
//
// Boxes need no alarm: tick(), which the hosts run with their other timed changes, drops the
// ones that have come due, so a Durable Object that slept catches up when it wakes.

import { randomUUID } from 'node:crypto';
import { dateIn } from '../../shared/celebrate.ts';
import {
  between,
  MAX_BOXES,
  MAX_GAP_MINUTES,
  MIN_BOXES,
  MIN_GAP_MINUTES,
  PRESENT_BONUS,
  presentSeason,
  type PresentOpened,
  type PresentView,
} from '../../shared/present.ts';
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

export interface PresentData {
  /** The Christmas (its year) all of this belongs to, or '' before the first one. */
  season: string;
  /** When the next box may drop, as an ISO instant. */
  nextAt: string;
  /** The boxes waiting on the map, oldest first. */
  boxes: string[];
  /** Who opened a box and when (an ISO instant), as pairs, so any username is safe. */
  opened: [string, string][];
}

interface State {
  season: string;
  nextAt: string;
  boxes: string[];
  opened: Map<string, string>;
}

export interface PresentOptions {
  saved: Partial<PresentData> | null;
  save: (data: PresentData) => void | Promise<void>;
  team: Team;
  /** Where the points go: the reward points feature. */
  wallet: {
    creditWithBonus: (username: string, bonus: number) => Promise<number>;
    payMissed: (usernames: readonly string[]) => Promise<void>;
  };
  /** Tells open maps about dropped and opened boxes. */
  onChange?: (view: PresentView) => void;
  now?: () => Date;
  /** Which day it is depends on where the team is. Left out, the computer's own time zone is used. */
  timeZone?: string;
  random?: () => number;
}

const fresh = (): State => ({ season: '', nextAt: '', boxes: [], opened: new Map() });
const clone = (s: State): State => ({ ...s, boxes: [...s.boxes], opened: new Map(s.opened) });
const toStored = (s: State): PresentData => ({ ...s, opened: [...s.opened] });

const isInstant = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));
const isBox = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);

/** Presents from a file or a backup, or a message saying what is wrong with them. */
function parse(value: unknown, known: (name: string) => boolean): State | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'are not valid.';
  const { season, nextAt, boxes, opened } = value as Record<string, unknown>;
  if (typeof season !== 'string' || !/^(\d{4})?$/.test(season)) return 'have a broken year.';
  if (nextAt !== '' && !isInstant(nextAt)) return 'have a broken drop time.';
  if (!Array.isArray(boxes) || boxes.length > MAX_BOXES || !boxes.every(isBox) || new Set(boxes).size !== boxes.length) return 'have broken boxes.';
  if (!Array.isArray(opened)) return 'have a broken list of who opened one.';
  const byName = new Map<string, string>();
  for (const pair of opened) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || !isInstant(pair[1])) return 'have a broken list of who opened one.';
    if (!known(pair[0])) return 'were opened by someone who is not on the team.';
    byName.set(pair[0], pair[1]);
  }
  return { season, nextAt, boxes, opened: byName };
}

export function createPresent({
  saved,
  save: store,
  team,
  wallet,
  onChange = () => {},
  now = () => new Date(),
  timeZone,
  random = Math.random,
}: PresentOptions) {
  let state: State = (() => {
    if (!saved) return fresh();
    // People are checked against the team on restores; a file on disk may be older than a deletion.
    const parsed = parse(saved, () => true);
    if (typeof parsed === 'string') {
      console.error(`The presents in the saved file ${parsed} Starting again.`);
      return fresh();
    }
    return parsed;
  })();
  let writing: Promise<unknown> = Promise.resolve();

  const season = () => presentSeason(dateIn(now(), timeZone));
  const gapFrom = (at: number) => new Date(at + between(MIN_GAP_MINUTES, MAX_GAP_MINUTES, random) * 60_000).toISOString();

  /** How many more boxes fit, with `most` on the map: never more than there are people still without one. */
  function room(s: State, most = MAX_BOXES): number {
    const waiting = team.members().filter((name) => !s.opened.has(name)).length;
    return Math.min(most, waiting) - s.boxes.length;
  }

  /** The Christmas to start now, or '' for none. It waits for a team, so the first boxes find someone. */
  function starting(s: State): string {
    const current = season();
    return s.season !== current && team.members().length ? current : '';
  }

  /** Drops boxes until enough are waiting, so opening one never leaves the map empty for the rest. */
  function topUp(s: State): void {
    while (room(s, MIN_BOXES) > 0) s.boxes.push(randomUUID());
  }

  /** Whether another Christmas has begun, too few boxes are waiting, or an extra one has come due. */
  function due(s: State): boolean {
    return starting(s) !== '' || (season() !== '' && s.season === season() && (room(s, MIN_BOXES) > 0 || (room(s) > 0 && Date.parse(s.nextAt) <= now().getTime())));
  }

  /** Starts a new Christmas, and drops the boxes that have come due. */
  function catchUp(s: State): void {
    const at = now().getTime();
    const current = starting(s);
    if (current) {
      Object.assign(s, fresh(), { season: current, nextAt: gapFrom(at) });
    }
    if (!season() || s.season !== season()) return;
    topUp(s);
    while (room(s) > 0 && Date.parse(s.nextAt) <= at) {
      s.boxes.push(randomUUID());
      s.nextAt = gapFrom(Date.parse(s.nextAt));
    }
  }

  function save(): void | Promise<void> {
    return store(toStored(state));
  }

  function view(): PresentView {
    const current = season();
    if (!current) return { open: false, boxes: [], opened: [] };
    // Last year's boxes are left out, even before tick() clears them.
    if (state.season !== current) return { open: true, boxes: [], opened: [] };
    return { open: true, boxes: [...state.boxes], opened: [...state.opened.keys()] };
  }

  // Changes go one at a time, and a reply only says a change is stored once it is. A change
  // that fails, fails to save, or whose `after` fails, is undone.
  function change<T>(task: (s: State) => T, after?: () => Promise<void>): Promise<T> {
    const run = writing.then(async () => {
      const before = state;
      let stored = false;
      try {
        state = clone(state);
        catchUp(state);
        const result = task(state);
        await store(toStored(state));
        stored = true;
        await after?.();
        onChange(view());
        return result;
      } catch (err) {
        state = before;
        // The change is on disk already, so put back what was there before it.
        if (stored) await Promise.resolve(store(toStored(state))).catch((e) => console.error(e));
        throw err;
      }
    });
    writing = run.catch(() => {});
    return run;
  }

  // Whether the open maps were last told that presents are dropping, so tick() can tell them
  // when December ends.
  let shownOpen = season() !== '';

  /**
   * Drops boxes that have come due, and pays people who opened a present before presents paid
   * past days' never-claimed points. Run it often: with nothing due it does nothing. Never throws.
   */
  async function tick(): Promise<void> {
    const open = season() !== '';
    const flipped = open !== shownOpen;
    shownOpen = open;
    if (due(state)) await change(() => {}).catch((err) => console.error(err));
    else if (flipped) onChange(view());
    // After any opening under way, which pays its own and is undone if that fails.
    await writing.then(() => wallet.payMissed([...state.opened.keys()])).catch((err) => console.error(err));
  }

  async function route(req: ApiRequest): Promise<ApiResponse> {
    const action = `${req.method} ${req.url.pathname}`;

    if (action === 'GET /api/present') return jsonResponse(200, view());

    if (action === 'POST /api/present/open') {
      const { username } = team.player(req);
      const { box } = await req.readJson();
      if (!isBox(box)) throw new ApiError(400, 'Pick a present on the map.');
      let waiting = 0;
      await change(
        (s) => {
          // Checked here, once earlier openings are done, so two quick clicks can't both win.
          if (!season()) throw new ApiError(409, 'Presents only drop in December.');
          if (!team.members().includes(username)) throw new ApiError(401, 'Please log in again.');
          if (s.opened.has(username)) throw new ApiError(409, 'You already opened your present. The rest are for your teammates.');
          if (!s.boxes.includes(box)) throw new ApiError(409, 'Someone else just opened that one. Look for another.');
          const at = now().getTime();
          s.boxes = s.boxes.filter((id) => id !== box);
          // On a full map the next drop is overdue: wait again, or a new box would pop up at once.
          if (Date.parse(s.nextAt) <= at) s.nextAt = gapFrom(at);
          s.opened.set(username, new Date(at).toISOString());
          topUp(s);
        },
        // The present is marked opened before the points go out, so a crash in between can
        // never pay anyone twice.
        async () => {
          waiting = await wallet.creditWithBonus(username, PRESENT_BONUS);
        },
      );
      return jsonResponse(200, { points: waiting + PRESENT_BONUS, waiting, view: view() } satisfies PresentOpened);
    }

    throw new ApiError(404, 'Not found.');
  }

  /** Answers the presents' requests, or returns null for anything else. Never throws. */
  async function handle(req: ApiRequest): Promise<ApiResponse | null> {
    const { pathname } = req.url;
    if (pathname !== '/api/present' && !pathname.startsWith('/api/present/')) return null;
    try {
      return await route(req);
    } catch (err) {
      return errorResponse(err);
    }
  }

  const feature: TeamFeature = {
    key: 'present',
    // Left out of the backup until the first Christmas.
    backup: () => (state.season ? toStored(state) : undefined),
    checkBackup(value, usernames) {
      // Backups from before the presents start with none opened.
      const next = value === undefined ? fresh() : parse(value, (name) => usernames.has(name));
      if (typeof next === 'string') throw backupError(`its Christmas presents ${next}`);
      return () =>
        change((s) => {
          Object.assign(s, next);
        });
    },
    forget: (usernames) =>
      change((s) => {
        for (const username of usernames) s.opened.delete(username);
      }),
  };

  return { handle, save, view, tick, feature };
}

export type Present = ReturnType<typeof createPresent>;
