// A wrapped New Year present, falling on the 2D map (Presents2D.tsx) and opening in its dialog
// (PresentDialog.tsx).
const INK = '#2a2657';
const line = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const };

export interface GiftArtProps {
  paper: string;
  ribbon: string;
  /** Hanging from its parachute. */
  parachute?: boolean;
  /** The lid is off. */
  open?: boolean;
}

/** The box stands at the bottom of the drawing, so its foot is where the map puts it. */
export function GiftArt({ paper, ribbon, parachute = false, open = false }: GiftArtProps) {
  return (
    <svg viewBox="0 0 80 110" width="100%" height="100%" overflow="visible" aria-hidden="true">
      {parachute && (
        <g className="gift-chute">
          <path d="M8 32 32 70M72 32 48 70M40 32v36" stroke={INK} strokeWidth="1.8" fill="none" />
          <path d="M5 34C5 13 21 3 40 3s35 10 35 31c-6-6-13-6-18 0-5-6-12-6-17 0-5-6-12-6-17 0-5-6-12-6-18 0Z" fill={ribbon} {...line} />
          <path d="M23 34C23 14 32 5 40 3c8 2 17 11 17 31-5-6-12-6-17 0-5-6-12-6-17 0Z" fill={paper} {...line} strokeWidth={2} />
        </g>
      )}
      <path d="M18 76h44v30H18Z" fill={paper} {...line} />
      <path d="M36 76h8v30h-8Z" fill={ribbon} stroke={INK} strokeWidth="1.6" />
      <g className="gift-lid" style={open ? { transform: 'translate(12px, -12px) rotate(24deg)', transformOrigin: '60px 70px' } : undefined}>
        <rect x="14" y="67" width="52" height="11" rx="2.5" fill={paper} {...line} />
        <path d="M36 67h8v11h-8Z" fill={ribbon} stroke={INK} strokeWidth="1.6" />
        <path d="M40 67c-4-12-18-12-15-3 2 5 10 4 15 3Zm0 0c4-12 18-12 15-3-2 5-10 4-15 3Z" fill={ribbon} {...line} strokeWidth={2.2} />
      </g>
    </svg>
  );
}
