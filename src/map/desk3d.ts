// The 3D office desk and what people put on it from the shop, matching the 2D art in
// components/DeskArt.tsx. Low and in front of the body, with the computer to one side, so the
// person's face stays visible.
import * as THREE from 'three';
import type { Equipped } from '../../shared/shop.ts';
import { deskOf } from '../lib/shopArt.ts';
import type { CharacterTools, WearMove } from './character3d.ts';
import { addDrink, addGadget, addMeal } from './deskItems3d.ts';
import { shopParts } from './shopParts3d.ts';

/** The height of the desk's top. */
const TOP = 0.775;

/**
 * A desk for someone standing at the origin and facing +z. Its moving parts
 * are in `userData.wearMoves`, for `animateWear`.
 */
export function createDesk({ mesh }: Pick<CharacterTools, 'mesh'>, wear?: Equipped | null): THREE.Group {
  const desk = new THREE.Group();
  const moves: WearMove[] = [];
  const add = (geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number, shadow = true) => {
    const part = mesh(geometry, color, { x, y, z, shadow });
    desk.add(part);
    return part;
  };
  add(new THREE.BoxGeometry(3.4, 0.25, 1.4), 0xffd9a0, 0, 0.65, 2.35);
  add(new THREE.BoxGeometry(3.1, 0.55, 0.2), 0xf0b878, 0, 0.3, 2.85);

  const { group } = shopParts(desk, mesh);
  const { computer, meal, drink, gadget } = deskOf(wear);

  if (computer === 'laptop' || computer === 'macbook') {
    const mac = computer === 'macbook';
    add(new THREE.BoxGeometry(1.0, 0.06, 0.6), mac ? 0xc9cedb : 0x3b4260, 1.12, TOP + 0.03, 2.1);
    // The lid leans away from the person, and the map sees its back.
    const lid = new THREE.Group();
    lid.position.set(1.12, TOP + 0.05, 2.4);
    lid.rotation.x = 0.2;
    lid.add(mesh(new THREE.BoxGeometry(1.0, 0.68, 0.06), mac ? 0xe4e7ee : 0x566080, { y: 0.34 }));
    if (mac) {
      const fruit = mesh(new THREE.SphereGeometry(0.11, 12, 8), 0xffffff, { y: 0.34, z: 0.03, shadow: false });
      fruit.scale.z = 0.25;
      const leaf = mesh(new THREE.SphereGeometry(0.05, 8, 6), 0x8b90a5, { x: 0.04, y: 0.49, z: 0.03, shadow: false });
      leaf.scale.set(0.6, 1, 0.4);
      lid.add(fruit, leaf);
    } else {
      lid.add(mesh(new THREE.BoxGeometry(0.26, 0.18, 0.02), 0xffd23f, { x: -0.24, y: 0.46, z: 0.035, shadow: false }));
      lid.add(mesh(new THREE.BoxGeometry(0.18, 0.18, 0.02), 0xff7b9c, { x: 0.24, y: 0.24, z: 0.035, shadow: false }));
    }
    desk.add(lid);
  } else add(new THREE.BoxGeometry(0.95, 0.65, 0.1), 0xdfe3ff, 1.15, 1.05, 2.15);

  if (meal === 'banhmi') {
    add(new THREE.CylinderGeometry(0.5, 0.42, 0.05, 20), 0xffffff, 0.02, TOP + 0.03, 2.4);
    for (const [color, y, size] of [[0xd98a3a, 0.13, 1], [0x5cb85f, 0.2, 1.06], [0xf0b05a, 0.27, 1]] as const) {
      const layer = add(new THREE.CapsuleGeometry(0.15, 0.55, 4, 10), color, 0.02, TOP + y, 2.4);
      layer.rotation.z = Math.PI / 2;
      // Lying down, the capsule's own x is its height.
      layer.scale.set(color === 0x5cb85f ? 0.35 : 0.7, size, size);
    }
  } else if (meal === 'hotpot') {
    add(new THREE.CylinderGeometry(0.28, 0.34, 0.1, 16), 0x8b90a5, 0.02, TOP + 0.05, 2.4);
    add(new THREE.CylinderGeometry(0.5, 0.38, 0.3, 20), 0xb9bfd0, 0.02, TOP + 0.24, 2.4);
    add(new THREE.BoxGeometry(1.2, 0.06, 0.14), 0x2a2657, 0.02, TOP + 0.3, 2.4);
    add(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 20), 0xe5383b, 0.02, TOP + 0.39, 2.4, false);
    for (const [color, x, z] of [[0xffe9c9, -0.2, 2.32], [0xff9c7a, 0.2, 2.5], [0x5cb85f, 0.08, 2.24], [0xffe9c9, -0.06, 2.58]] as const) {
      add(new THREE.SphereGeometry(0.1, 8, 6), color, x + 0.02, TOP + 0.41, z, false);
    }
    for (let i = 0; i < 3; i++) {
      const y = TOP + 0.5;
      const puff = add(new THREE.SphereGeometry(0.08, 8, 6), 0xffffff, (i - 1) * 0.22, y, 2.4, false);
      moves.push({ part: puff, kind: 'steam', base: y, offset: i * 0.75 });
    }
  } else if (meal) addMeal(meal, group(0.02, TOP, 2.4), mesh, moves);

  if (drink === 'beer') {
    add(new THREE.CylinderGeometry(0.17, 0.17, 0.46, 14), 0xffc233, -0.78, TOP + 0.23, 2.45);
    add(new THREE.CylinderGeometry(0.19, 0.18, 0.1, 14), 0xffffff, -0.78, TOP + 0.5, 2.45);
    add(new THREE.SphereGeometry(0.1, 8, 6), 0xffffff, -0.73, TOP + 0.56, 2.5);
    add(new THREE.TorusGeometry(0.12, 0.035, 6, 14), 0xffe9a8, -0.98, TOP + 0.25, 2.45);
  } else if (drink) addDrink(drink, group(-0.78, TOP, 2.45), mesh, moves);

  if (gadget === 'fan') {
    add(new THREE.CylinderGeometry(0.2, 0.24, 0.08, 16), 0x5cc8bd, -1.36, TOP + 0.04, 2.3);
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8), 0x2a2657, -1.36, TOP + 0.26, 2.3);
    add(new THREE.TorusGeometry(0.34, 0.035, 6, 24), 0x2a2657, -1.36, TOP + 0.76, 2.36);
    const blades = new THREE.Group();
    blades.position.set(-1.36, TOP + 0.76, 2.36);
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const blade = mesh(new THREE.SphereGeometry(0.15, 8, 6), 0x5cc8bd, { x: Math.cos(angle) * 0.17, y: Math.sin(angle) * 0.17, shadow: false });
      blade.rotation.z = angle;
      blade.scale.set(1, 0.55, 0.2);
      blades.add(blade);
    }
    blades.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), 0x2a2657, { z: 0.03, shadow: false }));
    desk.add(blades);
    moves.push({ part: blades, kind: 'spin', base: 0, offset: 0 });
  } else if (gadget) addGadget(gadget, group(-1.38, TOP, 2.29), mesh, moves);

  desk.userData.wearMoves = moves.length ? moves : undefined;
  return desk;
}
