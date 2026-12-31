// New Year presents: the API. For the first 15 minutes of the year each logged-in member opens
// one box, which holds a random number of reward points and a joke. The server picks both,
// decides whether the boxes are still there, and remembers who has opened one, so reloading or
// using a second device never gives another. It keeps its own data (data/newyear.json on
// Node.js, the `newyear` key on Cloudflare). It needs no timer: open or gone comes from the clock.

import {
  MAX_PRESENT_WISH,
  PRESENT_MAX,
  PRESENT_MIN,
  newYearAt,
  partyYear,
  presentPoints,
  presentsOpen,
  presentWish,
  type NewYearMe,
  type NewYearView,
  type Present,
} from '../../shared/newYear.ts';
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

export interface NewYearData {
  /** The year these presents were for, or 0 before the first. */
  year: number;
  /** What each person found, as pairs, so any username is safe. */
  opened: [string, Present][];
}

export interface NewYearOptions {
  saved: Partial<NewYearData> | null;
  save: (data: NewYearData) => void | Promise<void>;
  team: Team;
  /** Adds the points to someone's balance. Resolves once they are stored. */
  award: (username: string, points: number) => Promise<void>;
  now?: () => Date;
  /** A random share from 0 up to 1. */
  random?: () => number;
}

interface State {
  year: number;
  opened: Map<string, Present>;
}

/** Not Math.random, as this hands out points. */
function secureRandom(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
}

function isPresent(value: unknown): value is Present {
  const p = value as Present | null;
  return typeof p === 'object' && p !== null && Number.isInteger(p.points) && p.points >= PRESENT_MIN && p.points <= PRESENT_MAX
    && typeof p.wish === 'string' && p.wish.length > 0 && p.wish.length <= MAX_PRESENT_WISH;
}

/** Stored or restored presents, or a message saying what is wrong with them. */
function parse(value: unknown, known: (name: string) => boolean): State | string {
  const v = value as Partial<NewYearData> | null;
  if (typeof v !== 'object' || v === null || !Number.isInteger(v.year) || !Array.isArray(v.opened)) return 'are not valid.';
  const opened = new Map<string, Present>();
  for (const pair of v.opened as unknown[]) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || !isPresent(pair[1])) return 'are not valid.';
    if (!known(pair[0])) return 'include someone who is not on the team.';
    opened.set(pair[0], { points: pair[1].points, wish: pair[1].wish });
  }
  return { year: v.year!, opened };
}

export function createNewYear({ saved, save: store, team, award, now = () => new Date(), random = secureRandom }: NewYearOptions) {
  let state: State = (() => {
    const parsed = saved ? parse(saved, () => true) : { year: 0, opened: new Map<string, Present>() };
    if (typeof parsed !== 'string') return parsed;
    console.error(`The saved New Year presents ${parsed} Starting again.`);
    return { year: 0, opened: new Map() };
  })();
  let writing: Promise<unknown> = Promise.resolve();

  const toJson = (): NewYearData => ({ year: state.year, opened: [...state.opened] });
  const save = (): void | Promise<void> => store(toJson());

  // Changes go one at a time, and a reply only says a change is stored once it is. A change that
  // fails, or fails to save, is undone.
  function change<T>(task: (next: State) => T | Promise<T>): Promise<T> {
    const run = writing.then(async () => {
      const before = state;
      state = { year: before.year, opened: new Map(before.opened) };
      try {
        const result = await task(state);
        await store(toJson());
        return result;
      } catch (err) {
        state = before;
        throw err;
      }
    });
    writing = run.catch(() => {});
    return run;
  }

  /** What this person found this year. */
  const presentOf = (username: string): Present | null =>
    (state.year === partyYear(now()) && state.opened.get(username)) || null;

  async function open(username: string): Promise<Present> {
    // Asked for in time counts, even when it waits a moment behind other people's boxes.
    const at = now();
    const mine = await change((s) => {
      const year = partyYear(at);
      if (s.year === year && s.opened.has(username)) return { present: s.opened.get(username)!, isNew: false };
      if (!presentsOpen(at)) {
        throw new ApiError(409, at.getTime() < newYearAt(year) ? 'The presents start falling at midnight.' : 'The presents are gone. See you next year!');
      }
      if (s.year !== year) {
        s.year = year;
        s.opened.clear();
      }
      const present = { points: presentPoints(random()), wish: presentWish(random(), [...s.opened.values()].map((p) => p.wish)) };
      s.opened.set(username, present);
      return { present, isNew: true };
    });
    if (mine.isNew) {
      // The box is marked as opened before the points go in, so a crash between the two can never
      // pay twice. When the points can't be stored, the box closes again and can be retried.
      try {
        await award(username, mine.present.points);
      } catch (err) {
        await change((s) => void s.opened.delete(username));
        throw err;
      }
    }
    return mine.present;
  }

  // Opening twice at once (a double click, two devices) waits for the first and gets its present.
  const opening = new Map<string, Promise<Present>>();
  function openOnce(username: string): Promise<Present> {
    let run = opening.get(username);
    if (!run) {
      run = open(username).finally(() => opening.delete(username));
      opening.set(username, run);
    }
    return run;
  }

  async function route(req: ApiRequest): Promise<ApiResponse> {
    const action = `${req.method} ${req.url.pathname}`;
    if (action === 'GET /api/newyear') return jsonResponse(200, { now: now().toISOString() } satisfies NewYearView);
    if (action === 'GET /api/newyear/me') {
      const { username } = team.player(req);
      return jsonResponse(200, { present: presentOf(username) } satisfies NewYearMe);
    }
    if (action === 'POST /api/newyear/open') {
      const { username } = team.player(req);
      return jsonResponse(200, { present: await openOnce(username) } satisfies NewYearMe);
    }
    throw new ApiError(404, 'Not found.');
  }

  /** Answers the presents' requests, or returns null for anything else. Never throws. */
  async function handle(req: ApiRequest): Promise<ApiResponse | null> {
    const { pathname } = req.url;
    if (pathname !== '/api/newyear' && !pathname.startsWith('/api/newyear/')) return null;
    try {
      return await route(req);
    } catch (err) {
      return errorResponse(err);
    }
  }

  const feature: TeamFeature = {
    key: 'newyear',
    // Left out of the backup until somebody opens a present.
    backup: () => (state.opened.size ? toJson() : undefined),
    checkBackup(value, usernames) {
      const next = value === undefined ? { year: 0, opened: new Map<string, Present>() } : parse(value, (name) => usernames.has(name));
      if (typeof next === 'string') throw backupError(`its New Year presents ${next}`);
      return () => change((s) => void Object.assign(s, next));
    },
    forget: (usernames) =>
      change((s) => {
        for (const username of usernames) s.opened.delete(username);
      }),
  };

  return { handle, save, feature };
}

export type NewYear = ReturnType<typeof createNewYear>;
