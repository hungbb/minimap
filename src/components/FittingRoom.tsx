// The marketplace's fitting room stage: your character with what you wear and try on, in 2D or
// 3D. The choice is kept in this browser, and starts as the map's.
import { lazy, Suspense, useMemo, useState } from 'react';
import styled from 'styled-components';
import { DESK_SLOTS } from '../../shared/shop.ts';
import type { TeamUser } from '../../shared/types.ts';
import { useReducedMotion } from '../lib/hooks.ts';
import { animOf, frameOf, titleOf } from '../lib/shopArt.ts';
import { supportsWebGL } from '../lib/webgl.ts';
import { theme } from '../styles/theme.ts';
import { Chip, Chips, Segmented } from '../styles/ui.ts';
import { BadgeName, BadgeTitle } from './Badge.tsx';
import { Desk } from './DeskArt.tsx';
import { EmoteStage } from './EmoteStage.tsx';
import { Guard } from './Guard.tsx';
import { Mochi } from './Mochi.tsx';

// three.js is large, so the 3D stage loads only when someone picks it.
const FittingStage3D = lazy(() => import('./FittingStage3D.tsx'));

type View = '2d' | '3d';
const VIEW_KEY = 'minimap.fitting';
const MAP_KEY = 'minimap.mode';

function savedView(): string | null {
  try {
    return localStorage.getItem(VIEW_KEY) ?? localStorage.getItem(MAP_KEY);
  } catch {
    return null;
  }
}

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;

  h2 { margin: 0; white-space: nowrap; }
  button { padding: 5px 9px; }
`;

const Stage = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 6px 6px 12px;
  border: ${theme.thinLine};
  border-radius: 16px;
  background: radial-gradient(${theme.divider} 1px, transparent 1.5px) 0 0 / 14px 14px, ${theme.white};
`;

const Figure = styled.div<{ $desk: boolean }>`
  position: relative;
  /* The desk hangs a little below the feet. */
  margin-bottom: ${({ $desk }) => ($desk ? '28px' : 0)};
  width: 190px;
  height: 190px;
  padding: 30px 22px 6px;
`;

const Frame3D = styled.div`
  position: relative;
  display: grid;
  place-items: center;
  /* Out over the stage's side padding, so wide wings aren't cut off. */
  width: calc(100% + 12px);
  height: 236px;
`;

interface FittingRoomProps {
  /** The person, with what they wear and try on in `wear`. */
  user: TeamUser;
  trying: boolean;
  /** Plays the animation each time this number changes. Zero plays nothing. */
  play: number;
  onPlay: () => void;
  onClear: () => void;
}

export function FittingRoom({ user, trying, play, onPlay, onClear }: FittingRoomProps) {
  const reduced = useReducedMotion();
  const has3D = useMemo(supportsWebGL, []);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>(() => (savedView() === '3d' ? '3d' : '2d'));
  // The animation last played before the view changed, so the new view doesn't play it again.
  const [playedBefore, setPlayedBefore] = useState(0);
  const [turn, setTurn] = useState(0);
  const can3D = has3D && !failed;
  const shown3D = can3D && view === '3d';
  const anim = animOf(user.wear);
  const title = titleOf(user.wear);
  const showDesk = DESK_SLOTS.some((slot) => user.wear?.[slot]);
  const playNow = play === playedBefore ? 0 : play;

  function choose(next: View) {
    setView(next);
    setPlayedBefore(play);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {}
  }

  // Not saved, so the next visit tries 3D again.
  function fallBackTo2D() {
    setFailed(true);
    setPlayedBefore(play);
  }

  const flat = (playing: number) => (
    <Figure $desk={showDesk}>
      <EmoteStage anim={anim} play={playing}>
        <Mochi user={user} />
      </EmoteStage>
      {showDesk && <Desk wear={user.wear} style={{ width: 182, height: 61, bottom: -28 }} />}
    </Figure>
  );

  return (
    <>
      <Head>
        <h2 id="fitting">Fitting room</h2>
        <Segmented role="group" aria-label="Fitting room style">
          <button type="button" aria-pressed={!shown3D} onClick={() => choose('2d')}>2D</button>
          <button
            type="button"
            aria-pressed={shown3D}
            disabled={!can3D}
            title={can3D ? undefined : 'This browser cannot show 3D graphics'}
            onClick={() => choose('3d')}
          >
            3D
          </button>
        </Segmented>
      </Head>
      <Stage>
        {shown3D ? (
          <Frame3D>
            <Guard what="the 3D fitting room" onFail={fallBackTo2D}>
              <Suspense fallback={flat(0)}>
                <FittingStage3D user={user} showDesk={showDesk} play={playNow} turn={turn} reduced={reduced} onFail={fallBackTo2D} />
              </Suspense>
            </Guard>
          </Frame3D>
        ) : (
          flat(playNow)
        )}
        {title && <BadgeTitle $style={title.style}>{title.text}</BadgeTitle>}
        <BadgeName $frame={frameOf(user.wear)}>{user.nickname}</BadgeName>
      </Stage>
      <Chips style={{ marginTop: 10 }}>
        {shown3D && <Chip type="button" title="Or drag the character to turn it" onClick={() => setTurn((n) => n + 1)}>Turn around</Chip>}
        {anim && <Chip type="button" onClick={onPlay}>Play animation</Chip>}
        {trying && <Chip type="button" onClick={onClear}>Take off try-ons</Chip>}
      </Chips>
    </>
  );
}
