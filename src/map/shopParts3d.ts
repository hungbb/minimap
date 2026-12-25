// Small, solid parts for shop models. Use the scene's material cache, and keep each
// geometry with the group that disposes it when the character or desk is rebuilt.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CharacterTools } from './character3d.ts';

/**
 * Joins the meshes in `group` that share a material into one each, so a whole outfit is a few
 * draw calls. The group's own meshes are freed.
 */
export function joined(group: THREE.Group, mesh: CharacterTools['mesh']): THREE.Mesh[] {
  group.updateMatrixWorld(true);
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  group.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const material = node.material as THREE.Material;
    const parts = byMaterial.get(material) ?? [];
    byMaterial.set(material, parts);
    parts.push((node.geometry as THREE.BufferGeometry).applyMatrix4(node.matrixWorld));
  });
  const out: THREE.Mesh[] = [];
  for (const [material, parts] of byMaterial) {
    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    if (merged) out.push(mesh(merged, material, { shadow: false }));
  }
  return out;
}

export function shopParts(parent: THREE.Group, mesh: CharacterTools['mesh']) {
  function add(geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
    const part = mesh(geometry, color, { x, y, z, shadow: false });
    parent.add(part);
    return part;
  }

  function ball(color: number, x: number, y: number, z: number, rx: number, ry = rx, rz = rx) {
    const part = add(new THREE.SphereGeometry(1, 12, 8), color, x, y, z);
    part.scale.set(rx, ry, rz);
    return part;
  }

  function box(color: number, x: number, y: number, z: number, width: number, height: number, depth: number) {
    return add(new THREE.BoxGeometry(width, height, depth), color, x, y, z);
  }

  function cylinder(color: number, x: number, y: number, z: number, top: number, bottom: number, height: number) {
    return add(new THREE.CylinderGeometry(top, bottom, height, 16), color, x, y, z);
  }

  function group(x: number, y: number, z: number) {
    const part = new THREE.Group();
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }

  return { add, ball, box, cylinder, group };
}
