// Meals, drinks and gadgets in local coordinates, with y = 0 on the desktop and +z toward
// the viewer. Each slot has a fixed center so changing one item leaves its neighbors alone.
import * as THREE from 'three';
import type { CharacterTools, WearMove } from './character3d.ts';
import { shopParts } from './shopParts3d.ts';

const INK = 0x2a2657;
const WHITE = 0xfffefa;
const SILVER = 0xbec9dd;

export function addMeal(key: string, prop: THREE.Group, mesh: CharacterTools['mesh'], moves: WearMove[]) {
  const { add, ball, box, cylinder } = shopParts(prop, mesh);
  if (key === 'squid' || key === 'fruit' || key === 'snails') {
    cylinder(key === 'snails' ? 0x59c9d9 : WHITE, 0, 0.06, 0, 0.51, 0.4, 0.12);
  }
  if (key === 'squid') {
    ball(0xff984a, -0.1, 0.21, -0.04, 0.31, 0.11, 0.19);
    for (const x of [-0.23, -0.1, 0.03]) box(0x9d4b29, x, 0.304, -0.04, 0.034, 0.02, 0.21).rotation.y = 0.4;
    for (const z of [-0.17, -0.04, 0.09]) {
      const arm = add(new THREE.TorusGeometry(0.115, 0.035, 5, 10, 2.7), 0xc36138, 0.27, 0.19, z);
      arm.rotation.x = -Math.PI / 2;
    }
    ball(0xbfea79, -0.22, 0.17, 0.25, 0.12, 0.07, 0.09);
    cylinder(0xffe5af, 0.15, 0.17, 0.27, 0.14, 0.11, 0.1);
    cylinder(0xed4734, 0.15, 0.225, 0.27, 0.115, 0.115, 0.02);
    // Steam animates the scale, so the radius belongs on the geometry.
    const puff = add(new THREE.SphereGeometry(0.07, 8, 6), WHITE, -0.1, 0.39, 0);
    moves.push({ part: puff, kind: 'steam', base: puff.position.y, offset: 0 });
  } else if (key === 'fruit') {
    const slice = add(new THREE.CylinderGeometry(0.31, 0.31, 0.14, 12, 1, false, -0.92, 1.84), 0x72cf85, -0.2, 0.47, -0.11);
    slice.rotation.x = Math.PI / 2;
    const flesh = add(new THREE.CylinderGeometry(0.26, 0.26, 0.15, 12, 1, false, -0.92, 1.84), 0xff6175, -0.2, 0.47, -0.11);
    flesh.rotation.x = Math.PI / 2;
    for (const x of [-0.26, -0.14]) ball(INK, x, 0.3, -0.028, 0.018);
    box(0xffca3a, 0, 0.22, 0.09, 0.23, 0.15, 0.19).rotation.z = 0.5;
    for (const x of [0.17, 0.34]) ball(0x966bdf, x, 0.21, -0.02, 0.11);
    ball(0xa28aea, 0.25, 0.35, -0.02, 0.11);
    box(SILVER, -0.12, 0.144, 0.29, 0.39, 0.03, 0.09);
    box(0x37ae92, 0.19, 0.155, 0.29, 0.25, 0.07, 0.1);
  } else if (key === 'noodles') {
    cylinder(0xff5854, 0, 0.22, 0, 0.34, 0.24, 0.44);
    cylinder(0xffe99a, 0, 0.215, 0, 0.31, 0.29, 0.08);
    cylinder(0xffc751, 0, 0.45, 0, 0.33, 0.33, 0.03);
    ball(SILVER, 0, 0.54, -0.19, 0.32, 0.02, 0.15).rotation.x = 0.79;
    ball(WHITE, 0.07, 0.48, 0.095, 0.135, 0.04, 0.12);
    ball(0xff9226, 0.07, 0.518, 0.095, 0.067, 0.035, 0.067);
    for (const z of [-0.09, -0.03]) box(0x823f29, 0, 0.51, z, 0.85, 0.035, 0.035).rotation.y = 0.28;
  } else if (key === 'rice') {
    box(0x46ad72, 0, 0.06, 0, 0.76, 0.1, 0.59);
    ball(0xfffae3, 0, 0.14, 0, 0.4, 0.19, 0.29);
    for (const side of [-1, 1]) box(0x77c95e, side * 0.3, 0.16, 0, 0.32, 0.05, 0.58).rotation.z = side * 0.78;
    for (const x of [-0.17, 0, 0.17]) cylinder(0xea5b55, x, 0.32, 0.01, 0.11, 0.11, 0.06).rotation.set(0.3, 0, 0.2);
  } else if (key === 'ricepaper') {
    cylinder(0xff9b4c, 0, 0.2, 0, 0.26, 0.33, 0.4);
    cylinder(0xd3f4ff, 0, 0.45, 0, 0.35, 0.26, 0.12);
    for (const x of [0.07, 0.16]) cylinder(0x97532a, x, 0.57, 0, 0.017, 0.017, 0.38).rotation.z = -0.27;
    for (const side of [-1, 1]) {
      ball(WHITE, side * 0.13, 0.19, 0.235, 0.09, 0.11, 0.09);
      box(0xffdf59, side * 0.07, 0.29, 0.28, 0.22, 0.04, 0.03).rotation.z = side * 0.7;
      ball(0x46ad72, side * 0.2, 0.37, 0.18, 0.09, 0.043, 0.04);
    }
  } else if (key === 'snails') {
    cylinder(WHITE, 0, 0.12, 0, 0.44, 0.44, 0.02);
    for (const x of [-0.25, 0, 0.25]) {
      const z = x ? 0.04 : -0.12;
      ball(0xcd8343, x, 0.24, z, 0.145);
      cylinder(0xeaaa64, x, 0.38, z, 0.01, 0.12, 0.24).rotation.z = -x * 2;
      add(new THREE.TorusGeometry(0.06, 0.019, 5, 10, 5), 0x6a3932, x, 0.24, z + 0.135);
    }
    ball(0x58cb70, -0.15, 0.16, 0.28, 0.13, 0.035, 0.074);
    ball(0xff493d, 0.08, 0.16, 0.29, 0.11, 0.04, 0.04);
  }
}

export function addDrink(key: string, prop: THREE.Group, mesh: CharacterTools['mesh'], moves: WearMove[]) {
  const { add, ball, box, cylinder } = shopParts(prop, mesh);
  if (key === 'boba' || key === 'kumquat') {
    cylinder(key === 'boba' ? 0xedb36c : 0xffbb40, 0, 0.22, 0, 0.2, 0.14, 0.44);
    cylinder(WHITE, 0, 0.46, 0, 0.215, 0.215, 0.055);
    cylinder(key === 'boba' ? 0xff90be : 0xf54c55, 0.04, 0.56, 0, 0.034, 0.034, 0.23).rotation.z = -0.43;
    if (key === 'boba') {
      for (let i = 0; i < 7; i++) {
        const angle = (i - 3) * 0.44;
        ball(0x39294b, Math.sin(angle) * 0.15, i % 2 ? 0.12 : 0.055, Math.cos(angle) * 0.15, 0.041);
      }
    } else {
      for (const side of [-1, 1]) {
        const x = side * 0.061;
        const y = 0.22 - side * 0.077;
        ball(0xe9ff80, x, y, 0.165, 0.084, 0.084, 0.04);
        add(new THREE.TorusGeometry(0.081, 0.018, 6, 12), 0x418849, x, y, 0.19);
      }
      for (const i of [-1, 1]) cylinder(WHITE, 0.04 + i * 0.02, 0.56 + i * 0.045, 0, 0.035, 0.035, 0.028).rotation.z = -0.43;
    }
  } else if (key === 'energy') {
    cylinder(0xffce36, 0, 0.24, 0, 0.17, 0.17, 0.46);
    for (const y of [0.02, 0.47]) cylinder(SILVER, 0, y, 0, 0.17, 0.17, 0.035);
    add(new THREE.TorusGeometry(0.046, 0.012, 5, 10), 0x49546e, 0, 0.49, 0.04).rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) box(0xf13a28, side * 0.019, 0.24 - side * 0.065, 0.17, 0.06, 0.19, 0.022).rotation.z = -0.64;
    box(0xf13a28, 0, 0.24, 0.17, 0.16, 0.044, 0.022);
  } else if (key === 'icedtea') {
    cylinder(0x52cbd9, -0.04, 0.18, 0, 0.18, 0.15, 0.36);
    cylinder(0xc9d972, -0.04, 0.36, 0, 0.153, 0.153, 0.02);
    for (const x of [-0.106, 0.027]) box(WHITE, x, 0.39, 0, 0.107, 0.1, 0.105).rotation.z = x * 5;
    add(new THREE.TorusGeometry(0.08, 0.028, 5, 8), 0x48c4d3, 0.15, 0.22, 0);
  } else if (key === 'coffee') {
    cylinder(0xfff0bc, 0, 0.045, 0, 0.137, 0.13, 0.09);
    cylinder(0x743c28, 0, 0.15, 0, 0.15, 0.137, 0.13);
    for (const x of [-0.15, 0.15]) cylinder(0xd5e6fa, x, 0.286, 0, 0.014, 0.014, 0.17);
    cylinder(SILVER, 0, 0.38, 0, 0.226, 0.226, 0.035);
    cylinder(0x95a4bf, 0, 0.47, 0, 0.178, 0.17, 0.17);
    cylinder(SILVER, 0, 0.56, 0, 0.196, 0.196, 0.032);
    ball(INK, 0, 0.593, 0, 0.05);
    const drop = ball(0x532814, 0, 0.33, 0.08, 0.03, 0.043, 0.03);
    moves.push({ part: drop, kind: 'drop', base: drop.position.y, offset: 0 });
  } else if (key === 'coconut') {
    ball(0x7bd070, 0, 0.21, 0, 0.226, 0.21, 0.226);
    cylinder(0xfff9dc, 0, 0.38, 0, 0.1, 0.18, 0.09);
    cylinder(0xffc340, -0.09, 0.49, 0, 0.022, 0.022, 0.21).rotation.z = 0.4;
    box(0xffc340, -0.16, 0.58, 0, 0.1, 0.04, 0.04);
    cylinder(0x995b34, 0.085, 0.51, 0, 0.012, 0.012, 0.29).rotation.z = -0.28;
    cylinder(0xff80ac, 0.12, 0.62, 0, 0, 0.16, 0.11).rotation.z = -0.28;
  }
}

export function addGadget(key: string, prop: THREE.Group, mesh: CharacterTools['mesh'], moves: WearMove[]) {
  const { add, ball, box, cylinder, group } = shopParts(prop, mesh);
  if (key === 'painrelief') {
    box(WHITE, -0.045, 0.19, 0, 0.44, 0.38, 0.15);
    box(0x4179d4, -0.045, 0.21, 0.08, 0.42, 0.09, 0.012).rotation.z = 0.2;
    box(SILVER, 0.1, 0.12, 0.12, 0.36, 0.24, 0.03);
    for (const x of [-0.01, 0.1, 0.21]) {
      for (const y of [0.067, 0.178]) ball(WHITE, x, y, 0.14, 0.042);
    }
  } else if (key === 'cigarettes') {
    box(0xf6ebd0, 0, 0.2, 0, 0.37, 0.4, 0.18);
    box(0x916659, 0, 0.34, 0, 0.38, 0.15, 0.19);
    box(0x8c6558, 0, 0.47, -0.11, 0.36, 0.18, 0.06).rotation.x = -0.24;
    for (const x of [-0.07, 0.05]) cylinder(0xe2a767, x, 0.46, 0.02, 0.046, 0.046, 0.13);
  } else if (key === 'pig') {
    prop.rotation.y = -0.32;
    ball(0xff9eb8, 0, 0.25, 0, 0.265, 0.23, 0.23);
    ball(0xff7396, 0, 0.2, 0.216, 0.11, 0.077, 0.055);
    add(new THREE.TorusGeometry(0.049, 0.018, 5, 10, 5), 0xee6089, 0.27, 0.23, -0.02);
    for (const side of [-1, 1]) {
      ball(0xff9eb8, side * 0.122, 0.06, 0, 0.068);
      ball(INK, side * 0.04, 0.2, 0.268, 0.016);
      const eye = ball(INK, side * 0.114, 0.31, 0.2, 0.028, 0.037, 0.028);
      const ear = add(new THREE.ConeGeometry(0.095, 0.185, 4), 0xff7396, side * 0.16, 0.448, 0.01);
      ear.rotation.z = -side * 0.47;
      moves.push({ part: eye, kind: 'blink', base: eye.scale.y, offset: 0 });
      moves.push({ part: ear, kind: 'wiggle', base: ear.rotation.z, offset: 0 });
    }
  } else if (key === 'oil') {
    box(0x199972, 0, 0.19, 0, 0.34, 0.38, 0.18);
    cylinder(WHITE, 0, 0.44, 0, 0.12, 0.12, 0.12);
    box(0xffdc60, 0, 0.17, 0.096, 0.33, 0.19, 0.018);
    ball(0x238951, 0, 0.17, 0.11, 0.083, 0.043, 0.014).rotation.z = 0.5;
  } else if (key === 'chicken') {
    ball(0xffcf36, 0, 0.1, 0, 0.21, 0.1, 0.15);
    const neck = group(0, 0.12, 0);
    const bird = shopParts(neck, mesh);
    bird.cylinder(0xffda43, 0, 0.17, 0, 0.086, 0.112, 0.34);
    bird.ball(0xffda43, 0, 0.35, 0, 0.15);
    bird.ball(0xff5642, 0, 0.49, 0, 0.09, 0.07, 0.05);
    for (const x of [-0.07, 0.07]) {
      bird.ball(WHITE, x, 0.37, 0.117, 0.066);
      bird.ball(INK, x, 0.37, 0.18, 0.028);
    }
    bird.ball(0xff6b43, 0, 0.247, 0.142, 0.088, 0.111, 0.047);
    bird.ball(0x672234, 0, 0.247, 0.179, 0.046, 0.067, 0.02);
    moves.push({ part: neck, kind: 'bob', base: 1, offset: 0 });
  } else if (key === 'speaker') {
    box(0x4dd0b4, -0.04, 0.05, 0, 0.37, 0.1, 0.2);
    cylinder(INK, -0.04, 0.22, 0, 0.04, 0.04, 0.28);
    const horn = group(-0.08, 0.37, 0);
    horn.rotation.set(0.58, 0, -1.29);
    const cone = shopParts(horn, mesh);
    cone.cylinder(SILVER, 0, 0, 0, 0.19, 0.084, 0.32);
    cone.cylinder(0x536881, 0, 0.161, 0, 0.15, 0.15, 0.014);
    const marks = group(0.24, 0.42, 0.1);
    for (const sign of [-1, 1]) shopParts(marks, mesh).box(0xffac23, 0, sign * 0.074, 0, 0.1, 0.032, 0.03).rotation.z = sign * 0.47;
    moves.push({ part: marks, kind: 'sound', base: 1, offset: 0 });
  } else if (key === 'crab') {
    ball(0xff7155, 0, 0.14, 0, 0.194, 0.12, 0.145);
    for (const side of [-1, 1]) {
      for (const z of [-0.08, 0.08]) box(0xd9473e, side * 0.19, 0.071, z, 0.16, 0.041, 0.04).rotation.z = -side * 0.77;
      ball(WHITE, side * 0.062, 0.263, 0.046, 0.064);
      ball(INK, side * 0.062, 0.267, 0.1, 0.029);
      const claw = group(side * 0.163, 0.182, 0);
      const pincer = shopParts(claw, mesh);
      pincer.ball(0xff7056, side * 0.048, 0.099, 0, 0.079, 0.109, 0.063);
      for (const x of [-0.046, 0.046]) pincer.cylinder(0xff7056, side * 0.048 + x, 0.2, 0, 0, 0.045, 0.12).rotation.z = -x * 7;
      if (side === 1) moves.push({ part: claw, kind: 'wave', base: 0, offset: 0 });
    }
    box(WHITE, -0.211, 0.43, -0.015, 0.2, 0.24, 0.026).rotation.z = 0.12;
    for (const y of [0.45, 0.5]) box(INK, -0.21, y, 0.002, 0.128, 0.012, 0.008).rotation.z = 0.12;
  }
}
