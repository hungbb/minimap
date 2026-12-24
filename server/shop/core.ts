// The marketplace's API: everyone sees what each person wears, and logged-in people buy items
// with their reward points and choose what to wear. It keeps its own data (data/shop.json on
// Node.js, the `shop` key on Cloudflare): what each person owns, what they wear and their
// latest purchases.
//
// Points and cat food belong to other features, so the hosts hand in a wallet (the points
// feature's spend and refund) and the cat (its addFood and affinityOf). A purchase takes the
// points first and hands the item over second; if handing over fails, the points go back.

import { foodOf, affinityLevel, levelName, type FoodId } from '../../shared/pet.ts';
import {
  cleanEquipped,
  foodPrice,
  itemOf,
  MAX_PURCHASES,
  MAX_QUANTITY,
  OLD_WORN,
  type Equipped,
  type Purchase,
  type ShopMe,
  type ShopView,
} from '../../shared/shop.ts';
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

/** How it is stored: lists of pairs, as a username such as `__proto__` breaks a plain object. */
export interface ShopData {
  owned: [string, string[]][];
  equipped: [string, Equipped][];
  purchases: [string, Purchase[]][];
}

interface State {
  owned: Map<string, Set<string>>;
  equipped: Map<string, Equipped>;
  purchases: Map<string, Purchase[]>;
}

/** What people wore before the shop opened, by username (see takeOldWearing). */
export type OldWearing = [string, string[]][];

export interface ShopOptions {
  saved: Partial<ShopData> | null;
  save: (data: ShopData) => void | Promise<void>;
  team: Team;
  /** Reward points: takes them, and gives them back when a purchase can't be handed over. */
  wallet: { spend: (username: string, amount: number) => Promise<void>; refund: (username: string, amount: number) => Promise<void> };
  /** The office cat: takes cat food, and says how much it likes someone. */
  cat: { addFood: (username: string, food: FoodId, quantity: number) => Promise<void>; affinityOf: (username: string) => number };
  /** Hats, glasses and mustaches from before the shop: their owners keep them, and keep wearing them. */
  oldWearing?: OldWearing | null;
  /** Tells open maps what everyone wears. */
  onChange?: (view: ShopView) => void;
  now?: () => Date;
}

/**
 * Takes drawings and worn items out of the saved team data, where they lived before the shop,
 * and returns who wore what. Call it before createCore reads the data.
 */
export function takeOldWearing(saved: { users?: unknown } | null): OldWearing | null {
  if (!saved || !Array.isArray(saved.users)) return null;
  const out: OldWearing = [];
  for (const user of saved.users as { username?: unknown; look?: Record<string, unknown> | null }[]) {
    const look = user?.look;
    if (!look || typeof look !== 'object') continue;
    if (typeof user.username === 'string' && Array.isArray(look.wearing) && look.wearing.length) {
      out.push([user.username, look.wearing.filter((item): item is string => typeof item === 'string')]);
    }
    delete look.wearing;
    delete look.strokes;
  }
  return out.length ? out : null;
}

function fresh(): State {
  return { owned: new Map(), equipped: new Map(), purchases: new Map() };
}

function clone(s: State): State {
  return {
    owned: new Map([...s.owned].map(([name, items]) => [name, new Set(items)])),
    equipped: new Map([...s.equipped].map(([name, worn]) => [name, { ...worn }])),
    purchases: new Map([...s.purchases].map(([name, list]) => [name, [...list]])),
  };
}

function toStored(s: State): ShopData {
  return {
    owned: [...s.owned].map(([name, items]) => [name, [...items]]),
    equipped: [...s.equipped],
    purchases: [...s.purchases],
  };
}

const isInstant = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));

function isPurchase(v: unknown): v is Purchase {
  const p = v as Purchase;
  const known = typeof p?.item === 'string' && (itemOf(p.item) || (p.item.startsWith('food.') && foodOf(p.item.slice(5))));
  return Boolean(known) && isInstant(p.at) && Number.isInteger(p.quantity) && p.quantity > 0 && Number.isInteger(p.paid) && p.paid >= 0;
}

/** Shop data from a file or a backup, or a message saying what is wrong with it. */
function parse(value: unknown, known: (name: string) => boolean): State | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'is not valid.';
  const v = value as Record<string, unknown>;
  const state = fresh();
  const pairsOf = (list: unknown): [string, unknown][] | null =>
    Array.isArray(list) && list.every((p) => Array.isArray(p) && p.length === 2 && typeof p[0] === 'string' && known(p[0])) ? (list as [string, unknown][]) : null;
  const owned = pairsOf(v.owned ?? []);
  const equipped = pairsOf(v.equipped ?? []);
  const purchases = pairsOf(v.purchases ?? []);
  if (!owned || !equipped || !purchases) return 'has items for someone who is not on the team.';
  for (const [name, items] of owned) {
    if (!Array.isArray(items) || !items.every((id) => itemOf(id))) return `has items for ${name} that the shop does not sell.`;
    state.owned.set(name, new Set(items as string[]));
  }
  for (const [name, worn] of equipped) {
    const cleaned = cleanEquipped(worn, state.owned.get(name) ?? new Set());
    if (typeof cleaned === 'string') return `has ${name} wearing something they do not own.`;
    state.equipped.set(name, cleaned);
  }
  for (const [name, list] of purchases) {
    if (!Array.isArray(list) || !list.every(isPurchase)) return `has broken purchases for ${name}.`;
    state.purchases.set(name, (list as Purchase[]).slice(0, MAX_PURCHASES));
  }
  return state;
}

export function createShop({ saved, save: store, team, wallet, cat, oldWearing, onChange = () => {}, now = () => new Date() }: ShopOptions) {
  let state: State = (() => {
    if (!saved) return fresh();
    // People are checked against the team on restores; a file on disk may be older than a deletion.
    const parsed = parse(saved, () => true);
    if (typeof parsed === 'string') {
      console.error(`The shop file ${parsed} Starting again.`);
      return fresh();
    }
    return parsed;
  })();
  // What people wore before the shop is theirs for free, and stays on.
  for (const [username, wearing] of oldWearing ?? []) {
    const owned = state.owned.get(username) ?? new Set<string>();
    const worn = { ...state.equipped.get(username) };
    for (const old of wearing) {
      const item = itemOf(OLD_WORN[old]);
      if (!item) continue;
      owned.add(item.id);
      worn[item.slot] ??= item.id;
    }
    state.owned.set(username, owned);
    state.equipped.set(username, worn);
  }
  let writing: Promise<unknown> = Promise.resolve();

  function save(): void | Promise<void> {
    return store(toStored(state));
  }

  function view(): ShopView {
    const members = new Set(team.members());
    return { equipped: [...state.equipped].filter(([name, worn]) => members.has(name) && Object.keys(worn).length > 0) };
  }

  function me(username: string): ShopMe {
    return {
      owned: [...(state.owned.get(username) ?? [])],
      equipped: state.equipped.get(username) ?? {},
      purchases: state.purchases.get(username) ?? [],
    };
  }

  // Changes go one at a time, and a reply only says a change is stored once it is. A change
  // that fails, or fails to save, is undone.
  function change<T>(task: (s: State) => T): Promise<T> {
    const run = writing.then(async () => {
      const before = state;
      try {
        state = clone(state);
        const result = task(state);
        await store(toStored(state));
        onChange(view());
        return result;
      } catch (err) {
        state = before;
        throw err;
      }
    });
    writing = run.catch(() => {});
    return run;
  }

  function note(s: State, username: string, purchase: Purchase): void {
    s.purchases.set(username, [purchase, ...(s.purchases.get(username) ?? [])].slice(0, MAX_PURCHASES));
  }

  // People buy one thing at a time, so two quick taps can't both pass the "not owned yet" check
  // and pay twice.
  const buying = new Set<string>();

  async function buy(username: string, body: Record<string, unknown>): Promise<void> {
    const at = now().toISOString();
    if (typeof body.item === 'string' && body.item.startsWith('food.')) {
      const food = foodOf(body.item.slice(5));
      const quantity = body.quantity ?? 1;
      if (!food) throw new ApiError(400, 'Pick a cat food from the shop.');
      if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > MAX_QUANTITY) {
        throw new ApiError(400, `Buy 1 to ${MAX_QUANTITY} at a time.`);
      }
      const paid = foodPrice(food.id, quantity as number);
      await wallet.spend(username, paid);
      try {
        await cat.addFood(username, food.id, quantity as number);
      } catch (err) {
        await wallet.refund(username, paid);
        throw err;
      }
      // The food is already theirs, so a purchase list that fails to save is not worth an error.
      await change((s) => note(s, username, { at, item: `food.${food.id}`, quantity: quantity as number, paid })).catch((err) => console.error(err));
      return;
    }

    const item = itemOf(body.item);
    if (!item) throw new ApiError(400, 'Pick an item from the shop.');
    if (state.owned.get(username)?.has(item.id)) throw new ApiError(409, `You already own ${item.name}.`);
    if (item.needsLevel && affinityLevel(cat.affinityOf(username)) < item.needsLevel) {
      throw new ApiError(409, `Only a ${levelName(item.needsLevel)} of the office cat can buy ${item.name}. Feed the cat to get closer.`);
    }
    await wallet.spend(username, item.price);
    try {
      await change((s) => {
        const owned = s.owned.get(username) ?? new Set<string>();
        owned.add(item.id);
        s.owned.set(username, owned);
        // A new item goes straight on.
        s.equipped.set(username, { ...s.equipped.get(username), [item.slot]: item.id });
        note(s, username, { at, item: item.id, quantity: 1, paid: item.price });
      });
    } catch (err) {
      await wallet.refund(username, item.price);
      throw err;
    }
  }

  async function route(req: ApiRequest): Promise<ApiResponse> {
    const action = `${req.method} ${req.url.pathname}`;

    if (action === 'GET /api/shop') return jsonResponse(200, view());

    if (action === 'GET /api/shop/me') {
      const { username } = team.player(req);
      return jsonResponse(200, me(username));
    }

    if (action === 'POST /api/shop/buy') {
      const { username } = team.player(req);
      const body = await req.readJson();
      if (buying.has(username)) throw new ApiError(409, 'Your last purchase is still going through. Try again in a moment.');
      buying.add(username);
      try {
        await buy(username, body);
      } finally {
        buying.delete(username);
      }
      return jsonResponse(200, me(username));
    }

    if (action === 'PATCH /api/shop/me') {
      const { username } = team.player(req);
      const { equipped } = await req.readJson();
      const cleaned = cleanEquipped(equipped, state.owned.get(username) ?? new Set());
      if (typeof cleaned === 'string') throw new ApiError(400, cleaned);
      await change((s) => {
        s.equipped.set(username, cleaned);
      });
      return jsonResponse(200, me(username));
    }

    throw new ApiError(404, 'Not found.');
  }

  /** Answers the shop's requests, or returns null for anything else. Never throws. */
  async function handle(req: ApiRequest): Promise<ApiResponse | null> {
    const { pathname } = req.url;
    if (pathname !== '/api/shop' && !pathname.startsWith('/api/shop/')) return null;
    try {
      return await route(req);
    } catch (err) {
      return errorResponse(err);
    }
  }

  const feature: TeamFeature = {
    key: 'shop',
    backup: () => toStored(state),
    checkBackup(value, usernames) {
      // Backups from before the shop start with nothing bought.
      const next = value === undefined ? fresh() : parse(value, (name) => usernames.has(name));
      if (typeof next === 'string') throw backupError(`its shop ${next}`);
      return () =>
        change((s) => {
          Object.assign(s, next);
        }).then(() => {});
    },
    forget: (usernames) =>
      change((s) => {
        for (const name of usernames) {
          s.owned.delete(name);
          s.equipped.delete(name);
          s.purchases.delete(name);
        }
      }),
  };

  return { handle, save, view, feature };
}

export type Shop = ReturnType<typeof createShop>;
