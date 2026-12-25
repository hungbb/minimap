// Plays the office cat's voice in the browser: the meows made in catVoice.ts, and the purr, which
// is a real cat: "Cat Purr & Meow" by Kerzoven (CC0, opengameart.org/content/cat-purr-meow), made
// quieter and with less rumble, which small speakers can't play. Browsers only allow sound that starts from a click, so the page calls
// readyCatSound() in the click itself, and playCat() once the cat has walked over.
import purrFile from '../assets/cat-purr.mp3';
import { doubleMew, meow, sleepyMeow, VOICE_RATE } from './catVoice.ts';
import type { CatVoice } from './petLook.ts';

let context: AudioContext | null = null;
let playing: AudioBufferSourceNode[] = [];
let turn = 0;
type Sound = CatVoice | 'sleepy';
const sounds = new Map<Sound, Promise<AudioBuffer>>();

// What each voice plays, and when each part starts, in seconds. The purr comes in
// under a small meow, and fades out under a sleepy one.
const PARTS: Record<CatVoice, readonly (readonly [sound: Sound, at: number])[]> = {
  meow: [['meow', 0]],
  mew: [['mew', 0]],
  purr: [['meow', 0], ['purr', 0.3], ['sleepy', 4.9]],
};

async function load(audio: AudioContext, sound: Sound): Promise<AudioBuffer> {
  if (sound === 'purr') {
    const response = await fetch(purrFile);
    if (!response.ok) throw new Error(`The purr answered ${response.status}`);
    return audio.decodeAudioData(await response.arrayBuffer());
  }
  const samples = sound === 'mew' ? doubleMew() : sound === 'sleepy' ? sleepyMeow() : meow();
  const buffer = audio.createBuffer(1, samples.length, VOICE_RATE);
  buffer.getChannelData(0).set(samples);
  return buffer;
}

function soundOf(audio: AudioContext, sound: Sound): Promise<AudioBuffer> {
  let loading = sounds.get(sound);
  if (!loading) {
    loading = load(audio, sound);
    sounds.set(sound, loading);
    // A failed download is tried again next time.
    loading.catch(() => sounds.delete(sound));
  }
  return loading;
}

/** Call in a click: lets the page make sound, and gets the voice ready for when the cat arrives. */
export function readyCatSound(voice: CatVoice): void {
  try {
    context ??= new AudioContext();
    context.resume().catch(() => {});
    for (const [sound] of PARTS[voice]) soundOf(context, sound).catch(() => {});
  } catch {
    // This browser can't play sound. The cat still comes.
  }
}

/** Plays the voice once, in place of anything the cat was saying. Does nothing when it can't. */
export async function playCat(voice: CatVoice): Promise<void> {
  if (!context) return;
  stopCat();
  const mine = turn;
  try {
    const audio = context;
    const buffers = await Promise.all(PARTS[voice].map(([sound]) => soundOf(audio, sound)));
    if (mine !== turn) return;
    const now = audio.currentTime;
    playing = buffers.map((buffer, i) => {
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      source.start(now + PARTS[voice][i]![1]);
      return source;
    });
  } catch (error) {
    console.error('Could not play the cat', error);
  }
}

export function stopCat(): void {
  turn += 1;
  for (const source of playing) source.stop();
  playing = [];
}
