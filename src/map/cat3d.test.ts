// The 3D cat's model and poses, checked without WebGL: it stays on the floor and under its name,
// its fur never takes a click, and it holds a finished pose when motion is turned down.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { PetMood, PetStage } from '../../shared/pet.ts';
import type { Greeting } from '../lib/petLook.ts';

const element = () => ({ style: {}, append() {}, setAttribute() {}, addEventListener() {} });
Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: element } });
after(() => { Reflect.deleteProperty(globalThis, 'document'); });
const { createOfficeCat } = await import('./cat3d.ts');

const STAGES: PetStage[] = ['kitten', 'cat', 'bigcat'];
const look = (stage: PetStage, mood: PetMood, cheer = 0) => ({ name: 'Miu', stage, mood, cheer, levels: new Map<string, number>() });
type Cat = ReturnType<typeof createOfficeCat>;

function parts(cat: Cat) {
  const meshes: THREE.Mesh[] = [];
  let label = 0;
  cat.group.traverse((node) => {
    if (node instanceof THREE.Mesh) meshes.push(node);
    if (node instanceof CSS2DObject) label = node.position.y;
  });
  return { meshes, label };
}
const isFur = (mesh: THREE.Mesh) => mesh.geometry instanceof THREE.InstancedBufferGeometry;

function bounds(cat: Cat) {
  cat.group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  // Exact corners: a turned part's own box would reach further than the part does.
  // Whiskers bend, so they may touch the floor.
  for (const mesh of parts(cat).meshes) if (!isFur(mesh) && mesh.name !== 'whiskers') box.union(new THREE.Box3().setFromObject(mesh, true));
  return box;
}

/** Everything it does that isn't a jump stays above the floor and below its name. */
function check(cat: Cat, stage: PetStage, what: string) {
  const { min, max } = bounds(cat);
  const { label } = parts(cat);
  assert.ok(Number.isFinite(min.y) && Number.isFinite(max.y), what);
  assert.ok(min.y > -0.12, `${stage} ${what} sinks to ${min.y.toFixed(2)}`);
  assert.ok(max.y < label + 0.15, `${stage} ${what} reaches ${max.y.toFixed(2)}, its name is at ${label.toFixed(2)}`);
}

test('every age and mood stays on the floor and under the name', () => {
  const cat = createOfficeCat(2.4);
  let time = 1;
  for (const stage of STAGES) {
    for (const mood of ['content', 'happy', 'sad', 'sleeping'] as const) {
      cat.set(look(stage, mood));
      for (let i = 0; i < 12; i++) cat.animate((time += 0.1));
      check(cat, stage, mood);
    }
  }
});

test('walking and every greeting stay on the floor, and end back in the sitting pose', () => {
  const cat = createOfficeCat(2.4);
  let time = 1;
  const run = (steps: number) => { for (let i = 0; i < steps; i++) cat.animate((time += 0.1)); };
  for (const stage of STAGES) {
    cat.set(look(stage, 'content'));
    cat.setWalking(true);
    run(15);
    check(cat, stage, 'walking');
    cat.setWalking(false);
    for (const greeting of ['sniff', 'purr', 'rub', 'roll', 'cuddle'] satisfies Greeting[]) {
      cat.greet(greeting);
      run(12);
      for (let i = 0; i < 6; i++) {
        run(1);
        check(cat, stage, greeting);
      }
      cat.greet(null);
      run(15);
      check(cat, stage, `after ${greeting}`);
    }
  }
});

test('a time that goes backwards does not throw its parts about', () => {
  const cat = createOfficeCat(2.4);
  cat.animate(100);
  cat.set(look('cat', 'sleeping'));
  cat.animate(1);
  cat.animate(1.1);
  check(cat, 'cat', 'after the clock went back');
});

test('with motion turned down it goes straight to the finished pose', () => {
  const still = createOfficeCat(2.4);
  still.set(look('cat', 'sleeping'));
  const moved = createOfficeCat(2.4);
  moved.animate(1);
  moved.set(look('cat', 'sleeping'));
  moved.still();
  assert.ok(bounds(still).max.distanceTo(bounds(moved).max) < 1e-6);
  assert.ok(bounds(still).max.y < 2, 'lying down');
});

test('the fur never takes a click, and hides when it is far away', () => {
  const cat = createOfficeCat(2.4);
  cat.group.updateMatrixWorld(true);
  const hits = new THREE.Raycaster(new THREE.Vector3(0, 0.8, 10), new THREE.Vector3(0, 0, -1)).intersectObject(cat.group);
  assert.ok(hits.length > 0);
  assert.ok(hits.every(({ object }) => object.userData.pet && !isFur(object as THREE.Mesh)));
  const fur = parts(cat).meshes.filter(isFur);
  assert.ok(fur.length > 10);
  cat.setDetail(14);
  assert.ok(fur.every((mesh) => mesh.visible && (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount === 14));
  cat.setDetail(0);
  assert.ok(fur.every((mesh) => !mesh.visible));
  // The scene frees what is marked as the cat's own.
  assert.ok(parts(cat).meshes.every((mesh) => mesh.userData.ownedMaterial));
});
