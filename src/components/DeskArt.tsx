// The 2D office desk and what people put on it from the shop: a computer, food, a drink and a
// gadget. The desk is a 66 by 22 drawing with its top edge at y = 9, and things stand on it above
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

// The new drawings use the same 100-unit canvas in the shop and on the map.
const PLACEMENT = {
  meal: 'translate(23 -3.6) scale(.2 .17)',
  drink: 'translate(9.6 -3.2) scale(.16)',
  gadget: 'translate(-3.25 -3.5) scale(.165)',
};

function DeskIcon({ slot, children }: { slot: keyof typeof PLACEMENT; children: ReactNode }) {
  return (
    <g transform={PLACEMENT[slot]} stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </g>
  );
}

// These dishes share a plate in a 100-unit drawing, scaled down to fit the food slot.
function Plate({ rim = '#a8bce7' }: { rim?: string }) {
  return (
    <>
      <path d="M5 60Q8 83 50 83T95 60" fill={rim} />
      <ellipse cx="50" cy="59" rx="45" ry="17" fill="#fff" />
      <ellipse cx="50" cy="59" rx="36" ry="11" fill="#d9e8fc" stroke="none" />
    </>
  );
}

const MEALS: Record<string, ReactNode> = {
  squid: (
    <DeskIcon slot="meal">
      <Plate />
      <path data-wear="steam" d="M40 25q-5-4 0-8t0-8m13 14q-5-4 0-8" fill="none" stroke="#7899bd" strokeWidth="3" />
      <g fill="none" stroke="#a44936" strokeWidth="5">
        <path d="M60 43q11-15 15-8t10-2M60 46q11-6 16 0t12-4M60 49q9-2 13 6t9 0" />
      </g>
      <path d="M14 54Q25 31 56 34Q68 37 63 51Q53 63 14 54Z" fill="#ff984a" />
      <path d="M20 50q9-10 18-11" fill="none" stroke="#ffda87" strokeWidth="4" />
      <path d="M30 44l7 9m3-13 8 12m2-13 7 8" stroke="#9d4b29" strokeWidth="3" />
      <path d="M13 62l14-8 6 12q-14 7-20-4Z" fill="#bfea79" />
      <path d="M25 58l-3 7" stroke="white" strokeWidth="2" />
      <path d="M56 62q1 13 13 13t13-13" fill="#ffecc6" />
      <ellipse cx="69" cy="62" rx="13" ry="5.5" fill="#ed4734" />
    </DeskIcon>
  ),
  fruit: (
    <DeskIcon slot="meal">
      <Plate />
      <path d="M11 49L36 19l16 38Q23 72 11 49Z" fill="#72cf85" />
      <path d="M15 45L36 19l13 32Q28 62 15 45Z" fill="#ff6175" />
      <path d="M30 38l1 2m6 4 1 2m-14-2 1 2" strokeWidth="3" />
      <path d="M37 58Q44 38 56 34L71 48 54 62Z" fill="#ffca3a" />
      <path d="M49 50l7-7" stroke="#fff5b7" />
      <path d="M69 36Q66 21 81 24Q83 35 69 36Z" fill="#54c586" />
      <g fill="#a28aea">
        <circle cx="66" cy="42" r="8" />
        <circle cx="81" cy="43" r="8" />
        <circle cx="72" cy="55" r="9" />
      </g>
      <g transform="rotate(-6 55 70)" strokeWidth="3">
        <path d="M22 65h38v9H35Q25 74 22 65Z" fill="#bdcde3" />
        <rect x="57" y="64" width="26" height="11" rx="4" fill="#55d5bc" />
      </g>
    </DeskIcon>
  ),
  noodles: (
    <DeskIcon slot="meal">
      <path fill="#c7cbe4" d="M21 42Q7 12 41 14T76 43Z" />
      <path d="M29 32l7-10m5 10 7-10" stroke="white" strokeWidth="3" />
      <path fill="#ff5854" d="M18 42L28 78Q49 88 72 78L82 42Z" />
      <path fill="#ffe99a" stroke="none" d="M24 56Q35 64 76 55L73 66Q44 75 27 65Z" />
      <ellipse cx="50" cy="42" rx="32" ry="10" fill="#ffc751" />
      <path stroke="#d98422" fill="none" strokeWidth="3" d="M24 41q3-5 7 0t8 0 8 0m-16 4q5-3 10 1t10-1" />
      <ellipse cx="58" cy="39" rx="12" ry="9" fill="white" strokeWidth="2.5" />
      <circle cx="58" cy="39" r="5" fill="#ff9226" stroke="none" />
      <path stroke="#823f29" strokeWidth="3.4" d="M12 39L85 20M14 46L87 26" />
    </DeskIcon>
  ),
  rice: (
    <DeskIcon slot="meal">
      <path d="M7 49L22 22L57 40L73 24L94 57L60 82L23 77Z" fill="#46ad72" />
      <path d="M15 47Q28 25 46 33Q55 22 72 36Q92 44 83 64L31 73Z" fill="#fffae3" />
      <g fill="#ea5b55" strokeWidth="3" transform="rotate(-22 50 50)">
        <ellipse cx="33" cy="47" rx="10" ry="8" />
        <ellipse cx="49" cy="47" rx="10" ry="8" />
        <ellipse cx="65" cy="47" rx="10" ry="8" />
        <path d="M32 45h2m15 0h2m14 0h2" stroke="#ffb993" />
      </g>
      <path fill="#88db67" d="M6 47L49 68L93 50L77 78L29 82Z" />
      <path d="M29 66l8 9m36-9-8 8" stroke="#42835e" strokeWidth="3" />
    </DeskIcon>
  ),
  ricepaper: (
    <DeskIcon slot="meal">
      <path d="M13 23l32 6 39-9-7 22 9 34-32 7-39-5 6-38Z" fill="#e9f9fe" />
      <path d="M55 54L67 9m-4 45L79 11" stroke="#97532a" strokeWidth="4" />
      <path d="M24 39L44 45L74 36L82 74L55 80L19 75Z" fill="#ff9b4c" stroke="none" />
      <path d="M30 49l25 17m-14 2 23-22M49 73l24-12M29 63l15-11" stroke="#ffe263" strokeWidth="5" />
      <path d="M32 53q-8-10 2-16 8 5-2 16m19 3q8-15 17-8-3 9-17 8" fill="#46ad72" strokeWidth="2.5" />
      <circle cx="35" cy="64" r="9" fill="#fff9df" strokeWidth="3" />
      <circle cx="67" cy="60" r="8" fill="#fff9df" strokeWidth="3" />
    </DeskIcon>
  ),
  snails: (
    <DeskIcon slot="meal">
      <Plate rim="#59c9d9" />
      <path d="M21 48Q4 22 30 30L40 48M55 43Q65 16 80 25L74 42" fill="#58cb70" strokeWidth="3" />
      <g fill="#d58d52" strokeWidth="3">
        <path d="M17 51L19 29L39 42C53 62 20 73 17 51Z" />
        <path d="M42 47L49 18L63 42C70 64 37 66 42 47Z" />
        <path d="M61 49L83 32L81 57C75 72 53 64 61 49Z" />
      </g>
      <path d="M33 51a6 6 0 1 0-6 6q6 0 2-6m29-7a6 6 0 1 0-6 6q6 0 2-6m23 8a6 6 0 1 0-6 6q6 0 2-6" strokeWidth="3" fill="none" />
      <path d="M41 65q8-9 16 0" stroke="#ff493d" strokeWidth="5" />
    </DeskIcon>
  ),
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
  boba: (
    <DeskIcon slot="drink">
      <path d="M46 33L60 6h10L55 36" fill="#ff90be" />
      <path d="M24 33l7 49q19 8 38 0l7-49Z" fill="#edb36c" />
      <path d="M31 76q20 7 38 0l-1 6q-19 7-36 0Z" fill="#c38855" stroke="none" />
      <path d="M34 44l2 14" stroke="#ffefd9" strokeWidth="5" />
      <rect x="20" y="26" width="60" height="12" rx="6" fill="#fffefa" />
      <g fill="#39294b" stroke="none">
        <circle cx="40" cy="72" r="5" />
        <circle cx="51" cy="74" r="5" />
        <circle cx="62" cy="71" r="5" />
        <circle cx="56" cy="63" r="4" />
        <circle cx="45" cy="62" r="4" />
      </g>
    </DeskIcon>
  ),
  energy: (
    <DeskIcon slot="drink">
      <rect x="26" y="19" width="48" height="66" rx="9" fill="#ffce36" />
      <path d="M33 32v30" stroke="#fff09c" />
      <path d="M27 76q23 6 46 0v4q-23 10-46 0Z" fill="#c0cfdd" strokeWidth="3" />
      <ellipse cx="50" cy="20" rx="24" ry="7.5" fill="#e1e8ed" />
      <ellipse cx="53" cy="20" rx="6" ry="3" fill="none" strokeWidth="2.5" />
      <path d="M51 32L36 56h13l-6 16 23-25H53l9-15Z" fill="#f64a32" strokeWidth="2.8" />
    </DeskIcon>
  ),
  icedtea: (
    <DeskIcon slot="drink">
      <rect x="57" y="34" width="31" height="36" rx="7" fill="none" strokeWidth="10" />
      <rect x="57" y="34" width="31" height="36" rx="7" fill="none" stroke="#48c4d3" strokeWidth="4" />
      <path d="M16 26H71L66 80Q43 88 21 80Z" fill="#52cbd9" />
      <path d="M21 38h45l-4 36q-18 7-37 0Z" fill="#9ed677" stroke="none" />
      <ellipse cx="44" cy="26" rx="28" ry="8" fill="#c9d972" />
      <g fill="#f6ffff" strokeWidth="3">
        <rect x="23" y="15" width="17" height="17" rx="4" transform="rotate(-17 31 23)" />
        <rect x="44" y="19" width="17" height="17" rx="4" transform="rotate(14 53 26)" />
      </g>
      <path d="M28 44l2 20" stroke="#e8faff" strokeWidth="4" />
    </DeskIcon>
  ),
  coffee: (
    <DeskIcon slot="drink">
      <path d="M26 36H74L69 81Q50 88 31 81Z" fill="#ecfaff" />
      <path fill="#fff0bc" stroke="none" d="M31 58h38l-2 21q-17 6-34 0Z" />
      <path d="M31 56q19 3 38 0l-1 14q-20 4-36 0Z" fill="#743c28" stroke="none" />
      <path data-wear="drop" d="M50 39q-10 12 0 13 10-1 0-13" stroke="none" fill="#532814" />
      <rect x="42" y="8" width="16" height="11" rx="4" fill="#acb6cb" />
      <rect x="22" y="15" width="56" height="22" rx="4" fill="#bdc9dd" />
      <path d="M18 15h64M14 37h72" strokeWidth="6" />
      <path d="M31 22v8m7-8v8" stroke="#fff" strokeWidth="3" />
    </DeskIcon>
  ),
  kumquat: (
    <DeskIcon slot="drink">
      <path d="M46 37L66 8" strokeWidth="10" />
      <path d="M46 37L66 8" stroke="#fff" strokeWidth="5" />
      <path d="M46 37L66 8" stroke="#f54c55" strokeWidth="5" strokeDasharray="5 6" />
      <path d="M22 28H78L70 81Q50 87 30 81Z" fill="#ffbb40" />
      <rect x="20" y="24" width="60" height="8" rx="4" fill="#fffefa" strokeWidth="3" />
      <g stroke="#418849" fill="#e9ff80">
        <circle cx="42" cy="48" r="12" />
        <circle cx="57" cy="65" r="11" />
      </g>
      <path d="M42 38v20m-10-10h20m5 8v18m-9-9h18" stroke="white" strokeWidth="2" />
    </DeskIcon>
  ),
  coconut: (
    <DeskIcon slot="drink">
      <path d="M43 45L32 16H17" fill="none" strokeWidth="9" />
      <path d="M43 45L32 16H17" fill="none" stroke="#ffe15d" strokeWidth="4" />
      <path d="M56 45L68 13" strokeWidth="3" />
      <path d="M44 19Q69-9 89 32Z" fill="#ff80ac" strokeWidth="3" />
      <path d="M60 21l10-11 3 15" fill="#ffc2d7" strokeWidth="2" />
      <path d="M29 36H69Q93 58 71 80Q51 89 29 80Q7 56 29 36Z" fill="#7bd070" />
      <path d="M24 42L37 30H63L76 42Q54 53 24 42Z" fill="#fff9dc" strokeWidth="3" />
      <path d="M32 53q-4 11 3 16" stroke="#caff9d" fill="none" />
    </DeskIcon>
  ),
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
  painrelief: (
    <DeskIcon slot="gadget">
      <g transform="rotate(-8 45 46)">
        <rect x="10" y="24" width="65" height="45" rx="5" fill="#fff" />
        <path d="M12 45l61-13v15L12 60Z" stroke="none" fill="#4179d4" />
        <path d="M19 33h20" stroke="#add4ff" />
      </g>
      <g transform="rotate(10 65 65)">
        <rect x="42" y="46" width="49" height="35" rx="5" fill="#becde5" />
        <g strokeWidth="2" fill="white">
          <circle cx="52" cy="56" r="5" />
          <circle cx="66" cy="56" r="5" />
          <circle cx="80" cy="56" r="5" />
          <circle cx="52" cy="70" r="5" />
          <circle cx="66" cy="70" r="5" />
          <circle cx="80" cy="70" r="5" />
        </g>
      </g>
    </DeskIcon>
  ),
  cigarettes: (
    <DeskIcon slot="gadget">
      <path d="M27 38V14l45-4v26Z" fill="#8c6558" />
      <g fill="#e2a767" strokeWidth="3">
        <rect x="34" y="21" width="12" height="26" rx="3" />
        <rect x="50" y="18" width="12" height="29" rx="3" />
      </g>
      <rect x="25" y="34" width="50" height="51" rx="5" fill="#f6ebd0" />
      <path d="M26 36h48v16L51 62 26 52Z" fill="#916659" />
      <path d="M39 72h22" stroke="#b6a397" strokeWidth="4" />
    </DeskIcon>
  ),
  pig: (
    <DeskIcon slot="gadget">
      <path d="M78 63q16 1 14-10t-7 0q0 6 11 1" strokeWidth="4" fill="none" />
      <g fill="#ff9eb8">
        <rect x="25" y="67" width="14" height="17" rx="6" />
        <rect x="57" y="67" width="14" height="17" rx="6" />
        <path d="M12 55Q12 21 44 21Q80 21 81 56Q82 78 46 78T12 55Z" />
        <path data-wear="wiggle" d="M14 37Q7 4 32 23l-8 12Z" />
        <path d="M58 23Q84 4 76 38l-11-3Z" />
      </g>
      <path d="M32 30q6-4 13-3" stroke="#ffdae3" fill="none" />
      <g data-wear="blink" fill={INK} stroke="none">
        <ellipse cx="27" cy="47" rx="3" ry="4.6" />
        <ellipse cx="61" cy="47" rx="3" ry="4.6" />
      </g>
      <path d="M21 56h5m36 0h5" stroke="#ee6089" strokeWidth="5" />
      <ellipse cx="44" cy="60" rx="14" ry="10" fill="#ff7396" strokeWidth="3" />
      <path d="M39 58v4m10-4v4" strokeWidth="3" />
    </DeskIcon>
  ),
  oil: (
    <DeskIcon slot="gadget">
      <path d="M37 26H63L65 33Q76 34 76 42V77Q76 84 68 84H32Q24 84 24 77V42Q24 34 35 33Z" fill="#199972" />
      <rect x="32" y="12" width="36" height="17" rx="4" fill="#fffffa" />
      <path d="M41 17v7m9-7v7m9-7v7" strokeWidth="2" stroke="#8f92ad" />
      <rect x="26" y="45" width="48" height="29" rx="3" fill="#ffdc60" strokeWidth="3" />
      <path d="M41 67Q34 51 61 51Q62 68 41 67Z" fill="#53bb6a" strokeWidth="2.5" />
      <path d="M38 69l13-11" strokeWidth="2.5" />
    </DeskIcon>
  ),
  chicken: (
    <DeskIcon slot="gadget">
      <path d="M28 78L21 84m44-6 8 6" strokeWidth="6" />
      <path d="M35 54Q10 51 21 68Q25 83 47 81Q66 84 74 70Q83 53 63 57Z" fill="#ffcf36" />
      <g data-wear="bob">
        <path d="M36 64L37 41Q16 30 32 19Q29 9 38 11Q43 1 49 12Q60 4 59 19Q78 30 58 42L60 64" fill="#ffda43" />
        <path d="M32 17q-4-13 6-7 6-11 11 1 13-9 10 6Z" fill="#ff5642" strokeWidth="3" />
        <g fill="white" strokeWidth="3">
          <circle cx="37" cy="26" r="9" />
          <circle cx="56" cy="26" r="9" />
        </g>
        <path d="M40 26v1m13-1v1" strokeWidth="5" />
        <ellipse cx="47" cy="42" rx="11" ry="13" fill="#ff6b43" strokeWidth="3" />
        <ellipse cx="47" cy="42" rx="5" ry="8" fill="#672234" stroke="none" />
      </g>
      <path d="M31 65l8 5m23-4-7 5" strokeWidth="3" />
    </DeskIcon>
  ),
  speaker: (
    <DeskIcon slot="gadget">
      <path d="M43 42v37" strokeWidth="11" />
      <rect x="18" y="71" width="52" height="12" rx="5" fill="#4dd0b4" />
      <g transform="rotate(-10 43 40)">
        <path d="M14 29H35L67 11V63L35 49H14Z" fill="#bec9dd" />
        <rect x="8" y="28" width="24" height="23" rx="5" fill="#6f82aa" />
        <ellipse cx="66" cy="37" rx="12" ry="27" fill="#fff" />
        <ellipse cx="66" cy="37" rx="6" ry="15" fill="#536881" strokeWidth="2" />
        <path data-wear="sound" d="M84 30l8-6m-7 17 9 3" stroke="#e08820" strokeWidth="5" />
      </g>
    </DeskIcon>
  ),
  crab: (
    <DeskIcon slot="gadget">
      <path d="M31 62L13 55L6 65m25 3L14 69L9 78m61-16 17-7 7 10m-24 4 16 1 6 9" fill="none" />
      <g transform="rotate(-9 22 34)">
        <path d="M9 10H31L41 21V48H9Z" fill="white" strokeWidth="3" />
        <path d="M30 11v11h10M16 29h16m-16 7h10" strokeWidth="2.5" />
      </g>
      <path d="M32 56Q7 53 9 35L21 43L27 32Q38 36 32 56Z" fill="#ff7056" strokeWidth="3" />
      <path data-wear="wave" d="M68 55Q60 31 76 23L81 36L92 25Q103 48 68 55Z" fill="#ff7056" />
      <ellipse cx="50" cy="63" rx="30" ry="19" fill="#ff7155" />
      <g fill="white" strokeWidth="3">
        <circle cx="40" cy="43" r="9" />
        <circle cx="59" cy="43" r="9" />
      </g>
      <path d="M41 43v1m17-1v1" strokeWidth="5" />
      <path d="M43 61q7 9 14 0" fill="none" strokeWidth="3" />
    </DeskIcon>
  ),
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
