// The New Year wish cards (thiệp) on the 2D mai tree: one small red card with a gold edge per
// wish, hung by a gold thread at MAI_CARD_SPOTS (lib/tetLook.ts), each in the spot wishCards
// (lib/tetWishes.ts) gave it, the same cards as the 3D tree (wishCards3d.ts). A card that is new
// or was just edited swings onto its branch and glows white for a few seconds; with reduced
// motion it only glows, without moving.
import type { CSSProperties } from 'react';
import styled, { keyframes } from 'styled-components';
import { MAI_CARD_SPOTS, TET_COLOURS as C, wishCardTilt } from '../lib/tetLook.ts';
import { FRESH_WISH_MS, type WishCard } from '../lib/tetWishes.ts';
import { media } from '../styles/theme.ts';

const INK = '#2a2657';

/**
 * A card's size in the tree's 100 by 100 drawing: 8 wide, 5.75 tall, its top 1.5 under its spot.
 * That clears every lantern and envelope from each MAI_CARD_SPOTS spot; from the 14th card on,
 * cards may just touch each other, which reads as a tree full of wishes.
 */
export const WISH_CARD = { w: 8, h: 5.75, drop: 1.5 } as const;

// Hung by hand: a swing that settles on the card's own tilt.
const swing = keyframes`
  0% { transform: rotate(calc(var(--tilt) - 32deg)); }
  30% { transform: rotate(calc(var(--tilt) + 16deg)); }
  55% { transform: rotate(calc(var(--tilt) - 7deg)); }
  78% { transform: rotate(calc(var(--tilt) + 3deg)); }
  100% { transform: rotate(var(--tilt)); }
`;

// Two soft pulses, then gone.
const glow = keyframes`
  0% { opacity: 0; }
  12% { opacity: 1; }
  35% { opacity: .5; }
  55% { opacity: 1; }
  100% { opacity: 0; }
`;

const Layer = styled.g`
  .wish-card {
    transform: rotate(var(--tilt));
  }
  .wish-card[data-fresh] {
    animation: ${swing} 1.6s cubic-bezier(.3, .7, .4, 1);
  }
  .wish-glow {
    filter: blur(1.6px);
    animation: ${glow} ${FRESH_WISH_MS}ms ease-in-out forwards;
  }
  .wish-spark {
    animation: ${glow} ${FRESH_WISH_MS}ms ease-in-out forwards;
  }

  /* Still: no swing, and the glow stays steady until the card is no longer fresh. */
  ${media.reducedMotion} {
    .wish-card[data-fresh] { animation: none; }
    .wish-glow, .wish-spark { animation: none; opacity: .9; }
  }
`;

/** A four-pointed sparkle round (x, y). */
const spark = (x: number, y: number, r: number) => {
  const q = r * 0.28;
  return `M${x} ${y - r}L${x + q} ${y - q}L${x + r} ${y}L${x + q} ${y + q}L${x} ${y + r}L${x - q} ${y + q}L${x - r} ${y}L${x - q} ${y - q}Z`;
};

/** One card, drawn round its spot (0, 0): a gold thread, then the card hanging under it. */
function Card({ tilt, fresh }: { tilt: number; fresh: boolean }) {
  const { w, h, drop } = WISH_CARD;
  return (
    <>
      {fresh && (
        <>
          {/* White, not gold: it shows as light against the yellow blossoms. */}
          <circle className="wish-glow" cx="0" cy={drop + h / 2} r="8.6" fill="#fff" />
          <path className="wish-spark" d={`${spark(6.2, drop - 0.8, 2.3)}${spark(-6, drop + h + 0.6, 1.7)}`} fill="#fff" stroke={INK} strokeWidth=".35" strokeLinejoin="round" />
        </>
      )}
      <g className="wish-card" data-fresh={fresh || undefined} style={{ '--tilt': `${tilt}deg` } as CSSProperties}>
        <path d={`M0 0V${drop + 0.2}`} stroke={C.gold} strokeWidth=".6" strokeLinecap="round" />
        <rect x={-w / 2} y={drop} width={w} height={h} rx=".7" fill={C.lantern} stroke={INK} strokeWidth=".75" />
        {/* The gold edge, and two strokes of gold writing, so it reads as a card, not an envelope. */}
        <rect x={-w / 2 + 0.75} y={drop + 0.75} width={w - 1.5} height={h - 1.5} rx=".3" fill="none" stroke={C.gold} strokeWidth=".45" />
        <path d={`M-1.9 ${drop + 2.3}h3.8M-1.9 ${drop + 3.5}h2.4`} stroke={C.goldLight} strokeWidth=".42" strokeLinecap="round" />
        <circle cy={drop} r=".6" fill={C.gold} stroke={INK} strokeWidth=".3" />
      </g>
    </>
  );
}

interface WishCardsArtProps {
  cards: readonly WishCard[];
  /** Usernames whose card is new or just edited (MapWishes.fresh). */
  fresh: ReadonlySet<string>;
}

/**
 * The cards, for MaiTreeArt's `cards` slot: drawn over the blossoms and under the lì xì, lanterns
 * and bulbs, so no card ever hides a lantern (the spots are chosen clear of them too).
 */
export function WishCardsArt({ cards, fresh }: WishCardsArtProps) {
  if (!cards.length) return null;
  return (
    <Layer data-wish-cards={cards.length}>
      {/* Oldest first, so where two cards touch, the newer one hangs in front. */}
      {[...cards].reverse().map((card) => {
        const [x, y] = MAI_CARD_SPOTS[card.spot]!;
        return (
          // Keyed by the wish's version, so an edited card swings again.
          <g key={`${card.username} ${card.at}`} transform={`translate(${x} ${y})`}>
            <Card tilt={wishCardTilt(card.spot)} fresh={fresh.has(card.username)} />
          </g>
        );
      })}
    </Layer>
  );
}
