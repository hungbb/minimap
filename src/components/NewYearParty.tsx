// What floats over either map on New Year's Eve: the countdown, the greeting at midnight, and for
// the first 15 minutes a button that does the same as the boxes on the map (map/Presents2D.tsx and
// presents3d.ts): open PresentDialog.tsx. It is for keyboards, and for anyone who can't catch one.
import { useEffect } from 'react';
import styled, { keyframes } from 'styled-components';
import { newYearAt, partyYear, presentsOpen, PRESENTS_MS, type NewYearMe, type Present } from '../../shared/newYear.ts';
import { api } from '../lib/api.ts';
import { usePartySecond } from '../lib/hooks.ts';
import { countdownText, isPartyPreview } from '../lib/newYearLook.ts';
import { media, theme } from '../styles/theme.ts';

const GREETING_MS = 14_000;

const Layer = styled.div`
  position: absolute;
  inset: 0;
  z-index: 24;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  padding-bottom: 12px;
  /* Not hidden, which would stop the bar from sticking to the screen. */
  overflow: clip;
  border-radius: 22px;
  container-type: size;
  pointer-events: none;
`;

// Sticks to the bottom of the screen on a phone, where the map is taller than the screen.
const Bar = styled.div`
  position: sticky;
  bottom: 12px;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: calc(100% - 24px);
  padding: 4px 16px;
  border: ${theme.line};
  border-radius: 14px;
  background: ${theme.butter};
  color: ${theme.ink};
  font: 800 17px/1.3 ${theme.displayFont};
  box-shadow: 0 3px 0 ${theme.ink};
  white-space: nowrap;

  time { font-variant-numeric: tabular-nums; }
  ${media.phone} { font-size: 14px; padding: 4px 12px; }
`;

const BarButton = styled(Bar)`
  min-height: 44px;
  background: ${theme.bubblegum};
  cursor: pointer;
  pointer-events: auto;

  &:hover { filter: brightness(1.05); }
  &:focus-visible { outline: 3px solid ${theme.focus}; outline-offset: 3px; }
`;

const thump = keyframes`
  0% { transform: scale(1.7); opacity: 0; }
  25% { transform: scale(1); opacity: 1; }
  80% { transform: scale(.96); opacity: 1; }
  100% { transform: scale(.7); opacity: 0; }
`;

const Middle = styled.div`
  position: absolute;
  inset: 0;
  /* In the upper half, so the clock tower in the park below stays in sight. */
  padding-top: 9cqh;
  display: grid;
  place-content: start center;
  justify-items: center;
  text-align: center;
`;

const letters = `
  font-family: ${theme.displayFont};
  font-weight: 900;
  line-height: 1;
  color: #ffe27a;
  -webkit-text-stroke: .05em ${theme.ink};
  paint-order: stroke fill;
  text-shadow: 0 .05em 0 ${theme.ink}, 0 0 .4em rgb(255 180 60 / .7);
`;

const Digit = styled.div`
  ${letters}
  font-size: min(50cqh, 44cqw);
  animation: ${thump} 1s ease-out both;

  ${media.reducedMotion} { animation: none; }
`;

const arrive = keyframes`
  0% { transform: scale(.2) rotate(-6deg); opacity: 0; }
  8% { transform: scale(1.08) rotate(1deg); opacity: 1; }
  12%, 88% { transform: none; opacity: 1; }
  100% { transform: scale(1.12); opacity: 0; }
`;

const Greeting = styled.div`
  animation: ${arrive} ${GREETING_MS}ms ease-out both;

  strong { ${letters} display: block; font-size: min(30cqh, 26cqw); }
  span { ${letters} display: block; font-size: min(12cqh, 9cqw); color: #fff; }

  ${media.reducedMotion} { animation: none; }
`;

export interface NewYearPartyProps {
  token: string | null;
  /** The present just opened on this page. */
  present: Present | null;
  /** The present this person opened before, asked from the server. */
  onPresent: (present: Present | null) => void;
  onOpen: (trigger: HTMLElement) => void;
}

/** Shown in the last hour of the old year and the first 15 minutes of the new one. */
export function NewYearParty({ token, present, onPresent, onOpen }: NewYearPartyProps) {
  const now = usePartySecond(true);
  const year = partyYear(now);
  const since = now.getTime() - newYearAt(year);
  const open = presentsOpen(now);

  // Someone who reloads or uses a second device sees that their box is already open.
  useEffect(() => {
    if (!open || isPartyPreview()) return;
    let current = true;
    onPresent(null);
    if (!token) return;
    api<NewYearMe>('GET', '/api/newyear/me', undefined, { Authorization: `Bearer ${token}` })
      .then((me) => { if (current && me.present) onPresent(me.present); })
      .catch(() => {}); // Opening a box finds out too.
    return () => { current = false; };
  }, [token, open, onPresent]);

  if (since < 0) {
    const seconds = Math.ceil(-since / 1000);
    return (
      <Layer data-new-year="countdown">
        {seconds <= 10
          ? <Middle role="timer"><Digit key={seconds}>{seconds}</Digit></Middle>
          : <Bar role="timer" aria-live="off">{year} begins in <time>{countdownText(-since)}</time></Bar>}
      </Layer>
    );
  }
  return (
    <Layer data-new-year="midnight">
      {since < GREETING_MS && (
        <Middle role="status"><Greeting><span>Happy New Year</span><strong>{year}</strong></Greeting></Middle>
      )}
      {open && (
        <BarButton as="button" type="button" data-present-bar aria-haspopup="dialog" onClick={(event: { currentTarget: HTMLElement }) => onOpen(event.currentTarget)}>
          {present ? `Your present: +${present.points} points` : 'Open your present'}
          <time aria-label="Time left">{countdownText(PRESENTS_MS - since)}</time>
        </BarButton>
      )}
    </Layer>
  );
}
