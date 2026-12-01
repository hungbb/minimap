// The New Year wishes dialog, opened from the mai tree (or its bubble) on either map and loaded
// with lazy(): every wish on the tree, newest first, and the form to hang, edit or take down
// your own. Reading needs no login. It only draws: the page owns the draft, the calls to
// /api/tet and their errors, and passes them in, so every state can be shown and tested alone.
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import styled, { css } from 'styled-components';
import type { TeamUser } from '../../shared/types.ts';
import { MAX_WISH as MAX, tidyWish } from '../../shared/tet.ts';
import { TET_COLOURS as T } from '../lib/tetLook.ts';
import { draftLength, wishAgo } from '../lib/tetWishes.ts';
import { MaiSprigArt, MaiTreeArt } from '../map/Tet2D.tsx';
import { media, theme } from '../styles/theme.ts';
import { Button } from '../styles/ui.ts';
import { Mochi } from './Mochi.tsx';


// ---- Frame -------------------------------------------------------------------------------------

const Dialog = styled.dialog`
  width: min(640px, calc(100% - 24px));
  max-height: calc(100dvh - 24px);
  padding: 0;
  border: ${theme.line};
  border-radius: 22px;
  background: #fff8ec;
  color: ${theme.ink};
  overflow: auto;
  box-shadow: 0 12px 50px #2a265744;
  overscroll-behavior: contain;

  &::backdrop { background: #2a265777; }

  ${media.phone} {
    width: calc(100% - 12px);
    max-height: calc(100dvh - 12px);
    border-radius: 18px;
  }
`;

// Warm cream with a red and gold band along the bottom, like the edge of a wish card.
const Header = styled.header`
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px 12px 12px;
  border-bottom: ${theme.thinLine};
  background: linear-gradient(#fff3d6, #ffe9b8);
  box-shadow: inset 0 -5px 0 ${T.lantern}, inset 0 -7px 0 ${T.gold};

  ${media.phone} {
    gap: 8px;
    padding: 10px 10px 14px 8px;
    > button { padding: 4px 12px; }
  }
`;

const Sprig = styled(MaiSprigArt)`
  flex: none;
  width: 64px;
  height: 44px;

  ${media.phone} { width: 46px; height: 32px; }
`;

const Titles = styled.div`
  flex: 1;
  min-width: 0;

  h2 {
    color: ${T.lanternDeep};
    font-size: 26px;
    line-height: 1.1;
  }
  p {
    margin: 2px 0 0;
    color: ${theme.inkSoft};
    font-weight: 800;
  }

  ${media.phone} {
    h2 { font-size: 19px; }
    p { font-size: 14px; }
  }
`;

const Body = styled.div`
  display: grid;
  gap: 14px;
  padding: 14px 16px 20px;

  ${media.phone} { padding: 12px 10px 16px; }
`;

// ---- My wish -----------------------------------------------------------------------------------

const Panel = styled.section`
  padding: 14px 16px;
  border: ${theme.line};
  border-radius: 18px;
  background: ${theme.paper};
  box-shadow: 0 4px 0 ${theme.ink};

  h3 { font-size: 19px; }

  ${media.phone} { padding: 12px; }
`;

const Hint = styled.p`
  margin: 2px 0 8px;
  color: ${theme.inkSoft};
  font-size: 14px;
  font-weight: 700;
`;

const Box = styled.textarea<{ $over: boolean }>`
  display: block;
  width: 100%;
  min-height: 78px;
  padding: 9px 12px;
  border: ${theme.line};
  border-radius: 12px;
  background: ${theme.white};
  font: 700 16px/1.35 ${theme.bodyFont};
  resize: vertical;
  /* Grows with the wish where the browser can (a 150-character wish is 4 lines on a phone). */
  field-sizing: content;
  max-height: 40vh;

  ${media.phone} { min-height: 112px; }

  &::placeholder { color: ${theme.inkSoft}; font-weight: 600; }
  &:disabled { background: #f4f2fa; }
  ${({ $over }) => $over && css`border-color: ${theme.error};`}
`;

const Under = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
`;

const Counter = styled.span<{ $over: boolean }>`
  margin-right: auto;
  color: ${({ $over }) => ($over ? theme.error : theme.inkSoft)};
  font-weight: 800;
  font-variant-numeric: tabular-nums;
`;

const Danger = styled(Button)`
  color: ${theme.error};
`;

const Message = styled.p<{ $error?: boolean }>`
  margin: 8px 0 0;
  font-weight: 800;
  color: ${({ $error }) => ($error ? theme.error : '#1f7a46')};
  overflow-wrap: anywhere;
`;

const Confirm = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding: 8px 10px;
  border: ${theme.thinLine};
  border-radius: 12px;
  background: #ffe1e6;
  font-weight: 800;

  span { margin-right: auto; }
`;

const Note = styled(Panel)`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  background: ${theme.paper};

  p { flex: 1 1 220px; margin: 0; font-weight: 800; }
  small { display: block; color: ${theme.inkSoft}; font-size: 14px; font-weight: 700; }
`;

// ---- Wishes ------------------------------------------------------------------------------------

const ListHead = styled.h3`
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 19px;

  span { color: ${theme.inkSoft}; font-size: 15px; }
`;

const List = styled.ol`
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
`;

// Each wish is a little card: white, with a red edge and a gold line, like the cards on the tree.
const Wish = styled.li<{ $mine: boolean; $focus: boolean }>`
  display: flex;
  gap: 10px;
  padding: 10px 12px 10px 14px;
  border: ${theme.thinLine};
  border-left: 8px solid ${T.lantern};
  border-radius: 14px;
  background: ${({ $mine }) => ($mine ? '#fff3d6' : theme.white)};
  box-shadow: inset 2px 0 0 ${T.gold};
  scroll-margin: 90px 0 20px;

  ${({ $focus }) => $focus && css`outline: 3px solid ${T.gold}; outline-offset: 2px;`}

  ${media.phone} { gap: 8px; padding: 8px 10px 8px 10px; }
`;

const WishFace = styled.span`
  flex: none;
  width: 42px;
  height: 41px;

  ${media.phone} { width: 34px; height: 33px; }
`;

const WishMain = styled.div`
  flex: 1;
  min-width: 0;
`;

const WishWho = styled.p`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 8px;
  margin: 0;

  strong { font: 800 16px/1.3 ${theme.displayFont}; overflow-wrap: anywhere; }
  time { color: ${theme.inkSoft}; font-size: 13px; font-weight: 700; }
`;

// The admin's take-down: small and quiet, at the end of the name line, so wishes stay the focus.
const Quiet = styled.button`
  margin-left: auto;
  padding: 0 9px;
  border: 2px solid ${theme.error};
  border-radius: 9px;
  background: ${theme.white};
  color: ${theme.error};
  font: 800 13px/1.5 ${theme.bodyFont};
  cursor: pointer;

  &:hover { background: #ffe1e6; }
  &:disabled { opacity: .5; cursor: default; }
`;

const You = styled.span`
  padding: 0 7px;
  border: 1.5px solid ${theme.ink};
  border-radius: 8px;
  background: ${theme.butter};
  font-size: 12px;
  font-weight: 800;
`;

const WishText = styled.p`
  margin: 2px 0 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
`;

const Empty = styled.div`
  display: grid;
  justify-items: center;
  gap: 6px;
  padding: 14px 10px 6px;
  text-align: center;

  svg { width: 92px; height: 92px; }
  p { margin: 0; font-weight: 800; }
  small { color: ${theme.inkSoft}; font-size: 14px; font-weight: 700; }
`;

// ---- The dialog --------------------------------------------------------------------------------

/** A wish as the dialog shows it: its writer's Mochi and nickname from the team. */
export interface WishRow {
  username: string;
  nickname: string;
  text: string;
  at: string;
  user: Pick<TeamUser, 'username' | 'look' | 'fund' | 'celebration'>;
}

/** What the page is doing for me right now: hanging, saving or taking down mine, or an admin take-down. */
export type WishBusy = null | 'hang' | 'save' | 'remove' | { takingDown: string };

export interface TetWishesDialogProps {
  /** Every wish, newest first. */
  wishes: WishRow[];
  now: Date;
  /** Who is logged in on this browser, or null. */
  me: { username: string } | null;
  /** Whether wishes can be hung now (TetView.open). */
  open: boolean;
  /** When closed, the words for when they open: closedText() in shared/tet.ts, e.g. "Wishes open on 16 Jan." */
  closedText: string;
  /** An admin password is saved in this tab (savedAdminPassword), so each wish gets Take down. */
  admin: boolean;
  /** The text in my box. The page starts it from my wish, if I have one. */
  draft: string;
  onDraft: (text: string) => void;
  busy: WishBusy;
  /** The last call's error, in the server's words (errorText), or ''. */
  error: string;
  /** What just worked, e.g. "Your wish is on the tree.", or ''. */
  done: string;
  /** Hang or save my wish (PUT /api/tet/wish). */
  onSave: () => void;
  /** Take my wish down (DELETE /api/tet/wish). */
  onRemove: () => void;
  /** Take anyone's wish down, as the admin (DELETE /api/tet/wish/:username). */
  onTakeDown: (username: string) => void;
  /** Where logging in happens without script: the status page (/me). */
  loginHref: string;
  /** Log in here instead, as the header's Log in does: close this and open the member dialog. */
  onLogin?: (event: MouseEvent<HTMLElement>) => void;
  /** Scroll to this person's wish and outline it (opened from the bubble). */
  focus?: string | null;
  /** Gets focus back when the dialog closes. */
  trigger: HTMLElement | null;
  onClose: () => void;
}

export function TetWishesDialog(props: TetWishesDialogProps) {
  const { wishes, now, me, open, closedText, admin, draft, onDraft, busy, error, done, onSave, onRemove, onTakeDown, loginHref, onLogin, focus, trigger, onClose } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [asking, setAsking] = useState<string | null>(null);

  useEffect(() => {
    const node = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [trigger]);

  useEffect(() => {
    if (focus) list.current?.querySelector(`[data-wish="${CSS.escape(focus)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [focus]);

  // A take-down that went through closes its question.
  useEffect(() => {
    if (asking && !wishes.some((w) => w.username === asking)) setAsking(null);
  }, [asking, wishes]);

  const mine = me ? wishes.find((w) => w.username === me.username) : undefined;
  const length = draftLength(draft);
  const over = length > MAX;
  const working = busy !== null;
  const unchanged = Boolean(mine) && tidyWish(draft) === mine!.text;
  const count = wishes.length;

  function form() {
    if (!me) {
      return (
        <Note as="section" aria-label="Your wish">
          <p>Log in to hang your wish.<small>Everyone can read the wishes without logging in.</small></p>
          <Button as="a" $primary href={loginHref} aria-haspopup={onLogin ? 'dialog' : undefined} onClick={onLogin && ((event: MouseEvent<HTMLElement>) => { event.preventDefault(); onLogin(event); })}>Log in</Button>
        </Note>
      );
    }
    if (!open) {
      return (
        <Note as="section" aria-label="Your wish">
          <p>{closedText}<small>{count ? 'You can still read the wishes on the tree.' : 'Come back then to hang yours.'}</small></p>
        </Note>
      );
    }
    const label = mine ? 'Your wish on the tree' : 'Your New Year wish';
    return (
      <Panel aria-labelledby="tet-my-wish">
        <h3 id="tet-my-wish">{label}</h3>
        <Hint id="tet-my-wish-hint">Everyone can read it, signed with your name.</Hint>
        <Box
          aria-labelledby="tet-my-wish"
          aria-describedby="tet-my-wish-hint tet-my-wish-count"
          aria-invalid={over || undefined}
          $over={over}
          rows={4}
          value={draft}
          disabled={working}
          placeholder="Write your wish, e.g. An khang thịnh vượng!"
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={(event) => {
            // Enter hangs it, like the other forms; Shift+Enter is only a space in a wish anyway.
            if (event.key === 'Enter' && !event.shiftKey && !over && length && !unchanged) {
              event.preventDefault();
              onSave();
            }
          }}
        />
        <Under>
          <Counter id="tet-my-wish-count" $over={over} aria-live={over ? 'polite' : 'off'}>
            {length} / {MAX}{over && ` · Keep it to ${MAX} characters.`}
          </Counter>
          {mine && (
            <Danger $small type="button" disabled={working} onClick={() => setAsking(me.username)}>
              {busy === 'remove' ? 'Taking down…' : 'Take it down'}
            </Danger>
          )}
          <Button $primary type="button" disabled={working || over || !length || unchanged} onClick={onSave}>
            {mine ? (busy === 'save' ? 'Saving…' : 'Save') : busy === 'hang' ? 'Hanging…' : 'Hang my wish'}
          </Button>
        </Under>
        {asking === me.username && mine && (
          <Confirm role="group" aria-label="Take your wish down?">
            <span>Take your wish down? It goes for everyone.</span>
            <Danger $small type="button" disabled={working} onClick={() => { setAsking(null); onRemove(); }}>Take it down</Danger>
            <Button $small type="button" autoFocus onClick={() => setAsking(null)}>Keep it</Button>
          </Confirm>
        )}
        {error && <Message $error role="alert">{error}</Message>}
        {!error && done && <Message role="status">{done}</Message>}
      </Panel>
    );
  }

  return (
    <Dialog
      ref={dialog}
      aria-labelledby="tet-title"
      aria-describedby="tet-subtitle"
      data-tet-wishes
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // A click on the backdrop closes it.
        if (event.target !== event.currentTarget) return;
        const r = event.currentTarget.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onClose();
      }}
    >
      <Header>
        <Sprig />
        <Titles>
          <h2 id="tet-title" lang="vi">Chúc Mừng Năm Mới</h2>
          <p id="tet-subtitle">New Year wishes</p>
        </Titles>
        <Button type="button" autoFocus aria-label="Close New Year wishes" onClick={onClose}>Close</Button>
      </Header>
      <Body>
        {form()}
        {/* Without the form (logged out, or out of season), an admin take-down still says how it went. */}
        {(!me || !open) && (error ? <Message $error role="alert">{error}</Message> : done && <Message role="status">{done}</Message>)}
        <section aria-labelledby="tet-list">
          <ListHead id="tet-list">
            On the tree {count > 0 && <span>{count === 1 ? '1 wish' : `${count} wishes`}</span>}
            {admin && <You title="An admin password is saved in this tab, so you can take down any wish.">Admin</You>}
          </ListHead>
          {count ? (
            <List ref={list} style={{ marginTop: 8 }}>
              {wishes.map((w) => (
                <Wish key={w.username} data-wish={w.username} $mine={w.username === me?.username} $focus={w.username === focus}>
                  <WishFace><Mochi user={w.user} /></WishFace>
                  <WishMain>
                    <WishWho>
                      <strong>{w.nickname}</strong>
                      {w.username === me?.username && <You>You</You>}
                      <time dateTime={w.at}>{wishAgo(w.at, now)}</time>
                      {admin && w.username !== me?.username && asking !== w.username && (
                        <Quiet type="button" disabled={working} aria-label={`Take down ${w.nickname}'s wish (admin)`} onClick={() => setAsking(w.username)}>
                          {typeof busy === 'object' && busy?.takingDown === w.username ? 'Taking down…' : 'Take down'}
                        </Quiet>
                      )}
                    </WishWho>
                    <WishText>{w.text}</WishText>
                    {admin && asking === w.username && w.username !== me?.username && (
                      <Confirm role="group" aria-label={`Take down ${w.nickname}'s wish?`}>
                        <span>Take down {w.nickname}'s wish? It goes for everyone.</span>
                        <Danger $small type="button" disabled={working} onClick={() => { setAsking(null); onTakeDown(w.username); }}>Take down</Danger>
                        <Button $small type="button" autoFocus onClick={() => setAsking(null)}>Cancel</Button>
                      </Confirm>
                    )}
                  </WishMain>
                </Wish>
              ))}
            </List>
          ) : (
            <Empty>
              <MaiTreeArt />
              <p>No wishes on the tree yet.</p>
              <small>{me && open ? 'Be the first to hang one.' : open ? 'Log in to hang the first one.' : closedText}</small>
            </Empty>
          )}
        </section>
      </Body>
    </Dialog>
  );
}
