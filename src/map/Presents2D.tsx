// The New Year presents on the 2D map: they float down under a parachute, land on the ground of a
// room or the park, and wait there to be opened. presents3d.ts does the same in 3D, on the same spots.
import { useState, type CSSProperties } from 'react';
import styled, { keyframes } from 'styled-components';
import { GiftArt } from '../components/GiftArt.tsx';
import { usePartySecond } from '../lib/hooks.ts';
import { BOX_FALL_MS, BOX_LEAVE_MS, fallingBoxes, partyNow, type FallingBox, type PresentSpot } from '../lib/newYearLook.ts';
import { media } from '../styles/theme.ts';

// The last bit is a small bounce.
const fall = keyframes`
  0% { transform: translate(-50%, calc(-100% - var(--drop))); }
  94% { transform: translate(-50%, -96.4%); animation-timing-function: ease-out; }
  97% { transform: translate(-50%, -106%); animation-timing-function: ease-in; }
  100% { transform: translate(-50%, -96.4%); }
`;

const leave = keyframes`
  to { opacity: 0; }
`;

const swing = keyframes`
  from { transform: rotate(-9deg); }
  to { transform: rotate(9deg); }
`;

const foldAway = keyframes`
  to { opacity: 0; transform: translateY(18px) scale(1.2, .2); }
`;

const Box = styled.button`
  position: absolute;
  z-index: 3;
  aspect-ratio: 80 / 110;
  padding: 0;
  border: 0;
  background: none;
  /* The drawing's foot is a little above its bottom edge. */
  transform: translate(-50%, -96.4%);
  animation: ${fall} ${BOX_FALL_MS}ms linear both, ${leave} ${BOX_LEAVE_MS}ms ease-in forwards;
  animation-delay: var(--age), var(--leave);
  cursor: pointer;

  /* A shadow on the ground, and a warm light so it is easy to find at night. */
  &::before {
    content: '';
    position: absolute;
    inset: 42% -30% -18%;
    background:
      radial-gradient(50% 50% at 50% 50%, rgb(255 226 122 / .75), transparent),
      radial-gradient(30% 9% at 50% 79%, rgb(42 38 87 / .45) 60%, transparent);
    opacity: 0;
    transition: opacity .4s;
  }
  &[data-landed]::before { opacity: 1; }

  svg { position: relative; display: block; overflow: visible; transform-origin: 50% 4%; animation: ${swing} 1.3s ease-in-out infinite alternate; }
  &[data-landed] svg { animation: none; }
  &[data-landed] .gift-chute { transform-origin: 40px 60px; animation: ${foldAway} .5s ease-in forwards; }
  &:hover { filter: brightness(1.08) drop-shadow(0 0 8px #ffe27a); }

  ${media.reducedMotion} {
    animation: none;
    svg { animation: none; }
    .gift-chute { display: none; }
  }
`;

function Falling({ box, width, left, top, drop, onOpen }: { box: FallingBox; width: number; left: string; top: string; drop: number; onOpen: () => void }) {
  // Fixed when it appears, or changing the delays would make the fall jump.
  const [delays] = useState(() => ({ '--age': `${-box.age}ms`, '--leave': `${box.life - BOX_LEAVE_MS - box.age}ms` }));
  return (
    <Box
      type="button"
      data-present
      data-landed={box.age >= BOX_FALL_MS || undefined}
      // "Open your present" at the bottom of the map is the one button for keyboards and screen readers.
      tabIndex={-1}
      aria-hidden="true"
      style={{ left, top, width, '--drop': `${drop}px`, ...delays } as CSSProperties}
      onClick={onOpen}
    >
      <GiftArt paper={box.colours[0]} ribbon={box.colours[1]} parachute />
    </Box>
  );
}

/** `width` and `height` are the map's, in layout units, and `scale` is pixels for each of them. */
export function Presents2D({ spots, width, height, scale, onOpen }: { spots: readonly PresentSpot[]; width: number; height: number; scale: number; onOpen: () => void }) {
  usePartySecond(true);
  return fallingBoxes(partyNow(), spots).map((box) => (
    <Falling
      // A new spot is a new box, so one never slides across the floor when rooms change size.
      key={`${box.id}:${box.spot.x}:${box.spot.y}`}
      box={box}
      width={box.spot.size * scale}
      left={`${(box.spot.x / width) * 100}%`}
      top={`${(box.spot.y / height) * 100}%`}
      drop={box.spot.y * scale}
      onOpen={onOpen}
    />
  ));
}
