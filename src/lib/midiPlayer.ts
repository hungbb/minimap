// Plays a MIDI song in the browser with small synthesized instruments: bells and a music box,
// a piano, a bass, a soft pad for the rest, and simple drums. One song at a time. Browsers only
// allow sound that starts from a click, so call playSong in the click itself.
import { parseMidi, type MidiNote, type MidiSong } from './midi.ts';

/** Notes are handed to the browser this far ahead, so a busy page doesn't make the song stumble. */
const AHEAD_SECONDS = 1.2;
const LOOK_EVERY_MS = 300;
const VOLUME = 0.5;

const songs = new Map<string, Promise<MidiSong>>();
let context: AudioContext | null = null;
let stopCurrent: (() => void) | null = null;

function loadSong(url: string): Promise<MidiSong> {
  let loading = songs.get(url);
  if (!loading) {
    loading = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error(`The song answered ${response.status}`);
      return parseMidi(new Uint8Array(await response.arrayBuffer()));
    });
    songs.set(url, loading);
    // A failed download is tried again next time.
    loading.catch(() => songs.delete(url));
  }
  return loading;
}

interface Voice {
  wave: OscillatorType;
  /** Overtones: how many times the pitch, and how loud. */
  tones: readonly (readonly [times: number, gain: number])[];
  attack: number;
  /** Seconds to fade while held. Null holds steady until the note ends. */
  decay: number | null;
  release: number;
  gain: number;
}

/** An instrument for a General MIDI program, by its family of eight. */
function voiceOf(program: number): Voice {
  const family = program >> 3;
  if (family === 0) return { wave: 'triangle', tones: [[1, 1], [2, 0.25]], attack: 0.005, decay: 1.6, release: 0.25, gain: 0.22 };
  if (family === 1) return { wave: 'sine', tones: [[1, 1], [3, 0.22], [5.4, 0.08]], attack: 0.003, decay: 1.8, release: 0.7, gain: 0.3 };
  if (family === 4) return { wave: 'triangle', tones: [[1, 1]], attack: 0.01, decay: 2.2, release: 0.12, gain: 0.34 };
  return { wave: 'triangle', tones: [[1, 1], [2, 0.15]], attack: 0.03, decay: null, release: 0.2, gain: 0.13 };
}

function playNote(audio: AudioContext, out: AudioNode, note: MidiNote, at: number): void {
  if (note.drum) {
    // Low drums thump; the rest tick.
    const low = note.pitch < 42;
    const drum = audio.createOscillator();
    const gain = audio.createGain();
    drum.type = low ? 'sine' : 'square';
    drum.frequency.setValueAtTime(low ? 130 : 5200, at);
    if (low) drum.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    gain.gain.setValueAtTime(note.velocity * (low ? 0.4 : 0.02), at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + (low ? 0.18 : 0.04));
    drum.connect(gain).connect(out);
    drum.start(at);
    drum.stop(at + 0.2);
    return;
  }
  const voice = voiceOf(note.program);
  const hz = 440 * 2 ** ((note.pitch - 69) / 12);
  const end = at + Math.max(note.seconds, 0.05);
  const peak = Math.max(0.0002, note.velocity * voice.gain);
  const held = voice.decay === null ? peak : Math.max(0.0001, peak * Math.exp((-3 * (end - at)) / voice.decay));
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(peak, at + voice.attack);
  gain.gain.exponentialRampToValueAtTime(held, Math.max(end, at + voice.attack + 0.01));
  gain.gain.exponentialRampToValueAtTime(0.0001, end + voice.release);
  gain.connect(out);
  for (const [times, loud] of voice.tones) {
    const tone = audio.createOscillator();
    tone.type = voice.wave;
    tone.frequency.value = hz * times;
    const level = audio.createGain();
    level.gain.value = loud;
    tone.connect(level).connect(gain);
    tone.start(at);
    tone.stop(end + voice.release + 0.02);
  }
}

/**
 * Plays the MIDI file at `url` from its start, in place of any song still playing. `onEnd` runs
 * once, when it finishes, is stopped or can't be played. Call it in a click.
 */
export function playSong(url: string, onEnd: () => void): void {
  stopSong();
  let timer: ReturnType<typeof setInterval> | undefined;
  let out: GainNode | undefined;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearInterval(timer);
    if (out && context) {
      // A quick fade, as cutting off a wave clicks.
      const now = context.currentTime;
      const ending = out;
      ending.gain.cancelScheduledValues(now);
      ending.gain.setValueAtTime(ending.gain.value, now);
      ending.gain.linearRampToValueAtTime(0, now + 0.12);
      setTimeout(() => ending.disconnect(), 300);
    }
    if (stopCurrent === finish) stopCurrent = null;
    onEnd();
  };
  stopCurrent = finish;
  try {
    context ??= new AudioContext();
    context.resume().catch(() => {});
  } catch {
    // This browser can't play sound.
    finish();
    return;
  }
  const audio = context;
  loadSong(url).then((song) => {
    if (done) return;
    out = audio.createGain();
    out.gain.value = VOLUME;
    out.connect(audio.destination);
    const start = audio.currentTime + 0.1;
    const output = out;
    let next = 0;
    const look = () => {
      const until = audio.currentTime - start + AHEAD_SECONDS;
      while (next < song.notes.length && song.notes[next]!.start < until) {
        const note = song.notes[next++]!;
        // A page in the background may look late: a note that is already over is skipped.
        const at = start + note.start;
        if (at + note.seconds > audio.currentTime) playNote(audio, output, note, Math.max(at, audio.currentTime));
      }
      if (audio.currentTime > start + song.seconds + 0.8) finish();
    };
    look();
    timer = setInterval(look, LOOK_EVERY_MS);
  }).catch((error) => {
    console.error('Could not play the song', error);
    finish();
  });
}

/** Stops the song, if one is playing. */
export function stopSong(): void {
  stopCurrent?.();
}
