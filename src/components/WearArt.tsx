// The 2D art for shop items that sit off the character's body: headwear, things on the back
// and auras. Mochi.tsx places them around the body. Parts that move carry a `data-wear`
// name, and GlobalStyle.ts holds their animations (still when motion is turned down).
import type { ReactNode } from 'react';
import { theme } from '../styles/theme.ts';

const INK = theme.ink;
const GOLD = '#ffd23f';

function starPoints(cx: number, cy: number, radius: number): string {
  let points = '';
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const reach = i % 2 ? radius * 0.45 : radius;
    points += `${(cx + Math.cos(angle) * reach).toFixed(1)},${(cy + Math.sin(angle) * reach).toFixed(1)} `;
  }
  return points;
}

function Star({ x, y, r, delay = 0 }: { x: number; y: number; r: number; delay?: number }) {
  return <polygon data-wear="twinkle" style={{ animationDelay: `${delay}s` }} points={starPoints(x, y, r)} fill={GOLD} stroke={INK} strokeWidth=".8" />;
}

/** Headwear drawn over the head. Cat ears are behind it, so they are in HEAD_BEHIND. */
export const HEAD_ART: Record<string, ReactNode> = {
  hat: (
    <>
      <rect x="18" y="1" width="28" height="13" rx="2" fill={INK} />
      <rect x="18" y="9" width="28" height="4" fill="#ff6f9f" />
      <ellipse cx="32" cy="14" rx="21" ry="3" fill={INK} />
    </>
  ),
  cap: (
    <>
      <path d="M17 17c1-12 29-12 30 0Z" fill="#ff6f6f" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M45 16c5-1 10 0 13 3" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  beanie: (
    <>
      <path d="M16 18c0-15 32-15 32 0Z" fill="#7fe0d6" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="14" y="14.5" width="36" height="6" rx="3" fill="#fff" stroke={INK} strokeWidth="2" />
      <circle cx="32" cy="4" r="3.6" fill="#fff" stroke={INK} strokeWidth="2" />
    </>
  ),
  flowers: (
    <>
      {([[17, 19, '#ff9cc2'], [24, 15, '#fff'], [32, 13.5, GOLD], [40, 15, '#fff'], [47, 19, '#ff9cc2']] as const).map(([x, y, color]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="3.8" fill={color} stroke={INK} strokeWidth="1.5" />
          <circle cx={x} cy={y} r="1.3" fill="#ff8c42" />
        </g>
      ))}
    </>
  ),
  horns: (
    <>
      <path d="M21 17c-4-4-4-9-1-12 3 2 6 6 6 10Z" fill="#e5383b" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M43 17c4-4 4-9 1-12-3 2-6 6-6 10Z" fill="#e5383b" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    </>
  ),
  wizard: (
    <>
      <path d="M19 15 35-9l10 24Z" fill="#6b4fd8" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <ellipse cx="32" cy="15" rx="20" ry="3.6" fill="#6b4fd8" stroke={INK} strokeWidth="2.5" />
      <Star x={33} y={5} r={3.6} />
    </>
  ),
  halo: <ellipse data-wear="float" cx="32" cy="6" rx="12" ry="3.6" fill="none" stroke={GOLD} strokeWidth="3.2" style={{ filter: `drop-shadow(0 0 3px ${GOLD})` }} />,
};

/** Headwear that sits behind the head. It takes the body's color through `currentColor`. */
export const HEAD_BEHIND: Record<string, ReactNode> = {
  catears: (
    <>
      <path d="M16 22 13 6l14 9ZM48 22l3-16-14 9Z" fill="currentColor" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M17.5 17l-1.5-6 5 3.2ZM46.5 17l1.5-6-5 3.2Z" fill="#ff9cc2" />
    </>
  ),
};

const WING = '#ff7fd0';

/** Things on the back, drawn behind the body. */
export const BACK_ART: Record<string, ReactNode> = {
  cape: <path d="M14 30 3 59q29 7 58 0L50 30Z" fill="#e5383b" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />,
  wings: (
    <>
      <path d="M11 36C-6 20-7 40 0 47c4 4 9 2 11-1Z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M53 36c17-16 18 4 11 11-4 4-9 2-11-1Z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M2 38q4 2 8 1M62 38q-4 2-8 1" fill="none" stroke={INK} strokeWidth="1" />
    </>
  ),
  butterfly: (
    <>
      <g data-wear="flap-left">
        <path d="M12 36C0 14-10 28-4 38c-5 8 4 16 15 6Z" fill={WING} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="2" cy="30" r="2.6" fill="#ffe27a" />
        <circle cx="3" cy="43" r="1.8" fill="#8fc9ff" />
      </g>
      <g data-wear="flap-right">
        <path d="M52 36c12-22 22-8 16 2 5 8-4 16-15 6Z" fill={WING} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="62" cy="30" r="2.6" fill="#ffe27a" />
        <circle cx="61" cy="43" r="1.8" fill="#8fc9ff" />
      </g>
    </>
  ),
};

/** Auras behind the body. */
export const AURA_BEHIND: Record<string, ReactNode> = {
  flame: (
    <g data-wear="flicker">
      <path
        d="M6 56C-2 40 8 34 6 22c8 6 9 12 9 12 2-14 10-20 17-30 4 12 12 16 14 28 3-4 4-8 4-12 10 12 12 26 8 36Z"
        fill="#ff8c42"
        stroke={INK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M16 56c-4-10 4-14 4-22 5 5 6 9 6 9 2-9 6-12 8-17 4 8 8 12 8 20 4-2 5-5 5-5 4 6 4 10 1 15Z" fill={GOLD} />
    </g>
  ),
};

/** Auras in front of the body. */
export const AURA_FRONT: Record<string, ReactNode> = {
  sparkle: (
    <>
      {([[4, 18, 4, 0], [60, 14, 5, 0.4], [62, 46, 3.5, 0.7], [2, 48, 3, 0.2], [50, 2, 3, 0.9]] as const).map(([x, y, r, delay]) => (
        <Star key={x} x={x} y={y} r={r} delay={delay} />
      ))}
    </>
  ),
  bubbles: (
    <>
      {([[4, 50, 3, 0], [58, 54, 4, 0.6], [14, 58, 2.4, 1.2], [62, 40, 2.6, 1.7]] as const).map(([x, y, r, delay]) => (
        <circle key={x} data-wear="rise" style={{ animationDelay: `${delay}s` }} cx={x} cy={y} r={r} fill="rgba(160,225,255,.5)" stroke="#5db8ff" strokeWidth="1" />
      ))}
    </>
  ),
};

/** Where the galaxy skin's stars sit on the body. */
export const SKIN_STARS = [[16, 28], [26, 22], [44, 26], [50, 40], [14, 48], [36, 52], [40, 33]] as const;
