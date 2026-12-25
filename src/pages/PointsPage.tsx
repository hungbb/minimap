// Reward points page (/points): your own points and what you have earned today, the rules, and the
// last few days and hand changes.
import { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { pointsText, rateOf, workdaysText, type PointsMe, type PointsView } from '../../shared/points.ts';
import type { ShopMe } from '../../shared/shop.ts';
import { PurchaseList } from '../components/PurchaseList.tsx';
import { SheetNav } from '../components/SheetNav.tsx';
import { api } from '../lib/api.ts';
import { useTeamState } from '../lib/hooks.ts';
import { placeName } from '../lib/layout.ts';
import { savedLogin } from '../lib/savedLogin.ts';
import { theme } from '../styles/theme.ts';
import { Panel, PanelHint } from '../styles/ui.ts';

const Page = styled.div`
  width: min(640px, 100%);
  margin: 0 auto;
  padding: 0 16px 40px;

  h1 { font-size: 30px; }
`;

const Big = styled.p`
  margin: 0;
  font: 800 40px/1.1 ${theme.displayFont};

  small { margin-left: 8px; color: ${theme.inkSoft}; font-size: 18px; }
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;

  th, td { padding: 6px 4px; border-bottom: ${theme.dashedLine}; text-align: left; }
  th { color: ${theme.inkSoft}; font-size: 14px; }
  td:last-child, th:last-child, td.num { text-align: right; white-space: nowrap; }
`;

const List = styled.ul`
  margin: 0;
  padding-left: 18px;

  li { margin: 2px 0; }
`;

const minutesText = (n: number) => `${n} ${n === 1 ? 'minute' : 'minutes'}`;

const dayText = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export function PointsPage() {
  const { state, points: live } = useTeamState();
  const [auth] = useState(() => savedLogin());
  const [view, setView] = useState<PointsView | null>(null);
  const [me, setMe] = useState<PointsMe | null>(null);
  const [shop, setShop] = useState<ShopMe | null>(null);

  useEffect(() => {
    document.title = 'Reward points';
  }, []);

  useEffect(() => {
    if (live) setView(live);
  }, [live]);

  // The username is only trusted while it is still on the team.
  const username = auth && state?.users.some((u) => u.username === auth.username) ? auth.username : null;

  const loadMe = useCallback(() => {
    if (!auth) return;
    api<PointsMe>('GET', '/api/points/me', undefined, { Authorization: `Bearer ${auth.token}` })
      .then(setMe)
      .catch(() => {}); // The balance still shows without it.
  }, [auth]);

  // Read again when the team's points change, which is also when someone moves, and each minute.
  useEffect(() => {
    loadMe();
    const timer = setInterval(loadMe, 60_000);
    return () => clearInterval(timer);
  }, [loadMe, live, state]);

  useEffect(() => {
    if (!auth) return;
    api<ShopMe>('GET', '/api/shop/me', undefined, { Authorization: `Bearer ${auth.token}` })
      .then(setShop)
      .catch(() => {}); // The points still show without it.
  }, [auth]);

  const nameOf = (name: string) => state?.users.find((u) => u.username === name)?.nickname ?? 'a former member';
  const roomName = (id: string) => placeName(state?.places ?? [], id);
  const earning = view?.settings.rates.filter((r) => r.perHour > 0) ?? [];
  const earningText = earning.map((r) => roomName(r.place)).join(' or ');
  const mine = view?.board.find((line) => line.username === username);
  const myDays = view?.history.flatMap((d) => d.lines.filter((l) => l.username === username).map((l) => ({ day: d.day, ...l }))) ?? [];

  return (
    <Page>
      <SheetNav links={[{ href: '/', label: 'Map' }, { href: '/me', label: 'My status' }, { href: '/shop', label: 'Marketplace' }, { href: '/vote', label: 'Votes' }]} />
      <h1>Reward points</h1>
      {!view && <PanelHint>Loading…</PanelHint>}

      {view && (
        <Panel aria-labelledby="mine">
          <h2 id="mine">Your points</h2>
          {!username && (
            <PanelHint style={{ margin: 0 }}>
              Log in on <a href="/me">My status</a> to see your points.
            </PanelHint>
          )}
          {username && mine && (
            <>
              <Big>
                {mine.balance}
                <small>{mine.balance === 1 ? 'point' : 'points'}</small>
              </Big>
              {mine.pending > 0 && (
                <PanelHint style={{ margin: '8px 0 0' }}>
                  +{pointsText(mine.pending)} earned today so far, added to your balance at {view.settings.end}.
                </PanelHint>
              )}
              {me && !me.earningIn && earning.length > 0 && (
                <PanelHint style={{ margin: '8px 0 0' }}>
                  {me.checkedIn ? `You’re checked in. Move to ${earningText} to earn points.` : `Check in to ${earningText} on My status to earn points.`}
                </PanelHint>
              )}
              {me?.earningIn && (
                <PanelHint style={{ margin: '8px 0 0' }}>
                  You’re checked in to {roomName(me.earningIn)}, which earns {pointsText(rateOf(view.settings, me.earningIn))} an hour.
                </PanelHint>
              )}
              {me && me.minutes.length > 0 && (
                <PanelHint style={{ margin: '8px 0 0' }}>
                  Counted today: {me.minutes.map((m) => `${roomName(m.place)} ${minutesText(m.minutes)}`).join(', ')}.
                </PanelHint>
              )}
            </>
          )}
        </Panel>
      )}

      {view && (
        <Panel aria-labelledby="rules">
          <h2 id="rules">How it works</h2>
          <List>
            <li>
              Each hour from {view.settings.start} to {view.settings.end}, {workdaysText(view.settings.workdays)}, earns points in these rooms:
              <List>
                {earning.map((r) => (
                  <li key={r.place}>
                    {roomName(r.place)}: {pointsText(r.perHour)}
                  </li>
                ))}
              </List>
            </li>
            <li>
              Up to {view.settings.dailyCapHours} hours a day count, from all rooms together, starting with the ones that earn the most.
            </li>
            {view.settings.missPenalty > 0 && (
              <li>
                Not checking in at all on a workday costs {pointsText(view.settings.missPenalty)}. Work from home, Out of Office and Off all
                count as checking in. A day when nobody checks in costs nobody anything.
              </li>
            )}
            <li>
              The day’s points are added to your balance at {view.settings.end}, when office hours end. You don’t have to do anything, and
              leaving early keeps what you’ve earned.
            </li>
            <li>Points never go below zero.</li>
            <li>
              Spend them in the <a href="/shop">Marketplace</a> on things for your character and food for the office cat.
            </li>
          </List>
        </Panel>
      )}

      {username && shop && shop.purchases.length > 0 && (
        <Panel aria-labelledby="bought">
          <h2 id="bought">Your purchases</h2>
          <PurchaseList purchases={shop.purchases} />
        </Panel>
      )}

      {view && username && myDays.length > 0 && (
        <Panel aria-labelledby="days">
          <h2 id="days">Your last days</h2>
          <Table>
            <tbody>
              {myDays.map((d) => (
                <tr key={d.day}>
                  <td>{dayText(d.day)}</td>
                  <td className="num">
                    {[d.earned > 0 && `+${d.earned}`, d.lost && `${d.lost} not claimed`, d.penalty > 0 && `−${d.penalty} (no check-in)`]
                      .filter(Boolean)
                      .join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      )}

      {view && view.adjustments.length > 0 && (
        <Panel aria-labelledby="changes">
          <h2 id="changes">Changes by the admin</h2>
          <Table>
            <tbody>
              {view.adjustments.map((a) => (
                <tr key={`${a.at}-${a.username}`}>
                  <td>{nameOf(a.username)}</td>
                  <td>{a.reason}</td>
                  <td>{a.amount > 0 ? `+${a.amount}` : `−${-a.amount}`}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      )}
    </Page>
  );
}
