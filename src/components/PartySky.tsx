// The New Year fireworks, drawn on a canvas over the whole map, names and buttons included, so
// nothing cuts into a burst. Clicks go through it. Either map gets the same one, and partyFireworks.ts decides what flies. After dark
// the town dims and sparks glow and leave trails; by day it is bright smoke and confetti.
import { useEffect, useRef } from 'react';
import styled from 'styled-components';
import { createFireworksShow, FRAME_WIDTH, RISE_SECONDS, sparkAlpha, stepShow } from '../lib/partyFireworks.ts';
import { playPartySound } from '../lib/partySound.ts';

const Sky = styled.div<{ $dim: number }>`
  position: absolute;
  inset: 0;
  /* Over either map, under the falling presents (NewYearParty.tsx) and the page's own notes. */
  z-index: 23;
  border-radius: 22px;
  overflow: hidden;
  background: rgb(10 8 44 / ${({ $dim }) => $dim});
  transition: background-color 3s;
  pointer-events: none;

  canvas { display: block; width: 100%; height: 100%; }
`;

/** The year in dots, from the middle of the word, read off big letters drawn on a spare canvas. */
function wordDots(text: string): [number, number][] {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 240;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  ctx.font = '900 230px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 320, 128);
  const { data } = ctx.getImageData(0, 0, 640, 240);
  const dots: [number, number][] = [];
  for (let y = 6; y < 240; y += 12) {
    for (let x = 6; x < 640; x += 12) if (data[(y * 640 + x) * 4 + 3]! > 128) dots.push([x - 320, y - 120]);
  }
  return dots;
}

/** Soft round lights, one picture for each colour, as drawing a gradient per spark is slow. */
function createGlows() {
  const glows = new Map<string, HTMLCanvasElement>();
  return (colour: string, soft: boolean): HTMLCanvasElement => {
    const key = colour + soft;
    let glow = glows.get(key);
    if (!glow) {
      glow = document.createElement('canvas');
      glow.width = glow.height = 64;
      const ctx = glow.getContext('2d')!;
      const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, soft ? colour : '#fff');
      gradient.addColorStop(soft ? 0.3 : 0.07, colour);
      gradient.addColorStop(soft ? 0.6 : 0.36, `${colour}55`);
      gradient.addColorStop(1, `${colour}00`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
      glows.set(key, glow);
    }
    return glow;
  };
}

export interface PartySkyProps {
  /** `full` or `waves`. Null lets what is up burn out. */
  power: 'full' | 'waves' | null;
  /** Shows on a bright sky. */
  daytime: boolean;
  /** Whether the town itself is drawn bright although it is midnight, so it dims further. */
  brightTown: boolean;
  year: number;
  /** How loud, 0 to 1. */
  volume: number;
}

export function PartySky({ power, daytime, brightTown, year, volume }: PartySkyProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ power, daytime, volume });
  latest.current = { power, daytime, volume };

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const show = createFireworksShow();
    const glowOf = createGlows();
    const yearDots = wordDots(String(year));
    let height = 600;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const sharpness = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(rect.width * sharpness);
      canvas.height = Math.round(rect.height * sharpness);
      height = (FRAME_WIDTH * rect.height) / rect.width;
    };
    const watcher = new ResizeObserver(resize);
    watcher.observe(canvas);
    resize();

    let frame = 0;
    let last = performance.now();
    let clean = true;
    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      // A page that was hidden carries on where it was, rather than catching up.
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      const { power: now, daytime: bright, volume: loud } = latest.current;
      stepShow(show, dt, { power: now, daytime: bright, height, yearDots });
      for (const sound of show.sounds) playPartySound(sound, loud * (now === 'full' ? 1 : 0.5));

      const empty = !show.sparks.length && !show.rockets.length;
      if (empty && clean) return;
      const { width: w, height: h } = canvas;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      if (bright || empty) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, w, h);
      } else {
        // Fades the last picture instead of clearing it, which leaves the trails.
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = `rgb(0 0 0 / ${1 - 0.0035 ** dt})`;
        ctx.fillRect(0, 0, w, h);
      }
      clean = empty;
      if (empty) return;

      const scale = w / FRAME_WIDTH;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.globalCompositeOperation = bright ? 'source-over' : 'lighter';
      for (const rocket of show.rockets) {
        const share = Math.min(1, rocket.age / RISE_SECONDS);
        const eased = 1 - (1 - share) ** 2;
        const x = rocket.fromX + (rocket.x - rocket.fromX) * eased;
        const y = height + (rocket.y - height) * eased;
        const size = rocket.year ? 22 : 14;
        ctx.globalAlpha = 1;
        ctx.drawImage(glowOf(bright ? '#f08a00' : '#ffd84a', bright), x - size / 2, y - size / 2, size, size * 1.8);
      }
      for (const spark of show.sparks) {
        const alpha = sparkAlpha(spark);
        if (alpha <= 0.02) continue;
        if (spark.kind === 'dot') {
          if (bright) {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = spark.colour;
            ctx.beginPath();
            ctx.arc(spark.x, spark.y, spark.size * 1.15, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Sparks add up on their own trails, and a picture's hold still, so they are drawn
            // fainter than they look, or every colour would burn to white.
            ctx.globalAlpha = alpha * (spark.hold ? 0.28 : 0.62);
            const size = spark.size * 4.4;
            ctx.drawImage(glowOf(spark.colour, Boolean(spark.hold)), spark.x - size / 2, spark.y - size / 2, size, size);
          }
        } else if (spark.kind === 'paper') {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = spark.colour;
          const turn = Math.abs(Math.cos(spark.age * 9 + spark.vx));
          ctx.fillRect(spark.x - 3, spark.y - 5 * turn, 6, 10 * turn + 1);
        } else {
          // A soft cloud of smoke that grows, or the flash of the burst.
          const grown = spark.kind === 'smoke' ? spark.size * (1 + spark.age) : spark.size;
          ctx.globalAlpha = alpha * (spark.kind === 'smoke' ? 0.32 : bright ? 0.35 : 0.13);
          ctx.drawImage(glowOf(spark.colour, true), spark.x - grown, spark.y - grown, grown * 2, grown * 2);
        }
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
    };
  }, [year]);

  const dim = daytime ? 0 : (power === 'full' ? 0.4 : 0.16) + (brightTown ? 0.12 : 0);
  return (
    <Sky $dim={power ? dim : 0} data-party-sky={daytime ? 'day' : 'night'} aria-hidden="true">
      <canvas ref={canvasRef} />
    </Sky>
  );
}
