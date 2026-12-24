// Little pictures of the cat foods sold in the shop, for the shop page and the cat's card.
import type { FoodId } from '../../shared/pet.ts';
import { theme } from '../styles/theme.ts';

const INK = theme.ink;

export function FoodArt({ food, size = 34 }: { food: FoodId; size?: number }) {
  return (
    <svg viewBox="0 0 34 34" width={size} height={size} aria-hidden="true">
      {food === 'kibble' && (
        <>
          <path d="M4 16h26q-1 12-13 12T4 16Z" fill="#8fc9ff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <ellipse cx="17" cy="16" rx="13" ry="4" fill="#b8683c" stroke={INK} strokeWidth="2" />
        </>
      )}
      {food === 'tuna' && (
        <>
          <rect x="5" y="12" width="24" height="14" rx="3" fill="#ffd23f" stroke={INK} strokeWidth="2" />
          <ellipse cx="17" cy="12" rx="12" ry="4" fill="#dfe7f2" stroke={INK} strokeWidth="2" />
          <path d="M12 20q4-4 8 0-4 4-8 0ZM20 20l3-2v4Z" fill="#5db8ff" stroke={INK} strokeWidth="1" strokeLinejoin="round" />
        </>
      )}
      {food === 'salmon' && (
        <>
          <ellipse cx="17" cy="24" rx="14" ry="5" fill="#fff" stroke={INK} strokeWidth="2" />
          <path d="M6 20q5-10 12-4 6-8 11 2-5 6-12 3-6 4-11-1Z" fill="#ff8c69" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M11 17l2 4M22 15l2 5" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
