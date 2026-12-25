// The office cat's card: the cat turning in 3D, its name, how grown up it is, how it feels, who
// fed it today, and for people who are logged in: how much the cat likes them, the cat food they
// carry and a Feed button for each food. It opens beside the cat, like a person's card.
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styled from 'styled-components';
import {
  affinityLevel,
  affinityProgress,
  affinityText,
  FOODS,
  GOOD_DAY_FEEDS,
  levelName,
  MAX_FEEDS_A_DAY,
  moodText,
  pairValue,
  stageText,
  type FoodId,
  type PetMe,
  type PetView,
} from '../../shared/pet.ts';
import type { AuthResult, TeamUser } from '../../shared/types.ts';
import { api, errorText } from '../lib/api.ts';
import { useReducedMotion } from '../lib/hooks.ts';
import { supportsWebGL } from '../lib/webgl.ts';
import type { PetShown } from '../lib/petLook.ts';
import { CatArt } from '../map/OfficeCat2D.tsx';
import { theme } from '../styles/theme.ts';
import { Button } from '../styles/ui.ts';
import { Card, place } from './DetailCard.tsx';
import { FoodArt } from './FoodArt.tsx';
import type { PetCat3DProps } from './PetCat3D.tsx';

// three.js is large, so the 3D cat loads only when the card opens. If it can't load, the
// 2D drawing takes its place.
const PetCat3D = lazy(() =>
  import('./PetCat3D.tsx').catch(() => ({ default: ({ pet }: PetCat3DProps) => <CatArt mood={pet.mood} /> })),
);

const Head = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;

  h3 { font-size: 21px; overflow-wrap: anywhere; }
`;

// The cat's own little stage: 3D when it can, the 2D drawing otherwise.
const Portrait = styled.div`
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 92px;
  height: 84px;
  border: ${theme.thinLine};
  border-radius: 14px;
  background: radial-gradient(circle at 50% 70%, #fff8ec, #ffe1c2);
  overflow: hidden;

  svg { width: 70px; }
`;

const Line = styled.p`
  margin: 9px 0 0;
  overflow-wrap: anywhere;
`;

const Soft = styled(Line)`
  color: ${theme.inkSoft};
  font-size: 14px;
  font-weight: 700;
`;

const Problem = styled(Line)`
  color: ${theme.error};
  font-weight: 800;
`;

const Bar = styled.div`
  height: 14px;
  margin-top: 4px;
  overflow: hidden;
  border: ${theme.thinLine};
  border-radius: 999px;
  background: ${theme.white};

  i { display: block; height: 100%; background: #ff7fb0; transition: width .4s; }
`;

const Food = styled.div`
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 8px;
  padding: 5px 0;
  border-top: ${theme.dashedLine};
  font-size: 14px;
  line-height: 1.25;

  small { display: block; color: ${theme.inkSoft}; }
`;

interface PetCardProps {
  pet: PetView;
  shown: PetShown;
  users: TeamUser[];
  login: AuthResult | null;
  anchor: HTMLElement;
  /** Whether the cat's voice plays on this screen. */
  soundOn: boolean;
  onSound: () => void;
  onClose: () => void;
}

export function PetCard({ pet, shown, users, login, anchor, soundOn, onSound, onClose }: PetCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [feeding, setFeeding] = useState(false);
  const [error, setError] = useState('');
  const reduced = useReducedMotion();
  const [use3D, setUse3D] = useState(() => supportsWebGL());
  const flat = useMemo(() => <CatArt mood={shown.mood} />, [shown.mood]);

  useLayoutEffect(() => {
    if (cardRef.current) place(cardRef.current, anchor);
  });

  // Follows the cat while the 3D camera moves.
  useEffect(() => {
    let frame = requestAnimationFrame(function follow() {
      if (cardRef.current) place(cardRef.current, anchor);
      frame = requestAnimationFrame(follow);
    });
    return () => cancelAnimationFrame(frame);
  }, [anchor]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Element;
      if (cardRef.current?.contains(target) || target.closest?.('[data-office-cat]')) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [onClose]);

  const nickname = (name: string) => users.find((u) => u.username === name)?.nickname || name;
  const left = GOOD_DAY_FEEDS - pet.fed.length;
  // The food someone carries is theirs alone, so it comes from its own request.
  const [mine, setMine] = useState<PetMe | null>(null);
  const token = login?.token;
  useEffect(() => {
    if (!token) return;
    let current = true;
    api<PetMe>('GET', '/api/pet/me', undefined, { Authorization: `Bearer ${token}` })
      .then((result) => current && setMine(result))
      .catch((err) => current && setError(errorText(err)));
    return () => {
      current = false;
    };
  }, [token]);
  const affinity = mine?.affinity ?? (login ? pairValue(pet.affinity, login.username) : 0);
  const feedsLeft = MAX_FEEDS_A_DAY - (mine?.feedsToday ?? 0);
  const favorites = [...pet.affinity].sort((a, b) => b[1] - a[1]).slice(0, 3);

  async function feed(food: FoodId) {
    if (!login) return;
    setFeeding(true);
    setError('');
    try {
      // The live update brings the feed, and with it the hop.
      const result = await api<{ me: PetMe }>('POST', '/api/pet/feed', { food }, { Authorization: `Bearer ${login.token}` });
      setMine(result.me);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setFeeding(false);
    }
  }

  return createPortal(
    <Card role="dialog" aria-label={`${pet.name}, the office cat`} ref={cardRef}>
      <Head>
        <Portrait>
          {use3D ? (
            <Suspense fallback={flat}>
              <PetCat3D pet={shown} reduced={reduced} onFail={() => setUse3D(false)} />
            </Suspense>
          ) : (
            flat
          )}
        </Portrait>
        <div>
          <h3>{pet.name}</h3>
          <Soft style={{ margin: 0 }}>{stageText(pet)}</Soft>
        </div>
      </Head>
      <Line>{moodText(shown.mood, pet.name)}</Line>
      <Soft>
        {pet.fed.length ? `Fed today by ${pet.fed.map(nickname).join(', ')}.` : `Nobody has fed ${pet.name} today.`}
        {left > 0 ? ` ${left} more for a good day.` : ' Today is a good day!'}
      </Soft>
      {favorites.length > 0 && (
        <Soft>
          {pet.name}'s favorites: {favorites.map(([name, value]) => `${nickname(name)} (${levelName(affinityLevel(value))})`).join(', ')}.
        </Soft>
      )}
      {login ? (
        <>
          <Line style={{ fontWeight: 800 }}>
            {pet.name} and you: ♥ {affinity}
          </Line>
          <Bar role="img" aria-label={affinityText(affinity)}>
            <i style={{ width: `${Math.round(affinityProgress(affinity) * 100)}%` }} />
          </Bar>
          <Soft style={{ marginTop: 4 }}>{affinityText(affinity)}.</Soft>
          <Soft>
            {feedsLeft > 0 ? `You can feed ${pet.name} ${feedsLeft} more time${feedsLeft === 1 ? '' : 's'} today.` : `${pet.name} is full. Come back tomorrow.`}
          </Soft>
          {mine &&
            FOODS.map((food) => (
              <Food key={food.id}>
                <FoodArt food={food.id} size={30} />
                <span>
                  {food.name} ×&nbsp;{mine.food[food.id]}
                  <small>+{food.affection} affection</small>
                </span>
                <Button $small type="button" aria-label={`Feed ${pet.name} ${food.name}`} disabled={feeding || feedsLeft <= 0 || mine.food[food.id] < 1} onClick={() => void feed(food.id)}>
                  Feed
                </Button>
              </Food>
            ))}
          <Soft>
            <a href="/shop">Buy cat food in the shop</a>
          </Soft>
          <Line>
            <Button $small type="button" aria-pressed={soundOn} onClick={onSound}>
              Cat sounds
            </Button>
          </Line>
        </>
      ) : (
        <Soft>Log in on <a href="/me">Update status</a> to feed {pet.name}.</Soft>
      )}
      {error && <Problem role="alert">{error}</Problem>}
    </Card>,
    document.body,
  );
}
