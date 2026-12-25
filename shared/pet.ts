// The office cat: the rules the server and the browser share. People feed it with cat food
// bought in the shop, a few times a day at most. A day when enough different people fed it is a
// good day, and good days make it grow up, from kitten to cat to big cat; it never shrinks or
// goes away. Each feed also raises the cat's affection for that person, which never drops: the
// cat visits the people it likes more often, and is sweeter to them. Its mood comes from today's
// feeders and how many people are in the main office, and it naps when nobody is there.

export type PetStage = 'kitten' | 'cat' | 'bigcat';
export type PetMood = 'sleeping' | 'sad' | 'content' | 'happy' | 'joyful';

/** What is kept, and what everyone may see. */
export interface PetState {
  name: string;
  /** The day `fed` is for, YYYY-MM-DD on the team's calendar. Empty before the first day. */
  day: string;
  /** Who fed it that day, each person once. */
  fed: string[];
  /** How many times each of them fed it that day. */
  feeds: [string, number][];
  /** The cat's affection for each person who ever fed it. */
  affinity: [string, number][];
  goodDays: number;
  /** Days in a row, up to the last one, that weren't good. */
  quietDays: number;
}

export interface PetView extends PetState {
  stage: PetStage;
  /** Good days still needed to grow up, or null once it is a big cat. */
  toGrow: number | null;
}

/** What only the person sees: the food they carry, and their own day with the cat. */
export interface PetMe {
  food: Record<FoodId, number>;
  feedsToday: number;
  affinity: number;
}

/** Cat food, sold in the shop. Better food costs more and raises affection more. */
export const FOODS = [
  { id: 'kibble', name: 'Kibble', price: 5, affection: 1 },
  { id: 'tuna', name: 'Tuna can', price: 15, affection: 4 },
  { id: 'salmon', name: 'Salmon sashimi', price: 40, affection: 12 },
] as const;

export type FoodId = (typeof FOODS)[number]['id'];

export function foodOf(id: unknown): (typeof FOODS)[number] | undefined {
  return FOODS.find((food) => food.id === id);
}

/** Feeds a person can give in one day, so nobody buys their way to the top in an afternoon. */
export const MAX_FEEDS_A_DAY = 3;
/** The most of one food a person can carry. */
export const MAX_FOOD = 99;
export const MAX_AFFINITY = 99_999;

/** Affection levels, with the affection each needs. */
export const AFFINITY_LEVELS: [string, number][] = [['Stranger', 0], ['Friend', 10], ['Close friend', 40], ['Best friend', 120], ['Soulmate', 300]];

/** A person's level with the cat, from 1 (stranger) to 5 (soulmate). */
export function affinityLevel(affinity: number): number {
  let level = 1;
  AFFINITY_LEVELS.forEach(([, needed], i) => {
    if (affinity >= needed) level = i + 1;
  });
  return level;
}

export function levelName(level: number): string {
  return AFFINITY_LEVELS[level - 1]?.[0] ?? AFFINITY_LEVELS[0]![0];
}

/** Like "Friend: 6 more to Close friend". */
export function affinityText(affinity: number): string {
  const level = affinityLevel(affinity);
  const next = AFFINITY_LEVELS[level];
  return next ? `${levelName(level)}: ${next[1] - affinity} more to ${next[0]}` : `${levelName(level)}: as close as can be`;
}

/** How far along the bar to the next level, from 0 to 1. */
export function affinityProgress(affinity: number): number {
  const level = affinityLevel(affinity);
  const from = AFFINITY_LEVELS[level - 1]![1];
  const next = AFFINITY_LEVELS[level];
  return next ? (affinity - from) / (next[1] - from) : 1;
}

/** The value kept for a name in a list of pairs, or 0. */
export function pairValue(pairs: readonly (readonly [string, number])[], name: string): number {
  return pairs.find(([n]) => n === name)?.[1] ?? 0;
}

export const DEFAULT_NAME = 'Miu';
export const MAX_NAME = 20;
/** How many different people must feed it to make a day a good day. */
export const GOOD_DAY_FEEDS = 3;
/** Good days needed for each stage. */
export const STAGES: [PetStage, number][] = [['kitten', 0], ['cat', 5], ['bigcat', 20]];
/** After this many quiet days in a row, an unfed cat is sad. */
const SAD_AFTER = 2;

export function stageFor(goodDays: number): PetStage {
  let stage: PetStage = 'kitten';
  for (const [name, needed] of STAGES) if (goodDays >= needed) stage = name;
  return stage;
}

function toGrow(goodDays: number): number | null {
  const next = STAGES.find(([, needed]) => needed > goodDays);
  return next ? next[1] - goodDays : null;
}

/** A name for the cat, trimmed, or null when it is empty or too long. */
export function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim().replace(/\s+/g, ' ');
  return name && [...name].length <= MAX_NAME ? name : null;
}

/** Today on the wall calendar of a time zone (or the computer's own). */
export function dateIn(now: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * Closes the days since the one that was kept: that day counts as good or quiet by its
 * feeds, and every day nobody looked in between counts as quiet. Returns the same state
 * when it is still the same day.
 */
export function rollOver<T extends PetState>(state: T, today: string): T {
  if (state.day === today) return state;
  if (!state.day) return { ...state, day: today, fed: [], feeds: [] };
  const gap = daysBetween(state.day, today);
  if (gap <= 0) return { ...state, day: today, fed: [], feeds: [] }; // The clock went back: just start the day again.
  const good = state.fed.length >= GOOD_DAY_FEEDS;
  const missed = gap - 1;
  return {
    ...state,
    day: today,
    fed: [],
    feeds: [],
    goodDays: state.goodDays + (good ? 1 : 0),
    quietDays: good ? missed : state.quietDays + 1 + missed,
  };
}

export function toView(state: PetState): PetView {
  const { name, day, fed, feeds, affinity, goodDays, quietDays } = state;
  return { name, day, fed, feeds, affinity, goodDays, quietDays, stage: stageFor(state.goodDays), toGrow: toGrow(state.goodDays) };
}

/** How the cat feels, with `inOffice` people in the main office now. */
export function moodOf(pet: Pick<PetState, 'fed' | 'quietDays'>, inOffice: number): PetMood {
  if (inOffice === 0) return 'sleeping';
  const score = pet.fed.length * 2 + inOffice;
  if (score >= 10) return 'joyful';
  if (score >= 4) return 'happy';
  if (pet.quietDays >= SAD_AFTER && pet.fed.length === 0) return 'sad';
  return 'content';
}

const STAGE_NAMES: Record<PetStage, string> = { kitten: 'Kitten', cat: 'Cat', bigcat: 'Big cat' };

export function stageText(view: Pick<PetView, 'stage' | 'toGrow'>): string {
  if (view.toGrow === null) return `${STAGE_NAMES[view.stage]}, all grown up`;
  return `${STAGE_NAMES[view.stage]}: ${view.toGrow} more good day${view.toGrow === 1 ? '' : 's'} to grow up`;
}

export function moodText(mood: PetMood, name: string): string {
  switch (mood) {
    case 'sleeping':
      return `${name} is napping until someone comes to the office.`;
    case 'sad':
      return `${name} feels lonely. Feed them to cheer them up.`;
    case 'content':
      return `${name} is doing fine.`;
    case 'happy':
      return `${name} is happy.`;
    case 'joyful':
      return `${name} is overjoyed!`;
  }
}
