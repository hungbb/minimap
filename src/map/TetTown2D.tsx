// The 2D map's Tết town (lib/season.ts), beside the mai tree (Tet2D.tsx): red lanterns on the
// street lamps and the Work-from-home house, with a flag and a red "Xuân" on its door, the câu đối
// scrolls either side of Main Office's name, a mai sprig on the other rooms' names, and fireworks
// over the street after dark on the fireworks days. Lanterns glow with the street lamps
// (--lamps). Everything here is decoration: aria-hidden, and clicks go through it.
import styled, { css, keyframes } from 'styled-components';
import { dot, flower, Lantern } from './Tet2D.tsx';
import { TET_COLOURS as C } from '../lib/tetLook.ts';
import {
  CAU_DOI, FIREWORK_BURST_SECONDS, FIREWORK_COLOURS, FIREWORK_LOOP_SECONDS, FIREWORK_RISE_SECONDS, FIREWORK_SHOW,
  type Firework, type FireworkKind,
} from '../lib/tetTown.ts';
import { media } from '../styles/theme.ts';

const INK = '#2a2657';

/**
 * Lights the town's lanterns as the street lamps come on. The map root includes it (as it does
 * twinkleStyles), so lanterns inside plain furniture art (the house in decor.tsx) glow too.
 */
export const tetTownStyles = css`
  .tet-town .mai-lamp { opacity: var(--lamps, 0); }
  .tet-town .tet-halo { opacity: calc(var(--lamps, 0) * .85); filter: blur(2px); }
`;

/** A lantern with its glow behind it, hanging from `x`, `y`; `size` 1 is the mai tree's. */
function TownLantern({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <>
      <circle className="tet-halo" cx={x} cy={y + 9.4 * size} r={12 * size} fill={C.glow} />
      <Lantern x={x} y={y} size={size} />
    </>
  );
}

// ---- Street lamps ------------------------------------------------------------------------------

/**
 * A pair of red lanterns on a street lamp, drawn over the lamp (viewBox 0 0 36 52, the post at
 * x 12, its globe at the top right): one on a gold bracket each side of the post, the right one
 * lower, under the globe, so neither hides the lamp's light.
 */
export const LampLanterns = (
  <svg className="tet-town" viewBox="0 0 36 52" width="100%" height="100%" aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
    <path d="M12 16H4.5v1.2M12 25h7.5v1.2" fill="none" stroke={C.gold} strokeWidth="1.3" strokeLinecap="round" />
    <path d="M10.6 16h2.8M10.6 25h2.8" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
    <TownLantern x={4.5} y={17} size={0.62} />
    <TownLantern x={19.5} y={26} size={0.62} />
  </svg>
);

// ---- The house ---------------------------------------------------------------------------------

/** A five-pointed star centred on `x`, `y`, `r` to its points. */
function starPath(x: number, y: number, r: number): string {
  const points = Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 ? r * 0.4 : r;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    return `${(x + Math.cos(angle) * radius).toFixed(2)} ${(y + Math.sin(angle) * radius).toFixed(2)}`;
  });
  return `M${points.join('L')}Z`;
}

/**
 * The house's Tết trimmings, drawn over it (viewBox 0 0 80 72, as houseArt): a red "Xuân" (spring)
 * diamond on the door where Christmas hangs its wreath, and a small flag on the roof, as
 * Vietnamese homes fly at Tết. They dim with the garden at night, like the house.
 */
export const HouseDoorAndFlag = (
  <g>
    {/* The flag on a short pole from the roof's right slope. */}
    <path d="M53 15.5V1.2" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
    <path d="M53.8 1.6h10.6v7.2H53.8Z" fill={C.lantern} stroke={INK} strokeWidth=".9" strokeLinejoin="round" />
    <path d={starPath(59.1, 5.3, 2.4)} fill={C.goldLight} />

    {/* The diamond on the door. */}
    <path d="M40.5 46.5l6 6.2-6 6.2-6-6.2Z" fill={C.scroll} stroke={INK} strokeWidth="1" strokeLinejoin="round" />
    <path d="M40.5 48.4l4.2 4.3-4.2 4.3-4.2-4.3Z" fill="none" stroke={C.gold} strokeWidth=".7" />
    <text x="40.5" y="54" textAnchor="middle" fontSize="3.4" fontWeight="800" fill={C.goldLight} fontFamily="'Baloo 2', system-ui, sans-serif">Xuân</text>
  </g>
);

/**
 * A red lantern under each end of the house's eaves, in the house's own viewBox (0 0 80 72). Its
 * own furniture item over the house, above the garden's night shade (DecorItem `lit`), so the
 * lanterns glow after dark as the street lamps' and the mai tree's do, while the house dims.
 */
export const HouseLanterns = (
  <svg className="tet-town" viewBox="0 0 80 72" width="100%" height="100%" overflow="visible">
    <TownLantern x={8.5} y={36} size={0.6} />
    <TownLantern x={71.5} y={36} size={0.6} />
  </svg>
);

// ---- Câu đối -------------------------------------------------------------------------------------

/** One hanging scroll: a red paper with a gold edge and gold words, on gold rods, from a cord. */
function Scroll({ words }: { words: readonly string[] }) {
  const cell = 55 / words.length;
  return (
    <svg viewBox="0 0 16 64" width="100%" height="100%" overflow="visible">
      <path d="M3.5 3.6 8 .4l4.5 3.2" fill="none" stroke={C.gold} strokeWidth=".8" strokeLinejoin="round" />
      <rect x="2" y="4.6" width="12" height="55" fill={C.scroll} stroke={INK} strokeWidth="1" />
      <rect x="3.3" y="6" width="9.4" height="52.2" fill="none" stroke={C.gold} strokeWidth=".45" />
      {words.map((word, i) => (
        <text
          key={word}
          x="8"
          y={4.6 + cell * (i + 0.5) + 1.6}
          textAnchor="middle"
          fontSize="4.8"
          fontWeight="800"
          fill={C.goldLight}
          fontFamily="'Baloo 2', system-ui, sans-serif"
          // Long words are squeezed to the paper's width, as a calligrapher writes them narrower.
          {...(word.length > 3 ? { textLength: 8.4, lengthAdjust: 'spacingAndGlyphs' } : {})}
        >
          {word}
        </text>
      ))}
      <rect x=".6" y="2.6" width="14.8" height="2.8" rx="1.4" fill={C.gold} stroke={INK} strokeWidth=".8" />
      <rect x=".6" y="58.4" width="14.8" height="2.8" rx="1.4" fill={C.gold} stroke={INK} strokeWidth=".8" />
    </svg>
  );
}

/** A scroll's size in pixels, and on phones. */
const SCROLL_PX = { wide: { w: 13, h: 52 }, phone: { w: 9.5, h: 38 } } as const;

// Hangs from the top wall beside the room's name tab, which reads as the sign over the door.
const ScrollBox = styled.span`
  position: absolute;
  top: 0;
  width: ${SCROLL_PX.wide.w}px;
  height: ${SCROLL_PX.wide.h}px;
  pointer-events: none;

  ${media.phone} {
    width: ${SCROLL_PX.phone.w}px;
    height: ${SCROLL_PX.phone.h}px;
  }
`;

/**
 * The câu đối: two scrolls either side of Main Office's name tab (its parent, which is
 * positioned), the first line on the left. The tab moves right to CAU_DOI_TAB_LEFT to make room.
 */
export function CauDoi2D() {
  return (
    <>
      <ScrollBox data-cau-doi aria-hidden="true" style={{ right: 'calc(100% + 3px)' }}><Scroll words={CAU_DOI.left} /></ScrollBox>
      <ScrollBox data-cau-doi aria-hidden="true" style={{ left: 'calc(100% + 3px)' }}><Scroll words={CAU_DOI.right} /></ScrollBox>
    </>
  );
}

/** Where Main Office's tab starts at Tết (it is 14 px, and 8 px on phones), so the left scroll fits beside it. */
export const CAU_DOI_TAB_LEFT = { wide: 26, phone: 20 } as const;

/**
 * What the right scroll needs past the tab (its 3 px gap, its width and a little wall), which a
 * long name leaves free, so that scroll never hangs outside the room.
 */
export const CAU_DOI_ROOM = { wide: 3 + SCROLL_PX.wide.w + 6, phone: 3 + SCROLL_PX.phone.w + 4 } as const;

// ---- Room names ---------------------------------------------------------------------------------

const SPRIG_PETALS = flower(11.5, 8.5, 5.4, 0.3) + flower(21.5, 12.5, 4.4, 1.1);
const SPRIG_HEARTS = flower(11.5, 8.5, 2.3, 0.3, 1.6) + flower(21.5, 12.5, 1.85, 1.1, 1.6);

/**
 * A sprig of mai with two blossoms and a bud, for a corner of a room's name, where Christmas
 * puts its holly. Its parent is positioned.
 */
export function MaiSprig() {
  return (
    <svg aria-hidden="true" viewBox="0 0 30 20" width="28" height="19" style={{ position: 'absolute', right: -19, top: -10, overflow: 'visible', pointerEvents: 'none' }}>
      <path d="M2 17Q12 13 18 8t10-6" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M2 17Q12 13 18 8t10-6" fill="none" stroke={C.branch} strokeWidth="1.6" strokeLinecap="round" />
      <path d={SPRIG_PETALS} fill={INK} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <path d={SPRIG_PETALS} fill={C.blossom} stroke={C.blossomEdge} strokeWidth=".5" strokeLinejoin="round" />
      <path d={SPRIG_HEARTS} fill={C.blossomDeep} />
      <path d={dot(28, 2, 1.7)} fill={C.bud} stroke={INK} strokeWidth=".9" />
    </svg>
  );
}

// ---- Fireworks ------------------------------------------------------------------------------------
// One CSS animation per part, as long as the whole show, delayed to the firework's turn, so the
// browser runs them without any script. Only transform and opacity move.

const pct = (seconds: number) => `${((seconds / FIREWORK_LOOP_SECONDS) * 100).toFixed(3)}%`;

function frames(kind: FireworkKind) {
  const r = FIREWORK_RISE_SECONDS;
  const b = FIREWORK_BURST_SECONDS[kind];
  const at = (share: number) => pct(r + b * share);
  const droop = kind === 'willow' ? 26 : 10;
  const hold = kind === 'willow' ? 0.5 : 0.35;
  return {
    // A short streak climbing from the bottom of the street to where it bursts.
    trail: keyframes`
      0% { opacity: 0; transform: translateY(var(--rise)) scaleY(.6); animation-timing-function: cubic-bezier(.2, .6, .4, 1); }
      ${pct(0.12)} { opacity: .9; }
      ${pct(r * 0.92)} { opacity: .9; transform: translateY(0) scaleY(1); }
      ${pct(r)}, 100% { opacity: 0; transform: translateY(0) scaleY(1); }
    `,
    // The sky lights up for a moment round the burst.
    flash: keyframes`
      0%, ${pct(r)} { opacity: 0; transform: scale(.5); animation-timing-function: ease-out; }
      ${at(0.07)} { opacity: .55; transform: scale(1); animation-timing-function: ease-in; }
      ${at(0.4)}, 100% { opacity: 0; transform: scale(1.15); }
    `,
    // The sparks fly out fast, slow down, sag and fade.
    shell: keyframes`
      0%, ${pct(r)} { opacity: 0; transform: translateY(0) scale(.12); animation-timing-function: cubic-bezier(.1, .75, .3, 1); }
      ${pct(r + 0.01)} { opacity: 1; }
      ${at(0.45)} { transform: translateY(${droop * 0.3}%) scale(.92); animation-timing-function: ease-in; }
      ${at(hold)} { opacity: 1; }
      ${at(1)} { opacity: 0; transform: translateY(${droop}%) scale(1); }
      100% { opacity: 0; transform: translateY(${droop}%) scale(1); }
    `,
    // The tips catch fire late, in their own colour, and twinkle as they go.
    tips: keyframes`
      0%, ${at(0.25)} { opacity: 0; }
      ${at(0.4)} { opacity: 1; }
      ${at(0.55)} { opacity: .4; }
      ${at(0.7)} { opacity: 1; }
      ${at(1)}, 100% { opacity: 0; }
    `,
  };
}

const FRAMES = { peony: frames('peony'), willow: frames('willow') };

const run = (name: ReturnType<typeof keyframes>) => css`
  animation: ${name} ${FIREWORK_LOOP_SECONDS}s linear infinite both;
  animation-delay: var(--at);
`;

const Burst = styled.div<{ $kind: FireworkKind }>`
  position: absolute;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);

  > * { position: absolute; }

  /* A bright head with a fading tail, in warm white whatever the burst's colour. */
  .fw-trail {
    left: calc(50% - 1.5px);
    top: 50%;
    width: 3px;
    height: 36%;
    border-radius: 2px;
    background: linear-gradient(${FIREWORK_COLOURS.white}, rgb(255 201 60 / .5) 30%, transparent);
    box-shadow: 0 -1px 4px ${FIREWORK_COLOURS.white};
    ${({ $kind }) => run(FRAMES[$kind].trail)}
  }

  .fw-flash {
    inset: -40%;
    border-radius: 50%;
    background: radial-gradient(closest-side, currentColor, transparent);
    ${({ $kind }) => run(FRAMES[$kind].flash)}
  }

  svg {
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    ${({ $kind }) => run(FRAMES[$kind].shell)}
  }

  .fw-tips { ${({ $kind }) => run(FRAMES[$kind].tips)} }
`;

// Over the street's road, the town's open strip of night sky, clipped to it: under people,
// cars, the result banner and every control (they sit higher), and never near a room's name,
// which sits on the pavement or inside a room. Shows only after dark (--fireworks).
const Sky = styled.div`
  position: absolute;
  z-index: 1;
  overflow: hidden;
  opacity: var(--fireworks, 0);
  pointer-events: none;

  ${media.reducedMotion} { display: none; }
`;

const RAYS = 20;

/**
 * The burst's sparks as one path, in a box from −50 to 50: a ray per spark, alternately a little
 * shorter, so the ring isn't a perfect circle. A willow's rays curve over and droop.
 */
function sparkPath(kind: FireworkKind, turn: number): string {
  let d = '';
  for (let i = 0; i < RAYS; i++) {
    const a = turn + (i * 2 * Math.PI) / RAYS;
    const [c, s] = [Math.cos(a) * 50, Math.sin(a) * 50];
    const reach = i % 2 ? 0.86 : 1;
    const f = (n: number) => n.toFixed(1);
    if (kind === 'willow') {
      d += `M${f(c * 0.15)} ${f(s * 0.15)}Q${f(c * 0.75 * reach)} ${f(s * 0.75 * reach - 6)} ${f(c * 0.8 * reach)} ${f(s * 0.8 * reach + 22)}`;
    } else {
      d += `M${f(c * 0.3 * reach)} ${f(s * 0.3 * reach)}L${f(c * 0.9 * reach)} ${f(s * 0.9 * reach)}`;
    }
  }
  return d;
}

/** A dot at the end of every ray, where a spark burns brightest. */
function tipPath(kind: FireworkKind, turn: number): string {
  let d = '';
  for (let i = 0; i < RAYS; i++) {
    const a = turn + (i * 2 * Math.PI) / RAYS;
    const reach = i % 2 ? 0.86 : 1;
    const x = Math.cos(a) * 50 * (kind === 'willow' ? 0.8 : 0.93) * reach;
    const y = Math.sin(a) * 50 * (kind === 'willow' ? 0.8 : 0.93) * reach + (kind === 'willow' ? 22 : 0);
    d += `M${x.toFixed(1)} ${y.toFixed(1)}h0`;
  }
  return d;
}

function FireworkArt({ firework, index }: { firework: Firework; index: number }) {
  const colour = FIREWORK_COLOURS[firework.colour];
  const tips = FIREWORK_COLOURS[firework.tips ?? firework.colour];
  const turn = index * 0.37;
  const sparks = sparkPath(firework.kind, turn);
  return (
    <svg viewBox="-50 -50 100 100" fill="none" strokeLinecap="round">
      {/* A wide faint stroke under the sparks: a glow without a filter. */}
      <path d={sparks} stroke={colour} strokeOpacity=".28" strokeWidth="6" />
      {/* Each spark a dotted streak, brightest at its head. */}
      <path d={sparks} stroke={colour} strokeWidth="2.6" strokeDasharray=".1 5.2" />
      <path className="fw-tips" d={tipPath(firework.kind, turn)} stroke={tips} strokeWidth="5.5" />
    </svg>
  );
}

interface Fireworks2DProps {
  /** The street's road (below its pavement), as CSS lengths in the plan. */
  left: string;
  top: string;
  width: string;
  height: string;
  /** The road's height in pixels: bursts fill most of it. */
  heightPx: number;
}

/**
 * Fireworks over the street after dark (FIREWORK_SHOW): a trail up from the bottom of the road,
 * then a burst in gold, red or warm white, a few at a time. The map renders it only on the
 * fireworks days, after dark and without reduced motion, and sets --fireworks (fireworksLevel).
 */
export function Fireworks2D({ left, top, width, height, heightPx }: Fireworks2DProps) {
  return (
    <Sky data-fireworks aria-hidden="true" style={{ left, top, width, height }}>
      {FIREWORK_SHOW.map((firework, i) => {
        const size = Math.min(heightPx * 0.92, heightPx * 0.8 * firework.size);
        // Higher bursts sit nearer the curb, which reads as further up from above.
        const centre = 0.56 - 0.14 * firework.height;
        return (
          <Burst
            key={i}
            $kind={firework.kind}
            style={{
              left: `${firework.x * 100}%`,
              top: `${centre * 100}%`,
              width: size,
              color: FIREWORK_COLOURS[firework.colour],
              ['--at' as string]: `${firework.at}s`,
              ['--rise' as string]: `${(1 - centre) * heightPx + 4}px`,
            }}
          >
            <i className="fw-flash" />
            <i className="fw-trail" />
            <FireworkArt firework={firework} index={i} />
          </Burst>
        );
      })}
    </Sky>
  );
}
