// The 2D map's Tết look (lib/season.ts): a yellow apricot tree (cây mai) in a glazed pot in
// Main Office, with red lanterns, gold and red fairy lights and lì xì envelopes. Its lanterns
// and lights glow after dark (--lamps, --night), with a warm pool of light under it.
import type { CSSProperties } from 'react';
import styled, { keyframes } from 'styled-components';
import { TWINKLE_SECONDS } from '../lib/season.ts';
import { TET_COLOURS, TET_LIGHT_COLOURS } from '../lib/tetLook.ts';
import { media } from '../styles/theme.ts';

const INK = '#2a2657';

const C = TET_COLOURS;
const line = { stroke: INK, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

// ---- Shapes, built once --------------------------------------------------------------------
// The art is drawn in a 100 by 100 box: the pot's foot at the bottom middle, the crown spreading
// to both edges. Each kind of part is one <path>, so the tree costs a handful of elements.

type Point = [number, number];

const f = (n: number) => +n.toFixed(2);

/** A smooth line through the points, for a branch. */
function smooth(points: Point[]): string {
  let d = `M${points[0]![0]} ${points[0]![1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]!;
    const [nx, ny] = points[i + 1]!;
    d += `Q${x} ${y} ${f((x + nx) / 2)} ${f((y + ny) / 2)}`;
  }
  const [lx, ly] = points[points.length - 1]!;
  return `${d}L${lx} ${ly}`;
}

/** A five-petalled mai flower, `r` from its middle to a petal's tip, turned by `turn` radians. */
function flower(cx: number, cy: number, r: number, turn: number, inner = 1): string {
  const at = (angle: number, radius: number) => `${f(cx + Math.cos(angle) * radius)} ${f(cy + Math.sin(angle) * radius)}`;
  let d = '';
  for (let i = 0; i < 5; i++) {
    const a = turn + (i * 2 * Math.PI) / 5 - Math.PI / 2;
    if (i === 0) d += `M${at(a - Math.PI / 5, r * 0.3 * inner)}`;
    d += `C${at(a - 0.66, r * 1.18)} ${at(a + 0.66, r * 1.18)} ${at(a + Math.PI / 5, r * 0.3 * inner)}`;
  }
  return `${d}Z`;
}

const dot = (cx: number, cy: number, r: number) => `M${f(cx - r)} ${cy}a${r} ${r} 0 1 0 ${f(2 * r)} 0a${r} ${r} 0 1 0 ${f(-2 * r)} 0Z`;

// Thick to thin: trunk, main limbs, upper limbs, twigs. [width, points].
const BRANCHES: [number, Point[]][] = [
  [6.4, [[50, 80], [47, 70], [53, 61], [49, 50]]],
  [3.8, [[51, 62], [40, 54], [28, 47], [16, 43], [6, 36]]],
  [3.8, [[49, 52], [61, 46], [74, 40], [86, 36], [95, 29]]],
  [3.4, [[49, 51], [45, 40], [51, 28], [48, 14]]],
  [2.6, [[46, 38], [36, 30], [26, 24], [17, 15]]],
  [2.6, [[51, 29], [61, 22], [72, 16], [83, 11]]],
  [2, [[28, 47], [20, 52], [10, 54]]],
  [2, [[74, 40], [80, 46], [90, 49]]],
  [1.6, [[48, 14], [42, 7]]],
  [1.6, [[48, 14], [55, 5]]],
  [1.6, [[36, 30], [32, 20]]],
  [1.6, [[61, 22], [64, 12]]],
  [1.6, [[16, 43], [12, 34]]],
  [1.6, [[86, 36], [88, 26]]],
  [1.6, [[61, 46], [67, 54]]],
  [1.6, [[40, 54], [33, 61]]],
  [1.6, [[72, 16], [76, 24]]],
  [1.6, [[26, 24], [22, 31]]],
];

const BRANCH_PATHS = BRANCHES.map(([width, points]) => ({ width, d: smooth(points) }));

/** A little random number generator with a fixed seed, so the tree is the same on every screen. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/**
 * Blossoms as [x, y, size]: along every branch past the trunk, on alternate sides, crowding
 * into a cluster at each tip, so the crown reads as yellow even when the tree is small.
 */
function blossoms(): [number, number, number][] {
  const random = seeded(7);
  const out: [number, number, number][] = [];
  for (const [width, points] of BRANCHES.slice(1)) {
    let side = 1;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!;
      const [bx, by] = points[i]!;
      const length = Math.hypot(bx - ax, by - ay);
      const steps = Math.max(1, Math.round(length / 4.2));
      for (let s = 1; s <= steps; s++) {
        // Main limbs stay bare where they leave the trunk.
        if (width > 3 && i === 1 && s < steps) continue;
        const t = s / steps;
        const x = ax + (bx - ax) * t;
        const y = ay + (by - ay) * t;
        const off = 1.2 + random() * 2.2;
        side = -side;
        out.push([f(x + (-(by - ay) / length) * off * side), f(y + ((bx - ax) / length) * off * side), f(3.3 + random() * 1.3)]);
      }
    }
    // A cluster at the tip.
    const [tx, ty] = points[points.length - 1]!;
    for (let k = 0; k < 3; k++) {
      const a = random() * Math.PI * 2;
      out.push([f(tx + Math.cos(a) * 3), f(ty + Math.sin(a) * 3), f(3.8 + random() * 1.2)]);
    }
  }
  return out;
}

const BLOSSOMS = blossoms();

const PETALS = BLOSSOMS.map(([x, y, r], i) => flower(x, y, r, (i * 0.71) % 1.25)).join('');
const HEARTS = BLOSSOMS.map(([x, y, r], i) => flower(x, y, r * 0.42, (i * 0.71) % 1.25, 1.6)).join('');
const EYES = BLOSSOMS.map(([x, y, r]) => dot(x, y, f(r * 0.15))).join('');

// Buds: green cups with a yellow tip, on the twigs between the flowers.
const BUDS: Point[] = [[27, 13], [58, 15], [77, 21], [21, 30], [92, 37], [3, 40], [14, 57], [86, 54], [46, 3], [69, 8]];
const BUD_TIPS = BUDS.map(([x, y]) => dot(x, y - 0.9, 1.3)).join('');
const BUD_CUPS = BUDS.map(([x, y]) => `M${x - 1.6} ${y - 0.4}q1.6 3 3.2 0Z`).join('');

/** Where each red lantern hangs from its branch, and how big it is (1 = 10 units wide). */
const MAI_LANTERNS: { x: number; y: number; size: number }[] = [
  { x: 22, y: 45, size: 1 },
  { x: 80, y: 38, size: 1 },
  { x: 62, y: 21, size: 0.75 },
];

/** Lì xì envelopes: [x, y, tilt in degrees], hung by a thread from a branch. */
const ENVELOPES: [number, number, number][] = [[35, 29, -8], [43, 55, 6], [9, 54, 10], [91, 49, -10]];

/** Fairy lights draped over the crown: the wire's points, and its bulbs along it. */
const LIGHT_WIRES: Point[][] = [
  [[6, 37], [18, 47], [32, 49], [46, 44], [58, 49], [72, 45], [86, 38], [95, 30]],
  [[18, 16], [30, 25], [44, 27], [56, 24], [68, 19], [82, 12]],
];
const BULBS: Point[] = [
  [11, 42], [20, 47.5], [30, 49], [40, 46.5], [51, 45.5], [61, 48.5], [71, 45.5], [81, 41], [90, 35],
  [24, 21.5], [37, 26.5], [50, 26], [62, 21.5], [75, 15.5],
];

// ---- Lighting --------------------------------------------------------------------------------

const blink = keyframes`
  from { opacity: 1; }
  to { opacity: .35; }
`;

const Art = styled.svg`
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;

  /* Same timing as the Christmas lights (season.ts), so the 3D map's twinkle() matches. */
  .mai-bulb {
    animation: ${blink} ${TWINKLE_SECONDS / 2}s ease-in-out infinite alternate;
    filter: drop-shadow(0 0 calc(.6px + var(--lamps, 0) * 2.4px) currentColor);
  }
  /* Lanterns and the pool under the tree light up with the street lamps (dusk, night, storms). */
  .mai-lamp { opacity: calc(var(--lamps, 0) * .8); }
  .mai-halo { opacity: calc(var(--lamps, 0) * .55); filter: blur(2.2px); }
  .mai-pool { opacity: calc(var(--lamps, 0) * .6); filter: blur(3px); }
  /* After dark the blossoms catch the lanterns' light, so the crown stays bright yellow. */
  .mai-bloom { opacity: calc(var(--night, 0) * .35); filter: blur(4px); }

  ${media.reducedMotion} { .mai-bulb { animation: none; } }
`;

function Lantern({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M0 0v3.2" stroke={C.gold} strokeWidth="1.2" />
      <path d="M0 15.5v5.5" stroke={C.gold} strokeWidth="1.4" />
      <path d="M-1.8 24.5 0 19.5l1.8 5Z" fill={C.gold} stroke={INK} strokeWidth=".8" strokeLinejoin="round" />
      <ellipse cy="9.4" rx="5.4" ry="5.6" fill={C.lantern} {...line} strokeWidth="1.3" />
      <ellipse className="mai-lamp" cy="9.4" rx="3.6" ry="4" fill={C.glow} />
      <path d="M0 3.9Q-3.6 9.4 0 14.9M0 3.9Q3.6 9.4 0 14.9" fill="none" stroke={C.lanternDeep} strokeWidth=".9" />
      <path d="M-3.4 7.2Q-3 5.4-1.6 4.8" fill="none" stroke={C.lanternShine} strokeWidth="1" strokeLinecap="round" />
      <rect x="-2.6" y="2.6" width="5.2" height="2" rx=".6" fill={C.gold} stroke={INK} strokeWidth=".8" />
      <rect x="-2.6" y="14.2" width="5.2" height="2" rx=".6" fill={C.gold} stroke={INK} strokeWidth=".8" />
    </g>
  );
}

function Envelope({ x, y, tilt }: { x: number; y: number; tilt: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
      <path d="M0 0v2" stroke={C.gold} strokeWidth=".8" />
      <rect x="-2.7" y="1.8" width="5.4" height="7.4" rx=".8" fill={C.lantern} stroke={INK} strokeWidth="1" />
      <path d="M-2.4 2.2 0 5l2.4-2.8" fill="none" stroke={C.gold} strokeWidth=".8" />
      <circle cy="5.2" r="1.1" fill={C.gold} />
    </g>
  );
}

/** The mai tree's art, 100 by 100, with its pot's foot at the bottom middle. */
export function MaiTreeArt() {
  return (
    <Art viewBox="0 0 100 100" aria-hidden="true">
      {/* Warm light pooled on the floor under the tree, after dark. */}
      <ellipse className="mai-pool" cx="50" cy="97" rx="44" ry="7" fill={C.glow} />

      {/* A soft yellow bloom behind the crown at night, behind the branches too. */}
      <ellipse className="mai-bloom" cx="50" cy="30" rx="46" ry="24" fill={C.blossom} />

      {/* The pot: glazed blue ceramic with a gold rim and a pale cloud band. */}
      <path d="M31 82h38l-3.4 13.2Q65 98 62 98H38q-3 0-3.6-2.8Z" fill={C.pot} {...line} strokeWidth="2.2" />
      <path d="M34 88.5q4-2.6 8 0t8 0 8 0 8 0" fill="none" stroke={C.potPattern} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M36.5 95h27" stroke={C.potDeep} strokeWidth="1.6" strokeLinecap="round" />
      <rect x="28" y="77.5" width="44" height="5.5" rx="2.6" fill={C.gold} {...line} strokeWidth="2" />

      {/* Branches: ink first, then wood, so every joint is seamless. */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {BRANCH_PATHS.map(({ width, d }, i) => <path key={i} d={d} stroke={INK} strokeWidth={width + 2} />)}
        {BRANCH_PATHS.map(({ width, d }, i) => <path key={i} d={d} stroke={i === 0 ? C.branchDark : C.branch} strokeWidth={width} />)}
      </g>
      {/* A knot and some bark on the trunk. */}
      <path d="M48.5 72q2.5-2 3.5 1M50 64.5q-2 1.5-1 4" fill="none" stroke={INK} strokeWidth="1" strokeLinecap="round" />

      {/* Gold wire for the fairy lights, under the flowers so it seems to weave through them. */}
      <g fill="none" stroke={C.gold} strokeWidth=".8">
        {LIGHT_WIRES.map((points, i) => <path key={i} d={smooth(points)} />)}
      </g>

      <path d={BUD_CUPS} fill={C.bud} stroke={INK} strokeWidth=".7" strokeLinejoin="round" />
      <path d={BUD_TIPS} fill={C.blossom} stroke={INK} strokeWidth=".7" />
      {/* Ink round the outside of each cluster only, then petals with soft edges, so a cluster reads
          as one sunny clump instead of a tangle of outlines. */}
      <path d={PETALS} fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d={PETALS} fill={C.blossom} stroke={C.blossomEdge} strokeWidth=".5" strokeLinejoin="round" />
      <path d={HEARTS} fill={C.blossomDeep} />
      <path d={EYES} fill={C.blossomEye} />

      {ENVELOPES.map(([x, y, tilt], i) => <Envelope key={i} x={x} y={y} tilt={tilt} />)}

      {MAI_LANTERNS.map((spot, i) => (
        <circle key={i} className="mai-halo" cx={spot.x} cy={spot.y + 9.4 * spot.size} r={10 * spot.size} fill={C.glow} />
      ))}
      {MAI_LANTERNS.map((spot, i) => <Lantern key={i} {...spot} />)}

      {BULBS.map(([cx, cy], i) => {
        const colour = TET_LIGHT_COLOURS[i % TET_LIGHT_COLOURS.length]!;
        const delay = -((i % TET_LIGHT_COLOURS.length) * TWINKLE_SECONDS) / TET_LIGHT_COLOURS.length;
        return (
          <circle key={i} className="mai-bulb" cx={cx} cy={cy} r="1.7" fill={colour} stroke={INK} strokeWidth=".6"
            style={{ color: colour, animationDelay: `${delay}s` }} />
        );
      })}
    </Art>
  );
}

// ---- On the map ------------------------------------------------------------------------------

// The tree's width on screen, in pixels: big enough to see on a phone, never a giant on a TV.
const MIN_PX = 48;
const MAX_PX = 160;

// Placed by the map from maiTreeSpot, by the bottom-left corner of its box. Above the room's
// night shade, so its glow isn't dimmed away, and below people and their names.
const Spot = styled.div`
  position: absolute;
  z-index: 2;
  aspect-ratio: 1;
  transform: translate(0, -100%);
  pointer-events: none;
`;

interface MaiTree2DProps {
  /** The bottom-left corner of the tree's box, as CSS lengths. */
  x: string;
  y: string;
  /** The box's side from maiTreeSpot, in pixels. */
  width: number;
}

/** The mai tree standing in Main Office. Decoration only, so clicks go through it. */
export function MaiTree2D({ x, y, width }: MaiTree2DProps) {
  const style: CSSProperties = { left: x, top: y, width: Math.min(MAX_PX, Math.max(MIN_PX, width)) };
  return <Spot data-mai-tree aria-hidden="true" style={style}><MaiTreeArt /></Spot>;
}
