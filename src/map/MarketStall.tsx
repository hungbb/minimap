// The marketplace's stall in the park on the 2D map: a small link to the /shop page.
import type { CSSProperties } from 'react';
import { theme } from '../styles/theme.ts';
import { Cabinet } from './ArcadeCabinet.tsx';

// The awning's stripes, left to right. The 3D stall (marketStall3d.ts) has the same ones.
export const AWNING = [theme.bubblegum, '#fff8e6', theme.bubblegum, '#fff8e6', theme.bubblegum];

export function MarketStall2D({ x, y, width }: { x: string; y: string; width: number }) {
  return (
    <Cabinet
      as="a"
      href="/shop"
      data-market-stall="2d"
      aria-label="Open the marketplace"
      style={{ left: x, top: y, '--cabinet-width': `${width}px` } as CSSProperties}
    >
      <svg viewBox="0 0 100 160" aria-hidden="true">
        <ellipse cx="50" cy="153" rx="47" ry="6" fill={theme.ink} opacity=".2" />
        <g stroke={theme.ink} strokeWidth="3" strokeLinejoin="round">
          {/* The back wall and the posts. */}
          <path d="M14 60h72v45H14z" fill="#8b6bb0" />
          <path d="M9 50h7v101H9zM84 50h7v101h-7z" fill="#d9a066" />
          {/* On sale: a top hat, a present and a fish for the cat. */}
          <path d="M22 100h22M26 99V82h14v17" fill="#51486f" strokeLinecap="round" />
          <path d="M49 86h16v18H49z" fill={theme.butter} />
          <path d="M57 86v18M57 86c-9-1-7-9 0-2 7-7 9 1 0 2" fill="none" stroke="#e0577f" />
          <path d="M70 97c2-5 7-5 9-1l4-4v10l-4-4c-2 4-7 4-9-1z" fill={theme.sky} strokeWidth="2" />
          {/* The counter. */}
          <path d="M12 110h76v40H12z" fill="#eec08a" />
          <path d="M6 102h88v10H6z" fill="#d9a066" />
          <rect x="23" y="119" width="54" height="23" rx="5" fill={theme.mint} />
          {/* The awning, a scallop to each stripe. */}
          {AWNING.map((colour, i) => (
            <path
              key={i}
              d={`M${14 + i * 14.4} 26h14.4L${22 + i * 18.4} 54a9.2 9 0 0 1-18.4 0z`}
              fill={colour}
              strokeWidth="2.5"
            />
          ))}
        </g>
        <text x="50" y="136" textAnchor="middle" fontFamily="sans-serif" fontSize="16" fontWeight="900" fill={theme.ink}>
          SHOP
        </text>
      </svg>
    </Cabinet>
  );
}
