// Christmas presents on the 2D map (shared/present.ts): each box is a button that opens it.
import type { CSSProperties } from 'react';
import styled, { keyframes } from 'styled-components';
import { PRESENT_SIZE, presentColours, type PresentSpot } from '../lib/presents.ts';
import type { MapLayout } from '../lib/layout.ts';
import { media, theme } from '../styles/theme.ts';

const drop = keyframes`
  0% { transform: translateY(-180px); opacity: 0; }
  55% { transform: translateY(0); opacity: 1; }
  72% { transform: translateY(-14px); }
  100% { transform: translateY(0); }
`;

const wiggle = keyframes`
  0%, 84%, 100% { transform: rotate(0); }
  87%, 93% { transform: rotate(-9deg); }
  90%, 96% { transform: rotate(9deg); }
`;

// Under people (z-index 3), so someone gliding past is never hidden.
const Box = styled.button`
  position: absolute;
  z-index: 2;
  padding: 0;
  border: 0;
  background: none;
  transform: translate(-50%, -100%);
  cursor: pointer;

  /* Big enough to tap on a phone. */
  &::before {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    width: max(100%, 40px);
    height: max(100%, 40px);
    transform: translate(-50%, -50%);
  }

  > span { display: block; animation: ${drop} .9s ease-in both; }

  svg {
    display: block;
    width: 100%;
    overflow: visible;
    transform-origin: 50% 100%;
    animation: ${wiggle} 5s ease-in-out var(--wait) infinite;
    filter: drop-shadow(0 0 5px #ffe27a);
  }

  &:hover { filter: brightness(1.1); }

  &:focus-visible {
    outline: 3px solid ${theme.focus};
    outline-offset: 4px;
    border-radius: 6px;
  }

  ${media.reducedMotion} {
    > span, svg { animation: none; }
  }
`;

const line = { stroke: theme.ink, strokeWidth: 2.5, strokeLinejoin: 'round' as const };

function PresentArt({ id }: { id: string }) {
  const { paper, ribbon } = presentColours(id);
  return (
    <svg viewBox="0 0 40 42" aria-hidden="true">
      <path d="M20 11C10-2 1 6 20 11 39 6 30-2 20 11Z" fill={ribbon} {...line} />
      <rect x="4" y="19" width="32" height="21" rx="2" fill={paper} {...line} />
      <rect x="17" y="19" width="6" height="21" fill={ribbon} stroke={theme.ink} strokeWidth="1.5" />
      <rect x="1.5" y="11" width="37" height="9" rx="2" fill={paper} {...line} />
      <rect x="17" y="11" width="6" height="9" fill={ribbon} stroke={theme.ink} strokeWidth="1.5" />
    </svg>
  );
}

export function Presents2D({ spots, layout, scale, onOpen }: { spots: PresentSpot[]; layout: MapLayout; scale: number; onOpen: (id: string, trigger: HTMLElement) => void }) {
  return spots.map(({ id, x, y }, i) => (
    <Box
      key={id}
      type="button"
      data-present={id}
      aria-label="Open a Christmas present"
      title="Open me!"
      style={{
        left: `${(x / layout.width) * 100}%`,
        top: `${(y / layout.height) * 100}%`,
        width: Math.max(18, PRESENT_SIZE * scale),
        '--wait': `${1 + i * 0.9}s`,
      } as CSSProperties}
      onClick={(event) => onOpen(id, event.currentTarget)}
    >
      <span><PresentArt id={id} /></span>
    </Box>
  ));
}
