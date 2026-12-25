// Check the actual scene geometry and motion without needing WebGL in the test runner.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { isDeskSlot, ITEMS, type Equipped } from '../../shared/shop.ts';
import { headroom } from '../lib/shopArt.ts';
import { animateWear, createCharacterBuilder, type CharacterTools } from './character3d.ts';
import { createDesk } from './desk3d.ts';

const tools: CharacterTools = {
  ramp: new THREE.Texture(),
  mat: (color) => new THREE.MeshBasicMaterial({ color }),
  mesh(geometry, color, { x = 0, y = 0, z = 0 } = {}) {
    const part = new THREE.Mesh(geometry, typeof color === 'number' ? tools.mat(color) : color);
    part.position.set(x, y, z);
    return part;
  },
};

function meshes(group: THREE.Group) {
  let count = 0;
  group.traverse((node) => {
    if (node instanceof THREE.Mesh) count++;
  });
  return count;
}

test('every desk item adds a model to the default desk', () => {
  const bare = meshes(createDesk(tools));
  for (const { slot, id } of ITEMS) {
    if (isDeskSlot(slot)) assert.ok(meshes(createDesk(tools, { [slot]: id })) > bare, id);
  }
});

test('steam, coffee and moving gadgets stay on the desk through a full cycle', () => {
  for (const gadget of ['pig', 'chicken', 'crab', 'speaker']) {
    const desk = createDesk(tools, { meal: 'meal.squid', drink: 'drink.coffee', gadget: 'gadget.' + gadget });
    for (let step = 0; step <= 40; step++) {
      animateWear(desk, step / 10);
      const { min, max } = new THREE.Box3().setFromObject(desk);
      assert.ok(min.x > -1.8 && max.x < 1.8 && max.y < 2, gadget);
    }
  }
});

test('character sets add clothes and back pieces and leave room above the head for a name', (t) => {
  // The face painter accepts a canvas without a 2D context. Only the geometry matters here.
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { createElement: () => ({ getContext: () => null }) },
  });
  t.after(() => { Reflect.deleteProperty(globalThis, 'document'); });
  const build = createCharacterBuilder(tools);
  function character(wear: Equipped) {
    const group = new THREE.Group();
    build(group, { username: 'lan', nickname: '', place: 'main', status: '', updatedAt: null, claimed: true, look: null, wear });
    return group;
  }
  const plain = meshes(character({}));
  for (const { slot, id } of ITEMS) {
    if (slot === 'back' || slot === 'outfit') assert.ok(meshes(character({ [slot]: id })) > plain, id);
  }
  // The wings themselves, not what they shed, stay off the floor and close to the body.
  for (const back of ['angelpremium', 'butterflypremium']) {
    const group = character({ back: 'back.' + back });
    for (let time = 0; time < 6; time += 0.2) {
      animateWear(group, time);
      group.updateMatrixWorld(true);
      const box = new THREE.Box3();
      group.children.find((part) => part.name === 'wings')!.traverse((part) => {
        if (part instanceof THREE.Mesh) box.union(new THREE.Box3().setFromObject(part));
      });
      const { min, max } = box;
      assert.ok(min.x > -2.8 && max.x < 2.8 && min.y > 0 && max.y < 3.6, `${back} ${min.y} ${max.y}`);
    }
  }
  for (const head of ['kendo', 'courier', 'sleepmask', 'chef', 'straw']) {
    const wear = { head: 'head.' + head };
    const { max } = new THREE.Box3().setFromObject(character(wear));
    assert.ok(max.y < headroom(wear), head);
  }
});
