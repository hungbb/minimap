// The 2D map's New Year look (lib/season.ts): the clock tower in the park, which plays the New
// Year song, gold and silver lights along the rooms, balloons, and a spark on each room's name.
import type { CSSProperties, ReactNode } from 'react';
import styled from 'styled-components';
import { partyYear } from '../../shared/newYear.ts';
import { usePartySecond } from '../lib/hooks.ts';
import { BALLOONS, clockHands, NEW_YEAR_COLOURS as C, NEW_YEAR_LIGHTS } from '../lib/newYearLook.ts';
import { bulbSpots } from '../lib/season.ts';
import { Cabinet } from './ArcadeCabinet.tsx';
import { Bulb } from './Christmas2D.tsx';

const INK = '#2a2657';
const line = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: 'round' as const };

// ---- Balloons ----------------------------------------------------------------------------------

/** Three balloons on strings that meet at (x, y). */
function Bunch({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      {BALLOONS.map((colour, i) => {
        const bx = (i - 1) * 10;
        const by = i === 1 ? -31 : -24;
        return (
          <g key={colour}>
            <path d={`M0 0Q${bx * 0.3} ${by * 0.4} ${bx} ${by + 9}`} fill="none" stroke={INK} strokeWidth="1.3" />
            <path d={`M${bx - 2} ${by + 11}l2-3 2 3Z`} fill={colour} stroke={INK} strokeWidth="1.2" />
            <ellipse cx={bx} cy={by} rx="7" ry="8.6" fill={colour} stroke={INK} strokeWidth="2" />
            <ellipse cx={bx - 2.4} cy={by - 3} rx="1.6" ry="2.6" fill="#fff" opacity=".85" />
          </g>
        );
      })}
    </g>
  );
}

/** The office's balloons, tied to a little weight. */
export const NewYearBalloons = (
  <svg viewBox="0 0 48 52" width="100%" height="100%">
    <Bunch x={24} y={44} />
    <path d="M18 43h12l3 7H15Z" fill={C.pink} {...line} strokeWidth={2} />
  </svg>
);

/** Lights along the roof and balloons at the door, drawn over the house (viewBox 0 0 80 72). */
export const NewYearHouse: ReactNode = (
  <>
    {[[10, 38], [19, 30], [28, 22], [37, 14], [46, 17], [55, 25], [64, 33], [72, 40]].map(([cx, cy], i) => (
      <Bulb key={i} cx={cx!} cy={cy!} r={2} index={i} colours={NEW_YEAR_LIGHTS} />
    ))}
    <Bunch x={32} y={64} size={0.62} />
  </>
);

/** Balloons on a street lamp's post, drawn over the lamp (viewBox 0 0 36 52). */
export const LampBalloons = (
  <svg viewBox="0 0 36 52" width="100%" height="100%" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
    <Bunch x={12} y={32} size={0.5} />
  </svg>
);

// ---- Lights ------------------------------------------------------------------------------------

const Lights = styled.div`
  position: absolute;
  top: 2px;
  left: 4%;
  right: 4%;
  height: 18px;
  pointer-events: none;

  svg { overflow: visible; }
`;

/** A wire of warm lights along the top of a room `units` wide, with a little star at each hook. */
export function NewYearLights({ units, scale }: { units: number; scale: number }) {
  const spots = bulbSpots(units, 3.2);
  const width = units * 0.92 * scale;
  const swags = Math.max(1, Math.round(spots.length / 3));
  const swag = width / swags;
  const sagAt = (x: number) => {
    const t = (x % swag) / swag;
    return 2 + 26 * t * (1 - t);
  };
  const path = Array.from({ length: swags }, (_, i) => `M${i * swag} 2Q${(i + 0.5) * swag} 15 ${(i + 1) * swag} 2`).join('');
  return (
    <Lights aria-hidden="true">
      <svg width="100%" height="100%">
        <path d={path} fill="none" stroke={INK} strokeWidth="1.6" />
        {spots.map((share, i) => (
          <Bulb key={i} cx={share * width} cy={sagAt(share * width) + 4} r={3.2} index={i} colours={NEW_YEAR_LIGHTS} />
        ))}
        {Array.from({ length: swags + 1 }, (_, i) => (
          <path key={i} transform={`translate(${i * swag} 2)`} d="M0-7 2-2 7 0 2 2 0 7-2 2-7 0-2-2Z" fill={i % 2 ? C.silver : C.gold} stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
        ))}
      </svg>
    </Lights>
  );
}

/** A burst of sparks for a corner of a room's name. Its parent is positioned. */
export function NewYearSpark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" style={{ position: 'absolute', right: -14, top: -11, overflow: 'visible', pointerEvents: 'none' }}>
      <path d="M12 1l2.6 7.2L22 6l-4.6 6L22 18l-7.4-2.2L12 23l-2.6-7.2L2 18l4.6-6L2 6l7.4 2.2Z" fill={C.gold} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.6" fill={C.pink} stroke={INK} strokeWidth="1.2" />
    </svg>
  );
}

// ---- The clock tower ---------------------------------------------------------------------------

const Tower = styled(Cabinet)`
  width: max(44px, var(--cabinet-width));
  aspect-ratio: 60 / 96;
  z-index: 1;

  .ny-face { filter: drop-shadow(0 0 calc(1px + var(--night, 0) * 6px) ${C.gold}); }
`;

export interface ClockTower2DProps {
  x: string;
  y: string;
  width: number;
  /** Whether the new year has begun, for the year on the sign. */
  newYear: boolean;
  /** Whether the song is playing. */
  playing: boolean;
  onClick: () => void;
}

/** The clock tower: its hands show the time in Vietnam, so they meet at 12 as the year begins. */
export function ClockTower2D({ x, y, width, newYear, playing, onClick }: ClockTower2DProps) {
  const now = usePartySecond(true);
  const hands = clockHands(now);
  const year = partyYear(now) - (newYear ? 0 : 1);
  return (
    <Tower
      type="button"
      data-clock-tower="2d"
      aria-label={playing ? 'Stop the New Year song' : 'Play the New Year song'}
      style={{ left: x, top: y, '--cabinet-width': `${width}px` } as CSSProperties}
      onClick={onClick}
    >
      <svg viewBox="0 0 60 96" aria-hidden="true">
        <ellipse cx="30" cy="93" rx="24" ry="3.5" fill={INK} opacity=".2" />
        <path d="M30 1v8" stroke={INK} strokeWidth="3" strokeLinecap="round" />
        <circle cx="30" cy="3" r="2.4" fill={C.gold} stroke={INK} strokeWidth="1.6" />
        <path d="M12 26h36v66H12Z" fill={C.tower} {...line} />
        <path d="M30 7 53 27H7Z" fill={C.roof} {...line} />
        <path d="M8 78h44v14H8Z" fill={C.towerShade} {...line} />
        <g className="ny-face">
          <circle cx="30" cy="42" r="16.5" fill={C.gold} {...line} />
          <circle cx="30" cy="42" r="13" fill={C.face} stroke={INK} strokeWidth="1.4" />
        </g>
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d={i % 3 ? 'M30 30.8v1.6' : 'M30 30.6v3'} stroke={INK} strokeWidth={i % 3 ? 1 : 1.8} strokeLinecap="round" transform={`rotate(${i * 30} 30 42)`} />
        ))}
        <path d="M30 43.5V36" stroke={INK} strokeWidth="3" strokeLinecap="round" transform={`rotate(${hands.hour} 30 42)`} />
        <path d="M30 44V32.5" stroke={INK} strokeWidth="1.9" strokeLinecap="round" transform={`rotate(${hands.minute} 30 42)`} />
        <path d="M30 45V31.8" stroke="#ff4f87" strokeWidth=".9" strokeLinecap="round" transform={`rotate(${hands.second} 30 42)`} />
        <circle cx="30" cy="42" r="1.7" fill={C.gold} stroke={INK} strokeWidth="1" />
        <rect x="6" y="62" width="48" height="16" rx="3" fill={C.sign} stroke={C.gold} strokeWidth="2.5" />
        <text x="30" y="74.6" textAnchor="middle" fontFamily="sans-serif" fontSize="13.5" fontWeight="900" fill={newYear ? C.signText : '#fff'}>{year}</text>
        <rect x="10" y="81" width="40" height="9.5" rx="2.5" fill={playing ? C.pink : C.gold} stroke={INK} strokeWidth="1.6" />
        <text x="30" y="88.2" textAnchor="middle" fontFamily="sans-serif" fontSize="7" fontWeight="900" fill={INK}>{playing ? '■ STOP' : '♪ SONG'}</text>
      </svg>
    </Tower>
  );
}
