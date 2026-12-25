// The office cat in the browser: what both maps draw (its name, size and mood, from the cat's
// own data and how many people are in the main office), its colours, when to play the happy hop
// after someone feeds it, and how it greets people: on its own visits, and when a click calls it.
import { affinityLevel, moodOf, type PetMood, type PetStage, type PetView } from '../../shared/pet.ts';
import type { TeamState } from '../../shared/types.ts';

export interface PetShown {
  name: string;
  stage: PetStage;
  mood: PetMood;
  /** Goes up by one each time someone feeds it, so the maps play a hop. */
  cheer: number;
  /** The cat's level with each person it knows, from 1 (stranger) to 5 (soulmate). */
  levels: ReadonlyMap<string, number>;
}

/** How big each stage is, next to a grown cat. */
export const STAGE_SCALE: Record<PetStage, number> = { kitten: 0.7, cat: 1, bigcat: 1.3 };

export const CAT = { fur: '#f6a55b', stripe: '#d9783a', belly: '#fff1dc', nose: '#ff7b9c' };

export function inMainOffice(state: Pick<TeamState, 'places' | 'users'>): number {
  const main = state.places[0];
  return main ? state.users.filter((u) => u.place === main.id).length : 0;
}

export function petShown(view: PetView | null, state: Pick<TeamState, 'places' | 'users'>, cheer: number): PetShown | null {
  if (!view || !state.places.length) return null;
  return { name: view.name, stage: view.stage, mood: moodOf(view, inMainOffice(state)), cheer, levels: new Map(view.affinity.map(([name, value]) => [name, affinityLevel(value)])) };
}

/** Whether someone fed the cat between two looks at it. A new day or a fresh map doesn't count. */
export function newFeed(prev: PetView | null, next: PetView): boolean {
  const feeds = (view: PetView) => view.feeds.reduce((sum, [, count]) => sum + count, 0);
  return Boolean(prev && prev.day === next.day && feeds(next) > feeds(prev));
}

/** What the cat does when it reaches someone, by its level with them. */
export type Greeting = 'sniff' | 'purr' | 'rub' | 'roll' | 'cuddle';

/** How long each greeting lasts, how many hearts come with it, and the time between two hearts, in seconds. */
export const GREETINGS: Record<Greeting, { seconds: number; hearts: number; gap: number }> = {
  sniff: { seconds: 1.2, hearts: 0, gap: 0 },
  purr: { seconds: 2.4, hearts: 1, gap: 0 },
  rub: { seconds: 2.8, hearts: 6, gap: 0.12 },
  roll: { seconds: 3.6, hearts: 20, gap: 0.12 },
  // As long as the purr and the sleepy meow after it (PARTS in catSound.ts).
  cuddle: { seconds: 5.9, hearts: 7, gap: 0.6 },
};

export function greetingFor(level: number): Greeting {
  return level >= 5 ? 'cuddle' : level === 4 ? 'roll' : level === 3 ? 'rub' : level === 2 ? 'purr' : 'sniff';
}

/** The person using this browser clicked the cat, to call it over. A new `id` is a new call. */
export interface CatCall {
  id: number;
  username: string;
}

/** Whether the cat comes when this person calls it. Strangers can't, and a sleeping cat stays asleep. */
export function comesTo(pet: PetShown, username: string): boolean {
  return pet.mood !== 'sleeping' && (pet.levels.get(username) ?? 1) >= 2;
}

/** What the cat says to someone who called it. Friends just get its company. */
export type CatVoice = 'meow' | 'mew' | 'purr';

export function voiceFor(level: number): CatVoice | null {
  return level >= 5 ? 'purr' : level === 4 ? 'mew' : level === 3 ? 'meow' : null;
}

// How much likelier the cat is to visit someone at each level than a stranger.
const VISIT_WEIGHT = [1, 1, 2, 4, 8, 12];

/** Who the cat visits next, or null to just wander. It goes to people it likes more often. */
export function pickVisit(usernames: readonly string[], levels: ReadonlyMap<string, number>, random: () => number = Math.random): string | null {
  if (!usernames.length) return null;
  const level = (name: string) => levels.get(name) ?? 1;
  // A room with a friend in it is worth crossing more often than a room of strangers.
  if (random() >= 0.3 + 0.1 * Math.max(...usernames.map(level))) return null;
  const weights = usernames.map((name) => VISIT_WEIGHT[level(name)] ?? 1);
  let at = random() * weights.reduce((sum, w) => sum + w, 0);
  for (const [i, weight] of weights.entries()) {
    at -= weight;
    if (at < 0) return usernames[i]!;
  }
  return usernames[usernames.length - 1]!;
}
