// The sounds of the New Year fireworks and presents, made from numbers instead of audio files:
// a whistle up, a boom, a crackle, and a chime for a present. Browsers only allow sound after a
// click or a key press on the page, so nothing plays until readyPartySound() has been called in one.
import type { ShowSound } from './partyFireworks.ts';

type Sound = ShowSound | 'chime';

const RATE = 22_050;
const TURN = Math.PI * 2;
/** The most sounds at once: a barrage of them only turns to mush. */
const MAX_PLAYING = 7;

let context: AudioContext | null = null;
/** Everything goes through this, so a volley of booms gets no louder than speakers can take. */
let mix: AudioNode | null = null;
let playing = 0;
const buffers = new Map<Sound, AudioBuffer>();

/** Noise through a filter that lets less and less of its hiss through. */
function boom(seconds: number, depth: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(RATE * seconds));
  let low = 0;
  let turn = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    low += (Math.random() * 2 - 1 - low) * (0.05 + 0.5 * Math.exp(-t * 18));
    turn += (TURN * (depth + 60 * Math.exp(-t * 12))) / RATE;
    out[i] = low * Math.exp(-t * 4.2) * 1.5 + Math.sin(turn) * Math.exp(-t * 5) * 0.7;
  }
  return out;
}

function launch(): Float32Array<ArrayBuffer> {
  const seconds = 0.85;
  const out = new Float32Array(Math.floor(RATE * seconds));
  let turn = 0;
  for (let i = 0; i < out.length; i++) {
    const share = i / out.length;
    turn += (TURN * (700 + 1500 * share + Math.sin(share * 90) * 30)) / RATE;
    const swell = Math.sin(Math.PI * Math.min(1, share * 1.05)) ** 1.5;
    out[i] = (Math.sin(turn) * 0.12 + (Math.random() * 2 - 1) * 0.05) * swell;
  }
  return out;
}

function crackle(): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(RATE * 1.5));
  for (let pop = 0; pop < 70; pop++) {
    const start = Math.floor((0.25 + Math.random() ** 1.3 * 1.15) * RATE);
    const loud = 0.12 + Math.random() * 0.3;
    for (let i = 0; i < 130 && start + i < out.length; i++) out[start + i]! += (Math.random() * 2 - 1) * loud * Math.exp(-i / 22);
  }
  return out;
}

/** Four rising bells. */
function chime(): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(RATE * 1.6));
  [784, 988, 1175, 1568].forEach((hz, n) => {
    const start = Math.floor(n * 0.09 * RATE);
    for (let i = 0; start + i < out.length; i++) {
      const t = i / RATE;
      out[start + i]! += (Math.sin(TURN * hz * t) + 0.3 * Math.sin(TURN * hz * 2.76 * t)) * Math.exp(-t * 5) * 0.22;
    }
  });
  return out;
}

const MAKE: Record<Sound, () => Float32Array<ArrayBuffer>> = {
  launch,
  boom: () => boom(1.2, 46),
  'big-boom': () => boom(2, 34),
  crackle,
  chime,
};
const LOUDNESS: Record<Sound, number> = { launch: 0.35, boom: 0.5, 'big-boom': 0.8, crackle: 0.3, chime: 0.6 };

/** Call in a click or a key press: from then on the page may make sound. Resolves once it can. */
export async function readyPartySound(): Promise<void> {
  try {
    context ??= new AudioContext({ sampleRate: RATE });
    if (!mix) {
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -18;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      const level = context.createGain();
      level.gain.value = 0.55;
      limiter.connect(level).connect(context.destination);
      mix = limiter;
    }
    await context.resume();
  } catch {
    // This browser can't play sound. The show goes on without it.
  }
}

/** Plays a sound at `volume` (0 to 1), a little different each time. Does nothing when it can't. */
export function playPartySound(sound: Sound, volume: number): void {
  if (!context || !mix || context.state !== 'running' || volume <= 0 || playing >= MAX_PLAYING) return;
  const audio = context;
  let buffer = buffers.get(sound);
  if (!buffer) {
    const samples = MAKE[sound]();
    buffer = audio.createBuffer(1, samples.length, RATE);
    buffer.getChannelData(0).set(samples);
    buffers.set(sound, buffer);
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  if (sound !== 'chime') source.playbackRate.value = 0.8 + Math.random() * 0.45;
  const gain = audio.createGain();
  gain.gain.value = LOUDNESS[sound] * volume;
  source.connect(gain).connect(mix);
  playing += 1;
  source.onended = () => {
    playing -= 1;
    gain.disconnect();
  };
  source.start();
}
