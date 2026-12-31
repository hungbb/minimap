// Writes public/new-year.mid, the song the New Year clock tower plays: "Auld Lang Syne", the
// traditional tune sung at midnight, which nobody owns. Run it after changing the notes:
//
//   node scripts/make-new-year-song.ts
//
// To play another song you have the rights to, replace the .mid file instead.
import * as fs from 'node:fs';
import * as path from 'node:path';

const BEAT = 96;
const TEMPO = 96; // Beats a minute.

/** A pitch such as F4 or Bb2 as a MIDI number. */
function pitch(name: string): number {
  const [, letter, flat, octave] = /^([A-G])(b?)(\d)$/.exec(name)!;
  return { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter as 'C']! - (flat ? 1 : 0) + (Number(octave) + 1) * 12;
}

type Event = [tick: number, order: number, bytes: number[]];

function track(events: Event[]): Buffer {
  const out: number[] = [];
  let last = 0;
  for (const [tick, , bytes] of [...events].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    const delta = tick - last;
    last = tick;
    if (delta >= 128) out.push(0x80 | (delta >> 7));
    out.push(delta & 0x7f, ...bytes);
  }
  out.push(0, 0xff, 0x2f, 0);
  const head = Buffer.alloc(8);
  head.write('MTrk');
  head.writeUInt32BE(out.length, 4);
  return Buffer.concat([head, Buffer.from(out)]);
}

function part(channel: number, program: number, notes: { at: number; beats: number; pitch: number; velocity: number }[]): Buffer {
  const events: Event[] = [[0, 0, [0xc0 | channel, program]]];
  for (const note of notes) {
    const from = Math.round(note.at * BEAT);
    events.push([from, 2, [0x90 | channel, note.pitch, note.velocity]]);
    events.push([from + Math.round(note.beats * BEAT) - 4, 1, [0x80 | channel, note.pitch, 0]]);
  }
  return track(events);
}

// The melody: pitch and beats. One beat leads into the first bar.
const MELODY = `
C4 1  F4 1.5 F4 .5 F4 1 A4 1  G4 1.5 F4 .5 G4 1 A4 1  F4 1.5 F4 .5 A4 1 C5 1  D5 3
D5 1  C5 1.5 A4 .5 A4 1 F4 1  G4 1.5 F4 .5 G4 1 A4 1  F4 1.5 D4 .5 D4 1 C4 1  F4 3
D5 1  C5 1.5 A4 .5 A4 1 F4 1  G4 1.5 F4 .5 G4 1 D5 1  C5 1.5 A4 .5 A4 1 C5 1  D5 3
D5 1  C5 1.5 A4 .5 A4 1 F4 1  G4 1.5 F4 .5 G4 1 A4 1  F4 1.5 D4 .5 D4 1 C4 1  F4 4
`.trim().split(/\s+/);
// Two chords to a bar.
const CHORDS = 'F F C C F F7 Bb Bb F F C C Bb C F F F F C C F F7 Bb Bb F F C C Bb C F F'.split(' ');
const TONES: Record<string, string[]> = { F: ['F3', 'A3', 'C4'], F7: ['F3', 'A3', 'Eb4'], C: ['E3', 'G3', 'Bb3'], Bb: ['F3', 'Bb3', 'D4'] };
const BASS: Record<string, string> = { F: 'F2', F7: 'F2', C: 'C2', Bb: 'Bb1' };

let at = 0;
const melody = [];
for (let i = 0; i < MELODY.length; i += 2) {
  const beats = Number(MELODY[i + 1]);
  melody.push({ at, beats, pitch: pitch(MELODY[i]!) + 12, velocity: 100 });
  at += beats;
}
const chords = CHORDS.flatMap((name, i) => {
  const start = 1 + i * 2;
  // The last bar rings as one chord; the others ripple upwards.
  if (i >= CHORDS.length - 2) return i === CHORDS.length - 2 ? TONES[name]!.map((n) => ({ at: start, beats: 4, pitch: pitch(n), velocity: 58 })) : [];
  return [0, 1, 2, 1].map((k, step) => ({ at: start + step * 0.5, beats: 1, pitch: pitch(TONES[name]![k]!), velocity: 50 }));
});
const bass = CHORDS.map((name, i) => ({ at: 1 + i * 2, beats: 2, pitch: pitch(BASS[name]!), velocity: 70 }));

const tempo = Math.round(60_000_000 / TEMPO);
const head = Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 4, 0, BEAT]);
const file = path.join(import.meta.dirname, '..', 'public', 'new-year.mid');
fs.writeFileSync(file, Buffer.concat([
  head,
  track([[0, 0, [0xff, 0x51, 3, tempo >> 16, (tempo >> 8) & 0xff, tempo & 0xff]]]),
  part(0, 10, melody), // Music box.
  part(1, 0, chords), // Piano.
  part(2, 32, bass), // Bass.
]));
console.log(`Wrote ${file}`);
