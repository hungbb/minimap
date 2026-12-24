// The office cat's API: everyone sees it, people who are logged in feed it with cat food from
// the shop (a few times a day at most), and the admin names it. Each feed raises the cat's
// affection for that person. It keeps its own data (data/pet.json on Node.js, the `pet` key on
// Cloudflare), with the food each person carries: the shop hands food over with addFood(). Days are closed by tick(), which the hosts run with their other timed changes,
// and on each request, so a cat nobody looked at for a while catches up by itself.

import {
  cleanName,
  dateIn,
  DEFAULT_NAME,
  foodOf,
  FOODS,
  MAX_AFFINITY,
  MAX_FEEDS_A_DAY,
  MAX_FOOD,
  MAX_NAME,
  pairValue,
  rollOver,
  toView,
  type FoodId,
  type PetMe,
  type PetState,
  type PetView,
} from '../../shared/pet.ts';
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

type Pantry = Partial<Record<FoodId, number>>;

/** What is stored: the cat, and the food each person carries. */
export interface PetData extends PetState {
  food: [string, Pantry][];
}

export interface PetOptions {
  saved: Partial<PetData> | null;
  save: (data: PetData) => void | Promise<void>;
  team: Team;
  /** Tells open maps about feeds, a new name and a new day. */
  onChange?: (view: PetView) => void;
  now?: () => Date;
  /** Which day it is depends on where the team is. Left out, the computer's own time zone is used. */
  timeZone?: string;
}

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
const isDay = (value: unknown): value is string => typeof value === 'string' && (value === '' || /^\d{4}-\d{2}-\d{2}$/.test(value));

function fresh(): PetData {
  return { name: DEFAULT_NAME, day: '', fed: [], feeds: [], affinity: [], goodDays: 0, quietDays: 0, food: [] };
}

// A list of [username, whole number] pairs, each person once, or null when it is something else.
function countPairs(value: unknown, max: number, known: (name: string) => boolean): [string, number][] | null {
  if (!Array.isArray(value)) return null;
  const out = new Map<string, number>();
  for (const pair of value) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || !known(pair[0])) return null;
    if (!isCount(pair[1]) || pair[1] > max || out.has(pair[0])) return null;
    out.set(pair[0], pair[1]);
  }
  return [...out];
}

function pantries(value: unknown, known: (name: string) => boolean): [string, Pantry][] | null {
  if (!Array.isArray(value)) return null;
  const out = new Map<string, Pantry>();
  for (const pair of value) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || !known(pair[0]) || out.has(pair[0])) return null;
    if (typeof pair[1] !== 'object' || pair[1] === null) return null;
    const pantry: Pantry = {};
    for (const { id } of FOODS) {
      const count = (pair[1] as Pantry)[id] ?? 0;
      if (!isCount(count) || count > MAX_FOOD) return null;
      if (count) pantry[id] = count;
    }
    out.set(pair[0], pantry);
  }
  return [...out];
}

function setPair<T>(pairs: readonly [string, T][], name: string, value: T): [string, T][] {
  return [...pairs.filter(([n]) => n !== name), [name, value]];
}

// Takes what was stored, keeping only what makes sense, so a damaged file can't break the cat.
function fromSaved(saved: Partial<PetData> | null): PetData {
  const base = fresh();
  if (!saved) return base;
  return {
    name: cleanName(saved.name) ?? base.name,
    day: isDay(saved.day) ? saved.day : base.day,
    // Each person counts once, even in a file written before duplicates were stopped.
    fed: Array.isArray(saved.fed) ? [...new Set(saved.fed.filter((name) => typeof name === 'string'))] : [],
    // A file from before cat food has no counts: one feed for each person who fed it.
    feeds: countPairs(saved.feeds, MAX_FEEDS_A_DAY, () => true) ?? (Array.isArray(saved.fed) ? [...new Set(saved.fed)].map((name) => [name, 1]) : []),
    affinity: countPairs(saved.affinity, MAX_AFFINITY, () => true) ?? [],
    goodDays: isCount(saved.goodDays) ? saved.goodDays : 0,
    quietDays: isCount(saved.quietDays) ? saved.quietDays : 0,
    food: pantries(saved.food, () => true) ?? [],
  };
}

// Checks the cat in a backup against the people in that backup.
function checkPet(value: unknown, usernames: ReadonlySet<string>): PetData {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw backupError('its office cat is not valid.');
  const { name, day, fed, goodDays, quietDays, feeds, affinity, food } = value as Record<string, unknown>;
  const cleaned = cleanName(name);
  if (!cleaned) throw backupError(`its office cat needs a name of 1 to ${MAX_NAME} characters.`);
  if (!isDay(day) || !isCount(goodDays) || !isCount(quietDays)) throw backupError('its office cat has broken days.');
  if (!Array.isArray(fed) || !fed.every((n) => typeof n === 'string' && usernames.has(n))) {
    throw backupError('its office cat was fed by someone who is not on the team.');
  }
  if (new Set(fed).size !== fed.length) throw backupError('its office cat was fed twice by the same person today.');
  // Backups from before cat food have none of these.
  const known = (n: string) => usernames.has(n);
  const cleanFeeds = feeds === undefined ? (fed as string[]).map((n): [string, number] => [n, 1]) : countPairs(feeds, MAX_FEEDS_A_DAY, known);
  const cleanAffinity = affinity === undefined ? [] : countPairs(affinity, MAX_AFFINITY, known);
  const cleanFood = food === undefined ? [] : pantries(food, known);
  if (!cleanFeeds || !cleanAffinity || !cleanFood) throw backupError('its office cat has broken feeds, affection or cat food.');
  return { name: cleaned, day, fed: fed as string[], feeds: cleanFeeds, affinity: cleanAffinity, goodDays, quietDays, food: cleanFood };
}

export function createPet({ saved, save: store, team, onChange = () => {}, now = () => new Date(), timeZone }: PetOptions) {
  let pet = fromSaved(saved);
  let writing: Promise<unknown> = Promise.resolve();

  const today = () => dateIn(now(), timeZone);

  function save(): void | Promise<void> {
    return store(pet);
  }

  /** What everyone sees: today's cat, even before a new day has been saved. */
  function view(): PetView {
    const members = new Set(team.members());
    const current = rollOver(pet, today());
    const onTeam = <T>(pairs: [string, T][]) => pairs.filter(([name]) => members.has(name));
    return toView({ ...current, fed: current.fed.filter((name) => members.has(name)), feeds: onTeam(current.feeds), affinity: onTeam(current.affinity) });
  }

  /** What only the person sees: their food, their feeds today and the cat's affection for them. */
  function me(username: string): PetMe {
    const current = rollOver(pet, today());
    const pantry = current.food.find(([name]) => name === username)?.[1] ?? {};
    const food = Object.fromEntries(FOODS.map(({ id }) => [id, pantry[id] ?? 0])) as Record<FoodId, number>;
    return { food, feedsToday: pairValue(current.feeds, username), affinity: pairValue(current.affinity, username) };
  }

  /** The cat's affection for someone. The shop asks before selling what only its friends may buy. */
  function affinityOf(username: string): number {
    return pairValue(pet.affinity, username);
  }

  /** Puts food bought in the shop into someone's hands. Resolves once it is stored. */
  function addFood(username: string, id: FoodId, quantity: number): Promise<void> {
    return change(() => {
      const pantry = pet.food.find(([name]) => name === username)?.[1] ?? {};
      const count = (pantry[id] ?? 0) + quantity;
      if (count > MAX_FOOD) throw new ApiError(409, `You can carry ${MAX_FOOD} of each food at most. Feed the cat first.`);
      pet = { ...pet, food: setPair(pet.food, username, { ...pantry, [id]: count }) };
    });
  }

  // Changes go one at a time, and a reply only says a change is stored once it is. A change
  // that fails, or fails to save, is undone. Each change starts by closing past days.
  function change<T>(task: () => T): Promise<T> {
    const run = writing.then(async () => {
      const before = pet;
      try {
        pet = rollOver(pet, today());
        const result = task();
        await store(pet);
        onChange(view());
        return result;
      } catch (err) {
        pet = before;
        throw err;
      }
    });
    writing = run.catch(() => {});
    return run;
  }

  /** Saves a new day once it starts, and tells open maps. Run it often; it does nothing on the same day. */
  function tick(): Promise<void> {
    if (pet.day === today()) return Promise.resolve();
    return change(() => {}).catch((err) => console.error(err));
  }

  async function route(req: ApiRequest): Promise<ApiResponse> {
    const action = `${req.method} ${req.url.pathname}`;

    if (action === 'GET /api/pet') return jsonResponse(200, view());

    if (action === 'GET /api/pet/me') {
      const { username } = team.player(req);
      return jsonResponse(200, me(username));
    }

    if (action === 'POST /api/pet/feed') {
      const { username } = team.player(req);
      const food = foodOf((await req.readJson()).food);
      if (!food) throw new ApiError(400, 'Pick a cat food to feed.');
      // Checked inside the change: two feeds can both be waiting while a save is pending.
      await change(() => {
        const feeds = pairValue(pet.feeds, username);
        if (feeds >= MAX_FEEDS_A_DAY) throw new ApiError(409, `${pet.name} is full. You can feed ${MAX_FEEDS_A_DAY} times a day.`);
        const pantry = pet.food.find(([name]) => name === username)?.[1] ?? {};
        const left = pantry[food.id] ?? 0;
        if (left < 1) throw new ApiError(409, `You have no ${food.name}. Buy some in the shop.`);
        pet = {
          ...pet,
          fed: pet.fed.includes(username) ? pet.fed : [...pet.fed, username],
          feeds: setPair(pet.feeds, username, feeds + 1),
          affinity: setPair(pet.affinity, username, Math.min(MAX_AFFINITY, pairValue(pet.affinity, username) + food.affection)),
          food: setPair(pet.food, username, { ...pantry, [food.id]: left - 1 }),
        };
      });
      return jsonResponse(200, { pet: view(), me: me(username) });
    }

    if (action === 'PATCH /api/pet/admin') {
      team.requireAdmin(req);
      const name = cleanName((await req.readJson()).name);
      if (!name) throw new ApiError(400, `Give the cat a name of 1 to ${MAX_NAME} characters.`);
      await change(() => {
        pet = { ...pet, name };
      });
      return jsonResponse(200, view());
    }

    throw new ApiError(404, 'Not found.');
  }

  /** Answers the cat's requests, or returns null for anything else. Never throws. */
  async function handle(req: ApiRequest): Promise<ApiResponse | null> {
    const { pathname } = req.url;
    if (pathname !== '/api/pet' && !pathname.startsWith('/api/pet/')) return null;
    try {
      return await route(req);
    } catch (err) {
      return errorResponse(err);
    }
  }

  const feature: TeamFeature = {
    key: 'pet',
    backup: () => pet,
    checkBackup(value, usernames) {
      // Backups from before the cat start with a new kitten.
      const next = value === undefined ? fresh() : checkPet(value, usernames);
      return () =>
        change(() => {
          pet = next;
        }).then(() => {});
    },
    forget: (usernames) =>
      change(() => {
        const gone = new Set(usernames);
        const kept = <T>(pairs: [string, T][]) => pairs.filter(([name]) => !gone.has(name));
        pet = { ...pet, fed: pet.fed.filter((name) => !gone.has(name)), feeds: kept(pet.feeds), affinity: kept(pet.affinity), food: kept(pet.food) };
      }),
  };

  return { handle, save, view, tick, addFood, affinityOf, feature };
}

export type Pet = ReturnType<typeof createPet>;
