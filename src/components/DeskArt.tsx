// The 2D office desk and what people put on it from the shop: a computer, food, a drink and a
// fan. The desk is a 66 by 22 drawing with its top edge at y = 9, and things stand on it above
// that. Parts that move carry a `data-wear` name, animated in GlobalStyle.ts.
import type { CSSProperties, ReactNode } from 'react';
import styled from 'styled-components';
import { itemKey, type DeskSlot, type Equipped } from '../../shared/shop.ts';
import { deskOf } from '../lib/shopArt.ts';
import { theme } from '../styles/theme.ts';

const INK = theme.ink;

export const DeskSvg = styled.svg`
  position: absolute;
  left: 50%;
  bottom: -12px;
  width: 66px;
  height: 22px;
  overflow: visible;
  transform: translateX(-50%);
`;

/** The screen everyone has until they buy their own. */
const PLAIN_COMPUTER = <rect x="46" y="1" width="15" height="10" rx="2" fill="#dfe3ff" stroke={INK} strokeWidth="2.5" />;

// Computers face the person, so the map sees the back of the screen.
const COMPUTERS: Record<string, ReactNode> = {
  laptop: (
    <>
      <rect x="45.5" y="-2" width="16" height="11" rx="1.5" fill="#566080" stroke={INK} strokeWidth="1.8" />
      <rect x="48" y="1" width="4" height="3" rx=".6" fill="#ffd23f" transform="rotate(-8 50 2.5)" />
      <circle cx="57" cy="4.8" r="1.6" fill="#ff7b9c" />
      <rect x="43.5" y="8.4" width="20" height="2.8" rx="1.2" fill="#3b4260" stroke={INK} strokeWidth="1.2" />
    </>
  ),
  macbook: (
    <>
      <rect x="45.5" y="-2" width="16" height="11" rx="2.2" fill="#e4e7ee" stroke={INK} strokeWidth="1.6" />
      <path d="M53.5 2.4c-3-1.4-3.6 4.4-1 4.6.6 0 .7-.3 1-.3s.4.3 1 .3c1.3-.2 1.8-1.8 1.8-1.8-1.2-.5-1.2-2-.1-2.6-.8-.9-1.9-.6-2.7-.2Z" fill="#fff" stroke="#8b90a5" strokeWidth=".5" />
      <path d="M53.6 1.7q0-1.5 1.4-1.8 0 1.5-1.4 1.8Z" fill="#8b90a5" />
      <rect x="43.5" y="8.6" width="20" height="2.2" rx="1.1" fill="#c9cedb" stroke={INK} strokeWidth="1.1" />
    </>
  ),
};

const MEALS: Record<string, ReactNode> = {
  banhmi: (
    <>
      <ellipse cx="33" cy="9.6" rx="10.5" ry="2" fill="#fff" stroke={INK} strokeWidth="1.2" />
      <path d="M24 7.6q9 2.6 18 0l-.6 1.6q-8.4 2-16.8 0Z" fill="#d98a3a" stroke={INK} strokeWidth="1" strokeLinejoin="round" />
      <path d="M24.4 7.4q2-1.8 3.6-.4t3.4 0 3.4 0 3.4 0 3.4.4" fill="none" stroke="#5cb85f" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M27 6.8h3M35 6.8h3" stroke="#ff6f6f" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M23.6 6.2q1-4.6 9.4-4.6t9.4 4.6q-9.4 1.6-18.8 0Z" fill="#f0b05a" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M28.6 3.4l1.4 1.4M32.4 3l1.4 1.4M36.2 3.4l1.4 1.4" stroke="#b86f24" strokeWidth="1" strokeLinecap="round" />
    </>
  ),
  hotpot: (
    <>
      {[28, 33, 38].map((x, i) => (
        <path key={x} data-wear="steam" style={{ animationDelay: `${i * -0.7}s` }} d={`M${x} -1q-1.6-1.6 0-3t0-3`} fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      ))}
      <path d="M28 10.6l1-2h8l1 2Z" fill="#8b90a5" stroke={INK} strokeWidth="1" strokeLinejoin="round" />
      <path d="M22.8 2.6h-2.4M43.2 2.6h2.4" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M22.6 1.4q.4 7.4 5 7.4h10.8q4.6 0 5-7.4Z" fill="#b9bfd0" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
      <ellipse cx="33" cy="1.4" rx="10.4" ry="2.6" fill="#e5383b" stroke={INK} strokeWidth="1.4" />
      <circle cx="28.4" cy="1" r="1.5" fill="#ffe9c9" />
      <circle cx="37.6" cy="1.4" r="1.5" fill="#ff9c7a" />
      <path d="M31.4 1.6q1.6-1.8 3.4-.4" fill="none" stroke="#5cb85f" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
};

const DRINKS: Record<string, ReactNode> = {
  beer: (
    <>
      <path d="M14.4 2.4h-2.2q-1 0-1 1v2.4q0 1 1 1h2.2" fill="none" stroke={INK} strokeWidth="1.4" />
      <rect x="14.2" y="0" width="7" height="10.4" rx="1.2" fill="#ffc233" stroke={INK} strokeWidth="1.4" />
      <path d="M16.6 4v4M18.9 4v4" stroke="#fff" strokeWidth=".9" strokeLinecap="round" opacity=".75" />
      <path d="M13.6 1.4q-.8-2.6 1.6-2.8 1-1.8 2.6-.8 2-.8 2.6 1 2 .4 1.2 2.6Z" fill="#fff" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
    </>
  ),
};

const GADGETS: Record<string, ReactNode> = {
  fan: (
    <>
      <path d="M5 2v7" stroke={INK} strokeWidth="2.2" />
      <rect x="1" y="8.4" width="8" height="2.4" rx="1.2" fill="#5cc8bd" stroke={INK} strokeWidth="1.1" />
      <circle cx="5" cy="-3.6" r="6" fill="#f3fbff" stroke={INK} strokeWidth="1.4" />
      <g data-wear="spin">
        {[0, 90, 180, 270].map((turn) => (
          <path key={turn} d="M5 -3.6q-2.6-2.4-.6-4.8 3 .8.6 4.8Z" fill="#5cc8bd" transform={`rotate(${turn} 5 -3.6)`} />
        ))}
      </g>
      <circle cx="5" cy="-3.6" r="1.2" fill={INK} />
    </>
  ),
};

const DESK_TOP = <rect x="2" y="9" width="62" height="11" rx="4" fill="#ffd9a0" stroke={INK} strokeWidth="2.5" />;

const ART: Record<DeskSlot, Record<string, ReactNode>> = { computer: COMPUTERS, meal: MEALS, drink: DRINKS, gadget: GADGETS };

/** The desk's shapes, for placing inside an SVG. */
export function DeskArt({ wear }: { wear?: Equipped | null }) {
  const desk = deskOf(wear);
  return (
    <>
      {DESK_TOP}
      {COMPUTERS[desk.computer ?? ''] ?? PLAIN_COMPUTER}
      {GADGETS[desk.gadget ?? '']}
      {DRINKS[desk.drink ?? '']}
      {MEALS[desk.meal ?? '']}
    </>
  );
}

export function Desk({ wear, style }: { wear?: Equipped | null; style?: CSSProperties }) {
  return (
    <DeskSvg viewBox="0 0 66 22" aria-hidden="true" style={style}>
      <DeskArt wear={wear} />
    </DeskSvg>
  );
}

// The part of the desk to show for each kind of thing, so a small picture of one is close up.
const CLOSE_UP: Record<DeskSlot, string> = {
  computer: '41 -9 25 25',
  meal: '20.5 -10 25 25',
  drink: '5 -8 22 22',
  gadget: '-6 -11 23 23',
};

/** A close look at one thing on the desk, for the shop. */
export function DeskItemPicture({ slot, id }: { slot: DeskSlot; id: string }) {
  return (
    <svg viewBox={CLOSE_UP[slot]} aria-hidden="true">
      {DESK_TOP}
      {ART[slot][itemKey(id) ?? '']}
    </svg>
  );
}
