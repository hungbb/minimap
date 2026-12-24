// Christmas presents on the 3D map, matching Presents2D.tsx: boxes that fall from the sky, land
// with a bounce and wiggle now and then. scene3d.ts tells it where they lie and which was
// clicked. It keeps its boxes when the town is rebuilt, so they don't all drop again.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { PRESENT_SIZE, presentColours } from '../lib/presents.ts';
import { createPresentBox, type FestiveTools } from './christmas3d.ts';

/** A box on the floor, in the scene's own x and z. */
export interface PresentPlace {
  id: string;
  x: number;
  z: number;
}

interface Present3D {
  group: THREE.Group;
  /** The part that falls and wiggles; the Open tag stays still, so it is easy to click. */
  body: THREE.Group;
  slot: HTMLElement;
  /** When it started to fall, in seconds. */
  droppedAt: number;
}

const DROP_SECONDS = 0.9;
const DROP_FROM = 22;
const FLOOR = 1;

/** How high a box is `t` of the way (0 to 1) through its drop: down, one bounce, still. */
function dropHeight(t: number): number {
  if (t >= 1) return 0;
  if (t < 0.6) return DROP_FROM * (1 - (t / 0.6) ** 2);
  const bounce = (t - 0.6) / 0.4;
  return 1.6 * 4 * bounce * (1 - bounce);
}

export function createPresents3D(tools: FestiveTools) {
  const group = new THREE.Group();
  const presents = new Map<string, Present3D>();
  // The elements for the Open tags. A new map only when boxes come or go, so React re-renders just then.
  let slots: ReadonlyMap<string, HTMLElement> = new Map();

  function add(id: string, droppedAt: number): Present3D {
    const { paper, ribbon } = presentColours(id);
    const box = createPresentBox(tools, PRESENT_SIZE * 0.8, new THREE.Color(paper).getHex(), new THREE.Color(ribbon).getHex(), 0, 0, 0.35);
    const inner = new THREE.Group();
    inner.add(box);
    inner.traverse((node) => (node.userData.present = id));
    const holder = new THREE.Group();
    const slot = document.createElement('div');
    const tag = new CSS2DObject(slot);
    // On the floor in front of the box, so it never covers whoever is behind it.
    tag.position.set(0, 0, PRESENT_SIZE * 0.5);
    tag.center.set(0.5, 0);
    holder.add(inner, tag);
    group.add(holder);
    return { group: holder, body: inner, slot, droppedAt };
  }

  function remove(present: Present3D) {
    group.remove(present.group);
    // The materials are the scene's shared ones, so only the shapes are ours to free.
    present.group.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
      if (node instanceof CSS2DObject) node.element.remove();
    });
  }

  return {
    group,
    slots: () => slots,
    /** Puts the boxes where they lie now. `fall`: new ones drop from the sky. */
    place(places: readonly PresentPlace[], time: number, fall: boolean) {
      const ids = new Set(places.map((p) => p.id));
      let changed = false;
      for (const [id, present] of presents) {
        if (ids.has(id)) continue;
        remove(present);
        presents.delete(id);
        changed = true;
      }
      for (const { id, x, z } of places) {
        let present = presents.get(id);
        if (!present) {
          present = add(id, fall ? time : -Infinity);
          presents.set(id, present);
          changed = true;
        }
        present.group.position.set(x, FLOOR, z);
      }
      if (changed) slots = new Map([...presents].map(([id, p]) => [id, p.slot]));
    },
    animate(time: number, still: boolean) {
      let i = 0;
      for (const { body, droppedAt } of presents.values()) {
        body.position.y = still ? 0 : dropHeight((time - droppedAt) / DROP_SECONDS);
        // A short wiggle every five seconds, each box in its turn.
        const turn = (time + i++ * 0.9) % 5;
        body.rotation.z = still || turn > 0.6 ? 0 : Math.sin((turn / 0.6) * Math.PI * 4) * 0.13;
      }
    },
  };
}
