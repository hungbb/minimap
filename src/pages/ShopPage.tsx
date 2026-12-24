// The marketplace page (/shop): spend reward points on things for your character, your name and
// the office cat. Try items on in the fitting room before buying, and wear what you own.
import { useCallback, useEffect, useState } from 'react';
import styled, { css, keyframes } from 'styled-components';
import { affinityLevel, FOODS, levelName, type FoodId, type PetMe } from '../../shared/pet.ts';
import { pointsText } from '../../shared/points.ts';
import {
  CATEGORIES,
  CATEGORY_NOTES,
  DESK_SLOTS,
  isDeskSlot,
  itemOf,
  ITEMS,
  RARITIES,
  SLOT_NAMES,
  SLOTS,
  type Category,
  type Equipped,
  type Item,
  type ShopMe,
} from '../../shared/shop.ts';
import type { TeamUser } from '../../shared/types.ts';
import { BadgeName, BadgeTitle } from '../components/Badge.tsx';
import { Desk, DeskItemPicture } from '../components/DeskArt.tsx';
import { EmoteStage } from '../components/EmoteStage.tsx';
import { FoodArt } from '../components/FoodArt.tsx';
import { Mochi } from '../components/Mochi.tsx';
import { PurchaseList } from '../components/PurchaseList.tsx';
import { SheetNav, StatusLine } from '../components/SheetNav.tsx';
import { api, errorText } from '../lib/api.ts';
import { useMessage, useTeamState } from '../lib/hooks.ts';
import { savedLogin } from '../lib/savedLogin.ts';
import { animOf, frameOf, titleOf } from '../lib/shopArt.ts';
import { media, theme } from '../styles/theme.ts';
import { Button, Chip, Chips, Panel, PanelHint } from '../styles/ui.ts';

const Page = styled.div`
  width: min(1080px, 100%);
  margin: 0 auto;
  padding: 0 16px 40px;

  h1 { font-size: 30px; }
`;

const Top = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
`;

const Coin = styled.span`
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
  border: ${theme.thinLine};
  border-radius: 50%;
  background: #ffd23f;
  font: 800 12px/1 ${theme.displayFont};
`;

const Balance = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 2px 14px;
  border: ${theme.line};
  border-radius: 999px;
  background: ${theme.butter};
  font: 800 20px ${theme.displayFont};
  text-decoration: none;
`;

const Columns = styled.div`
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 14px;
  align-items: start;

  ${media.phone} { grid-template-columns: minmax(0, 1fr); }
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

const Slots = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
  margin: 10px 0;
  font-size: 12px;
`;

const SlotBox = styled.span<{ $trying: boolean }>`
  padding: 2px 8px;
  overflow: hidden;
  border: 2px dashed ${({ $trying }) => ($trying ? '#ff8c42' : theme.divider)};
  border-radius: 9px;
  background: ${({ $trying }) => ($trying ? '#fff3e2' : 'transparent')};
  white-space: nowrap;
  text-overflow: ellipsis;

  b { color: ${theme.inkSoft}; }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
  margin-top: 12px;
`;

const Card = styled.div<{ $trying: boolean }>`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border: ${theme.thinLine};
  border-radius: 14px;
  background: ${theme.white};
  text-align: center;
  ${({ $trying }) => $trying && `box-shadow: 0 0 0 3px ${theme.focus};`}

  h3 { font-size: 16px; }
  small { min-height: 32px; color: ${theme.inkSoft}; font-size: 12px; line-height: 1.3; }
`;

const Thumb = styled.button`
  display: grid;
  place-items: center;
  height: 96px;
  padding: 14px 0 0;
  border: 0;
  border-radius: 10px;
  background: #f6f5fc;
  cursor: pointer;

  > svg { width: 72px; height: 72px; }
  &:disabled { cursor: default; }
`;

const shine = keyframes`
  to { background-position: -250% 0; }
`;

const RARITY_COLORS = ['#eeeeee', theme.mint, '#a9d4ff', '#d3bdff'];

const Rarity = styled.span<{ $rarity: number }>`
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 1;
  padding: 0 7px;
  border: ${theme.thinLine};
  border-radius: 8px;
  background: ${({ $rarity }) => RARITY_COLORS[$rarity] ?? '#ffd23f'};
  font-size: 11px;
  font-weight: 800;
  ${({ $rarity }) =>
    $rarity >= 4 &&
    css`
      background: linear-gradient(110deg, #ffd23f 30%, #fff7c9 50%, #ffd23f 70%) 0 0 / 250% 100%;
      animation: ${shine} 2s linear infinite;
      ${media.reducedMotion} { animation: none; }
    `}
`;

const Price = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font: 800 16px ${theme.displayFont};
`;

const PREVIEW_COLOR = '#ffe27a';

/** A small picture of an item: on a plain character, or as the name tag it changes. */
function ItemPicture({ item }: { item: Item }) {
  if (item.slot === 'frame') return <BadgeName $frame={frameOf({ frame: item.id })}>Name</BadgeName>;
  if (item.slot === 'title') {
    const title = titleOf({ title: item.id });
    return title ? <BadgeTitle $style={title.style}>{title.text}</BadgeTitle> : null;
  }
  if (isDeskSlot(item.slot)) return <DeskItemPicture slot={item.slot} id={item.id} />;
  const wear: Equipped = item.slot === 'anim' ? {} : { [item.slot]: item.id };
  return <Mochi user={{ username: 'shop', look: { color: PREVIEW_COLOR }, wear }} />;
}

export function ShopPage() {
  const { state, points, pet } = useTeamState();
  const [auth] = useState(() => savedLogin());
  const [mine, setMine] = useState<ShopMe | null>(null);
  const [petMe, setPetMe] = useState<PetMe | null>(null);
  const [category, setCategory] = useState<Category>('Face');
  const [trying, setTrying] = useState<Equipped>({});
  const [playing, setPlaying] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, showMessage] = useMessage();

  useEffect(() => {
    document.title = 'Marketplace';
  }, []);

  const headers = auth ? { Authorization: `Bearer ${auth.token}` } : undefined;
  const token = auth?.token;
  const load = useCallback(() => {
    if (!token) return;
    const authHeaders = { Authorization: `Bearer ${token}` };
    api<ShopMe>('GET', '/api/shop/me', undefined, authHeaders).then(setMine).catch(() => {});
    api<PetMe>('GET', '/api/pet/me', undefined, authHeaders).then(setPetMe).catch(() => {});
  }, [token]);
  useEffect(load, [load]);

  // The username is only trusted while it is still on the team.
  const user: TeamUser | undefined = state?.users.find((u) => u.username === auth?.username);
  const balance = points?.board.find((line) => line.username === user?.username)?.balance ?? 0;
  const owned = new Set(mine?.owned ?? []);
  const wearing: Equipped = mine?.equipped ?? {};
  const shown: Equipped = { ...wearing, ...trying };
  const level = affinityLevel(petMe?.affinity ?? 0);

  function tryOn(item: Item) {
    if (item.slot === 'anim') setPlaying((n) => n + 1);
    setTrying((current) => {
      const next = { ...current };
      if (current[item.slot] === item.id && item.slot !== 'anim') delete next[item.slot];
      else next[item.slot] = item.id;
      return next;
    });
    if (!owned.has(item.id)) showMessage(`Trying ${item.name}. Buy it to keep it.`);
  }

  async function act(run: () => Promise<string>) {
    setBusy(true);
    try {
      showMessage(await run());
    } catch (err) {
      showMessage(errorText(err), true);
    } finally {
      setBusy(false);
    }
  }

  const buy = (item: Item) =>
    act(async () => {
      setMine(await api<ShopMe>('POST', '/api/shop/buy', { item: item.id }, headers));
      setTrying((current) => {
        const { [item.slot]: _bought, ...rest } = current;
        return rest;
      });
      return `Bought ${item.name} for ${pointsText(item.price)}. ${isDeskSlot(item.slot) ? "It's on your desk" : "You're wearing it"} now.`;
    });

  const buyFood = (food: FoodId, quantity: number) =>
    act(async () => {
      setMine(await api<ShopMe>('POST', '/api/shop/buy', { item: `food.${food}`, quantity }, headers));
      load();
      return `Bought ${quantity} ${FOODS.find((f) => f.id === food)?.name}. Feed ${pet?.name ?? 'the cat'} from its card on the map.`;
    });

  const wear = (item: Item, on: boolean) =>
    act(async () => {
      const equipped: Equipped = { ...wearing };
      if (on) equipped[item.slot] = item.id;
      else delete equipped[item.slot];
      setMine(await api<ShopMe>('PATCH', '/api/shop/me', { equipped }, headers));
      setTrying((current) => {
        const { [item.slot]: _worn, ...rest } = current;
        return rest;
      });
      if (isDeskSlot(item.slot)) return on ? `${item.name} is on your desk.` : `Put away ${item.name}.`;
      return on ? `Wearing ${item.name}.` : `Took off ${item.name}.`;
    });

  const anim = animOf(shown);
  const showDesk = DESK_SLOTS.some((slot) => shown[slot]);

  return (
    <Page>
      <SheetNav links={[{ href: '/', label: 'Map' }, { href: '/me', label: 'My status' }, { href: '/points', label: 'Points' }]} />
      <Top>
        <h1>Marketplace</h1>
        {user && (
          <Balance href="/points" aria-label={`You have ${pointsText(balance)}. Open reward points.`}>
            <Coin>P</Coin>
            {balance.toLocaleString('en-US')}
          </Balance>
        )}
      </Top>

      <Columns>
        <Panel aria-labelledby="fitting">
          <h2 id="fitting">Fitting room</h2>
          {!user && (
            <PanelHint>
              Log in on <a href="/me">My status</a> to buy things and try them on.
            </PanelHint>
          )}
          {user && (
            <>
              <Stage>
                <Figure $desk={showDesk}>
                  <EmoteStage anim={anim} play={playing}>
                    <Mochi user={{ ...user, wear: shown }} />
                  </EmoteStage>
                  {showDesk && <Desk wear={shown} style={{ width: 182, height: 61, bottom: -28 }} />}
                </Figure>
                {titleOf(shown) && <BadgeTitle $style={titleOf(shown)!.style}>{titleOf(shown)!.text}</BadgeTitle>}
                <BadgeName $frame={frameOf(shown)}>{user.nickname}</BadgeName>
              </Stage>
              <Slots>
                {SLOTS.map((slot) => (
                  <SlotBox key={slot} $trying={slot in trying && trying[slot] !== wearing[slot]}>
                    <b>{SLOT_NAMES[slot]}:</b> {itemOf(shown[slot])?.name ?? 'none'}
                  </SlotBox>
                ))}
              </Slots>
              <Chips>
                {anim && <Chip type="button" onClick={() => setPlaying((n) => n + 1)}>Play animation</Chip>}
                {Object.keys(trying).length > 0 && <Chip type="button" onClick={() => setTrying({})}>Take off try-ons</Chip>}
              </Chips>
              <PanelHint style={{ margin: '8px 0 0' }}>
                Click an item's picture to try it on. Change your body color on <a href="/account">Account</a>.
              </PanelHint>
            </>
          )}
          <StatusLine message={message} />
          {mine && mine.purchases.length > 0 && (
            <>
              <h2 style={{ fontSize: 18, marginTop: 10 }}>Your purchases</h2>
              <PurchaseList purchases={mine.purchases.slice(0, 8)} />
            </>
          )}
        </Panel>

        <Panel aria-label="Items">
          <Chips>
            {CATEGORIES.map((name) => (
              <Chip key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</Chip>
            ))}
          </Chips>
          <PanelHint style={{ margin: '8px 0 0' }}>{CATEGORY_NOTES[category]}</PanelHint>
          <Grid>
            {category === 'Cat food' &&
              FOODS.map((food, i) => (
                <Card key={food.id} $trying={false}>
                  <Rarity $rarity={i}>{RARITIES[i]}</Rarity>
                  <Thumb as="div" style={{ cursor: 'default' }}><FoodArt food={food.id} size={64} /></Thumb>
                  <h3>{food.name}</h3>
                  <small>+{food.affection} affection{petMe ? ` · you have ${petMe.food[food.id]}` : ''}</small>
                  <Price><Coin>P</Coin>{food.price}</Price>
                  <Chips style={{ justifyContent: 'center' }}>
                    <Button $small $primary type="button" aria-label={`Buy 1 ${food.name}`} disabled={!user || busy} onClick={() => void buyFood(food.id, 1)}>Buy 1</Button>
                    <Button $small type="button" aria-label={`Buy 5 ${food.name}`} disabled={!user || busy} onClick={() => void buyFood(food.id, 5)}>Buy 5</Button>
                  </Chips>
                </Card>
              ))}
            {ITEMS.filter((item) => item.category === category).map((item) => {
              const mineAlready = owned.has(item.id);
              const on = wearing[item.slot] === item.id;
              const [putOn, takeOff] = isDeskSlot(item.slot) ? ['Put on desk', 'Put away'] : ['Wear', 'Take off'];
              const locked = !mineAlready && item.needsLevel !== undefined && level < item.needsLevel;
              return (
                <Card key={item.id} $trying={trying[item.slot] === item.id}>
                  <Rarity $rarity={item.rarity}>{RARITIES[item.rarity]}</Rarity>
                  <Thumb type="button" disabled={!user} aria-label={`Try ${item.name}`} onClick={() => tryOn(item)}>
                    <ItemPicture item={item} />
                  </Thumb>
                  <h3>{item.name}</h3>
                  <small>{locked ? `Needs ${levelName(item.needsLevel!)} with the cat` : item.note}</small>
                  <Price>{mineAlready ? 'Owned' : <><Coin>P</Coin>{item.price.toLocaleString('en-US')}</>}</Price>
                  {mineAlready ? (
                    <Button $small type="button" aria-label={`${on ? takeOff : putOn}: ${item.name}`} disabled={busy} onClick={() => void wear(item, !on)}>{on ? takeOff : putOn}</Button>
                  ) : (
                    <Button $small $primary type="button" aria-label={`Buy ${item.name}`} disabled={!user || busy || locked} onClick={() => void buy(item)}>Buy</Button>
                  )}
                </Card>
              );
            })}
          </Grid>
        </Panel>
      </Columns>
    </Page>
  );
}
