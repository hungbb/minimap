// Check the actual scene geometry and motion without needing WebGL in the test runner.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { isDeskSlot, ITEMS, type Equipped } from '../../shared/shop.ts';
import { pointPairs } from '../lib/drawing.ts';
import { DRAWING_SIZE } from '../lib/facePaint.ts';
import { fundArt } from '../lib/fundLook.ts';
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

test('nobody can cover up a debt with an outfit from the shop', (t) => {
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { createElement: () => ({ getContext: () => null }) },
  });
  t.after(() => { Reflect.deleteProperty(globalThis, 'document'); });
  const build = createCharacterBuilder(tools);
  const raycaster = new THREE.Raycaster();
  for (const { id } of ITEMS.filter(({ slot, id }) => slot === 'outfit' && id !== 'outfit.bowtie')) {
    for (const [tier, months] of [['broke', -3], ['debtor', -1]] as const) {
      const group = new THREE.Group();
      build(group, { username: 'lan', nickname: '', place: 'main', status: '', updatedAt: null, claimed: true, look: null, wear: { outfit: id }, fund: { title: '', months, tier, hidden: false } });
      group.updateMatrixWorld(true);
      // The wide lines on the lower body: the patches and the paper of the 50k note.
      const lines = fundArt(tier).painted.filter((line) => line.width > 3 && line.points[1]! > 40);
      // Look from the front, and from above as the map does.
      for (const angle of [0, 0.6]) {
        const out = new THREE.Vector3(0, Math.sin(angle), Math.cos(angle));
        const up = new THREE.Vector3(0, Math.cos(angle), -Math.sin(angle));
        let seen = 0;
        let covered = 0;
        for (let x = -1.2; x <= 1.1; x += 0.08) {
          for (let y = -1.2; y <= 0.3; y += 0.08) {
            const from = new THREE.Vector3(x, 1.25, 0).addScaledVector(up, y).addScaledVector(out, 10);
            raycaster.set(from, out.clone().negate());
            const hits = raycaster.intersectObject(group, true);
            const at = hits.findIndex((hit) => hit.object.name === 'fund-marks');
            const uv = hits[at]?.uv;
            if (!uv) continue;
            const [px, py] = [uv.x * DRAWING_SIZE, (1 - uv.y) * DRAWING_SIZE];
            const onLine = lines.some((line) => {
              const [[x1, y1], [x2]] = pointPairs(line) as [[number, number], [number, number]];
              return px >= x1 && px <= x2 && Math.abs(py - y1) <= line.width / 2;
            });
            if (!onLine) continue;
            if (at === 0) seen++;
            else covered++;
          }
        }
        // A scarf's loose end hangs in front of part of one patch.
        assert.ok(seen > 10 && covered <= seen * (id === 'outfit.scarf' ? 0.25 : 0.1), `${id} ${tier} from ${angle}: ${covered} of ${seen + covered} covered`);
      }
    }
  }
});
