// Opening a New Year present: the box shakes while the server picks what is inside, then the
// points count up and the wish shows. Loaded with lazy() on the first click on a box.
import { useEffect, useRef, useState } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { presentPoints, presentWish, type NewYearMe, type Present } from '../../shared/newYear.ts';
import type { AuthResult } from '../../shared/types.ts';
import { api, ApiFailure, errorText } from '../lib/api.ts';
import { useReducedMotion } from '../lib/hooks.ts';
import { BOX_COLOURS, isPartyPreview } from '../lib/newYearLook.ts';
import { playPartySound } from '../lib/partySound.ts';
import { storeSession } from '../lib/session.ts';
import { media, theme } from '../styles/theme.ts';
import { Button } from '../styles/ui.ts';
import { GiftArt } from './GiftArt.tsx';

/** The box shakes at least this long, for the suspense. */
const SHAKE_MS = 1300;
const COUNT_MS = 1200;

const Dialog = styled.dialog`
  width: min(440px, calc(100% - 24px));
  max-height: calc(100dvh - 24px);
  padding: 24px 24px 22px;
  border: ${theme.line};
  border-radius: 24px;
  background: radial-gradient(circle at 50% 28%, #fff6cf, ${theme.paper} 62%);
  color: ${theme.ink};
  overflow: auto;
  text-align: center;
  box-shadow: 0 12px 50px #2a265766;

  &::backdrop { background: #2a265788; }

  h2 { font-size: 24px; }
  p { margin: 8px 0 0; font-weight: 700; }
`;

const shake = keyframes`
  0%, 100% { transform: rotate(0); }
  20% { transform: rotate(-9deg) translateY(-3px); }
  40% { transform: rotate(8deg); }
  60% { transform: rotate(-7deg) translateY(-5px); }
  80% { transform: rotate(6deg); }
`;

const Gift = styled.div<{ $shaking: boolean }>`
  width: 150px;
  height: 160px;
  margin: 0 auto 10px;
  /* The box is the lower half of its drawing. */
  svg { margin-top: -46px; width: 100%; height: 206px; transform-origin: 50% 95%; }
  ${({ $shaking }) => $shaking && css`svg { animation: ${shake} .5s linear infinite; }`}
  .gift-lid { transition: transform .45s cubic-bezier(.2, 1.6, .4, 1); }

  ${media.reducedMotion} { svg { animation: none; } .gift-lid { transition: none; } }
`;

const Points = styled.div`
  color: #d3145a;
  font: 900 56px/1.1 ${theme.displayFont};
  font-variant-numeric: tabular-nums;

  small { font-size: 22px; }
`;

const Wish = styled.p`
  padding: 12px 14px;
  border: ${theme.thinLine};
  border-radius: 14px;
  background: ${theme.white};
  font-size: 18px;
  line-height: 1.4;
  overflow-wrap: anywhere;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 18px;
`;

/** Counts up from 0 to `points`, quickly at first. */
function CountUp({ points }: { points: number }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? points : 0);
  useEffect(() => {
    if (reduced) return setShown(points);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(time) {
      const share = Math.min(1, Math.max(0, (time - start) / COUNT_MS));
      setShown(Math.round(points * (1 - (1 - share) ** 3)));
      if (share < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [points, reduced]);
  // The whole number for screen readers, not every step to it.
  return <Points aria-label={`${points} points`}><span aria-hidden="true">+{shown} <small>points</small></span></Points>;
}

/** Asks for this person's present. The server gives the same one however often it is asked. */
async function openPresent(token: string): Promise<Present> {
  if (isPartyPreview()) return { points: presentPoints(Math.random()), wish: presentWish(Math.random(), []) };
  const me = await api<NewYearMe>('POST', '/api/newyear/open', undefined, { Authorization: `Bearer ${token}` });
  if (!me.present) throw new Error('The box was empty.');
  return me.present;
}

export interface PresentDialogProps {
  login: AuthResult | null;
  /** What this person already found, to show it again without the wait. */
  present: Present | null;
  onPresent: (present: Present) => void;
  /** How loud the chime is, 0 to 1. */
  volume: number;
  trigger: HTMLElement;
  onLogin: () => void;
  onClose: () => void;
}

export function PresentDialog({ login, present, onPresent, volume, trigger, onLogin, onClose }: PresentDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [tries, setTries] = useState(0);
  const token = login?.token ?? null;
  const canOpen = Boolean(token) || isPartyPreview();
  const already = useRef(present !== null);
  const loudness = useRef(volume);
  loudness.current = volume;

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => {
      node.close();
      // The box may have gone by now. The bar at the bottom of the map stays.
      const target = trigger.isConnected ? trigger : document.querySelector<HTMLElement>('[data-present-bar]');
      target?.focus({ preventScroll: true });
    };
  }, [trigger]);

  useEffect(() => {
    if (!canOpen || already.current) return;
    let current = true;
    setError('');
    const shaken = new Promise((done) => setTimeout(done, SHAKE_MS));
    Promise.all([openPresent(token ?? ''), shaken])
      .then(([found]) => {
        if (!current) return;
        already.current = true;
        playPartySound('chime', loudness.current);
        onPresent(found);
      })
      .catch((err: unknown) => {
        if (!current) return;
        if (err instanceof ApiFailure && err.status === 401) storeSession(null);
        else setError(errorText(err));
      });
    return () => { current = false; };
  }, [canOpen, token, tries, onPresent]);

  const [paper, ribbon] = BOX_COLOURS[0];
  return (
    <Dialog
      ref={dialog}
      aria-labelledby="present-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => {
        // A click outside the dialog lands on its backdrop, which counts as the dialog itself.
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
      }}
    >
      <Gift $shaking={canOpen && !present && !error}>
        <GiftArt paper={paper} ribbon={ribbon} open={present !== null} />
      </Gift>
      <div aria-live="polite">
        {present ? (
          <>
            <h2 id="present-title">Happy New Year!</h2>
            <CountUp points={present.points} />
            <Wish>{present.wish}</Wish>
            <p>{isPartyPreview() ? 'This is a preview, so no points were added.' : 'The points are in your balance.'}</p>
          </>
        ) : !canOpen ? (
          <>
            <h2 id="present-title">A present for you</h2>
            <p>Log in to open it, so the points go to you.</p>
          </>
        ) : error ? (
          <>
            <h2 id="present-title">The box did not open</h2>
            <p role="alert">{error}</p>
          </>
        ) : (
          <h2 id="present-title">Opening your present…</h2>
        )}
      </div>
      <Actions>
        {!canOpen && <Button type="button" $primary onClick={onLogin}>Log in</Button>}
        {error && <Button type="button" $primary onClick={() => setTries((n) => n + 1)}>Try again</Button>}
        <Button type="button" onClick={onClose}>Close</Button>
      </Actions>
    </Dialog>
  );
}
