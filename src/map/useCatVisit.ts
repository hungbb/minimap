// The office cat's walks on the 2D map: every so often it picks someone in the main office (people
// it likes more often), trots over, greets them, and later goes back to its own spot. The 3D map
// has its own walk in scene3d.ts, with the same rules from lib/petLook.ts.
import { useEffect, useRef, useState } from 'react';
import { GREETINGS, greetingFor, pickVisit, type Greeting, type PetShown } from '../lib/petLook.ts';
import { TROT_MS } from './OfficeCat2D.tsx';

export interface CatVisit {
  username: string;
  act: Greeting | 'trot' | null;
}

/** Who the cat is with now, or null while it is at its own spot. */
export function useCatVisit(pet: PetShown | null, inRoom: readonly string[], still: boolean): CatVisit | null {
  const [visit, setVisit] = useState<CatVisit | null>(null);
  const latest = useRef({ pet, inRoom });
  latest.current = { pet, inRoom };
  const off = still || !pet || pet.mood === 'sleeping';

  useEffect(() => {
    if (off) {
      setVisit(null);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const later = (ms: number, run: () => void) => (timer = setTimeout(run, ms));
    const rest = () => later(4000 + Math.random() * 6000, setOut);
    function setOut() {
      const { pet, inRoom } = latest.current;
      const username = pickVisit(inRoom, pet?.levels ?? new Map());
      if (!username) {
        setVisit(null);
        rest();
        return;
      }
      const act = greetingFor(pet?.levels.get(username) ?? 1);
      setVisit({ username, act: 'trot' });
      later(TROT_MS, () => {
        setVisit({ username, act });
        // Then it sits beside them for a while.
        later(GREETINGS[act].seconds * 1000, () => {
          setVisit({ username, act: null });
          rest();
        });
      });
    }
    rest();
    return () => clearTimeout(timer);
  }, [off]);

  // Someone who left the room is no longer there to sit with.
  return visit && inRoom.includes(visit.username) ? visit : null;
}
