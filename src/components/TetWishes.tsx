// The New Year wishes dialog's data and calls, loaded with lazy() from MonitorPage when the mai
// tree (or its bubble) is clicked. It keeps my draft, makes the calls in lib/tetWishes.ts with my
// login or the saved admin password, shows a confirmed change at once (withWish / withoutWish),
// and passes everything to the presentational TetWishesDialog.
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { opensText, tidyWish, type TetView } from '../../shared/tet.ts';
import type { AuthResult, TeamUser } from '../../shared/types.ts';
import { useNow } from '../lib/hooks.ts';
import { savedAdminPassword } from '../lib/savedLogin.ts';
import { adminTakeDownWish, hangWish, takeDownWish, withoutWish, withWish } from '../lib/tetWishes.ts';
import { TetWishesDialog, type WishBusy, type WishRow } from './TetWishesDialog.tsx';

export interface TetWishesProps {
  view: TetView;
  users: TeamUser[];
  /** Who is logged in on this browser (useSession), or null. */
  login: AuthResult | null;
  /** Shows a change the server confirmed at once, on the maps too. */
  onSaved: (view: TetView) => void;
  /** Close this and open the login dialog. */
  onLogin: (event: MouseEvent<HTMLElement>) => void;
  /** The wish to scroll to (opened from the bubble). */
  focus: string | null;
  trigger: HTMLElement | null;
  onClose: () => void;
}

export function TetWishes({ view, users, login, onSaved, onLogin, focus, trigger, onClose }: TetWishesProps) {
  const now = useNow(60_000, view);
  // The admin page keeps its password in this tab only; with it, every wish gets Take down.
  const adminPassword = useMemo(() => savedAdminPassword(), []);
  // The latest view, for a call that ends after a live update.
  const latest = useRef(view);
  latest.current = view;

  const mine = login ? view.wishes.find((w) => w.username === login.username) : undefined;
  const savedText = mine?.text ?? '';
  const [draft, setDraft] = useState(savedText);
  const [busy, setBusy] = useState<WishBusy>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  // When my wish changes elsewhere (another tab, the admin), the box follows it, unless I've
  // started changing it here.
  const lastSaved = useRef(savedText);
  useEffect(() => {
    const before = lastSaved.current;
    lastSaved.current = savedText;
    setDraft((current) => (tidyWish(current) === before ? savedText : current));
  }, [savedText]);

  const rows: WishRow[] = view.wishes.map((wish) => {
    const user = users.find((u) => u.username === wish.username) ?? { username: wish.username, nickname: wish.username, look: null };
    return { ...wish, nickname: user.nickname || wish.username, user };
  });

  async function save() {
    if (!login) return;
    const editing = Boolean(mine);
    setBusy(editing ? 'save' : 'hang');
    setError('');
    setDone('');
    const result = await hangWish(login.token, draft);
    setBusy(null);
    if (!result.ok) return setError(result.error);
    lastSaved.current = result.value.text;
    setDraft(result.value.text);
    onSaved(withWish(latest.current, result.value));
    setDone(editing ? 'Saved. Your wish is on the tree.' : 'Your wish is on the tree.');
  }

  async function remove() {
    if (!login) return;
    setBusy('remove');
    setError('');
    setDone('');
    const result = await takeDownWish(login.token);
    setBusy(null);
    if (!result.ok) return setError(result.error);
    lastSaved.current = '';
    setDraft('');
    onSaved(withoutWish(latest.current, login.username));
    setDone('Your wish is taken down.');
  }

  async function takeDown(username: string) {
    setBusy({ takingDown: username });
    setError('');
    setDone('');
    const result = await adminTakeDownWish(adminPassword, username);
    setBusy(null);
    if (!result.ok) return setError(result.error);
    onSaved(withoutWish(latest.current, username));
    setDone('Taken down.');
  }

  return (
    <TetWishesDialog
      wishes={rows}
      now={now}
      me={login ? { username: login.username } : null}
      open={view.open}
      closedText={opensText(view.opensOn)}
      admin={Boolean(adminPassword)}
      draft={draft}
      onDraft={(text) => {
        setDraft(text);
        setDone('');
      }}
      busy={busy}
      error={error}
      done={done}
      onSave={() => void save()}
      onRemove={() => void remove()}
      onTakeDown={(username) => void takeDown(username)}
      loginHref="/me"
      onLogin={onLogin}
      focus={focus}
      trigger={trigger}
      onClose={onClose}
    />
  );
}
