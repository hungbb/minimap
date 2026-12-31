// Tests the New Year party's times, on Vietnam's clock, and what a present may hold.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ballDrop, isMidnightParty, MAX_PRESENT_WISH, partyPhase, partyYear, presentPoints, presentsOpen, presentWish, PRESENT_WISHES, vietnamDay,
} from './newYear.ts';

const at = (time: string) => new Date(`${time}+07:00`);

test('the party runs from 23:00 to the end of the first of January, by Vietnam’s clock', () => {
  assert.equal(partyPhase(at('2026-12-31T22:59:59')), 'none');
  assert.equal(partyPhase(at('2026-12-31T23:00:00')), 'countdown');
  assert.equal(partyPhase(at('2026-12-31T23:59:59.999')), 'countdown');
  assert.equal(partyPhase(at('2027-01-01T00:00:00')), 'full');
  assert.equal(partyPhase(at('2027-01-01T00:14:59.999')), 'full');
  assert.equal(partyPhase(at('2027-01-01T00:15:00')), 'waves');
  assert.equal(partyPhase(at('2027-01-01T23:59:59.999')), 'waves');
  assert.equal(partyPhase(at('2027-01-02T00:00:00')), 'none');
  assert.equal(partyPhase(at('2027-07-15T12:00:00')), 'none');
});

test('each hour of the first of January opens with a minute at full power', () => {
  for (let hour = 1; hour < 24; hour++) {
    const time = `2027-01-01T${String(hour).padStart(2, '0')}`;
    assert.equal(partyPhase(at(`${time}:00:59`)), 'full');
    assert.equal(partyPhase(at(`${time}:01:00`)), 'waves');
  }
});

test('presents are there for exactly 15 minutes, only in a year the team chose', () => {
  assert.equal(presentsOpen(at('2026-12-31T23:59:59.999')), false);
  assert.equal(presentsOpen(at('2027-01-01T00:00:00')), true);
  assert.equal(presentsOpen(at('2027-01-01T00:14:59.999')), true);
  assert.equal(presentsOpen(at('2027-01-01T00:15:00')), false);
  assert.equal(presentsOpen(at('2027-01-01T01:00:10')), false);
  assert.equal(isMidnightParty(at('2028-01-01T00:05:00')), true);
  assert.equal(presentsOpen(at('2028-01-01T00:05:00')), false);
});

test('the ball slides down in the last minute, then stays down', () => {
  assert.equal(ballDrop(at('2026-12-31T23:59:00')), 0);
  assert.equal(ballDrop(at('2026-12-31T23:59:30')), 0.5);
  assert.equal(ballDrop(at('2027-01-01T00:00:00')), 1);
  assert.equal(ballDrop(at('2027-01-20T10:00:00')), 1);
  assert.equal(partyYear(at('2026-12-31T23:59:59')), 2027);
  assert.equal(partyYear(at('2027-01-01T00:00:00')), 2027);
  assert.equal(vietnamDay(new Date('2026-12-31T17:00:00Z')), '2027-01-01');
});

test('a present holds 500 to 1000 points, both ends included', () => {
  assert.equal(presentPoints(0), 500);
  assert.equal(presentPoints(1 - 2 ** -32), 1000);
  assert.equal(presentPoints(0.5), 750);
});

test('wishes are different until they run out, and all can be stored', () => {
  assert.equal(new Set(PRESENT_WISHES).size, PRESENT_WISHES.length);
  for (const wish of PRESENT_WISHES) assert.ok(wish.length > 0 && wish.length <= MAX_PRESENT_WISH && wish === wish.trim(), wish);
  const used: string[] = [];
  for (let i = 0; i < PRESENT_WISHES.length; i++) used.push(presentWish(0.999, used));
  assert.equal(new Set(used).size, PRESENT_WISHES.length);
  assert.ok(PRESENT_WISHES.includes(presentWish(0.3, used)));
});
