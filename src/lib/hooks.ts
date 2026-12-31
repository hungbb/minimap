import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { TeamState, Weather } from '../../shared/types.ts';
import type { CelebrateView } from '../../shared/celebrate.ts';
import type { FundPerson } from '../../shared/fund.ts';
import type { PetView } from '../../shared/pet.ts';
import type { PointsView } from '../../shared/points.ts';
import type { ShopView } from '../../shared/shop.ts';
import type { TetView, TetWish } from '../../shared/tet.ts';
import type { VoteView } from '../../shared/vote.ts';
import { ambience, DAY, defaultSun, PREVIEW_WEATHER, previewTime, type Ambience, type WeatherInput } from './ambience.ts';
import { subscribe, type Transport } from './api.ts';
import { withCelebration } from './celebrateLook.ts';
import { replaceSavedMember, type MemberUpdates } from './memberUpdates.ts';
import { isPartyPreview, partyNow } from './newYearLook.ts';
import { previewSeason, seasonOn, type Season } from './season.ts';
import { withFund } from './fundLook.ts';
import { withWear } from './shopArt.ts';
import { bubbleAt, bubbleWish, BUBBLE_MS, changedWishes, FRESH_WISH_MS, wishCards, type Bubble, type MapWishes, type ShownWish, type WishCard } from './tetWishes.ts';

// Decided when the pages are built: `npm run build:cf`, which wrangler.jsonc runs, makes pages for the Worker.
const TRANSPORT: Transport = import.meta.env.MODE === 'cloudflare' ? 'socket' : 'stream';

/**
 * The team's live state, the team's votes (public views, without anyone's picks), birthdays
 * and anniversaries, the office cat, reward points and the Tết wishes. Each user carries their fund standing (`fund`) and what they
 * celebrate today (`celebration`) and what they wear from the shop (`wear`), so every page draws the same looks.
 */
export function useTeamState(): {
  state: TeamState | null;
  online: boolean;
  votes: VoteView[] | null;
  fund: FundPerson[] | null;
  celebrate: CelebrateView | null;
  pet: PetView | null;
  points: PointsView | null;
  tet: TetView | null;
  /** Shows a wishes change the server confirmed at once, before its live update comes. */
  onTetSaved: (view: TetView) => void;
} & MemberUpdates {
  const [raw, setState] = useState<TeamState | null>(null);
  const [votes, setVotes] = useState<VoteView[] | null>(null);
  const [fund, setFund] = useState<FundPerson[] | null>(null);
  const [celebrate, setCelebrate] = useState<CelebrateView | null>(null);
  const [pet, setPet] = useState<PetView | null>(null);
  const [points, setPoints] = useState<PointsView | null>(null);
  const [shop, setShop] = useState<ShopView | null>(null);
  const [tet, setTet] = useState<TetView | null>(null);
  const [online, setOnline] = useState(true);
  useEffect(() => subscribe({
    onState: setState,
    onConnection: setOnline,
    onVotes: setVotes,
    onFund: setFund,
    onCelebrate: setCelebrate,
    onPet: setPet,
    onPoints: setPoints,
    onShop: setShop,
    onTet: setTet,
  }, TRANSPORT), []);
  const state = useMemo(() => {
    if (!raw || (!fund?.length && !celebrate && !shop?.equipped.length)) return raw;
    return { ...raw, users: withWear(withCelebration(withFund(raw.users, fund), celebrate), shop?.equipped) };
  }, [raw, fund, celebrate, shop]);
  const onUserSaved = useCallback<MemberUpdates['onUserSaved']>((user) => {
    setState(current => current ? { ...current, users: replaceSavedMember(current.users, user) } : current);
  }, []);
  const onFundSaved = useCallback<MemberUpdates['onFundSaved']>((people) => setFund(people), []);
  const onTetSaved = useCallback((view: TetView) => setTet(view), []);
  return { state, online, votes, fund, celebrate, pet, points, tet, onTetSaved, onUserSaved, onFundSaved };
}

export function useElementSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/**
 * The time, read again every `everyMs` and whenever `changed` changes. Pass the votes as
 * `changed`: a vote closed early ends "now", which a clock read before the update hasn't reached.
 */
export function useNow(everyMs: number, changed?: unknown): Date {
  const [tick, setTick] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setTick(new Date()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  // `tick` and `changed` are only reasons to look at the clock again.
  return useMemo(() => new Date(), [tick, changed]);
}

export interface Message {
  text: string;
  isError: boolean;
}

// A status line for a form. Success messages clear by themselves when `fadeMs` is set.
export function useMessage(fadeMs?: number) {
  const [message, setMessage] = useState<Message>({ text: '', isError: false });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const show = useCallback(
    (text: string, isError = false) => {
      setMessage({ text, isError });
      clearTimeout(timer.current);
      if (fadeMs && !isError) timer.current = setTimeout(() => setMessage({ text: '', isError: false }), fadeMs);
    },
    [fadeMs],
  );
  return [message, show] as const;
}

/** Whether the person has asked their device for less motion. Follows changes to the setting. */
export function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const list = matchMedia(query);
    const onChange = () => setReduced(list.matches);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/**
 * How the town should look now, from the office's weather. Checked every minute so
 * the light changes gradually. Previews on this screen only: `?time=dusk` (or dawn,
 * day, night, or a local HH:MM) and `?weather=rain` (see PREVIEW_WEATHER). When turned
 * off, the town keeps its daytime look, but previews still show.
 */
export function useAmbience(weather: Weather | null, enabled = true): Ambience {
  const [preview] = useState(() => {
    const params = new URLSearchParams(location.search);
    const weather = PREVIEW_WEATHER[params.get('weather') ?? ''];
    return { time: params.get('time'), weather };
  });
  const tick = useNow(60_000);
  // A `?newyear=` preview moves the sun too.
  const minute = Math.floor((isPartyPreview() ? partyNow() : tick).getTime() / 60_000);
  return useMemo(() => {
    const at = new Date(minute * 60_000);
    if (!preview.time && !preview.weather) return enabled ? ambience(weather, at) : DAY;
    // A weather preview shows that weather alone, without the live cloud, rain and wind detail.
    let shown: WeatherInput | null = weather;
    if (preview.weather) shown = { isDay: weather?.isDay ?? true, sun: weather?.sun, ...preview.weather };
    if (!preview.time) return ambience(shown, at);
    const sun = shown?.sun?.length ? shown.sun : defaultSun(at);
    const time = previewTime(preview.time, sun, at);
    return ambience({ isDay: shown?.isDay ?? true, ...shown, sun }, time ?? at);
  }, [weather, enabled, preview, minute]);
}

/**
 * The town's seasonal look today (lib/season.ts), which changes right at Vietnam's midnight.
 * Preview on this screen only: `?season=christmas`, `?season=new-year`, `?season=tet`,
 * `?season=tet-eve` (Tết with fireworks) or `?season=none`.
 */
export function useSeason(): Season {
  const [preview] = useState(() => previewSeason(new URLSearchParams(location.search).get('season')));
  const season = useOnPartyClock(seasonOn);
  return preview ?? season;
}

/**
 * Something worked out from the party's clock (lib/newYearLook.ts), looked at every second. The
 * component draws again only when the answer changes, so the map stays still in between.
 */
export function useOnPartyClock<T extends string | number | boolean>(read: (at: Date) => T): T {
  const [value, setValue] = useState(() => read(partyNow()));
  useEffect(() => {
    const look = () => setValue(read(partyNow()));
    look();
    const timer = setInterval(look, 1000);
    return () => clearInterval(timer);
  }, [read]);
  return value;
}

/** The party's clock, ticking each second while `active`. */
export function usePartySecond(active: boolean): Date {
  const [now, setNow] = useState(partyNow);
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const at = partyNow();
      setNow(at);
      // On the second itself, so every screen counts down together.
      timer = setTimeout(tick, 1000 - (at.getTime() % 1000) + 5);
    };
    tick();
    return () => clearTimeout(timer);
  }, [active]);
  return now;
}

/**
 * What both maps draw of the Tết wishes, worked out once on the page so they always agree: the
 * cards on the tree (each keeping its spot), which are new, and the wish the bubble shows. Null
 * when there are no wishes to show (outside Tết, or before they load).
 */
export function useMapWishes(wishes: TetWish[] | null): MapWishes | null {
  // Each list's cards are placed from the last ones, so a card never jumps to another branch.
  const lastCards = useRef<WishCard[]>([]);
  const cards = useMemo(() => {
    const next = wishCards(wishes ?? [], lastCards.current);
    lastCards.current = next;
    return next;
  }, [wishes]);
  const fresh = useFreshWishes(wishes);
  const bubble = useWishBubbleTurn(wishes);
  return useMemo(() => (wishes ? { count: wishes.length, cards, fresh, bubble } : null), [wishes, cards, fresh, bubble]);
}

/**
 * The usernames whose wish is new or was edited in the last FRESH_WISH_MS, from one live list to
 * the next. Empty for the list a screen opens with, so opening the map doesn't light every card.
 */
function useFreshWishes(wishes: readonly TetWish[] | null): ReadonlySet<string> {
  const before = useRef<readonly TetWish[] | null>(null);
  // Username → when its glow ends.
  const [fresh, setFresh] = useState<ReadonlyMap<string, number>>(new Map());
  useEffect(() => {
    if (!wishes) return;
    const changed = changedWishes(before.current, wishes);
    before.current = wishes;
    if (!changed.length) return;
    const until = Date.now() + FRESH_WISH_MS;
    setFresh((current) => new Map([...current, ...changed.map((name) => [name, until] as const)]));
  }, [wishes]);
  // Each glow goes when its time is up.
  useEffect(() => {
    if (!fresh.size) return;
    const timer = setTimeout(() => {
      setFresh((current) => new Map([...current].filter(([, end]) => end > Date.now())));
    }, Math.min(...fresh.values()) - Date.now() + 50);
    return () => clearTimeout(timer);
  }, [fresh]);
  return useMemo(() => new Set(fresh.keys()), [fresh]);
}

/** Which wish the bubble shows (bubbleAt), moving on every BUBBLE_MS. Null with no wishes. */
function useWishBubbleTurn(wishes: readonly TetWish[] | null): ShownWish | null {
  const list = wishes ?? [];
  const latest = useRef(list);
  latest.current = list;
  const [bubble, setBubble] = useState<Bubble | null>(null);
  // At once when the wishes change: a new one goes next in line, and a taken-down one gives way.
  useEffect(() => {
    const now = Date.now();
    setBubble((current) => bubbleAt(latest.current, current, now));
  }, [wishes]);
  useEffect(() => {
    if (!bubble) return;
    const timer = setTimeout(() => {
      const now = Date.now();
      setBubble((current) => bubbleAt(latest.current, current, now));
    }, Math.max(0, bubble.since + BUBBLE_MS - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [bubble]);
  const wish = bubbleWish(list, bubble);
  const more = list.length > 1;
  // A single wish stays put without fading in again: the turn only changes with the wish or its words.
  return useMemo(() => (wish ? { wish, turn: `${wish.username} ${wish.at}`, more } : null), [wish, more]);
}

/**
 * `value` once it has held for `ms`, and null until the first one has, so a flicker (a camera
 * passing, a layout settling) doesn't flip the page back and forth.
 */
export function useSettled<T>(value: T, ms: number): T | null {
  const [settled, setSettled] = useState<T | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(() => value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
