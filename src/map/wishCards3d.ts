// The New Year wish cards (thiệp) on the 3D mai tree: the same cards as the 2D tree
// (WishCards2D.tsx), each at MAI_CARD_SPOTS_3D[card.spot]. Each is a small red card with a gold
// edge and an ink rim, hung by a gold thread, facing the camera like the 2D one. A new or edited
// card swings onto its branch and glows white; with reduced motion it only glows.
//
// Built once with the tree, in model space (tet3d.ts), as four instanced meshes (ink rim, gold
// edge, red face, thread) using the scene's own toon materials, so 24 cards cost 4 draw calls,
// plus one glow sprite per fresh card. Nothing is made per frame: animate() only moves the
// instances of fresh cards, and only while they settle.
import * as THREE from 'three';
import { TET_COLOURS, wishCardTilt } from '../lib/tetLook.ts';
import { FRESH_WISH_MS, type WishCard } from '../lib/tetWishes.ts';
import { MAI_CARD_SPOTS_3D } from './tet3d.ts';

const INK = 0x2a2657;
const C = {
  lantern: new THREE.Color(TET_COLOURS.lantern).getHex(),
  gold: new THREE.Color(TET_COLOURS.gold).getHex(),
};

/** A card in model units, the 2D card (WISH_CARD) over 10: 0.8 wide, 0.575 tall, its top 0.15 below its spot. */
export const WISH_CARD_3D = { w: 0.8, h: 0.575, drop: 0.15 } as const;
const MAX = MAI_CARD_SPOTS_3D.length;
const SWING_SECONDS = 1.6;
const LEAN = 0.3;

export interface WishCards3D {
  /** Add it to the tree's group, so it scales and moves with the tree. */
  group: THREE.Group;
  /** Shows these cards (wishCards in lib/tetWishes.ts). `fresh` are the usernames to swing and glow. */
  set(cards: readonly WishCard[], fresh: ReadonlySet<string>, time: number): void;
  /** Each frame, next to animateMaiTree. */
  animate(time: number, reducedMotion: boolean): void;
  /** Only the glow is the cards' own; the toon materials are the scene's. */
  dispose(): void;
}

interface Tools {
  /** The scene's shared toon material for a colour. */
  mat: (color: number) => THREE.Material;
  /** The scene's soft round glow texture (lampGlow.map). */
  glowTexture: THREE.Texture;
}

export function createWishCards({ mat, glowTexture }: Tools): WishCards3D {
  const group = new THREE.Group();
  const { w, h, drop } = WISH_CARD_3D;
  // Each part hangs from (0, 0, 0), the spot, so one matrix per card swings them all together.
  const part = (geometry: THREE.BufferGeometry, y: number, z: number) => geometry.translate(0, y, z);
  const rim = new THREE.InstancedMesh(part(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.03), -drop - h / 2, -0.02), mat(INK), MAX);
  const edge = new THREE.InstancedMesh(part(new THREE.BoxGeometry(w, h, 0.04), -drop - h / 2, 0), mat(C.gold), MAX);
  const face = new THREE.InstancedMesh(part(new THREE.BoxGeometry(w - 0.16, h - 0.16, 0.05), -drop - h / 2, 0.01), mat(C.lantern), MAX);
  const thread = new THREE.InstancedMesh(part(new THREE.CylinderGeometry(0.014, 0.014, drop + 0.02, 4), -drop / 2, 0), mat(C.gold), MAX);
  // A bright white frame behind a fresh card, unlit so it shows in sunshine. Others are scaled to nothing.
  const frameLook = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
  const frame = new THREE.InstancedMesh(part(new THREE.BoxGeometry(w + 0.36, h + 0.36, 0.01), -drop - h / 2, -0.05), frameLook, MAX);
  frame.count = 0;
  group.add(frame);
  const meshes = [rim, edge, face, thread];
  for (const mesh of meshes) {
    mesh.count = 0;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
  }

  // One glow for every fresh card: they glow together, which is rare and looks fine. White, as in
  // 2D: gold vanishes against the yellow blossoms. Behind the card, so the card stays clear.
  const glow = new THREE.SpriteMaterial({ map: glowTexture, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false });
  const sprites = Array.from({ length: MAX }, () => {
    const sprite = new THREE.Sprite(glow);
    sprite.scale.setScalar(2.4);
    sprite.visible = false;
    group.add(sprite);
    return sprite;
  });

  // Instance i draws shown[i], at its own spot on the tree.
  let shown: readonly WishCard[] = [];
  /**
   * When each fresh wish (by username) started, kept between calls: the fresh set changes when
   * any glow starts or ends, and a card already swinging must not start again, or glow longer.
   */
  let started = new Map<string, number>();
  /** When each fresh card (by its instance) started to swing. */
  let freshSince = new Map<number, number>();
  /** Fresh cards still swinging, by instance. */
  let swinging = new Set<number>();
  let glowStart = -Infinity;
  const dummy = new THREE.Object3D();

  function place(index: number, angle: number) {
    const card = shown[index]!;
    dummy.position.copy(MAI_CARD_SPOTS_3D[card.spot]!);
    // Leaning back a little, towards the map's camera, which looks down from the front.
    dummy.rotation.set(-LEAN, 0, -THREE.MathUtils.degToRad(angle), 'XZY');
    dummy.updateMatrix();
    for (const mesh of meshes) mesh.setMatrixAt(index, dummy.matrix);
    if (!freshSince.has(index)) dummy.scale.setScalar(0);
    dummy.updateMatrix();
    frame.setMatrixAt(index, dummy.matrix);
    dummy.scale.setScalar(1);
  }

  function flush() {
    for (const mesh of [...meshes, frame]) mesh.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    set(cards, fresh, time) {
      shown = cards.slice(0, MAX);
      const newly = [...fresh].filter((username) => !started.has(username));
      started = new Map([...fresh].map((username) => [username, started.get(username) ?? time]));
      freshSince = new Map(shown.flatMap((card, i) => (started.has(card.username) ? [[i, started.get(card.username)!] as const] : [])));
      for (const mesh of [...meshes, frame]) mesh.count = shown.length;
      shown.forEach((card, i) => place(i, wishCardTilt(card.spot)));
      flush();
      // A card swings once, from when it became fresh, and only a new card starts the glow again.
      swinging = new Set([...freshSince].flatMap(([i, since]) => (time - since < SWING_SECONDS ? [i] : [])));
      if (newly.length) glowStart = time;
      sprites.forEach((sprite, i) => {
        const card = shown[i];
        sprite.visible = Boolean(card && freshSince.has(i));
        if (card) sprite.position.copy(MAI_CARD_SPOTS_3D[card.spot]!).add(new THREE.Vector3(0, -drop - h / 2, -0.12));
      });
    },
    animate(time, reducedMotion) {
      const age = time - glowStart;
      const lasting = age * 1000 < FRESH_WISH_MS;
      // Two soft pulses and gone, or steady while fresh with reduced motion.
      const pulse = !lasting ? 0 : reducedMotion ? 1 : Math.sin((Math.min(1, age / 0.5) * Math.PI) / 2) * (0.65 + 0.35 * Math.cos(age * 2.6)) * Math.min(1, (FRESH_WISH_MS / 1000 - age) / 1.2);
      frameLook.opacity = pulse;
      glow.opacity = pulse * 0.3;
      if (!lasting) for (const sprite of sprites) sprite.visible = false;
      if (reducedMotion || !swinging.size) return;
      for (const index of swinging) {
        const card = shown[index];
        const t = time - (freshSince.get(index) ?? 0);
        if (!card) continue;
        const tilt = wishCardTilt(card.spot);
        if (t > SWING_SECONDS) {
          place(index, tilt);
          swinging.delete(index);
        } else {
          // A damped swing from the side, settling on the card's own tilt.
          place(index, tilt - 30 * Math.exp(-t * 2.4) * Math.cos(t * 7.5));
        }
      }
      flush();
    },
    dispose() {
      glow.dispose();
      frameLook.dispose();
      for (const mesh of [...meshes, frame]) mesh.geometry.dispose();
    },
  };
}
