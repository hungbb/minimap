// The wish bubble by the mai tree, on both maps: one New Year wish at a time, with its writer's
// Mochi and nickname, so a wall TV shows the wishes without anyone clicking. The page picks the
// wish (bubbleAt in lib/tetWishes.ts, through useMapWishes), the map the spot and size
// (wishBubbleSpot, lib/tetLook.ts); this only draws it. Each new wish fades in; with reduced
// motion it simply changes.
import type { CSSProperties } from 'react';
import styled, { css, keyframes } from 'styled-components';
import type { TeamUser } from '../../shared/types.ts';
import { TET_COLOURS, WISH_BUBBLE_SIZES, WISH_BUBBLE_TAIL, type WishBubbleSize } from '../lib/tetLook.ts';
import { BUBBLE_MS } from '../lib/tetWishes.ts';
import { media, theme } from '../styles/theme.ts';
import { Mochi } from './Mochi.tsx';
import { MaiBlossomArt } from '../map/Tet2D.tsx';

// The new words fade in from a quarter, not from nothing, so the card is never a blank box.
const arrive = keyframes`
  from { opacity: .25; transform: translateY(5px); }
  to { opacity: 1; transform: none; }
`;
const fill = keyframes`
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
`;

// Type and picture sizes for each bubble size. Heights add up to WISH_BUBBLE_SIZES[size].h.
const LOOK: Record<WishBubbleSize, { mochi: number; name: number; text: number; pad: string; border: number }> = {
  big: { mochi: 56, name: 15, text: 18, pad: '7px 14px 7px 10px', border: 3 },
  full: { mochi: 46, name: 13, text: 15, pad: '6px 12px 6px 8px', border: 3 },
  narrow: { mochi: 34, name: 12.5, text: 14, pad: '6px 10px 6px 8px', border: 3 },
  slim: { mochi: 30, name: 13, text: 13.5, pad: '4px 10px 4px 6px', border: 3 },
  compact: { mochi: 22, name: 13, text: 13, pad: '0 10px 0 6px', border: 2 },
};

const Box = styled.div<{ $size: WishBubbleSize; $tail: boolean }>`
  position: absolute;
  /* Above the tree and its glow, below people (3), so a name could never be hidden by it. */
  z-index: 2;
  box-sizing: border-box;
  display: flex;
  align-items: ${({ $size }) => ($size === 'narrow' ? 'flex-start' : 'center')};
  gap: ${({ $size }) => ($size === 'compact' ? 5 : 8)}px;
  padding: ${({ $size }) => LOOK[$size].pad};
  border: ${({ $size }) => LOOK[$size].border}px solid ${theme.ink};
  border-radius: ${({ $size }) => ($size === 'compact' ? 12 : 16)}px;
  background: ${theme.paper};
  box-shadow: 0 3px 0 ${theme.ink};
  color: ${theme.ink};
  cursor: pointer;

  /* The tail, pointing down at the tree's crown: an ink triangle with a paper one inside. */
  ${({ $tail, $size }) => $tail && css`
    &::before, &::after {
      content: '';
      position: absolute;
      left: var(--tail-x);
      border-style: solid;
      border-color: transparent;
      transform: translateX(-50%);
    }
    &::before {
      top: 100%;
      border-width: ${WISH_BUBBLE_TAIL}px 9px 0;
      border-top-color: ${theme.ink};
    }
    &::after {
      top: calc(100% - ${LOOK[$size].border + 1}px);
      border-width: ${WISH_BUBBLE_TAIL - 3}px 6px 0;
      border-top-color: ${theme.paper};
    }
  `}
`;

// A mai blossom pinned on the bubble's corner, so it reads as the tree's, wherever it stands.
const Pin = styled(MaiBlossomArt)`
  position: absolute;
  left: -12px;
  top: -12px;
  width: 25px;
  height: 25px;
`;

const Content = styled.div<{ $size: WishBubbleSize }>`
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: inherit;
  gap: inherit;
  animation: ${arrive} .45s ease-out;

  ${media.reducedMotion} { animation: none; }
`;

const Face = styled.span<{ $size: WishBubbleSize }>`
  flex: none;
  width: ${({ $size }) => LOOK[$size].mochi}px;
  height: ${({ $size }) => LOOK[$size].mochi * (62 / 64)}px;
`;

const Words = styled.span<{ $size: WishBubbleSize }>`
  display: block;
  flex: 1;
  min-width: 0;

  ${({ $size }) => $size === 'compact' && css`
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: ${LOOK.compact.text}px;
    line-height: 20px;
  `}

  /* Two lines, the name leading the first. */
  ${({ $size }) => $size === 'slim' && css`
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    font-size: ${LOOK.slim.text}px;
    line-height: 1.25;
    overflow-wrap: anywhere;
  `}
`;

const Name = styled.span<{ $size: WishBubbleSize }>`
  display: ${({ $size }) => ($size === 'compact' || $size === 'slim' ? 'inline' : 'block')};
  overflow: hidden;
  color: ${TET_COLOURS.lanternDeep};
  font: 800 ${({ $size }) => LOOK[$size].name}px/1.2 ${theme.displayFont};
  white-space: nowrap;
  text-overflow: ellipsis;

  ${({ $size }) => $size === 'slim' && css`
    margin-right: 5px;
    line-height: inherit;
  `}

  /* One line: a long nickname gives way, so the wish still shows. */
  ${({ $size }) => $size === 'compact' && css`
    display: inline-block;
    max-width: 45%;
    margin-right: 5px;
    line-height: inherit;
    vertical-align: bottom;
  `}
`;

const Text = styled.span<{ $size: WishBubbleSize }>`
  ${({ $size }) => $size === 'compact' || $size === 'slim'
    ? css`font-weight: 700;`
    : css`
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: ${WISH_BUBBLE_SIZES[$size].lines};
      font-size: ${LOOK[$size].text}px;
      font-weight: 700;
      line-height: 1.25;
      overflow-wrap: anywhere;
    `}
`;

// How long until the next wish: a thin gold line along the bottom. Not drawn with reduced motion.
const Timer = styled.span<{ $ms: number }>`
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 2px;
  z-index: 1;
  height: 2px;
  border-radius: 2px;
  background: ${TET_COLOURS.gold};
  opacity: .7;
  transform-origin: 0 50%;
  animation: ${fill} ${({ $ms }) => $ms}ms linear forwards;

  ${media.reducedMotion} { display: none; animation: none; }
`;

export interface WishBubbleProps {
  /** The wish showing. */
  text: string;
  /** Its writer, for the Mochi, and their nickname. */
  writer: Pick<TeamUser, 'username' | 'look' | 'fund' | 'celebration'>;
  nickname: string;
  size: WishBubbleSize;
  /** The bubble's width in pixels, from wishBubbleSpot. */
  width: number;
  /** Points down at the tree (tree mode), with the tail's tip this many pixels from the left. Null for none (corner mode). */
  tailX: number | null;
  /** Where it goes: `left` and `top` of the bubble's box in the 2D map, or a transform in 3D. */
  style?: CSSProperties;
  /** Changes each time another wish, or new words, show (ShownWish.turn): restarts the fade and the timer line. */
  turn: string;
  /** Whether another wish follows, so the timer line is worth showing. */
  more: boolean;
  /** Opens the dialog at this wish. The tree is the keyboard's way in, so the bubble isn't focusable. */
  onOpen?: (trigger: HTMLElement) => void;
}

/** The bubble. Hidden from screen readers: the tree's button says how many wishes there are, and the dialog reads them all. */
export function WishBubble({ text, writer, nickname, size, width, tailX, style, turn, more, onOpen }: WishBubbleProps) {
  return (
    <Box
      data-wish-bubble={size}
      $size={size}
      $tail={tailX !== null}
      aria-hidden="true"
      style={{ ...style, width, height: WISH_BUBBLE_SIZES[size].h, '--tail-x': `${tailX ?? 0}px` } as CSSProperties}
      onClick={onOpen && ((event) => onOpen(event.currentTarget))}
    >
      <Pin />
      <Content key={turn} $size={size}>
        <Face $size={size}><Mochi user={writer} /></Face>
        <Words $size={size}>
          <Name $size={size}>{nickname}</Name>
          <Text $size={size}>{text}</Text>
        </Words>
      </Content>
      {more && <Timer key={`timer ${turn}`} $ms={BUBBLE_MS} />}
    </Box>
  );
}
