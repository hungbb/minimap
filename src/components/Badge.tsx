// A person's name tag on both maps: their status, their name in the frame they bought, and
// their title banner.
import type { ReactNode } from 'react';
import styled, { css, keyframes } from 'styled-components';
import type { TeamUser } from '../../shared/types.ts';
import { statusKind } from '../lib/look.ts';
import { frameOf, titleOf } from '../lib/shopArt.ts';
import { BallotMark } from './BallotMark.tsx';
import { shownStatus } from '../lib/status.ts';
import { media, theme } from '../styles/theme.ts';
import { DeskSvg, MochiSvg } from './Mochi.tsx';

export type SelectHandler = (username: string, anchor: HTMLElement) => void;

const BadgeButton = styled.button<{ $floating?: boolean; $dimmed?: boolean }>`
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  position: relative;

  ${({ $floating, $dimmed }) => $floating && css`
    pointer-events: auto;
    transition: opacity .25s;
    ${$dimmed && 'opacity: .25;'}
  `}
`;

export const BadgeFigure = styled.span<{ $selected?: boolean }>`
  position: relative;
  display: block;
  width: 52px;
  height: 52px;

  ${MochiSvg} { position: relative; z-index: 1; }
  ${DeskSvg} { z-index: 2; }

  ${({ $selected }) => $selected && css`
    &::before {
      content: '';
      position: absolute;
      inset: -6px;
      border: 3px dashed ${theme.focus};
      border-radius: 50%;
    }
  `}
`;

const shine = keyframes`
  to { background-position: -250% 0; }
`;
const neon = keyframes`
  from { box-shadow: 0 0 3px #19d3ff; }
  to { box-shadow: 0 0 12px 3px #19d3ff, 0 0 22px #ff5df0; }
`;
const run = keyframes`
  to { background-position: 0 0, -300% 0; }
`;
const twinkle = keyframes`
  from { opacity: .2; transform: scale(.6); }
  to { opacity: 1; transform: scale(1.2); }
`;

const GOLD_SHINE = css`
  background: linear-gradient(110deg, #ffd23f 30%, #fff7c9 50%, #ffd23f 70%) 0 0 / 250% 100%;
  animation: ${shine} 2.4s linear infinite;
`;

// The name frames sold in the shop. Their motion stops when the person asks for less.
const FRAMES: Record<string, ReturnType<typeof css>> = {
  pastel: css`
    border-color: #ff7fb0;
    background: #ffe3f0;
  `,
  gold: css`
    border-color: #b8860b;
    ${GOLD_SHINE}
  `,
  neon: css`
    border-color: #19d3ff;
    background: #141033;
    color: #baf3ff;
    animation: ${neon} 1.2s ease-in-out infinite alternate;
  `,
  rainbow: css`
    border-color: transparent;
    background:
      linear-gradient(${theme.paper}, ${theme.paper}) padding-box,
      linear-gradient(90deg, #ff5d5d, #ffd23f, #5ddc7a, #5db8ff, #b57bff, #ff5d5d) border-box;
    background-size: 100% 100%, 300% 100%;
    animation: ${run} 3s linear infinite;
  `,
  stars: css`
    overflow: visible;
    border-color: #6b4fd8;
    background: #241a5e;
    color: #fff;

    &::before, &::after {
      content: '✦';
      position: absolute;
      color: #ffd23f;
      font-size: 12px;
      line-height: 1;
      animation: ${twinkle} 1s ease-in-out infinite alternate;
    }
    &::before { left: -7px; top: -8px; }
    &::after { right: -6px; bottom: -7px; animation-delay: .5s; }
  `,
};

/** A title banner bought in the shop, sitting on top of the name. */
export const BadgeTitle = styled.span<{ $style: 'plain' | 'pink' | 'gold' }>`
  position: relative;
  z-index: 3;
  margin-bottom: -2px;
  padding: 0 7px;
  border: ${theme.thinLine};
  border-radius: 8px 8px 3px 3px;
  background: ${({ $style }) => ($style === 'pink' ? theme.bubblegum : theme.mint)};
  font-size: 11px;
  font-weight: 800;
  line-height: 1.35;
  white-space: nowrap;
  ${({ $style }) => $style === 'gold' && GOLD_SHINE}

  ${media.reducedMotion} { animation: none; }
`;

export const BadgeName = styled.span<{ $selected?: boolean; $me?: boolean; $frame?: string | null }>`
  position: relative;
  z-index: 3;
  max-width: 110px;
  padding: 0 8px;
  overflow: hidden;
  border: ${theme.thinLine};
  border-radius: 10px;
  background: ${({ $selected }) => ($selected ? theme.butter : theme.paper)};
  font-family: ${theme.displayFont};
  font-size: 14px;
  font-weight: 700;
  line-height: 1.35;
  white-space: nowrap;
  text-overflow: ellipsis;
  ${({ $frame, $selected }) => !$selected && $frame && FRAMES[$frame]}

  /* Your own name, so you can find yourself at a glance among everyone else's. A bought frame
     keeps its own colors and gets only the yellow edge. */
  ${({ $me, $frame }) => $me && ($frame
    ? css`outline: 2px solid ${theme.butter};`
    : css`
      background: ${theme.focus};
      color: ${theme.white};
      box-shadow: 0 0 0 2px ${theme.butter};
    `)}

  ${media.reducedMotion} { animation: none; &::before, &::after { animation: none; } }
`;

const BadgeStatus = styled.span`
  max-width: 120px;
  margin-bottom: 2px;
  padding: 0 7px;
  border: ${theme.thinLine};
  border-radius: 10px 10px 10px 2px;
  background: ${theme.butter};
  font-size: 12px;
  font-weight: 800;
  line-height: 1.35;
  white-space: nowrap;
`;

const BadgeTip = styled.span`
  position: absolute;
  bottom: calc(100% + 6px);
  left: 50%;
  z-index: 5;
  display: none;
  width: max-content;
  max-width: 220px;
  padding: 5px 10px;
  transform: translateX(-50%);
  border: ${theme.thinLine};
  border-radius: 10px;
  background: ${theme.ink};
  color: ${theme.paper};
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
  text-align: left;
  white-space: normal;
`;

const BadgeAlert = styled.span<{ $floating?: boolean }>`
  position: absolute;
  top: -2px;
  right: 50%;
  margin-right: -32px;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: ${theme.thinLine};
  border-radius: 50%;
  background: ${theme.bubblegum};
  font-family: ${theme.displayFont};
  font-size: 15px;
  font-weight: 800;
  line-height: 1;

  &:hover ${BadgeTip} { display: block; }

  ${({ $floating }) => $floating && css`
    position: relative;
    top: auto;
    right: auto;
    margin: 0 0 2px;
  `}
`;

interface BadgeProps {
  user: TeamUser;
  figure?: ReactNode;
  /** A badge floating over the 3D scene, rather than part of the 2D map. */
  floating?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  /** Invited to a vote shown on the map, and hasn't voted yet. */
  waiting?: boolean;
  /** The person logged in on this browser: their name stands out so they can find themselves. */
  me?: boolean;
  onSelect: SelectHandler;
}

// A person's name with their status: shown if short, behind a "!" if long.
export function Badge({ user, figure, floating, selected, dimmed, waiting = false, me = false, onSelect }: BadgeProps) {
  const status = shownStatus(user);
  const kind = statusKind(status);
  const title = titleOf(user.wear);
  return (
    <BadgeButton
      type="button"
      $floating={floating}
      $dimmed={dimmed}
      data-badge
      data-username={user.username}
      aria-label={`${status ? `${user.nickname}: ${status}` : user.nickname}${me ? ' (you)' : ''}${waiting ? ", hasn't voted yet" : ''}`}
      onClick={(event) => onSelect(user.username, event.currentTarget)}
    >
      {kind === 'short' && <BadgeStatus>{status}</BadgeStatus>}
      {kind === 'long' && (
        <BadgeAlert $floating={floating}>
          !<BadgeTip>{status}</BadgeTip>
        </BadgeAlert>
      )}
      <BallotMark on={waiting} />
      {figure}
      {title && <BadgeTitle $style={title.style}>{title.text}</BadgeTitle>}
      <BadgeName $selected={selected} $me={me} data-me={me || undefined} $frame={frameOf(user.wear)}>{user.nickname}</BadgeName>
    </BadgeButton>
  );
}
