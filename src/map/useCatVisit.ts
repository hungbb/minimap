// The office cat's walks on the 2D map: every so often it picks someone in the main office (people
// it likes more often), trots over, greets them, and later goes back to its own spot. It drops
// that to come when the person using this browser calls it. The 3D map has its own walk in
// scene3d.ts, with the same rules from lib/petLook.ts.
import { useEffect, useRef, useState } from 'react';
import { GREETINGS, greetingFor, pickVisit, type CatCall, type Greeting, type PetShown } from '../lib/petLook.ts';
import { TROT_MS } from './OfficeCat2D.tsx';

export interface CatVisit {
  /** Who it sits beside, or null at its own spot. */
  username: string | null;
  act: Greeting | 'trot' | null;
  /** Goes up with each greeting. */
  turn: number;
  /** The greeting is for someone in another room, not for the person it sits beside. */
  away?: boolean;
}

/** Who the cat is with now, or null while it is at its own spot. `onHere` runs when it greets its caller. */
export function useCatVisit(pet: PetShown | null, inRoom: readonly string[], still: boolean, call: CatCall | null, onHere: () => void): CatVisit | null {
  const [visit, setVisit] = useState<CatVisit | null>(null);
  const latest = useRef({ pet, inRoom, visit, onHere });
  latest.current = { pet, inRoom, visit, onHere };
  const comeTo = useRef<((username: string) => void) | null>(null);
  const off = still || !pet || pet.mood === 'sleeping';

  useEffect(() => {
    if (off) {
      setVisit(null);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    let turn = 0;
    let answering = false;
    const later = (ms: number, run: () => void) => {
      clearTimeout(timer);
      timer = setTimeout(run, ms);
    };
    const rest = () => later(4000 + Math.random() * 6000, setOut);
    function setOut() {
      const { pet, inRoom } = latest.current;
      const username = pickVisit(inRoom, pet?.levels ?? new Map());
      if (!username) {
        setVisit(null);
        rest();
        return;
      }
      setVisit({ username, act: 'trot', turn });
      later(TROT_MS, () => greet(username, username));
    }
    // Greets `friend` from beside `beside`, then sits there for a while.
    function greet(friend: string, beside: string | null) {
      const act = greetingFor(latest.current.pet?.levels.get(friend) ?? 1);
      turn += 1;
      setVisit({ username: beside, act, turn, away: friend !== beside });
      if (answering) latest.current.onHere();
      later(GREETINGS[act].seconds * 1000, () => {
        answering = false;
        setVisit(beside === null ? null : { username: beside, act: null, turn });
        rest();
      });
    }
    comeTo.current = (friend) => {
      // Calls while it is on its way, or greeting its caller, are already being answered.
      if (answering) return;
      answering = true;
      const { inRoom, visit } = latest.current;
      const beside = visit?.username != null && inRoom.includes(visit.username) ? visit.username : null;
      // Its caller is in another room, or right here: it greets them from where it is.
      if (!inRoom.includes(friend) || (beside === friend && visit?.act !== 'trot')) {
        greet(friend, beside);
        return;
      }
      setVisit({ username: friend, act: 'trot', turn });
      later(TROT_MS, () => greet(friend, latest.current.inRoom.includes(friend) ? friend : null));
    };
    rest();
    return () => {
      clearTimeout(timer);
      comeTo.current = null;
    };
  }, [off]);

  // A call from before this map opened was the other map's to answer.
  const answered = useRef(call?.id);
  useEffect(() => {
    if (!call || call.id === answered.current) return;
    answered.current = call.id;
    if (comeTo.current) comeTo.current(call.username);
    // It stays put when motion is turned down, but still says hello.
    else latest.current.onHere();
  }, [call]);

  // Someone who left the room is no longer there to sit with.
  return visit && (visit.username === null || inRoom.includes(visit.username)) ? visit : null;
}
