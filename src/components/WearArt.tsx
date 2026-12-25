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
  kendo: (
    <g stroke={INK} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 35Q6 4 32 4T55 35L61 43L52 48L49 28Q32 17 15 28L12 48 3 43Z" fill="#394f7a" />
      <path d="M13 32Q14 19 32 19T51 32L49 41Q32 50 15 41Z" fill="none" stroke="#ac363f" strokeWidth="2.7" />
      <path d="M16 28H48M14 32H50M15 40H49M18 43H46M29 22V44M35 22V44M21 24V32M43 24V32" fill="none" stroke="#7887a7" strokeWidth="1.5" />
      <path d="M26 9q6-3 13 0" stroke="#8095af" fill="none" strokeWidth="2" />
    </g>
  ),
  courier: (
    <g stroke={INK} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 25Q11 6 32 6T55 25L53 34H49L46 25H18L15 34H11Z" fill="#32c9a4" />
      <path d="M32 8v12" stroke="white" strokeWidth="5" />
      <rect x="13" y="16" width="38" height="10" rx="4" fill="#b5ebff" strokeWidth="2.3" />
      <path d="M19 22l3-3m3 3 3-3" stroke="white" strokeWidth="2" />
    </g>
  ),
  sleepmask: (
    <g stroke={INK} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 24Q9 11 23 11H41Q55 11 52 24Q48 33 39 28L32 24L25 28Q16 33 12 24Z" fill="#bc9bfa" />
      <path d="M18 19q4 5 9 0m10 0q4 5 9 0" fill="none" strokeWidth="2" />
    </g>
  ),
  chef: (
    <g stroke={INK} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 17Q2 12 10 2Q13-2 21 0Q32-13 43 0Q58-2 57 9Q57 15 50 17V24H14Z" fill="#fffefa" />
      <path d="M15 19H49" stroke="#f65859" strokeWidth="4" />
    </g>
  ),
  straw: (
    <g stroke={INK} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 22L18 7Q32 1 46 7L50 22Z" fill="#ffce72" />
      <path d="M16 16H48" stroke="#ce873a" strokeWidth="1.7" />
      <ellipse cx="32" cy="23" rx="30" ry="5" fill="#ffda82" />
      <path d="M47 19l-6-5v10l6-4 7 4v-9Z" fill="#ff695d" strokeWidth="1.8" />
    </g>
  ),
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

// The premium wings are drawn once, for the right, from a hinge at (0, 0), and mirrored.
function BothSides({ children }: { children: ReactNode }) {
  return (
    <>
      <g transform="translate(47 37)">{children}</g>
      <g transform="translate(17 37) scale(-1 1)">{children}</g>
    </>
  );
}

// Each feather's angle and length, the longest row at the back.
const FEATHERS = [
  { fill: '#fff', edge: '#f5b93a', width: 3.2, row: [[82, 15], [62, 17], [42, 19], [22, 21], [2, 22], [-18, 23], [-36, 24]] },
  { fill: '#fff6dc', edge: '#e3c07a', width: 2.8, row: [[72, 10], [48, 12], [24, 14], [0, 15], [-24, 16]] },
  { fill: '#fff', edge: '#c9c4ec', width: 2.5, row: [[60, 6], [30, 8], [0, 9], [-26, 10]] },
] as const;

const ANGEL_WING = (
  <g data-wear="beat">
    {FEATHERS.map(({ fill, edge, width, row }) =>
      row.map(([angle, length]) => (
        <path
          key={`${edge}${angle}`}
          transform={`rotate(${angle})`}
          d={`M0 0Q${length * 0.7} ${-width * 1.5} ${length} ${-width * 0.4}Q${length + 1.5} ${width} ${length * 0.75} ${width}Q${length * 0.4} ${width} 0 0Z`}
          fill={fill}
          stroke={edge}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )),
    )}
  </g>
);

// Star dust beside the feather tips: x, y, size, and whether it is the blue kind.
const STAR_DUST = [[24, -10, 3.4, 0], [19, 3, 2.2, 1], [25, 5, 2.6, 0], [15, 12, 3, 0], [22, 13, 2, 1], [27, -3, 1.8, 1]] as const;

const FOREWING = 'M0 0C3-9 11-17 19-17C24-17 22-12 20-9C19-5 18-3 15-1C11 1 5 1 0 0Z';
const HINDWING = 'M0 0C5-1 13-2 16 1C18 4 16 8 13 10C13 11 14 13 13 14C11 15 10 12 9 11C5 10 1 5 0 0Z';
// Bands of color from the edge to the root, as each smaller copy covers the middle of the last.
const BANDS = [[0.9, '#43c3ff'], [0.76, '#a267ff'], [0.56, '#ff6fc0'], [0.3, '#ffcf6b']] as const;

const BUTTERFLY_WING = (
  <g data-wear="flutter">
    {[HINDWING, FOREWING].map((shape) => (
      <g key={shape}>
        <path d={shape} fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        {BANDS.map(([size, color]) => (
          <path key={color} d={shape} transform={`scale(${size})`} fill={color} />
        ))}
      </g>
    ))}
    <path d="M0 0Q7-10 17-14M0 0Q9-7 18-9M0 0Q8-3 16-4M0 0Q8 1 14 4M0 0Q6 4 10 9" fill="none" stroke={INK} strokeWidth=".7" />
    {[[13, -9.5, 2.3], [10, 5, 2]].map(([x, y, r]) => (
      <g key={x}>
        <circle cx={x} cy={y} r={r} fill={GOLD} stroke={INK} strokeWidth=".8" />
        <circle cx={x} cy={y} r={r! * 0.45} fill="#43c3ff" />
      </g>
    ))}
    {[[20.3, -14.6], [20.2, -11.6], [18.6, -7.6], [17, -4], [16, 4], [14, 7.6]].map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r=".7" fill="#fff3b0" />
    ))}
  </g>
);

// Grains of pollen beside the wings: x, y, size.
const POLLEN = [[24, -8, 1.6], [21, 1, 1.1], [26, 2, 1.3], [19, 9, 1.7], [24, 11, 1], [16, 16, 1.2], [27, -14, 1]] as const;

/** Things on the back, drawn behind the body. */
export const BACK_ART: Record<string, ReactNode> = {
  shinai: (
    <g stroke={INK} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      <g transform="rotate(46 32 37)">
        <rect x="29" y="-4" width="6" height="80" rx="2" fill="#efb868" />
        <rect x="29" y="-6" width="6" height="18" rx="2" fill="#fff8ed" />
        <path d="M30-2h4m-4 4h4m-4 4h4" stroke="#9f9cb4" strokeWidth="1.5" />
        <rect x="23" y="6" width="18" height="4" rx="2" fill="#b3673c" />
        <path d="M30 69h4" stroke="#fff3d2" />
      </g>
    </g>
  ),
  boba: (
    <g stroke={INK} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="-1" y="27" width="66" height="29" rx="5" fill="#189783" />
      <path d="M0 47h64" stroke="#aaffaf" />
      {[0, 49].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <path d="M6 26L2 13" stroke="#f84e8a" strokeWidth="3" />
          <path d="M0 23h15l-2 16H2Z" fill="#fcc47b" strokeWidth="2" />
          <path d="M-1 23h17" strokeWidth="4" />
          <path d="M4 35h1m3 0h1" strokeWidth="2" />
        </g>
      ))}
    </g>
  ),
  fish: (
    <g stroke={INK} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 30Q-7 34-5 44T10 55L54 51L68 58L65 44L70 32L54 37Z" fill="#ffac62" />
      <circle cx="2" cy="41" r="1.6" fill={INK} stroke="none" />
      <path d="M-3 47h5m59-4 4-2m-5 5 4 2" fill="none" strokeWidth="1.5" />
    </g>
  ),
  pan: (
    <g stroke={INK} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      <g transform="rotate(26 32 40)">
        <rect x="14" y="36" width="56" height="7" rx="3" fill="#ce784d" />
        <path d="M49 36v7" />
        <circle cx="11" cy="40" r="17" fill="#768299" />
        <circle cx="11" cy="40" r="12" fill="#49546e" />
        <path d="M4 41q0-6 5-7" stroke="#bec5d7" fill="none" strokeWidth="2" />
      </g>
    </g>
  ),
  duck: (
    <g stroke={INK} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 39Q-3 25 8 21Q20 17 21 40H56L68 32Q70 49 58 53H10Q-3 49 1 39Z" fill="#ffd444" />
      <circle cx="5" cy="30" r="10" fill="#ffdc51" />
      <path d="M1 31v1" />
      <path d="M0 34h-8q0 6 9 4" strokeWidth="2" fill="#ff9040" />
    </g>
  ),
  cape: <path d="M14 30 3 59q29 7 58 0L50 30Z" fill="#e5383b" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />,
  wings: (
    <>
      <path d="M11 36C-6 20-7 40 0 47c4 4 9 2 11-1Z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M53 36c17-16 18 4 11 11-4 4-9 2-11-1Z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M2 38q4 2 8 1M62 38q-4 2-8 1" fill="none" stroke={INK} strokeWidth="1" />
    </>
  ),
  angelpremium: (
    <BothSides>
      {ANGEL_WING}
      {STAR_DUST.map(([x, y, size, blue], i) => (
        <path
          key={i}
          data-wear="shed"
          style={{ animationDelay: `${i * -0.75}s` }}
          d={`M${x} ${y - size}Q${x} ${y} ${x + size} ${y}Q${x} ${y} ${x} ${y + size}Q${x} ${y} ${x - size} ${y}Q${x} ${y} ${x} ${y - size}Z`}
          fill={blue ? '#8fa8ff' : '#ffb300'}
          stroke={blue ? '#8fa8ff' : '#ffb300'}
          strokeWidth=".5"
        />
      ))}
    </BothSides>
  ),
  butterflypremium: (
    <BothSides>
      <g transform="scale(1.22)">{BUTTERFLY_WING}</g>
      {POLLEN.map(([x, y, r], i) => (
        <circle key={i} data-wear="pollen" style={{ animationDelay: `${i * -1.1}s` }} cx={x} cy={y} r={r} fill={i % 2 ? '#ff9320' : '#ffc21a'} />
      ))}
    </BothSides>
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
