// Plays a shop animation on a 3D character, matching the 2D ones in components/EmoteStage.tsx:
// dancing, singing, coughing, feeling sick, throwing up a rainbow, or turning into a cat. The
// scene decides when one starts; this poses the character's `inner` group each frame, draws the
// extras (notes, puffs, the rainbow) beside it, and puts everything back at the end.
import * as THREE from 'three';
import { EMOTE_MS, isTransformed } from '../lib/emotes.ts';
import { createOfficeCat, type OfficeCat3D } from './cat3d.ts';

const INK = 0x2a2657;
const RAINBOW = [0xe5383b, 0xffd23f, 0x3fa34d, 0x2f6bff, 0x8e5bd6];
const GREEN = new THREE.Color(0x7cc04a);

export interface Emote3D {
  /** Poses the character at `time`, in seconds. Returns false once it is over. */
  animate(time: number): boolean;
  /** Puts the character back as it was and removes the extras. */
  end(): void;
}

export interface EmoteTextures {
  note: THREE.Texture;
  star: THREE.Texture;
}

/** A sign drawn in one color with an ink outline, for hearts, notes and stars. */
export function signTexture(sign: string, color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '900 50px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#2a2657';
  ctx.strokeText(sign, 32, 34);
  ctx.fillStyle = color;
  ctx.fillText(sign, 32, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 0 to 1 and back over the animation, holding at 1 in the middle. */
function hold(t: number, rise: number, fall: number): number {
  return Math.max(0, Math.min(1, t / rise, (1 - t) / fall));
}

/** `group` is the character's place in the room, and `inner` its body, which turns and hops. */
export function startEmote(anim: string, group: THREE.Group, inner: THREE.Group, username: string, textures: EmoteTextures, start: number): Emote3D {
  const seconds = (EMOTE_MS[anim] ?? 0) / 1000;
  // `front` follows the body, for things on the face. `air` stays put beside it.
  const front = new THREE.Group();
  const air = new THREE.Group();
  group.add(front, air);
  const materials: THREE.Material[] = [];

  function part(parent: THREE.Group, geometry: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true });
    materials.push(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  function sprite(map: THREE.Texture, size: number): THREE.Sprite {
    const material = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 });
    materials.push(material);
    const s = new THREE.Sprite(material);
    s.scale.setScalar(size);
    air.add(s);
    return s;
  }

  // The body's own material, whose color turns green for a moment when they feel ill.
  const body = inner.children.find((node): node is THREE.Mesh => node instanceof THREE.Mesh);
  const bodyMaterial = body?.material as THREE.MeshToonMaterial | undefined;
  const bodyColor = bodyMaterial?.color.clone();
  const tint = (amount: number) => {
    if (bodyMaterial && bodyColor) bodyMaterial.color.copy(bodyColor).lerp(GREEN, amount * 0.6);
  };

  const notes = anim === 'dance' || anim === 'sing' ? [0, 1, 2, 3].map(() => sprite(textures.note, 1)) : [];
  const mouth = anim === 'sing' || anim === 'vomit' || anim === 'cough' ? part(front, new THREE.SphereGeometry(0.2, 10, 8), INK, 0, 1.05, 1.22) : null;
  const puffs = anim === 'cough' ? [0, 1, 2].map((i) => part(air, new THREE.SphereGeometry(0.2 + i * 0.06, 8, 6), 0xdfe7f2)) : [];
  const drops = anim === 'sick' ? [-1, 1].map((side) => part(front, new THREE.SphereGeometry(0.11, 8, 6), 0x6fd0ef, side * 1.0, 2.1, 0.85)) : [];
  if (anim === 'sick') {
    const stick = part(front, new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6), 0xffffff, 0.34, 0.95, 1.5);
    stick.rotation.set(1.2, 0, -0.7);
    part(front, new THREE.SphereGeometry(0.1, 8, 6), 0xe5383b, 0.56, 0.86, 1.82);
  }
  // Five ribbons that pour from the mouth to the floor, drawn a little further each frame.
  const ribbons =
    anim === 'vomit'
      ? RAINBOW.map((color, i) => {
          const x = (i - 2) * 0.11;
          const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, 1.0, 1.35), new THREE.Vector3(x * 1.4, 1.15, 2.5), new THREE.Vector3(x * 2, 0.05, 2.75));
          const ribbon = part(air, new THREE.TubeGeometry(curve, 20, 0.075, 6, false), color);
          ribbon.geometry.setDrawRange(0, 0);
          return ribbon;
        })
      : [];
  const stars = anim === 'transform' ? Array.from({ length: 6 }, () => sprite(textures.star, 0.8)) : [];
  let cat: OfficeCat3D | null = null;
  if (anim === 'transform') {
    cat = createOfficeCat(2.4);
    cat.set({ name: '', stage: 'cat', mood: 'happy', cheer: 0, levels: new Map() });
    cat.group.visible = false;
    // A click on it still opens the person's card, not the office cat's.
    cat.group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      delete node.userData.pet;
      node.userData.username = username;
    });
    air.add(cat.group);
  }

  function pose(t: number, s: number) {
    inner.rotation.x = 0;
    inner.rotation.z = 0;
    inner.position.x = 0;
    if (anim === 'dance') {
      // Sway, spin in the air, then sway again.
      const spin = Math.max(0, Math.min(1, (t - 0.4) / 0.3));
      inner.rotation.z = Math.sin(s * 9) * 0.24 * (spin > 0 && spin < 1 ? 0 : 1);
      inner.rotation.y = spin * Math.PI * 2;
      const squash = Math.abs(Math.sin(s * 9)) * 0.1;
      inner.position.y = Math.abs(Math.sin(s * 9)) * 0.35 + Math.sin(spin * Math.PI) * 1.1;
      inner.scale.set(1 + squash, 1 - squash, 1 + squash);
    } else if (anim === 'sing') {
      const beat = Math.sin(s * 10) * 0.06;
      inner.scale.set(1 - beat, 1 + beat, 1 - beat);
      inner.rotation.z = Math.sin(s * 3) * 0.12;
      mouth?.scale.set(1, 1.1 + Math.sin(s * 10) * 0.45, 0.6);
    } else if (anim === 'cough') {
      const each = (t * 4) % 1;
      const jerk = each < 0.35 ? Math.sin((each / 0.35) * Math.PI) : 0;
      inner.rotation.x = jerk * 0.28;
      inner.position.y = jerk * 0.12;
      mouth?.scale.setScalar(0.5 + jerk * 0.6);
      puffs.forEach((puff, i) => {
        const p = Math.max(0, each - 0.1 - i * 0.05) / 0.85;
        puff.position.set(i * 0.25 - 0.25, 1.05 + p * 0.4 + i * 0.12, 1.5 + p * 1.4);
        puff.scale.setScalar(0.4 + p * 1.4);
        (puff.material as THREE.MeshBasicMaterial).opacity = p > 0 ? 0.9 * (1 - p) : 0;
      });
    } else if (anim === 'sick') {
      const ill = hold(t, 0.12, 0.12);
      tint(ill);
      inner.position.x = Math.sin(s * 50) * 0.05 * ill;
      drops.forEach((drop, i) => {
        const p = (s * 1.4 + i * 0.5) % 1;
        drop.position.y = 2.2 - p * 0.9;
        (drop.material as THREE.MeshBasicMaterial).opacity = 1 - p;
      });
    } else if (anim === 'vomit') {
      const lean = Math.max(0, Math.min(1, (t - 0.12) / 0.12, (1 - t) / 0.14));
      tint(hold(t, 0.1, 0.12));
      inner.rotation.x = lean * 0.3;
      const swell = t < 0.16 ? Math.sin((t / 0.16) * Math.PI) * 0.1 : 0;
      inner.scale.set(1 + swell, 1 - swell, 1 + swell);
      const poured = Math.max(0, Math.min(1, (t - 0.24) / 0.2));
      for (const ribbon of ribbons) {
        const count = ribbon.geometry.index?.count ?? 0;
        // Whole triangles only.
        ribbon.geometry.setDrawRange(0, Math.floor((count * poured) / 3) * 3);
        (ribbon.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - t) / 0.15);
      }
    } else if (anim === 'transform') {
      const isCat = isTransformed(t);
      // How big the one on show is: it shrinks away and the other one pops up.
      const edge = isCat ? Math.min(t - 0.13, 0.86 - t) / 0.12 : (t <= 0.13 ? 0.13 - t : t - 0.86) / 0.12;
      const size = Math.max(0.001, Math.min(1, edge));
      inner.visible = !isCat;
      inner.scale.setScalar(size);
      inner.rotation.y = (1 - size) * Math.PI * 3;
      if (cat) {
        cat.group.visible = isCat;
        cat.group.scale.setScalar(size);
        cat.group.rotation.y = (1 - size) * Math.PI * 3;
        cat.animate(s);
      }
      stars.forEach((star, i) => {
        // A burst at each change.
        const p = (t < 0.5 ? t - 0.1 : t - 0.83) / 0.2;
        const angle = (i / stars.length) * Math.PI * 2;
        star.position.set(Math.cos(angle) * (0.6 + p * 1.8), 1.4 + Math.sin(angle) * (0.6 + p * 1.8), 0.8);
        star.material.opacity = p > 0 && p < 1 ? 1 - p : 0;
      });
    }
    notes.forEach((note, i) => {
      const p = (s * 0.7 + i * 0.25) % 1;
      note.position.set((i % 2 ? 1 : -1) * (1.5 + p * 0.5), 1.8 + p * 2, 0.4);
      note.material.opacity = Math.min(1, p * 6, (1 - p) * 2) * hold(t, 0.05, 0.1);
    });
    front.position.copy(inner.position);
    front.rotation.copy(inner.rotation);
    front.scale.copy(inner.scale);
  }

  return {
    animate(time) {
      const s = time - start;
      if (s >= seconds) return false;
      pose(s / seconds, s);
      return true;
    },
    end() {
      if (bodyMaterial && bodyColor) bodyMaterial.color.copy(bodyColor);
      inner.visible = true;
      inner.rotation.set(0, 0, 0);
      inner.position.set(0, 0, 0);
      inner.scale.setScalar(1);
      group.remove(front, air);
      for (const root of [front, air]) {
        root.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.geometry.dispose();
            if (node.userData.ownedMaterial) (node.material as THREE.Material).dispose();
          }
        });
      }
      // The cat's name tag is an HTML element, which leaves the page with it.
      cat?.slot.parentElement?.remove();
      for (const material of materials) material.dispose();
    },
  };
}
