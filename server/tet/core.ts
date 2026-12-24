// New Year wishes on the Tết mai tree: the API. During the season each logged-in member hangs
// one signed wish, edits it or takes it down; anyone can read them, because the office TV isn't
// logged in; the admin can take down anyone's. It keeps its own data (data/tet.json on Node.js,
// the `tet` key on Cloudflare). Wishes belong to one year's Tết: once that season is over they
// are hidden at once and deleted by tick(), which the hosts run with their other timed changes,
// so the tree starts bare every year without an alarm.

import { dateIn } from '../../shared/celebrate.ts';
import {
  cleanWish,
  closedText,
  MAX_WISHES,
  newestFirst,
  tetSeasonOn,
  wishSeason,
  WishRuleError,
  type TetView,
  type TetWish,
} from '../../shared/tet.ts';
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

type Stored = Pick<TetWish, 'text' | 'at'>;

export interface TetData {
  /** The Tết day (YYYY-MM-DD) of the season these wishes belong to, or '' for none. */
  season: string;
  /** Each writer's wish, as pairs, so any username is safe. */
  wishes: [string, Stored][];
}

export interface TetOptions {
  saved: Partial<TetData> | null;
  save: (data: TetData) => void | Promise<void>;
  team: Team;
  /** Tells open maps about new, edited and removed wishes, and when the season opens or ends. */
  onChange?: (view: TetView) => void;
  now?: () => Date;
  /** Which day it is depends on where the team is. Left out, the computer's own time zone is used. */
  timeZone?: string;
}

const isDay = (value: unknown): value is string => typeof value === 'string' && (value === '' || /^\d{4}-\d{2}-\d{2}$/.test(value));

/** An instant in the one ISO form toISOString gives, so wishes sort as text. Null when it isn't one. */
function instant(value: unknown): string | null {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A stored wish that keeps to the rules, or null. */
function readWish(value: unknown): Stored | null {
  if (!isObject(value)) return null;
  const at = instant(value.at);
  try {
    return at && cleanWish(value.text) === value.text ? { text: value.text as string, at } : null;
  } catch {
    return null;
  }
}

// Takes what was stored, keeping only wishes that make sense, so a damaged file can't stop the server.
function fromSaved(saved: Partial<TetData> | null): { season: string; wishes: Map<string, Stored> } {
  const wishes = new Map<string, Stored>();
  for (const pair of Array.isArray(saved?.wishes) ? saved.wishes : []) {
    if (wishes.size >= MAX_WISHES) break;
    if (!Array.isArray(pair) || typeof pair[0] !== 'string') continue;
    const wish = readWish(pair[1]);
    if (wish) wishes.set(pair[0], wish);
  }
  return { season: isDay(saved?.season) ? saved.season : '', wishes };
}

// Checks the wishes in a backup against the people in that backup.
function checkWishes(value: unknown, usernames: ReadonlySet<string>): { season: string; wishes: Map<string, Stored> } {
  if (!isObject(value) || !isDay(value.season) || !Array.isArray(value.wishes)) throw backupError('its Tết wishes are not valid.');
  if (value.wishes.length > MAX_WISHES) throw backupError(`it has more than ${MAX_WISHES} Tết wishes.`);
  const wishes = new Map<string, Stored>();
  for (const pair of value.wishes) {
    if (!Array.isArray(pair) || pair.length !== 2) throw backupError('a Tết wish is not valid.');
    const [username, stored] = pair as [unknown, unknown];
    if (typeof username !== 'string' || !usernames.has(username)) throw backupError('it has a Tết wish from someone who is not on the team.');
    if (wishes.has(username)) throw backupError(`it has two Tết wishes from ${username}.`);
    const wish = readWish(stored);
    if (!wish) throw backupError(`the Tết wish from ${username} is not valid.`);
    wishes.set(username, wish);
  }
  return { season: value.season, wishes };
}

export function createTet({ saved, save: store, team, onChange = () => {}, now = () => new Date(), timeZone }: TetOptions) {
  // A Map, because a username such as "__proto__" would break a plain object.
  let { season, wishes } = fromSaved(saved);
  let writing: Promise<unknown> = Promise.resolve();

  const today = () => dateIn(now(), timeZone);
  /** The Tết day of the season the team is in now, or '' outside the seasons. */
  const currentTet = () => tetSeasonOn(today())?.tet ?? '';
  // The season the open maps were last told about, so tick() can tell them when it opens or ends.
  let shownTet = currentTet();

  function toJson(): TetData {
    return { season, wishes: [...wishes] };
  }

  function save(): void | Promise<void> {
    return store(toJson());
  }

  /** Whether the stored wishes are from a season that is over (or not yet begun). */
  const stale = () => wishes.size > 0 && season !== currentTet();

  /** What everyone sees. Wishes from another season are left out, even before tick() deletes them. */
  function view(): TetView {
    const open = wishSeason(today());
    if (!open.season || season !== open.season.tet) return { ...open, wishes: [] };
    const members = new Set(team.members());
    const list = [...wishes].filter(([username]) => members.has(username)).map(([username, wish]) => ({ username, ...wish }));
    return { ...open, wishes: list.sort(newestFirst) };
  }

  // Changes go one at a time, and a reply only says a change is stored once it is. A change
  // that fails, or fails to save, is undone. Each change starts by dropping another season's wishes.
  // `changed` says whether the task changed anything; when it didn't (and no season was dropped),
  // nothing is saved or sent.
  function change<T>(task: () => T, changed: (result: T) => boolean = () => true): Promise<T> {
    const run = writing.then(async () => {
      const before = { season, wishes: new Map(wishes) };
      try {
        const tet = currentTet();
        const dropped = season !== tet;
        if (dropped) {
          season = tet;
          wishes = new Map();
        }
        const result = task();
        if (!dropped && !changed(result)) return result;
        await store(toJson());
        shownTet = tet;
        onChange(view());
        return result;
      } catch (err) {
        ({ season, wishes } = before);
        throw err;
      }
    });
    writing = run.catch(() => {});
    return run;
  }

  /**
   * Deletes the wishes once their season is over, and tells open maps when a season opens or
   * ends. Run it often: on the same day with nothing to delete it does nothing.
   */
  function tick(): Promise<void> {
    if (stale()) return change(() => {}).catch((err) => console.error(err));
    const tet = currentTet();
    if (tet !== shownTet) {
      shownTet = tet;
      onChange(view());
    }
    return Promise.resolve();
  }

  /** Refuses writing outside the season, saying when wishes open. */
  function requireOpen(): void {
    if (!tetSeasonOn(today())) throw new ApiError(409, closedText(today()));
  }

  // The team's own spelling of a username, as the admin typed it.
  function member(value: string): string {
    const key = value.toLowerCase();
    const name = team.members().find((m) => m.toLowerCase() === key);
    if (!name) throw new ApiError(404, 'That username does not exist.');
    return name;
  }

  /**
   * Takes a wish down. Taking down one that isn't there changes nothing, so a double tap is fine.
   * The check waits in the queue behind earlier writes: a hang still being saved is there to take
   * down, so a later take-down never loses to it.
   */
  async function takeDown(username: string): Promise<ApiResponse> {
    const removed = await change(() => wishes.delete(username), (deleted) => deleted);
    return jsonResponse(200, { removed });
  }

  async function route(req: ApiRequest): Promise<ApiResponse> {
    const action = `${req.method} ${req.url.pathname}`;

    if (action === 'GET /api/tet') return jsonResponse(200, view());

    if (action === 'PUT /api/tet/wish') {
      const { username } = team.player(req);
      requireOpen();
      let text: string;
      try {
        text = cleanWish((await req.readJson()).text);
      } catch (err) {
        throw err instanceof WishRuleError ? new ApiError(400, err.message) : err;
      }
      const wish = await change((): TetWish => {
        // Checked here, once earlier saves are done: the season may have ended while this waited.
        requireOpen();
        if (!wishes.has(username) && wishes.size >= MAX_WISHES) {
          throw new ApiError(409, 'The tree is full. Ask the admin to take some wishes down.');
        }
        // Editing moves a wish to the front, so it shows next in the bubble.
        const stored = { text, at: now().toISOString() };
        wishes.set(username, stored);
        return { username, ...stored };
      });
      return jsonResponse(200, wish);
    }

    if (action === 'DELETE /api/tet/wish') return takeDown(team.player(req).username);

    const admin = req.url.pathname.match(/^\/api\/tet\/wish\/([^/]+)$/);
    if (req.method === 'DELETE' && admin) {
      team.requireAdmin(req);
      let name: string;
      try {
        name = decodeURIComponent(admin[1] ?? '');
      } catch {
        throw new ApiError(400, 'That username is not valid.');
      }
      return takeDown(member(name));
    }

    throw new ApiError(404, 'Not found.');
  }

  /** Answers the wishes' requests, or returns null for anything else. Never throws. */
  async function handle(req: ApiRequest): Promise<ApiResponse | null> {
    const { pathname } = req.url;
    if (pathname !== '/api/tet' && !pathname.startsWith('/api/tet/')) return null;
    try {
      return await route(req);
    } catch (err) {
      return errorResponse(err);
    }
  }

  const feature: TeamFeature = {
    key: 'tet',
    // Left out of the backup until somebody hangs a wish.
    backup: () => (wishes.size ? toJson() : undefined),
    checkBackup(value, usernames) {
      // Backups from before the wishes have none.
      const next = value === undefined ? { season: '', wishes: new Map<string, Stored>() } : checkWishes(value, usernames);
      // Restored as they were saved: a past season's wishes are hidden, and the next tick() deletes them.
      return () =>
        change(() => {
          ({ season, wishes } = next);
        });
    },
    forget: (usernames) =>
      change(() => {
        for (const username of usernames) wishes.delete(username);
      }),
  };

  return { handle, save, view, tick, feature };
}

export type Tet = ReturnType<typeof createTet>;
