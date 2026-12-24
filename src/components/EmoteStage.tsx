// Plays a shop animation on a 2D character: dancing, singing, coughing, feeling sick, throwing
// up a rainbow, or turning into a cat. It wraps the character, moves it, and draws the extras
// (notes, puffs, the rainbow) over it. Nothing plays when the person asks for less motion.
import { useEffect, useState, type ReactNode } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { CatArt } from '../map/OfficeCat2D.tsx';
import { EMOTE_MS } from '../lib/emotes.ts';
import { useReducedMotion } from '../lib/hooks.ts';
import { theme } from '../styles/theme.ts';

const INK = theme.ink;
const BODY_PATH = 'M32 13c15 0 24 13 24 27 0 12-10 18-24 18S8 52 8 40c0-14 9-27 24-27Z';

const MOVES = {
  dance: keyframes`
    0%, 100% { transform: none; }
    10% { transform: translate(-8%, -8%) rotate(-14deg); }
    20% { transform: none; }
    30% { transform: translate(8%, -8%) rotate(14deg); }
    40% { transform: scale(1.12, .84); }
    55% { transform: translateY(-22%) rotate(360deg); }
    70% { transform: rotate(360deg) scale(1.1, .86); }
    80% { transform: translate(-6%, -6%) rotate(346deg); }
    90% { transform: translate(6%, -6%) rotate(374deg); }
  `,
  sing: keyframes`
    0%, 100% { transform: none; }
    10%, 30%, 50%, 70%, 90% { transform: scale(.96, 1.07); }
    20%, 40%, 60%, 80% { transform: scale(1.03, .96); }
  `,
  vomit: keyframes`
    0%, 100% { transform: none; }
    8% { transform: scale(1.08, .9); }
    16% { transform: scale(.94, 1.08); }
    26%, 84% { transform: rotate(16deg); }
  `,
  cough: keyframes`
    0%, 25%, 50%, 75%, 100% { transform: none; }
    8%, 33%, 58%, 83% { transform: translate(5%, 3%) rotate(9deg) scale(1.04, .94); }
  `,
  sick: keyframes`
    0%, 100% { transform: none; }
    5%, 15%, 25%, 35%, 45%, 55%, 65%, 75%, 85%, 95% { transform: translateX(-2%); }
    10%, 20%, 30%, 40%, 50%, 60%, 70%, 80%, 90% { transform: translateX(2%); }
  `,
  transform: keyframes`
    0%, 100% { transform: none; }
    12% { transform: scale(0) rotate(540deg); }
    13% { transform: scale(0) rotate(-360deg); }
    25%, 74% { transform: none; }
    86% { transform: scale(0) rotate(540deg); }
    87% { transform: scale(0) rotate(-360deg); }
  `,
};

const noteUp = keyframes`
  from { opacity: 0; }
  10% { opacity: 1; }
  to { opacity: 0; transform: translate(8px, -30px) rotate(20deg); }
`;
const gush = keyframes`
  0%, 26% { stroke-dashoffset: 40; opacity: 1; }
  45%, 84% { stroke-dashoffset: 0; opacity: 1; }
  100% { stroke-dashoffset: 0; opacity: 0; }
`;
const puff = keyframes`
  0% { opacity: 0; transform: scale(.4); }
  20% { opacity: .9; }
  100% { opacity: 0; transform: translate(10px, -3px) scale(1.6); }
`;
const drip = keyframes`
  from { opacity: 1; transform: translateY(-3px); }
  to { opacity: 0; transform: translateY(10px); }
`;
const swap = keyframes`
  0%, 12.5% { opacity: 0; }
  13%, 86% { opacity: 1; }
  86.5%, 100% { opacity: 0; }
`;
const swapOut = keyframes`
  0%, 12.5% { opacity: 1; }
  13%, 86% { opacity: 0; }
  86.5%, 100% { opacity: 1; }
`;

const Actor = styled.div<{ $anim: keyof typeof MOVES | null; $ms: number }>`
  position: relative;
  width: 100%;
  height: 100%;
  transform-origin: 50% 100%;
  ${({ $anim, $ms }) =>
    $anim &&
    css`
      animation: ${MOVES[$anim]} ${$ms}ms ease-in-out;
      ${$anim === 'transform' &&
      css`
        > [data-emote-self] { animation: ${swapOut} ${$ms}ms linear; }
      `}
    `}
`;

const Extras = styled.svg<{ $ms: number }>`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;

  [data-fx='note'] { opacity: 0; animation: ${noteUp} 1.5s ease-out forwards; }
  [data-fx='gush'] { stroke-dasharray: 40; stroke-dashoffset: 40; animation: ${gush} ${({ $ms }) => $ms}ms ease-out forwards; }
  [data-fx='puff'] { opacity: 0; transform-box: fill-box; transform-origin: 50% 50%; animation: ${puff} .47s ease-out 4; }
  [data-fx='drip'] { animation: ${drip} .7s ease-in 4; }
`;

const AsCat = styled.div<{ $ms: number }>`
  position: absolute;
  inset: 8% 0 0;
  opacity: 0;
  animation: ${swap} ${({ $ms }) => $ms}ms linear;

  svg { width: 100%; height: 100%; }
`;

const GREEN = <path d={BODY_PATH} fill="#6fbf3a" opacity=".4" />;

function notes(color: string, places: [string, number, number, number][]) {
  return places.map(([text, x, y, delay]) => (
    <text key={`${x}-${y}`} data-fx="note" style={{ animationDelay: `${delay}s` }} x={x} y={y} fontSize="12" fill={color}>{text}</text>
  ));
}

function extras(anim: string): ReactNode {
  switch (anim) {
    case 'dance':
      return notes('#ff5d9e', [['♪', 2, 20, 0], ['♫', 56, 16, 0.5], ['♪', 60, 40, 1]]);
    case 'sing':
      return (
        <>
          <ellipse cx="32" cy="43.5" rx="3.6" ry="4.4" fill={INK} />
          <ellipse cx="32" cy="45.5" rx="2" ry="1.6" fill="#ff7b9c" />
          {notes('#6b4fd8', [['♪', 50, 30, 0], ['♫', 56, 24, 0.6], ['♪', 48, 22, 1.2], ['♬', 58, 34, 1.8]])}
        </>
      );
    case 'vomit':
      return (
        <>
          {GREEN}
          <ellipse cx="32" cy="44" rx="4" ry="3" fill={INK} />
          {['#e5383b', '#ffd23f', '#3fa34d', '#2f6bff', '#8e5bd6'].map((color, i) => (
            <path key={color} data-fx="gush" d={`M${34 + i * 0.3} ${44 + i * 1.2}q${16 - i * 1.5} 0 ${18 - i * 2} 22`} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
          ))}
        </>
      );
    case 'cough':
      return (
        <>
          <circle cx="32" cy="43.5" r="2.6" fill={INK} />
          <path d="M19.5 33l6 2M44.5 33l-6 2" stroke={INK} strokeWidth="2" strokeLinecap="round" />
          {[0, 1, 2].map((i) => (
            <circle key={i} data-fx="puff" style={{ animationDelay: `${i * 0.08}s` }} cx={48 + i * 5} cy={42 - i * 3} r={3 + i} fill="#dfe7f2" stroke={INK} strokeWidth=".8" />
          ))}
        </>
      );
    case 'sick':
      return (
        <>
          {GREEN}
          <path d="M34 43l12 6" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M34 43l12 6" stroke={INK} strokeWidth=".6" />
          <circle cx="46.5" cy="49.2" r="2" fill="#e5383b" stroke={INK} strokeWidth=".6" />
          <path d="M19 31l7 1.5M45 31l-7 1.5" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
          {[[12, 26], [52, 24]].map(([x, y], i) => (
            <path key={x} data-fx="drip" style={{ animationDelay: `${i * 0.3}s` }} d={`M${x} ${y}q-2.4 4 0 5 2.4-1 0-5Z`} fill="#8fddf5" stroke={INK} strokeWidth=".6" />
          ))}
        </>
      );
    default:
      return null;
  }
}

interface EmoteStageProps {
  /** The animation this character owns, or null. */
  anim: string | null;
  /** Plays the animation each time this number changes. Zero plays nothing. */
  play: number;
  children: ReactNode;
}

export function EmoteStage({ anim, play, children }: EmoteStageProps) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState<{ anim: string; run: number } | null>(null);

  useEffect(() => {
    if (!play || !anim || !EMOTE_MS[anim] || reduced) return;
    setActive({ anim, run: play });
    const timer = setTimeout(() => setActive(null), EMOTE_MS[anim]);
    return () => clearTimeout(timer);
  }, [play, anim, reduced]);

  const ms = active ? (EMOTE_MS[active.anim] ?? 0) : 0;
  return (
    // A new key starts the animation again when it is played twice in a row.
    <Actor key={active?.run ?? 0} $anim={(active?.anim as keyof typeof MOVES | undefined) ?? null} $ms={ms} data-emote={active?.anim}>
      <div data-emote-self style={{ width: '100%', height: '100%' }}>{children}</div>
      {active && active.anim !== 'transform' && (
        <Extras viewBox="0 0 64 62" $ms={ms} aria-hidden="true">{extras(active.anim)}</Extras>
      )}
      {active?.anim === 'transform' && (
        <AsCat $ms={ms}><CatArt mood="happy" /></AsCat>
      )}
    </Actor>
  );
}
