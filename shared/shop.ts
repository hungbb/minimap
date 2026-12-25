// The marketplace: the rules the server and the browser share. People spend the reward points
// they earn in the office on things for their character (face parts, accessories, outfits,
// skins, auras), for their desk in the Main Office, a frame and a title banner for their name, animations their character plays,
// and cat food. Everything but cat food is bought once and kept for good. Someone wears at most
// one thing in each slot. The prettier and livelier an item is, the more it costs: a full day in
// the office earns about 80 points, so a common item is a day's work and an animation is weeks.

import { FOODS, type FoodId } from './pet.ts';

/** The slots on someone's desk. Not `food`: ids starting with "food." are cat food. */
export const DESK_SLOTS = ['computer', 'meal', 'drink', 'gadget'] as const;

export type DeskSlot = (typeof DESK_SLOTS)[number];

/** Where an item goes. One item for each slot at a time. */
export const SLOTS = ['eyes', 'mouth', 'cheeks', 'forehead', 'nose', 'face', 'whiskers', 'head', 'outfit', 'back', 'skin', 'aura', ...DESK_SLOTS, 'frame', 'title', 'anim'] as const;

export type Slot = (typeof SLOTS)[number];

export function isDeskSlot(slot: Slot): slot is DeskSlot {
  return (DESK_SLOTS as readonly Slot[]).includes(slot);
}

export const SLOT_NAMES: Record<Slot, string> = {
  eyes: 'Eyes',
  mouth: 'Mouth',
  cheeks: 'Cheeks',
  forehead: 'Forehead',
  nose: 'Nose',
  face: 'Face',
  whiskers: 'Whiskers',
  head: 'Head',
  outfit: 'Outfit',
  back: 'Back',
  skin: 'Skin',
  aura: 'Aura',
  computer: 'Computer',
  meal: 'Food',
  drink: 'Drink',
  gadget: 'Gadget',
  frame: 'Name frame',
  title: 'Title',
  anim: 'Animation',
};

/** How special an item is, from 0 (common) to 4 (legendary). */
export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'] as const;

export const CATEGORIES = ['Face', 'Accessories', 'Outfits', 'Effects', 'Desk', 'Name', 'Animations', 'Cat food'] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_NOTES: Record<Category, string> = {
  Face: 'Eyes, mouths, cheeks, noses and a forehead tattoo for your character.',
  Accessories: 'One thing on the head, one on the face and one under the nose.',
  Outfits: 'One outfit, and one thing on your back.',
  Effects: 'Special skins and auras. The shinier, the pricier.',
  Desk: 'For your desk in the Main Office, on both maps: one computer, one food, one drink and one gadget.',
  Name: 'A frame around your name and a title banner above it, on both maps.',
  Animations: 'Your character plays it now and then on the map, and when someone opens your card.',
  'Cat food': 'Feeding the office cat takes food. Each feed raises its affection for you.',
};

export interface Item {
  /** Like "eyes.sparkle": the slot, then the item's own name. */
  id: string;
  slot: Slot;
  category: Category;
  name: string;
  price: number;
  rarity: number;
  /** What makes it special, in a few words. */
  note: string;
  /** The level with the office cat (see shared/pet.ts) needed to buy it. */
  needsLevel?: number;
}

type Row = [slot: Slot, key: string, name: string, price: number, rarity: number, note?: string];

function items(category: Category, rows: Row[]): Item[] {
  return rows.map(([slot, key, name, price, rarity, note = '']) => ({ id: `${slot}.${key}`, slot, category, name, price, rarity, note }));
}

export const ITEMS: Item[] = [
  ...items('Face', [
    ['eyes', 'sleepy', 'Sleepy eyes', 40, 0],
    ['eyes', 'sparkle', 'Sparkle eyes', 60, 0],
    ['eyes', 'anime', 'Anime eyes', 120, 1],
    ['eyes', 'heart', 'Heart eyes', 150, 1],
    ['eyes', 'star', 'Star eyes', 150, 1],
    ['mouth', 'cat', 'Cat mouth', 40, 0],
    ['mouth', 'grin', 'Big grin', 40, 0],
    ['mouth', 'tongue', 'Tongue out', 60, 0],
    ['mouth', 'fangs', 'Little fangs', 80, 0],
    ['cheeks', 'freckles', 'Freckles', 30, 0],
    ['cheeks', 'bandage', 'Bandage', 40, 0],
    ['cheeks', 'hearts', 'Heart blush', 60, 0],
    ['nose', 'clown', 'Clown nose', 80, 0],
    ['forehead', 'moon', 'Crescent moon tattoo', 120, 1, 'In the middle of the forehead'],
  ]),
  ...items('Accessories', [
    ['face', 'glasses', 'Glasses', 40, 0],
    ['face', 'shades', 'Sunglasses', 80, 0],
    ['face', 'monocle', 'Gold monocle', 100, 1],
    ['whiskers', 'mustache', 'Mustache', 40, 0],
    ['whiskers', 'cat', 'Cat whiskers', 60, 0],
    ['head', 'hat', 'Black hat', 50, 0],
    ['head', 'cap', 'Cap', 50, 0],
    ['head', 'beanie', 'Beanie', 60, 0],
    ['head', 'catears', 'Cat ears', 100, 1],
    ['head', 'flowers', 'Flower crown', 120, 1],
    ['head', 'horns', 'Devil horns', 150, 1],
    ['head', 'wizard', 'Wizard hat', 250, 2, 'With a gold star'],
    ['head', 'halo', 'Halo', 400, 2, 'Floats and glows'],
    ['head', 'kendo', 'Kendo helmet', 250, 2],
    ['head', 'courier', 'Courier helmet', 100, 1],
    ['head', 'sleepmask', 'Sleep mask', 80, 0],
    ['head', 'chef', 'Chef hat', 120, 1],
    ['head', 'straw', 'Straw hat', 100, 1],
  ]),
  ...items('Outfits', [
    ['outfit', 'bowtie', 'Bow tie', 60, 0],
    ['outfit', 'scarf', 'Scarf', 80, 0],
    ['outfit', 'hoodie', 'Hoodie', 150, 1],
    ['outfit', 'suit', 'Suit and tie', 200, 1],
    ['outfit', 'aodai', 'Ao dai', 300, 2],
    ['outfit', 'kendo', 'Kendo armor', 300, 2],
    ['outfit', 'courier', 'Courier jacket', 150, 1],
    ['outfit', 'pajamas', 'Striped pajamas', 150, 1],
    ['outfit', 'apron', 'Fried egg apron', 150, 1],
    ['outfit', 'island', 'Island shirt', 150, 1],
    ['outfit', 'alnassr7', 'Al Nassr #7', 450, 2],
    ['outfit', 'manutd8', 'Manchester United #8', 450, 2],
    ['outfit', 'miami10', 'Inter Miami #10', 450, 2],
    ['back', 'cape', 'Hero cape', 350, 2],
    ['back', 'wings', 'Angel wings', 450, 2],
    ['back', 'butterfly', 'Butterfly wings', 600, 3, 'The wings flap'],
    ['back', 'angelpremium', 'Angel wings Premium', 1200, 4, 'Sheds shimmering star dust'],
    ['back', 'butterflypremium', 'Butterfly wings Premium', 1400, 4, 'Sheds golden pollen'],
    ['back', 'shinai', 'Bamboo shinai', 250, 2],
    ['back', 'boba', 'Boba delivery box', 300, 2],
    ['back', 'fish', 'Fish bolster', 250, 2],
    ['back', 'pan', 'Frying pan', 250, 2],
    ['back', 'duck', 'Duck float', 300, 2],
  ]),
  ...items('Effects', [
    ['skin', 'pastel', 'Pastel skin', 200, 1, 'Pink fading into blue'],
    ['skin', 'galaxy', 'Galaxy skin', 600, 3, 'Twinkling stars'],
    ['skin', 'gold', 'Golden skin', 900, 3, 'Shimmers'],
    ['aura', 'bubbles', 'Bubbles', 500, 2, 'Bubbles rise around you'],
    ['aura', 'sparkle', 'Sparkle aura', 800, 3, 'Stars twinkle around you'],
    ['aura', 'flame', 'Flame aura', 1000, 3, 'Burns behind you'],
  ]),
  ...items('Desk', [
    ['computer', 'laptop', 'Laptop', 80, 0, 'With stickers'],
    ['computer', 'macbook', 'MacBook', 400, 2, 'Slim and silver'],
    ['meal', 'banhmi', 'Banh mi', 50, 0],
    ['meal', 'hotpot', 'Hotpot', 300, 2, 'Always steaming'],
    ['meal', 'squid', 'Grilled squid', 150, 1, 'Steaming with lime and chili sauce'],
    ['meal', 'fruit', 'Fruit platter', 120, 1, 'Includes a paring knife'],
    ['meal', 'noodles', 'Payday noodles', 80, 0, 'With an egg and chopsticks'],
    ['meal', 'rice', 'Sticky rice', 60, 0, 'Wrapped in a banana leaf'],
    ['meal', 'ricepaper', 'Rice paper salad', 100, 1, 'With quail eggs'],
    ['meal', 'snails', 'Coconut snails', 120, 1, 'In coconut milk'],
    ['drink', 'beer', 'Beer', 60, 0],
    ['drink', 'boba', 'Bubble tea', 80, 0, 'With tapioca pearls'],
    ['drink', 'energy', 'Energy drink', 60, 0],
    ['drink', 'icedtea', 'Iced tea', 30, 0],
    ['drink', 'coffee', 'Drip coffee', 120, 1, 'One drop at a time'],
    ['drink', 'kumquat', 'Kumquat tea', 60, 0],
    ['drink', 'coconut', 'Fresh coconut', 100, 1, 'With a paper umbrella'],
    ['gadget', 'fan', 'Desk fan', 150, 1, 'It really spins'],
    ['gadget', 'painrelief', 'Pain relief', 40, 0, 'A box and a blister pack'],
    ['gadget', 'cigarettes', 'Cigarette pack', 50, 0],
    ['gadget', 'pig', 'Desk piggy', 200, 1, 'Blinks and wiggles its ears'],
    ['gadget', 'oil', 'Medicated oil', 40, 0],
    ['gadget', 'chicken', 'Rubber chicken', 150, 1, 'Bobs without a squeak'],
    ['gadget', 'speaker', 'Loudspeaker', 150, 1, 'Lights up silently'],
    ['gadget', 'crab', 'Paperwork crab', 200, 1, 'Waves a claw while holding your leave request'],
  ]),
  ...items('Name', [
    ['frame', 'pastel', 'Pastel frame', 60, 0],
    ['frame', 'gold', 'Gold frame', 250, 2, 'Shimmers'],
    ['frame', 'neon', 'Neon frame', 500, 2, 'A pulsing glow'],
    ['frame', 'rainbow', 'Rainbow frame', 800, 3, 'Colors run around it'],
    ['frame', 'stars', 'Starry night', 1000, 3, 'Twinkling stars'],
    ['title', 'coffee', 'Coffee addict', 80, 0],
    ['title', 'bughunter', 'Bug hunter', 80, 0],
    ['title', 'nightowl', 'Night owl', 80, 0],
    ['title', 'catwhisperer', 'Cat whisperer', 300, 2, 'Pink. For close friends of the cat'],
    ['title', 'legend', 'Office legend', 600, 3, 'Gold, and it shimmers'],
  ]),
  ...items('Animations', [
    ['anim', 'cough', 'Cough', 1200, 4, 'Coughs out little puffs'],
    ['anim', 'sick', 'Feeling sick', 1500, 4, 'Green face, shivers, a thermometer'],
    ['anim', 'vomit', 'Rainbow puke', 1800, 4, 'Throws up a rainbow'],
    ['anim', 'sing', 'Sing', 2000, 4, 'Sings with floating notes'],
    ['anim', 'dance', 'Dance', 2400, 4, 'Wiggle, squash and spin'],
    ['anim', 'transform', 'Transform', 3000, 4, 'Poof! Turns into a cat and back'],
  ]),
].map((item) => (item.id === 'title.catwhisperer' ? { ...item, needsLevel: 3 } : item));

const BY_ID = new Map(ITEMS.map((item) => [item.id, item]));

export function itemOf(id: unknown): Item | undefined {
  return typeof id === 'string' ? BY_ID.get(id) : undefined;
}

/** What someone wears: an item id for each slot in use. */
export type Equipped = Partial<Record<Slot, string>>;

/** What everyone may see: what each person wears. */
export interface ShopView {
  equipped: [string, Equipped][];
}

export interface Purchase {
  at: string;
  /** An item id, or "food.<id>" for cat food. */
  item: string;
  quantity: number;
  /** Points paid in all. */
  paid: number;
}

/** What only the person sees. */
export interface ShopMe {
  owned: string[];
  equipped: Equipped;
  /** Their latest purchases, newest first. */
  purchases: Purchase[];
}

/** Purchases kept for each person. */
export const MAX_PURCHASES = 20;
/** The most cat food in one purchase. */
export const MAX_QUANTITY = 20;

/**
 * What someone asks to wear, checked against what they own: a clean copy, or a message saying
 * what is wrong. A slot left out, or set to null, is taken off.
 */
export function cleanEquipped(value: unknown, owned: ReadonlySet<string>): Equipped | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'Send what you wear as an object.';
  const out: Equipped = {};
  for (const [slot, id] of Object.entries(value as Record<string, unknown>)) {
    if (id === null || id === undefined) continue;
    const item = itemOf(id);
    if (!item || item.slot !== slot) return 'Pick items from the shop, each in its own slot.';
    if (!owned.has(item.id)) return `Buy ${item.name} in the shop before you wear it.`;
    out[item.slot] = item.id;
  }
  return out;
}

/** The part of an item id after its slot: "sparkle" for "eyes.sparkle". */
export function itemKey(id: string | undefined): string | null {
  return id ? id.slice(id.indexOf('.') + 1) : null;
}

/** What it costs to buy some cat food. */
export function foodPrice(id: FoodId, quantity: number): number {
  return (FOODS.find((food) => food.id === id)?.price ?? 0) * quantity;
}

/** The items that take the place of what people could wear before the shop opened. */
export const OLD_WORN: Record<string, string> = { hat: 'head.hat', glasses: 'face.glasses', mustache: 'whiskers.mustache' };

export function priceText(price: number): string {
  return `${price.toLocaleString('en-US')} ${price === 1 ? 'point' : 'points'}`;
}
