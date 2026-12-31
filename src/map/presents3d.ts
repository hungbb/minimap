// The New Year presents on the 3D map: real boxes that float down under a parachute, land on the
// floor of a room or the park, and stay there while the camera turns. Presents2D.tsx uses the same
// spots and times (lib/newYearLook.ts). scene3d.ts owns the scene and asks for each frame.
import * as THREE from 'three';
import { BOX_COLOURS, BOX_FALL_MS, BOX_LEAVE_MS, type FallingBox } from '../lib/newYearLook.ts';

const DROP = 42;
const INK = 0x2a2657;

interface Present3D {
  group: THREE.Group;
  chute: THREE.Group;
  glow: THREE.Sprite;
}

export function createPresents(ramp: THREE.Texture, glowMap: THREE.Texture | null) {
  const group = new THREE.Group();
  group.name = 'presents';
  // Shared by every box, so a new one costs nothing but its meshes. One unit is a box's width.
  const shapes = {
    box: new THREE.BoxGeometry(1, 0.72, 1),
    lid: new THREE.BoxGeometry(1.14, 0.22, 1.14),
    bandX: new THREE.BoxGeometry(1.16, 0.95, 0.2),
    bandZ: new THREE.BoxGeometry(0.2, 0.95, 1.16),
    bow: new THREE.TorusGeometry(0.19, 0.075, 8, 16),
    chute: new THREE.SphereGeometry(1.15, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
    cord: new THREE.CylinderGeometry(0.018, 0.018, 1.55, 4),
  };
  // They glow a little, so they stand out in the dark town.
  const wrap = (color: string) => new THREE.MeshToonMaterial({ color, emissive: color, emissiveIntensity: 0.38, gradientMap: ramp, side: THREE.DoubleSide });
  const materials = BOX_COLOURS.map((pair) => [wrap(pair[0]), wrap(pair[1])] as const);
  const cordMaterial = new THREE.MeshBasicMaterial({ color: INK });
  const glowMaterial = new THREE.SpriteMaterial({ map: glowMap, color: 0xffe27a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const shown = new Map<string, Present3D>();

  function build(box: FallingBox): Present3D {
    const [paper, ribbon] = materials[BOX_COLOURS.indexOf(box.colours)]!;
    const present = new THREE.Group();
    const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z = 0) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.userData.present = true;
      parent.add(m);
      return m;
    };
    add(present, shapes.box, paper, 0, 0.36);
    add(present, shapes.lid, paper, 0, 0.82);
    add(present, shapes.bandX, ribbon, 0, 0.485);
    add(present, shapes.bandZ, ribbon, 0, 0.485);
    for (const side of [-1, 1]) {
      const loop = add(present, shapes.bow, ribbon, side * 0.2, 1.08);
      loop.rotation.z = side * -0.5;
      loop.scale.set(1.15, 0.85, 1);
    }
    const chute = new THREE.Group();
    add(chute, shapes.chute, ribbon, 0, 1.75).scale.y = 0.9;
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const cord = add(chute, shapes.cord, cordMaterial, x * 0.5, 1.6, z * 0.5);
      cord.rotation.set(z * 0.3, 0, x * -0.3);
    }
    present.add(chute);
    const glow = new THREE.Sprite(glowMaterial);
    glow.scale.setScalar(3.6);
    glow.position.y = 0.5;
    present.add(glow);
    present.rotation.y = (box.id % 7) * 0.13 - 0.4;
    group.add(present);
    return { group: present, chute, glow };
  }

  return {
    group,
    /** Draws the boxes there are now. `still` puts them straight on the ground, for reduced motion. */
    show(boxes: readonly FallingBox[], ground: (box: FallingBox) => THREE.Vector3Like, still: boolean) {
      const keep = new Set<string>();
      for (const box of boxes) {
        const key = `${box.id}:${box.spot.x}:${box.spot.y}`;
        keep.add(key);
        let present = shown.get(key);
        if (!present) shown.set(key, (present = build(box)));
        const at = ground(box);
        const fallen = still ? 1 : Math.min(1, box.age / BOX_FALL_MS / 0.94);
        const left = still ? 1 : Math.min(1, Math.max(0, (box.life - box.age) / BOX_LEAVE_MS));
        const swing = Math.sin(box.age / 420 + box.id) * (1 - fallen ** 6);
        present.group.position.set(at.x + swing * 0.7, at.y + DROP * (1 - fallen), at.z);
        present.group.rotation.z = swing * 0.14;
        // Its drawing in 2D is wider than the box itself.
        present.group.scale.setScalar(Math.max(0.001, box.spot.size * 0.54 * left));
        // The parachute settles over the box and is gone.
        const folded = still ? 1 : Math.min(1, Math.max(0, box.age - BOX_FALL_MS * 0.94) / 500);
        present.chute.visible = folded < 1;
        present.chute.scale.set(1 + folded * 0.3, 1 - folded * 0.8, 1 + folded * 0.3);
        present.glow.visible = fallen === 1;
      }
      for (const [key, present] of shown) {
        if (keep.has(key)) continue;
        present.group.removeFromParent();
        shown.delete(key);
      }
    },
    dispose() {
      for (const shape of Object.values(shapes)) shape.dispose();
      for (const material of [...materials.flat(), cordMaterial, glowMaterial]) material.dispose();
    },
  };
}
