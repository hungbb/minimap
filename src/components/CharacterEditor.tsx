// Lets someone change their character's body color and choose what to wear from the things
// they bought in the shop. Drawing on the face is gone: the shop sells eyes, mouths and the rest.
import { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import type { CharacterDesign } from '../../shared/look.ts';
import { DESK_SLOTS, isDeskSlot, itemOf, SLOT_NAMES, SLOTS, type Equipped, type ShopMe, type Slot } from '../../shared/shop.ts';
import type { TeamUser } from '../../shared/types.ts';
import { api, errorText } from '../lib/api.ts';
import { useMessage, type Message } from '../lib/hooks.ts';
import { defaultDesign, DEFAULT_COLORS, userLook } from '../lib/look.ts';
import { theme } from '../styles/theme.ts';
import { Button, Chip, Chips, FieldLabel, PanelHint, Row, StackPanel } from '../styles/ui.ts';
import { DeskArt } from './DeskArt.tsx';
import { MochiArt } from './Mochi.tsx';
import { StatusLine } from './SheetNav.tsx';

const SKIN_TONES = ['#ffe3cc', '#f6c9a0', '#dca477', '#a9714b', '#6f4a33'];
const BODY_COLORS = [...SKIN_TONES, ...DEFAULT_COLORS];

const Preview = styled.svg`
  display: block;
  width: 100%;
  max-width: 260px;
  aspect-ratio: 1;
  margin: 0 auto;
  border: ${theme.thinLine};
  border-radius: 18px;
  background: radial-gradient(${theme.divider} 1px, transparent 1.5px) 0 0 / 14px 14px, ${theme.white};
`;

const ToolGroup = styled.div`
  display: grid;
  gap: 5px;
`;

const Swatches = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9px;
`;

const Swatch = styled.button<{ $color: string }>`
  width: 32px;
  height: 32px;
  padding: 0;
  border: ${theme.thinLine};
  border-radius: 50%;
  background: ${({ $color }) => $color};
  cursor: pointer;

  &[aria-pressed='true'] { box-shadow: 0 0 0 2px ${theme.paper}, 0 0 0 5px ${theme.ink}; }
`;

const CustomColor = styled.input`
  width: 42px;
  height: 32px;
  padding: 0;
  border: ${theme.thinLine};
  border-radius: 10px;
  background: ${theme.white};
  cursor: pointer;
`;

const Actions = styled(Row)`
  flex-wrap: wrap;
`;

const Hint = styled(PanelHint)`
  margin: 0;
`;

interface CharacterEditorProps {
  user: TeamUser;
  token: string;
  /** Whether the last save worked, shown under the Save button. */
  message: Message;
  onSave: (design: CharacterDesign) => void;
}

export function CharacterEditor({ user, token, message, onSave }: CharacterEditorProps) {
  const saved = user.look ?? defaultDesign(user.username);
  const [draft, setDraft] = useState<CharacterDesign>(saved);
  const [mine, setMine] = useState<ShopMe | null>(null);
  const [wardrobeMessage, showWardrobeMessage] = useMessage(2500);

  // Take on a color saved from another device, unless there is an unsaved pick here.
  const lastSaved = useRef(saved.color);
  useEffect(() => {
    if (lastSaved.current === saved.color) return;
    setDraft((current) => (current.color === lastSaved.current ? { color: saved.color } : current));
    lastSaved.current = saved.color;
  }, [saved.color]);

  useEffect(() => {
    let current = true;
    api<ShopMe>('GET', '/api/shop/me', undefined, { Authorization: `Bearer ${token}` })
      .then((result) => current && setMine(result))
      .catch((err) => current && showWardrobeMessage(errorText(err), true));
    return () => {
      current = false;
    };
  }, [token, showWardrobeMessage]);

  async function wear(slot: Slot, id: string | null) {
    if (!mine) return;
    const equipped: Equipped = { ...mine.equipped };
    if (id) equipped[slot] = id;
    else delete equipped[slot];
    try {
      setMine(await api<ShopMe>('PATCH', '/api/shop/me', { equipped }, { Authorization: `Bearer ${token}` }));
      const name = itemOf(id)?.name;
      if (isDeskSlot(slot)) showWardrobeMessage(id ? `${name} is on your desk` : 'Put away');
      else showWardrobeMessage(id ? `Wearing ${name}` : 'Taken off');
    } catch (err) {
      showWardrobeMessage(errorText(err), true);
    }
  }

  const wearing = mine?.equipped ?? user.wear ?? {};
  const showDesk = DESK_SLOTS.some((slot) => wearing[slot]);
  const owned = (mine?.owned ?? []).map(itemOf).filter((item) => item !== undefined);

  return (
    <StackPanel>
      <h2>Your character</h2>
      <Hint>Pick a body color, and wear what you bought in the shop. It shows on the map in 2D and 3D.</Hint>

      <Preview viewBox={showDesk ? '-15 -16 94 94' : '-12 -16 88 82'} role="img" aria-label="Your character">
        <MochiArt look={{ ...userLook({ ...user, wear: wearing }), color: draft.color }} />
        {/* The desk at the size and spot it has on the map, where a character is 52 px and a desk 66. */}
        {showDesk && <g transform="translate(-7.3 50) scale(1.19)"><DeskArt wear={wearing} /></g>}
      </Preview>

      <ToolGroup>
        <FieldLabel>Body color</FieldLabel>
        <Swatches>
          {BODY_COLORS.map((value) => (
            <Swatch key={value} type="button" $color={value} aria-label={`Body color ${value}`} aria-pressed={draft.color === value} onClick={() => setDraft({ color: value })} />
          ))}
          <CustomColor type="color" aria-label="Custom body color" value={draft.color} onChange={(event) => setDraft({ color: event.target.value })} />
        </Swatches>
      </ToolGroup>

      <Actions>
        <Button $primary type="button" disabled={draft.color === saved.color} onClick={() => onSave(draft)}>Save color</Button>
        <Button type="button" onClick={() => setDraft(defaultDesign(user.username))}>Start over</Button>
      </Actions>
      <StatusLine message={message} />

      <h2>Your wardrobe</h2>
      {mine && owned.length === 0 && <Hint>You own nothing yet. Spend your reward points in the shop.</Hint>}
      {SLOTS.map((slot) => {
        const items = owned.filter((item) => item.slot === slot);
        if (!items.length) return null;
        return (
          <ToolGroup key={slot}>
            <FieldLabel>{SLOT_NAMES[slot]}</FieldLabel>
            <Chips>
              {items.map((item) => (
                <Chip key={item.id} type="button" aria-pressed={wearing[slot] === item.id} onClick={() => void wear(slot, wearing[slot] === item.id ? null : item.id)}>
                  {item.name}
                </Chip>
              ))}
            </Chips>
          </ToolGroup>
        );
      })}
      <Actions>
        <Button as="a" href="/shop">Open the shop</Button>
      </Actions>
      <StatusLine message={wardrobeMessage} />
    </StackPanel>
  );
}
