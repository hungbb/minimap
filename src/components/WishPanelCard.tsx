// The wish bubble's stand-in in the side panel: when the map has no room for the bubble (a
// narrow or crowded Main Office, a phone, or a 3D camera looking elsewhere), the same wish shows
// here, whole, so the wall TV always shows the wishes. The page decides when (useSettled), and
// the panel never covers the map. A click opens the wishes dialog at this wish.
import type { CSSProperties } from 'react';
import styled, { keyframes } from 'styled-components';
import type { TeamUser } from '../../shared/types.ts';
import { TET_COLOURS as T } from '../lib/tetLook.ts';
import { BUBBLE_MS } from '../lib/tetWishes.ts';
import { MaiBlossomArt } from '../map/Tet2D.tsx';
import { media, theme } from '../styles/theme.ts';
import { Mochi } from './Mochi.tsx';

// The new words fade in from a quarter, not from nothing, so the card is never a blank box.
const arrive = keyframes`
  from { opacity: .25; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
`;
const fill = keyframes`
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
`;

// A wish card like the dialog's rows: white, a red edge and a gold line, in the panel's spacing.
const Card = styled.button`
  position: relative;
  display: block;
  width: 100%;
  margin-top: 10px;
  padding: 8px 10px 10px 12px;
  border: ${theme.thinLine};
  border-left: 7px solid ${T.lantern};
  border-radius: 12px;
  background: #fff8ec;
  box-shadow: inset 2px 0 0 ${T.gold};
  color: ${theme.ink};
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover { background: ${theme.hover}; }
`;

const Head = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
  color: ${theme.inkSoft};
  font-size: 13px;
  font-weight: 800;

  svg { flex: none; width: 17px; height: 17px; }
  b { margin-left: auto; font-variant-numeric: tabular-nums; }
`;

const Body = styled.span`
  display: flex;
  gap: 9px;
  margin-top: 6px;
  animation: ${arrive} .45s ease-out;

  ${media.reducedMotion} { animation: none; }
`;

const Face = styled.span`
  flex: none;
  width: 42px;
  height: 41px;
`;

const Words = styled.span`
  display: block;
  min-width: 0;

  strong {
    display: block;
    color: ${T.lanternDeep};
    font: 800 15px/1.25 ${theme.displayFont};
    overflow-wrap: anywhere;
  }
  span {
    display: block;
    font-size: 16px;
    font-weight: 700;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }
`;

// The same 8 s line as the bubble's. With reduced motion it is not drawn, and not run either.
const Timer = styled.span<{ $ms: number }>`
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 3px;
  height: 2px;
  border-radius: 2px;
  background: ${T.gold};
  opacity: .7;
  transform-origin: 0 50%;
  animation: ${fill} ${({ $ms }) => $ms}ms linear forwards;

  ${media.reducedMotion} { display: none; animation: none; }
`;

export interface WishPanelCardProps {
  text: string;
  writer: Pick<TeamUser, 'username' | 'look' | 'fund' | 'celebration'>;
  nickname: string;
  /** Which wish this is, from 1, newest first, and how many there are. */
  index: number;
  count: number;
  /** Changes with each new wish (ShownWish.turn): restarts the fade and the line. */
  turn: string;
  onOpen: (trigger: HTMLElement) => void;
  style?: CSSProperties;
}

export function WishPanelCard({ text, writer, nickname, index, count, turn, onOpen, style }: WishPanelCardProps) {
  return (
    <Card
      type="button"
      data-wish-panel
      aria-haspopup="dialog"
      aria-label={`New Year wishes, ${count} on the mai tree. Open to read them all.`}
      style={style}
      onClick={(event) => onOpen(event.currentTarget)}
    >
      {/* The wish itself changes every 8 s, so screen readers get the button's name only. */}
      <Head aria-hidden="true">
        <MaiBlossomArt />
        New Year wishes
        {count > 1 && <b>{index} of {count}</b>}
      </Head>
      <Body key={turn} aria-hidden="true">
        <Face><Mochi user={writer} /></Face>
        <Words>
          <strong>{nickname}</strong>
          <span>{text}</span>
        </Words>
      </Body>
      {count > 1 && <Timer key={`timer ${turn}`} $ms={BUBBLE_MS} aria-hidden="true" />}
    </Card>
  );
}
