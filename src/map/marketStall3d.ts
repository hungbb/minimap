// The marketplace's stall in the park on the 3D map, matching MarketStall.tsx. Its link is
// anchored to the counter.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { theme } from '../styles/theme.ts';
import { AWNING } from './MarketStall.tsx';

export function createMarketStall(): { group: THREE.Group; linkElement: HTMLElement } {
  const group = new THREE.Group();
  group.name = 'market-stall';
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  function add(geometry: THREE.BufferGeometry, colour: string, x: number, y: number, z: number) {
    let material = materials.get(colour);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7 });
      materials.set(colour, material);
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.marketStall = true;
    mesh.userData.ownedMaterial = true;
    group.add(mesh);
    return mesh;
  }
  const box = (w: number, h: number, d: number, colour: string, x: number, y: number, z: number) =>
    add(new THREE.BoxGeometry(w, h, d), colour, x, y, z);

  add(new THREE.CylinderGeometry(4.1, 4.2, 0.3, 32), '#c4d2d4', 0, 0.15, 0);
  // The counter, the back wall and the posts.
  box(5.8, 3, 2.2, '#eec08a', 0, 1.8, 1);
  box(6.4, 0.35, 2.8, '#d9a066', 0, 3.45, 1);
  box(5.8, 6.6, 0.25, '#8b6bb0', 0, 3.6, -1.9);
  for (const x of [-2.9, 2.9]) {
    box(0.35, 6.6, 0.35, '#d9a066', x, 3.6, 2.1);
    box(0.35, 8, 0.35, '#d9a066', x, 4.3, -1.8);
  }
  // The awning slopes down to the front, a rounded flap to each stripe.
  const stripe = 6.8 / AWNING.length;
  AWNING.forEach((colour, i) => {
    const x = (i - (AWNING.length - 1) / 2) * stripe;
    box(stripe, 0.25, 5.4, colour, x, 7.6, 0.4).rotation.x = 0.28;
    const flap = add(new THREE.CylinderGeometry(stripe / 2, stripe / 2, 0.2, 20), colour, x, 6.75, 3);
    flap.rotation.x = Math.PI / 2;
  });
  // On sale: a top hat, a present and a fish for the cat.
  add(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 20), '#51486f', -1.9, 3.7, 1.2);
  add(new THREE.CylinderGeometry(0.52, 0.52, 1, 20), '#51486f', -1.9, 4.2, 1.2);
  box(1.1, 1.1, 1.1, theme.butter, 0, 4.2, 1.2);
  box(0.24, 1.14, 1.14, '#e0577f', 0, 4.2, 1.2);
  for (const side of [-1, 1]) {
    const bow = add(new THREE.SphereGeometry(0.26, 12, 8), '#e0577f', side * 0.27, 4.9, 1.2);
    bow.scale.set(1.2, 0.7, 0.6);
  }
  add(new THREE.SphereGeometry(0.55, 16, 10), theme.sky, 1.7, 4.1, 1.2).scale.set(1.2, 0.7, 0.45);
  const tail = add(new THREE.ConeGeometry(0.4, 0.6, 3), theme.sky, 2.45, 4.1, 1.2);
  tail.rotation.z = Math.PI / 2;
  tail.scale.z = 0.4;

  const linkElement = document.createElement('div');
  const label = new CSS2DObject(linkElement);
  label.position.set(0, 1.9, 2.2);
  group.add(label);
  return { group, linkElement };
}
