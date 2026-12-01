// The 2D map's Tết look (lib/season.ts): a yellow apricot tree (cây mai) in a glazed pot in
// Main Office, with red lanterns, red, warm-white and amber fairy lights and lì xì envelopes.
// Its lanterns, lights and crown glow after dark (--lamps), with a warm pool of light under it.
// The design itself lives in lib/tetLook.ts, so the 3D tree (tet3d.ts) matches it.
import type { CSSProperties } from 'react';
import styled, { keyframes } from 'styled-components';
import {
  MAI_BLOSSOMS, MAI_BRANCHES, MAI_BUDS, MAI_BULBS, MAI_ENVELOPES, MAI_LANTERNS, MAI_LIGHT_WIRES,
  TET_COLOURS as C, TET_LIGHT_COLOURS, type Point,
} from '../lib/tetLook.ts';
import { TWINKLE_SECONDS } from '../lib/season.ts';
import { media } from '../styles/theme.ts';

const INK = '#2a2657';

const line = { stroke: INK, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

// ---- Shapes, built once --------------------------------------------------------------------
// Each kind of part is one <path>, so the tree costs a handful of elements.

const f = (n: number) => +n.toFixed(2);

/** A smooth line through the points, for a branch. */
function smooth(points: readonly Point[]): string {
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

const BRANCH_PATHS = MAI_BRANCHES.map(([width, points]) => ({ width, d: smooth(points) }));
const PETALS = MAI_BLOSSOMS.map(([x, y, r], i) => flower(x, y, r, (i * 0.71) % 1.25)).join('');
const HEARTS = MAI_BLOSSOMS.map(([x, y, r], i) => flower(x, y, r * 0.42, (i * 0.71) % 1.25, 1.6)).join('');
const EYES = MAI_BLOSSOMS.map(([x, y, r]) => dot(x, y, f(r * 0.15))).join('');
const BUD_TIPS = MAI_BUDS.map(([x, y]) => dot(x, y - 0.9, 1.3)).join('');
const BUD_CUPS = MAI_BUDS.map(([x, y]) => `M${x - 1.6} ${y - 0.4}q1.6 3 3.2 0Z`).join('');

// ---- Lighting --------------------------------------------------------------------------------

// A bulb twinkles by going dark, not see-through: a dark bulb shows against yellow petals,
// a faded one doesn't. Same swing as the 3D bulbs (lightBulbs: nearly dark and back).
const dim = keyframes`
  from { opacity: 0; }
  to { opacity: .62; }
`;

const Art = styled.svg`
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;

  /* After dark the whole tree gives off a soft warm glow, so it stands out in the dimmed room. */
  filter: drop-shadow(0 0 calc(var(--lamps, 0) * 5px) rgb(255 190 80 / calc(var(--lamps, 0) * .75)));

  .mai-bulb { filter: drop-shadow(0 0 calc(.8px + var(--lamps, 0) * 3.5px) currentColor); }
  /* Same timing as the Christmas lights (season.ts), so the 3D map's twinkle() matches. */
  .mai-bulb-off {
    opacity: 0;
    animation: ${dim} ${TWINKLE_SECONDS / 2}s ease-in-out infinite alternate;
  }
  /* Lanterns and the pool under the tree light up with the street lamps (dusk, night, storms). */
  .mai-lamp { opacity: var(--lamps, 0); }
  .mai-halo { opacity: calc(var(--lamps, 0) * .85); filter: blur(3px); }
  .mai-pool { opacity: calc(var(--lamps, 0) * .9); filter: blur(3.5px); }
  /* After dark the lanterns light the blossoms from within, so the crown glows. */
  .mai-bloom { opacity: calc(var(--lamps, 0) * .6); filter: blur(5px); }

  ${media.reducedMotion} { .mai-bulb-off { animation: none; } }
`;

function Lantern({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M0 0v3.2" stroke={C.gold} strokeWidth="1.2" />
      <path d="M0 15.5v5.5" stroke={C.gold} strokeWidth="1.4" />
      <path d="M-1.8 24.5 0 19.5l1.8 5Z" fill={C.gold} stroke={INK} strokeWidth=".8" strokeLinejoin="round" />
      <ellipse cy="9.4" rx="5.4" ry="5.6" fill={C.lantern} {...line} strokeWidth="1.3" />
      <ellipse className="mai-lamp" cy="9.4" rx="4.2" ry="4.6" fill={C.lampCore} />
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
      <ellipse className="mai-pool" cx="50" cy="97" rx="48" ry="9" fill={C.glow} />

      {/* A soft yellow bloom behind the crown at night, behind the branches too. */}
      <ellipse className="mai-bloom" cx="50" cy="32" rx="48" ry="28" fill={C.goldLight} />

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
        {MAI_LIGHT_WIRES.map((points, i) => <path key={i} d={smooth(points)} />)}
      </g>

      <path d={BUD_CUPS} fill={C.bud} stroke={INK} strokeWidth=".7" strokeLinejoin="round" />
      <path d={BUD_TIPS} fill={C.blossom} stroke={INK} strokeWidth=".7" />
      {/* Ink round the outside of each cluster only, then petals with soft edges, so a cluster reads
          as one sunny clump instead of a tangle of outlines. */}
      <path d={PETALS} fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d={PETALS} fill={C.blossom} stroke={C.blossomEdge} strokeWidth=".5" strokeLinejoin="round" />
      <path d={HEARTS} fill={C.blossomDeep} />
      <path d={EYES} fill={C.blossomEye} />

      {MAI_ENVELOPES.map(([x, y, tilt], i) => <Envelope key={i} x={x} y={y} tilt={tilt} />)}

      {MAI_LANTERNS.map((spot, i) => (
        <circle key={i} className="mai-halo" cx={spot.x} cy={spot.y + 9.4 * spot.size} r={13 * spot.size} fill={C.glow} />
      ))}
      {MAI_LANTERNS.map((spot, i) => <Lantern key={i} {...spot} />)}

      {MAI_BULBS.map(([cx, cy], i) => {
        const colour = TET_LIGHT_COLOURS[i % TET_LIGHT_COLOURS.length]!;
        const delay = -((i % TET_LIGHT_COLOURS.length) * TWINKLE_SECONDS) / TET_LIGHT_COLOURS.length;
        return (
          <g key={i}>
            <circle className="mai-bulb" cx={cx} cy={cy} r="2" fill={colour} stroke={INK} strokeWidth=".8" style={{ color: colour }} />
            <circle className="mai-bulb-off" cx={cx} cy={cy} r="1.6" fill={INK} style={{ animationDelay: `${delay}s` }} />
          </g>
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
