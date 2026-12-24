// Fairy-light bulbs for the 3D map's seasonal looks (christmas3d.ts, tet3d.ts). A toon material
// lit by the sun barely changes when its glow changes, so bulbs are unlit materials, one per
// colour, dimmed nearly dark and back: that twinkle shows in daylight too.
import * as THREE from 'three';
import { twinkle } from '../lib/season.ts';

/** One bulb material per colour, in the order the look's bulbs take them. The scene disposes them. */
export function bulbMaterials(colours: readonly string[]): THREE.MeshBasicMaterial[] {
  return colours.map((colour) => {
    const material = new THREE.MeshBasicMaterial({ color: colour, toneMapped: false });
    material.userData.colour = new THREE.Color(colour);
    return material;
  });
}

/**
 * Twinkles the bulbs at `time` seconds: each colour in its turn (twinkle), from nearly dark to
 * full, a little brighter after dark (`night`, 0 to 1). Steady with reduced motion (`still`).
 */
export function lightBulbs(bulbs: readonly THREE.MeshBasicMaterial[], time: number, still: boolean, night: number) {
  bulbs.forEach((material, i) => {
    const level = ((twinkle(i, time, still) - 0.35) / 0.65) ** 2;
    material.color.copy(material.userData.colour as THREE.Color).multiplyScalar(0.28 + level * (0.85 + night * 0.4));
  });
}
