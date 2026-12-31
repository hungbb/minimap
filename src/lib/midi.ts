// Reads standard MIDI files (.mid) into plain notes, with no library. It covers what songs use:
// formats 0 and 1, tempo changes, running status and instrument choices. Playing the notes is
// midiPlayer.ts's job.

export interface MidiNote {
  /** Seconds from the start of the song. */
  start: number;
  seconds: number;
  /** 60 is middle C, and each step is a semitone. */
  pitch: number;
  /** How hard it is struck, from 0 to 1. */
  velocity: number;
  /** The General MIDI instrument, 0 to 127. */
  program: number;
  /** A drum rather than a pitch (MIDI's channel 10). */
  drum: boolean;
}

export interface MidiSong {
  /** In the order they start. */
  notes: MidiNote[];
  /** When the last note ends. */
  seconds: number;
}

/** A longer song is cut here, so a strange file can't fill the memory. */
const MAX_NOTES = 20_000;
/** Half a second to a beat, until the song says otherwise. */
const DEFAULT_TEMPO = 500_000;

interface RawNote {
  from: number;
  to: number;
  pitch: number;
  velocity: number;
  program: number;
  drum: boolean;
}

/** The notes of a MIDI file. Throws an Error when it isn't one this can read. */
export function parseMidi(bytes: Uint8Array): MidiSong {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 14 || tag(0) !== 'MThd') throw new Error('This is not a MIDI file.');
  const division = view.getUint16(12);
  if (division === 0 || division & 0x8000) throw new Error('This MIDI file counts time in a way that is not supported.');

  const raw: RawNote[] = [];
  const tempos: { tick: number; tempo: number }[] = [{ tick: 0, tempo: DEFAULT_TEMPO }];
  let at = 8 + view.getUint32(4);
  while (at + 8 <= bytes.length) {
    const end = Math.min(bytes.length, at + 8 + view.getUint32(at + 4));
    if (tag(at) === 'MTrk') readTrack(bytes.subarray(at + 8, end), raw, tempos);
    at = end;
  }
  if (!raw.length) throw new Error('This MIDI file has no notes.');

  // Where each tempo begins, in seconds, so any tick can be turned into a time.
  tempos.sort((a, b) => a.tick - b.tick);
  const starts = [0];
  for (let i = 1; i < tempos.length; i++) {
    const before = tempos[i - 1]!;
    starts.push(starts[i - 1]! + ((tempos[i]!.tick - before.tick) * before.tempo) / division / 1e6);
  }
  const secondsAt = (tick: number) => {
    let i = tempos.length - 1;
    while (i > 0 && tempos[i]!.tick > tick) i--;
    return starts[i]! + ((tick - tempos[i]!.tick) * tempos[i]!.tempo) / division / 1e6;
  };
  const notes = raw.map(({ from, to, ...note }) => {
    const start = secondsAt(from);
    return { ...note, start, seconds: secondsAt(to) - start };
  });
  notes.sort((a, b) => a.start - b.start);
  return { notes, seconds: notes.reduce((last, note) => Math.max(last, note.start + note.seconds), 0) };
}

function readTrack(bytes: Uint8Array, notes: RawNote[], tempos: { tick: number; tempo: number }[]): void {
  let at = 0;
  let tick = 0;
  let status = 0;
  const programs = new Array<number>(16).fill(0);
  // Notes still sounding, by channel and pitch.
  const held = new Map<number, RawNote>();

  const byte = () => {
    if (at >= bytes.length) throw new Error('This MIDI file is cut short.');
    return bytes[at++]!;
  };
  // Seven bits to a byte, and at most four bytes.
  const length = () => {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const next = byte();
      value = value * 128 + (next & 0x7f);
      if (next < 0x80) break;
    }
    return value;
  };
  const release = (key: number) => {
    const note = held.get(key);
    if (!note) return;
    note.to = tick;
    held.delete(key);
  };

  while (at < bytes.length && notes.length < MAX_NOTES) {
    tick += length();
    if (bytes[at]! >= 0x80) status = byte();
    if (status === 0xff) {
      const type = byte();
      const size = length();
      if (type === 0x51 && size === 3 && at + 3 <= bytes.length) {
        tempos.push({ tick, tempo: (bytes[at]! << 16) | (bytes[at + 1]! << 8) | bytes[at + 2]! });
      }
      at += size;
      if (type === 0x2f) break;
      continue;
    }
    if (status === 0xf0 || status === 0xf7) {
      at += length();
      continue;
    }
    if (status < 0x80 || status > 0xef) throw new Error('This MIDI file is damaged.');
    const kind = status & 0xf0;
    const channel = status & 0x0f;
    const first = byte();
    if (kind === 0xc0) {
      programs[channel] = first;
      continue;
    }
    if (kind === 0xd0) continue;
    const second = byte();
    const key = channel * 128 + first;
    if (kind === 0x90 && second > 0) {
      release(key);
      const note = { from: tick, to: tick, pitch: first, velocity: second / 127, program: programs[channel]!, drum: channel === 9 };
      held.set(key, note);
      notes.push(note);
    } else if (kind === 0x90 || kind === 0x80) release(key);
  }
  for (const key of [...held.keys()]) release(key);
}
