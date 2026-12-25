// The admin's "Reward points" panel: the rate, the Work from home rate, cap, penalty, office hours and workdays, which offices
// earn, and changing someone's points by hand with a reason.
import { useEffect, useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { MAX_REASON, type PointsSettings } from '../../shared/points.ts';
import type { Place, TeamUser } from '../../shared/types.ts';
import { useMessage } from '../lib/hooks.ts';
import { theme } from '../styles/theme.ts';
import { Button, Chip, Chips, Field, FieldLabel, Input, PanelHint, Row, StackPanel } from '../styles/ui.ts';
import { StatusLine } from './SheetNav.tsx';

type AdminCall = <T = unknown>(method: string, url: string, body?: unknown) => Promise<T>;
type ShowMessage = (text: string, isError?: boolean) => void;
type Runner = (action: () => Promise<unknown>, done: string, show: ShowMessage) => Promise<void>;
type AdminView = { settings: PointsSettings };

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const Fields = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 10px;
`;

const Select = styled.select`
  padding: 8px 10px;
  border: ${theme.thinLine};
  border-radius: 12px;
  background: ${theme.white};
  font: inherit;
`;

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export function PointsAdminPanel({ users, places, call, run }: { users: TeamUser[]; places: Place[]; call: AdminCall; run: Runner }) {
  const [settings, setSettings] = useState<PointsSettings | null>(null);
  const [message, showMessage] = useMessage(2500);
  const [adjustMessage, showAdjustMessage] = useMessage(2500);
  const [who, setWho] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  function apply(view: AdminView) {
    setSettings(view.settings);
  }

  useEffect(() => {
    void run(() => call<AdminView>('GET', '/api/points/admin').then(apply), '', showMessage);
  }, [call, run, showMessage]);

  if (!settings) return null;
  const set = (change: Partial<PointsSettings>) => setSettings({ ...settings, ...change });
  const number = (key: 'perHour' | 'wfhPercent' | 'dailyCapHours' | 'missPenalty') => ({
    type: 'number' as const,
    min: key === 'dailyCapHours' ? 1 : 0,
    max: key === 'dailyCapHours' ? 24 : key === 'wfhPercent' ? 100 : undefined,
    required: true,
    value: String(settings[key]),
    onChange: (event: { target: { value: string } }) => set({ [key]: Number(event.target.value) }),
  });

  function save(event: FormEvent) {
    event.preventDefault();
    void run(() => call<AdminView>('PATCH', '/api/points/admin', settings).then(apply), 'Points settings saved', showMessage);
  }

  function adjust(event: FormEvent) {
    event.preventDefault();
    const body = { username: who, amount: Number(amount), reason };
    void run(
      () => call('POST', '/api/points/admin/adjust', body).then(() => (setAmount(''), setReason(''))),
      'Points changed',
      showAdjustMessage,
    );
  }

  return (
    <>
      <StackPanel as="form" onSubmit={save}>
        <h2>Reward points</h2>
        <PanelHint style={{ margin: 0 }}>
          People earn points for time in an earning office during office hours on workdays. Work from home earns the
          percentage you set of the office’s points, and 0 means nothing. The day’s points go into
          their balance by themselves when office hours end. Someone who doesn’t check in at all on a workday
          loses points, unless nobody checked in that day. Points never go below zero. People see their own on{' '}
          <a href="/points">Reward points</a>, and everyone's balance is on their card on the map.
        </PanelHint>
        <Fields>
          <Field>
            <FieldLabel>Points an hour</FieldLabel>
            <Input {...number('perHour')} />
          </Field>
          <Field>
            <FieldLabel>Work from home rate (%)</FieldLabel>
            <Input {...number('wfhPercent')} />
          </Field>
          <Field>
            <FieldLabel>Hours a day, at most</FieldLabel>
            <Input {...number('dailyCapHours')} />
          </Field>
          <Field>
            <FieldLabel>Lost without a check-in</FieldLabel>
            <Input {...number('missPenalty')} />
          </Field>
          <Field>
            <FieldLabel>Office hours start</FieldLabel>
            <Input type="time" required value={settings.start} onChange={(e) => set({ start: e.target.value })} />
          </Field>
          <Field>
            <FieldLabel>Office hours end</FieldLabel>
            <Input type="time" required value={settings.end} onChange={(e) => set({ end: e.target.value })} />
          </Field>
        </Fields>

        <FieldLabel id="points-days">Workdays</FieldLabel>
        <Chips role="group" aria-labelledby="points-days">
          {DAYS.map((day, i) => (
            <Chip key={day} type="button" aria-pressed={settings.workdays.includes(i)} onClick={() => set({ workdays: toggle(settings.workdays, i) })}>
              {day}
            </Chip>
          ))}
        </Chips>

        <FieldLabel id="points-offices">Offices that earn</FieldLabel>
        <Chips role="group" aria-labelledby="points-offices">
          {places.map((place, i) => {
            // With none picked, the first office earns.
            const on = settings.offices.length ? settings.offices.includes(place.id) : i === 0;
            const offices = settings.offices.length ? settings.offices : places.slice(0, 1).map((p) => p.id);
            return (
              <Chip key={place.id} type="button" aria-pressed={on} onClick={() => set({ offices: toggle(offices, place.id) })}>
                {place.name}
              </Chip>
            );
          })}
        </Chips>

        <Row style={{ flexWrap: 'wrap' }}>
          <Button type="submit" $primary>
            Save points settings
          </Button>
        </Row>
        <StatusLine message={message} />
      </StackPanel>

      <StackPanel as="form" onSubmit={adjust}>
        <h2>Change someone’s points</h2>
        <PanelHint style={{ margin: 0 }}>Use a minus sign to take points away. Everyone sees the change and its reason.</PanelHint>
        <Fields>
          <Field>
            <FieldLabel>Person</FieldLabel>
            <Select required value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">Pick someone</option>
              {users.map((u) => (
                <option key={u.username} value={u.username}>
                  {u.nickname}
                </option>
              ))}
            </Select>
          </Field>
          <Field>
            <FieldLabel>Points</FieldLabel>
            <Input type="number" required step={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
        </Fields>
        <Field>
          <FieldLabel>Reason</FieldLabel>
          <Input required maxLength={MAX_REASON} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Row>
          <Button type="submit">Change points</Button>
        </Row>
        <StatusLine message={adjustMessage} />
      </StackPanel>
    </>
  );
}
