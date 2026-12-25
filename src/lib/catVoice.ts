// The office cat's meows, made from numbers instead of audio files: a gliding pitch with a few
// overtones, shaped by a mouth that opens and closes, and a little breath and room. Quiet and
// round on purpose. Playing them is catSound.ts's job. The purr is a recording (see there).

export const VOICE_RATE = 32_000;
/** How loud a meow's loudest moment is, from 0 to 1. */
export const VOICE_PEAK = 0.24;

type Point = readonly [at: number, value: number];
/** One resonance of the mouth: its pitch in Hz, how wide it is, and how strong. */
type Resonance = readonly [hz: number, width: number, gain: number];

// The mouth shut, then saying "ee", "ah", "oh" and "oo", scaled to a kitten's small head.
const MOUTHS = {
  m: [[420, 220, 0.5], [1500, 300, 0.03], [3200, 500, 0.01]],
  i: [[800, 260, 0.75], [2900, 450, 0.55], [4300, 600, 0.25]],
  a: [[1250, 380, 1], [2300, 450, 0.6], [4200, 700, 0.22]],
  o: [[950, 300, 0.9], [1700, 350, 0.35], [3900, 600, 0.08]],
  u: [[650, 230, 0.6], [1300, 300, 0.12], [3600, 500, 0.02]],
} satisfies Record<string, Resonance[]>;

type Word = readonly (readonly [at: number, shape: keyof typeof MOUTHS])[];
const MEW: Word = [[0, 'm'], [0.25, 'i'], [0.55, 'o'], [1, 'u']];
const MEOW: Word = [[0, 'm'], [0.2, 'i'], [0.5, 'a'], [0.75, 'o'], [1, 'u']];
const LOUDNESS: readonly Point[] = [[0, 0], [0.22, 0.7], [0.42, 1], [0.65, 0.7], [1, 0]];
const OVERTONES = 24;
const STEP = 64; // The shape changes slowly, so it is worked out once every 2 ms.
const TURN = Math.PI * 2;

/** Which two points `x` lies between, and how far along, eased. */
function between(points: readonly (readonly [number, unknown])[], x: number): [number, number] {
  let i = 1;
  while (i < points.length - 1 && x > points[i]![0]) i++;
  const from = points[i - 1]![0];
  const u = Math.min(1, Math.max(0, (x - from) / (points[i]![0] - from)));
  return [i, u * u * (3 - 2 * u)];
}

function curve(points: readonly Point[], x: number): number {
  const [i, u] = between(points, x);
  const from = points[i - 1]![1];
  return from + (points[i]![1] - from) * u;
}

function mouthGain(word: Word, x: number, hz: number): number {
  const [i, u] = between(word, x);
  const from = MOUTHS[word[i - 1]![1]];
  const to = MOUTHS[word[i]![1]];
  return from.reduce((sum, a, k) => {
    const mix = (n: 0 | 1 | 2) => a[n]! + (to[k]![n]! - a[n]!) * u;
    return sum + mix(2) / (1 + ((hz - mix(0)) / mix(1)) ** 2);
  }, 0.02);
}

/** The same "random" numbers each time, so the cat always sounds like itself. */
function randomFrom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mew(ms: number, pitch: readonly Point[], seed: number, word = MEW): Float32Array {
  const out = new Float32Array(Math.round((ms / 1000) * VOICE_RATE));
  const random = randomFrom(seed);
  const phase = new Float64Array(OVERTONES + 1);
  const gain = new Float64Array(OVERTONES + 1);
  const change = new Float64Array(OVERTONES + 1);
  let wobble = 0;
  let hz = 0;
  let breathFast = 0;
  let breathSlow = 0;
  for (let i = 0; i < out.length; i++) {
    const x = i / out.length;
    if (i % STEP === 0) {
      wobble = wobble * 0.92 + (random() - 0.5) * 0.006;
      hz = curve(pitch, x) * (1 + wobble + 0.006 * Math.sin((TURN * 7 * i) / VOICE_RATE) * Math.min(1, x * 3));
      for (let h = 1; h <= OVERTONES; h++) {
        const target = hz * h < VOICE_RATE * 0.45 ? mouthGain(word, x, hz * h) / h ** 1.5 : 0;
        if (i === 0) gain[h] = target;
        change[h] = (target - gain[h]!) / STEP;
      }
    }
    let sample = 0;
    for (let h = 1; h <= OVERTONES; h++) {
      gain[h]! += change[h]!;
      phase[h]! += (TURN * hz * h) / VOICE_RATE;
      sample += gain[h]! * Math.sin(phase[h]! + h * h * 0.4);
    }
    breathFast += 0.45 * (random() * 2 - 1 - breathFast);
    breathSlow += 0.12 * (breathFast - breathSlow);
    out[i] = (sample + (breathFast - breathSlow) * 0.072) * curve(LOUDNESS, x);
  }
  return out;
}

// Takes the edge off, adds a touch of room, and sets how loud it is.
function finish(dry: Float32Array, softenAbove = 3800): Float32Array {
  const keep = 1 - Math.exp((-TURN * softenAbove) / VOICE_RATE);
  const out = new Float32Array(dry.length + Math.round(0.18 * VOICE_RATE));
  let a = 0;
  let b = 0;
  const soft = dry.map((v) => {
    a += keep * (v - a);
    b += keep * (a - b);
    return b;
  });
  out.set(soft);
  for (const [ms, gain] of [[23, 1], [37, 0.7], [53, 0.5], [79, 0.3]] as const) {
    const delay = Math.round((ms / 1000) * VOICE_RATE);
    let echo = 0;
    soft.forEach((v, i) => {
      echo += 0.35 * (v - echo);
      out[i + delay]! += echo * gain * 0.2;
    });
  }
  const loudest = out.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  return out.map((v) => (v * VOICE_PEAK) / loudest);
}

/** One tiny mew, for a close friend. */
export function meow(): Float32Array {
  return finish(mew(460, [[0, 820], [0.35, 1080], [0.65, 1050], [1, 860]], 3));
}

/** A slow, low, sleepy "meow", to end a soulmate's purr. */
export function sleepyMeow(): Float32Array {
  return finish(mew(680, [[0, 700], [0.3, 900], [0.55, 880], [1, 640]], 2, MEOW), 3400);
}

/** "Mew-mew": a tiny one, then a longer and higher one, for a best friend. */
export function doubleMew(): Float32Array {
  const first = mew(240, [[0, 950], [0.5, 1150], [1, 1050]], 3);
  const second = mew(480, [[0, 930], [0.35, 1240], [0.6, 1200], [1, 940]], 6);
  const start = Math.round(0.34 * VOICE_RATE);
  const both = new Float32Array(start + second.length);
  first.forEach((v, i) => (both[i] = v * 0.6));
  both.set(second, start);
  return finish(both);
}
