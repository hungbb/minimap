// How shop items look on a character, for both 2D and 3D. Things on the body and face (eyes,
// mouths, cheeks, glasses, whiskers, outfits) are ready-made lines, which 2D draws as they are.
// 3D paints the ones that are part of the skin (`painted`) onto the body, and builds the ones a
// character puts on (glasses, whiskers, a nose, outfits) as real parts, from their names here.
// Things off the body (headwear, wings, auras) and skins are only named, and each renderer draws
// them its own way.
import type { Stroke } from '../../shared/look.ts';
import type { TeamState, TeamUser } from '../../shared/types.ts';
import { itemKey, itemOf, type DeskSlot, type Equipped } from '../../shared/shop.ts';

const INK = '#2a2657';
const WHITE = '#ffffff';
const PINK = '#ff4f87';
const BLUSH = '#ff9ab5';
const GOLD = '#f2b631';

export interface WearArt {
  /** Lines over the face, drawn past the body's edge when they reach it (glasses' arms, whiskers). */
  strokes: Stroke[];
  /** Lines on the body, cut off at its edge (outfits). */
  clipped: Stroke[];
  /** The lines in `strokes` that are the mouth, which the fund's frown takes the place of. */
  mouthStrokes: Stroke[];
  /** The lines in `strokes` that are the eyes, which close for a moment when a 3D character blinks. */
  eyeStrokes: Stroke[];
  /** The lines in `strokes` that 3D paints on the skin: cheeks, eyes, mouth and forehead. */
  painted: Stroke[];
  /** What 3D builds as real parts in place of the other lines. */
  glasses: string | null;
  whiskers: string | null;
  nose: string | null;
  outfit: string | null;
  /** Whether the lines above take the place of the usual eyes, mouth and blush. */
  eyes: boolean;
  mouth: boolean;
  cheeks: boolean;
  /** How far the usual smile moves down to make room (under a mustache). */
  mouthDrop: number;
  head: string | null;
  back: string | null;
  aura: string | null;
  skin: string | null;
}

/** Two colors for each special skin, from the top of the body to the bottom. */
export const SKINS: Record<string, { top: string; bottom: string; stars: boolean; shine: boolean }> = {
  pastel: { top: '#ffb3d9', bottom: '#b3e0ff', stars: false, shine: false },
  galaxy: { top: '#4a2a8a', bottom: '#1b1464', stars: true, shine: false },
  gold: { top: '#ffe27a', bottom: '#e0a100', stars: false, shine: true },
};

const round = (n: number) => Math.round(n * 10) / 10;
const line = (color: string, width: number, points: number[]): Stroke => ({ color, width, points });
const dot = (color: string, width: number, x: number, y: number) => line(color, width, [x, y]);

function ring(cx: number, cy: number, radius: number, steps = 16): number[] {
  const points: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    points.push(round(cx + Math.cos(angle) * radius), round(cy + Math.sin(angle) * radius));
  }
  return points;
}

/** A closed heart outline around (cx, cy), about 2 * size wide. */
function heart(cx: number, cy: number, size: number): number[] {
  const shape = [0, -0.35, 0.5, -1, 1.05, -0.6, 1.05, 0.1, 0, 1.1, -1.05, 0.1, -1.05, -0.6, -0.5, -1, 0, -0.35];
  return shape.map((n, i) => round((i % 2 ? cy : cx) + n * size));
}

function star(cx: number, cy: number, radius: number): number[] {
  const points: number[] = [];
  for (let i = 0; i <= 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const reach = i % 2 ? radius * 0.45 : radius;
    points.push(round(cx + Math.cos(angle) * reach), round(cy + Math.sin(angle) * reach));
  }
  return points;
}

/** A line across the body from x1 to x2 that sags in the middle, with enough points to wrap in 3D. */
function band(color: string, width: number, y: number, sag: number, x1 = 6, x2 = 58): Stroke {
  const points: number[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    points.push(round(x1 + (x2 - x1) * t), round(y + sag * 4 * t * (1 - t)));
  }
  return line(color, width, points);
}

const both = (make: (x: number) => Stroke[]): Stroke[] => [...make(23), ...make(41)];

const EYES: Record<string, Stroke[]> = {
  sleepy: both((x) => [line(INK, 2.5, [x - 3.5, 36, x - 2, 37.6, x, 38.2, x + 2, 37.6, x + 3.5, 36])]),
  sparkle: both((x) => [dot(INK, 8.8, x, 36), dot(WHITE, 3, x - 1.4, 34.4), dot(WHITE, 1.6, x + 1.5, 37.6)]),
  anime: both((x) => [line(INK, 7.6, [x, 34.6, x, 37.4]), dot('#5db8ff', 4.4, x, 37.6), dot(WHITE, 2.8, x - 1.2, 33.6)]),
  heart: both((x) => [line(PINK, 2.6, heart(x, 36, 3)), dot(PINK, 4, x, 36)]),
  star: both((x) => [line(GOLD, 1.8, star(x, 36, 4.8)), dot(GOLD, 4.6, x, 36.2)]),
};

const MOUTHS: Record<string, Stroke[]> = {
  cat: [line(INK, 2.2, [25, 41, 26.5, 42.6, 28.5, 43, 30.5, 42.6, 32, 41, 33.5, 42.6, 35.5, 43, 37.5, 42.6, 39, 41])],
  grin: [
    line(WHITE, 3.4, [28.5, 42.2, 35.5, 42.2]),
    line(WHITE, 3, [30, 44.4, 34, 44.4]),
    line(INK, 1.8, [26, 40, 38, 40, 37, 44, 34.5, 46.6, 32, 47, 29.5, 46.6, 27, 44, 26, 40]),
  ],
  tongue: [line(INK, 2.5, [28, 41, 30, 42.6, 32, 43, 34, 42.6, 36, 41]), line('#ff7b9c', 3.2, [32, 44.4, 32, 45.8])],
  fangs: [
    line(INK, 2.5, [27, 41, 29.5, 42.8, 32, 43.2, 34.5, 42.8, 37, 41]),
    line(WHITE, 1.8, [30, 43.8, 30, 45.2]),
    line(WHITE, 1.8, [34, 43.8, 34, 45.2]),
  ],
};

const CHEEKS: Record<string, Stroke[]> = {
  freckles: [[14, 42], [17, 44], [19, 41.5], [45, 41.5], [47, 44], [50, 42]].map(([x = 0, y = 0]) => dot('#b8683c', 1.8, x, y)),
  bandage: [
    line(BLUSH, 5, [15, 43, 18, 43]),
    line('#f3d3a4', 4.4, [43.5, 44.4, 52.5, 41.6]),
    dot(INK, 0.8, 47.2, 43.2),
    dot(INK, 0.8, 48.8, 42.7),
  ],
  hearts: [16.5, 47.5].flatMap((x) => [line('#ff7b9c', 1.8, heart(x, 43, 2.2)), dot('#ff7b9c', 2.6, x, 43)]),
};

/** The part of a circle around (cx, cy) between two angles, in degrees clockwise from the right. */
function arc(cx: number, cy: number, radius: number, from: number, to: number, steps = 10): number[] {
  const points: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    points.push(round(cx + Math.cos(angle) * radius), round(cy + Math.sin(angle) * radius));
  }
  return points;
}

// A crescent open to the right: the outer edge from tip to tip, then the inner edge back, with a
// thick line filling its middle. The gold sits on an ink outline, so it shows on every body color
// and skin.
const CRESCENT = [...arc(31.6, 25.2, 4.4, 50, 310, 16), ...arc(33.8, 25.2, 3.4, 281, 79, 12)];

const FOREHEAD: Record<string, Stroke[]> = {
  moon: [line(INK, 2.4, CRESCENT), line('#ffd23f', 0.9, CRESCENT), line('#ffd23f', 2.9, arc(32.4, 25.2, 3.6, 125, 235))],
};

const NOSES: Record<string, Stroke[]> = {
  clown: [dot('#e5383b', 6.6, 32, 37.6), dot(WHITE, 1.6, 30.9, 36.2)],
};

const FACE: Record<string, Stroke[]> = {
  glasses: [
    line(INK, 1.8, ring(23, 36, 6.5)),
    line(INK, 1.8, ring(41, 36, 6.5)),
    line(INK, 1.8, [29.5, 35, 34.5, 35]),
    line(INK, 1.8, [16.5, 35, 10, 33]),
    line(INK, 1.8, [47.5, 35, 54, 33]),
  ],
  shades: [
    line(INK, 9, [19.5, 35.6, 26.5, 35.6]),
    line(INK, 9, [37.5, 35.6, 44.5, 35.6]),
    line(INK, 2, [27, 34.5, 37, 34.5]),
    line(INK, 2, [15, 34.5, 10, 33]),
    line(INK, 2, [49, 34.5, 54, 33]),
    line(WHITE, 1.3, [18.5, 33.4, 22, 33.4]),
    line(WHITE, 1.3, [36.5, 33.4, 40, 33.4]),
  ],
  monocle: [line('#d9a514', 2, ring(41, 36, 7)), line('#d9a514', 1.1, [46, 41.2, 48.6, 47, 48, 55])],
};

const WHISKERS: Record<string, Stroke[]> = {
  mustache: [line(INK, 3.5, [32, 44, 29, 45.8, 26, 46, 23.5, 44.6]), line(INK, 3.5, [32, 44, 35, 45.8, 38, 46, 40.5, 44.6])],
  cat: [
    line(INK, 1, [13, 40, 5, 38.4]),
    line(INK, 1, [13, 42.6, 5, 43.6]),
    line(INK, 1, [51, 40, 59, 38.4]),
    line(INK, 1, [51, 42.6, 59, 43.6]),
  ],
};

const HOODIE = '#7d6bff';
const NAVY = '#3b3f6b';
const AODAI = '#ff9cc2';

// Three overlapping bands follow the curve from the collar down to the hem.
function shirt(color: string): Stroke[] {
  return [band(color, 6, 47, 3), band(color, 6, 52, 2), band(color, 6, 57, 1, 12, 52)];
}

// The same block numbers fit the front of the 2D shirt and both sides of the 3D shirt.
function jersey(color: string, trim: string, ...paths: number[][]) {
  const digits = paths.map((points) => line(trim, 1.85, points));
  return { color, trim, digits };
}

export const JERSEYS: Record<string, ReturnType<typeof jersey>> = {
  alnassr7: jersey('#ffda32', '#1544a5', [29, 49, 35, 49, 31, 56]),
  manutd8: jersey('#e22539', WHITE,
    [29, 50, 30, 49, 34, 49, 35, 50, 35, 55, 34, 56, 30, 56, 29, 55, 29, 50], [29, 52.5, 35, 52.5]),
  miami10: jersey('#ffafcb', '#242335',
    [26, 51, 28, 49, 28, 56], [32, 50, 33, 49, 36, 49, 37, 50, 37, 55, 36, 56, 33, 56, 32, 55, 32, 50]),
};

const OUTFITS: Record<string, Stroke[]> = {
  ...Object.fromEntries(Object.entries(JERSEYS).map(([key, { color, trim, digits }]) => [key, [
    ...shirt(color),
    band(trim, 1.5, 44.5, 2),
    line(trim, 2.5, [14, 46, 20, 55]),
    line(trim, 2.5, [50, 46, 44, 55]),
    ...digits,
  ]])),
  kendo: [
    ...shirt('#384776'),
    band('#212a45', 5, 48, 3, 15, 49),
    band('#ffcc7a', 1.6, 47, 3, 16, 48),
    line(INK, 1.8, [27, 54, 26, 58]),
    line(INK, 1.8, [37, 54, 38, 58]),
  ],
  courier: [
    ...shirt('#20b59c'),
    line('#eaff87', 3, [13, 50, 19, 52, 25, 54]),
    line('#eaff87', 3, [39, 54, 45, 52, 51, 50]),
    line(INK, 1.6, [32, 48, 32, 53, 32, 58]),
  ],
  pajamas: [
    ...shirt('#95dbf2'),
    ...[19, 26, 38, 45].map((x) => line(WHITE, 2, [x, 48, x, 52, x, 56])),
    line(WHITE, 2.7, [19, 47, 26, 52, 32, 48, 38, 52, 45, 47]),
    dot(GOLD, 3.5, 32, 54),
  ],
  apron: [
    ...shirt('#fc5656'),
    line(WHITE, 6.5, [29, 53, 32, 52, 35, 53]),
    dot('#ffb326', 4.5, 32, 52.5),
  ],
  island: [
    ...shirt('#1fb7b2'),
    line('#12666f', 1.6, [26, 48, 32, 54, 38, 48]),
    ...[21, 43].flatMap((x) => [
      line(WHITE, 2.8, [x - 3, 51, x + 3, 51]),
      line(WHITE, 2.8, [x, 48, x, 54]),
      dot(GOLD, 3, x, 51),
    ]),
  ],
  bowtie: [
    line('#ff5d9e', 3, [27.5, 47.3, 27.5, 50.7]),
    line('#ff5d9e', 2.6, [28.6, 47.7, 30.6, 48.7]),
    line('#ff5d9e', 2.6, [28.6, 50.3, 30.6, 49.3]),
    line('#ff5d9e', 3, [36.5, 47.3, 36.5, 50.7]),
    line('#ff5d9e', 2.6, [35.4, 47.7, 33.4, 48.7]),
    line('#ff5d9e', 2.6, [35.4, 50.3, 33.4, 49.3]),
    dot(INK, 2.4, 32, 49),
  ],
  scarf: [
    band('#e5383b', 7, 46, 6),
    line('#e5383b', 6, [42, 52, 43, 58]),
    line(WHITE, 1, [41, 55.5, 45, 55]),
    line(WHITE, 1, [41.4, 57.6, 45.2, 57.2]),
  ],
  hoodie: [
    band(HOODIE, 6, 47.5, 3.5),
    band(HOODIE, 6, 52.5, 2),
    band(HOODIE, 6, 57, 1, 12, 52),
    line(WHITE, 1.4, [29, 50.5, 29, 55]),
    line(WHITE, 1.4, [35, 50.5, 35, 55]),
    line(INK, 1.1, [26, 57, 38, 57]),
  ],
  suit: [
    ...shirt(NAVY),
    line(WHITE, 3.2, [28.5, 47.6, 32, 53, 35.5, 47.6]),
    line('#e5383b', 2.4, [32, 49.4, 32, 56]),
  ],
  aodai: [
    band(AODAI, 6, 46.5, 3.5),
    band(AODAI, 6, 51.5, 2.5),
    band(AODAI, 6, 56.5, 1, 12, 52),
    line(WHITE, 1.6, [27, 46.6, 29.5, 48.6, 32, 49.2, 34.5, 48.6, 37, 46.6]),
    line(WHITE, 1.1, [32, 50, 32, 60]),
    dot(GOLD, 2, 34.4, 52),
    dot(GOLD, 2, 34.4, 55.4),
  ],
};

const NONE: WearArt = { strokes: [], clipped: [], mouthStrokes: [], eyeStrokes: [], painted: [], glasses: null, whiskers: null, nose: null, outfit: null, eyes: false, mouth: false, cheeks: false, mouthDrop: 0, head: null, back: null, aura: null, skin: null };

/** What the items someone wears look like. Items the shop no longer sells are left off. */
export function wearArt(wear: Equipped | null | undefined): WearArt {
  if (!wear) return NONE;
  const key = (slot: keyof Equipped) => (itemOf(wear[slot]) ? itemKey(wear[slot]) : null);
  const eyes = EYES[key('eyes') ?? ''];
  const mouth = MOUTHS[key('mouth') ?? ''];
  const cheeks = CHEEKS[key('cheeks') ?? ''];
  const whiskers = key('whiskers');
  const forehead = FOREHEAD[key('forehead') ?? ''] ?? [];
  const named = (art: Record<string, Stroke[]>, name: string | null) => (name && art[name] ? name : null);
  return {
    strokes: [...(cheeks ?? []), ...(eyes ?? []), ...(mouth ?? []), ...(WHISKERS[whiskers ?? ''] ?? []), ...forehead, ...(FACE[key('face') ?? ''] ?? []), ...(NOSES[key('nose') ?? ''] ?? [])],
    clipped: OUTFITS[key('outfit') ?? ''] ?? [],
    mouthStrokes: mouth ?? [],
    eyeStrokes: eyes ?? [],
    painted: [...(cheeks ?? []), ...(eyes ?? []), ...(mouth ?? []), ...forehead],
    glasses: named(FACE, key('face')),
    whiskers: named(WHISKERS, whiskers),
    nose: named(NOSES, key('nose')),
    outfit: named(OUTFITS, key('outfit')),
    eyes: Boolean(eyes),
    mouth: Boolean(mouth),
    cheeks: Boolean(cheeks),
    mouthDrop: whiskers === 'mustache' ? MUSTACHE_SMILE_DROP : 0,
    head: key('head'),
    back: key('back'),
    aura: key('aura'),
    skin: SKINS[key('skin') ?? ''] ? key('skin') : null,
  };
}

/** What stands on someone's desk, by slot. */
export function deskOf(wear: Equipped | null | undefined): Record<DeskSlot, string | null> {
  const key = (slot: DeskSlot) => (itemOf(wear?.[slot]) ? itemKey(wear?.[slot]) : null);
  return { computer: key('computer'), meal: key('meal'), drink: key('drink'), gadget: key('gadget') };
}

/** What to dress someone's desk with. Their things are in the Main Office (the first place); desks elsewhere are plain. */
export function deskWear(user: Pick<TeamUser, 'place' | 'wear'>, places: TeamState['places']): Equipped | undefined {
  return user.place !== null && user.place === places[0]?.id ? user.wear : undefined;
}

/** The smile moves down this far to make room under a mustache. */
export const MUSTACHE_SMILE_DROP = 7;

/** How high above the ground a name tag must sit to clear what someone wears on their head, in the 3D map's units. */
export function headroom(wear: Equipped | null | undefined): number {
  const head = wearArt(wear).head;
  if (head === 'wizard') return 4.4;
  if (head === 'chef') return 4;
  return head === 'halo' || head === 'horns' || head === 'catears' ? 3.7 : 3.3;
}

/** The team's users with what they wear added, from the shop's own `shop` event. */
export function withWear<T extends { username: string }>(users: T[], equipped: readonly (readonly [string, Equipped])[] | null | undefined): (T & { wear?: Equipped })[] {
  if (!equipped?.length) return users;
  const byUsername = new Map(equipped);
  return users.map((user) => {
    const wear = byUsername.get(user.username);
    return wear ? { ...user, wear } : user;
  });
}

/** The words for a title banner, and how it is colored. */
export function titleOf(wear: Equipped | null | undefined): { text: string; style: 'plain' | 'pink' | 'gold' } | null {
  const item = itemOf(wear?.title);
  if (!item) return null;
  const key = itemKey(item.id);
  return { text: item.name, style: key === 'legend' ? 'gold' : key === 'catwhisperer' ? 'pink' : 'plain' };
}

/** The name frame someone wears, or null. */
export function frameOf(wear: Equipped | null | undefined): string | null {
  return itemOf(wear?.frame) ? itemKey(wear?.frame) : null;
}

/** The animation someone's character plays, or null. */
export function animOf(wear: Equipped | null | undefined): string | null {
  return itemOf(wear?.anim) ? itemKey(wear?.anim) : null;
}
