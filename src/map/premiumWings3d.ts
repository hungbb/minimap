// The premium wings in 3D: feathered angel wings that shed star dust, and painted butterfly wings
// that shed pollen. Their beat and particles are worked out in lib/premiumWings.ts.
import * as THREE from 'three';
import { DUST_COUNT, HINGE, wingBeat, wingDust, type PremiumWings } from '../lib/premiumWings.ts';
import type { CharacterTools } from './character3d.ts';
import { joined } from './shopParts3d.ts';
import { createParticles, particleMaterial, type Effect3D } from './wearFx3d.ts';

const INK = 0x2a2657;

/** A feather from its root at the origin, up +y: narrow at the root, round and full near the tip. */
function feather(length: number, width: number, thick: number, bend: number) {
  const geometry = new THREE.SphereGeometry(1, 10, 10);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const t = (at.getY(i) + 1) / 2;
    at.setXYZ(i, at.getX(i) * width * (0.6 + 0.55 * t) + bend * t * t, t * length, at.getZ(i) * thick);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Each row is shorter and thicker than the one before, so it shows on both faces of the wing.
// A thin, slightly larger copy in a darker color outlines each feather.
const ROWS = [
  { count: 9, color: 0xffffff, rim: 0xf5b93a, from: [0.25, 0.3], to: [0.98, 0.98], turn: [-88, 44], length: [0.8, 1.28], width: 0.17, thick: 0.05 },
  { count: 7, color: 0xfff6dc, rim: 0xe3c07a, from: [0.2, 0.4], to: [0.92, 1.0], turn: [-84, 34], length: [0.5, 0.82], width: 0.16, thick: 0.1 },
  { count: 6, color: 0xffffff, rim: 0xc9c4ec, from: [0.12, 0.45], to: [0.86, 1.02], turn: [-80, 22], length: [0.3, 0.5], width: 0.16, thick: 0.15 },
] as const;

function angelWing(side: number, { mesh }: CharacterTools, glowing: (color: number) => THREE.Material): THREE.Group {
  const wing = new THREE.Group();
  for (const row of ROWS) {
    for (let i = 0; i < row.count; i++) {
      const t = i / (row.count - 1);
      const mix = ([a, b]: readonly [number, number]) => a + (b - a) * t;
      const x = row.from[0] + (row.to[0] - row.from[0]) * t;
      const y = row.from[1] + (row.to[1] - row.from[1]) * Math.sin((t * Math.PI) / 2);
      const length = mix(row.length);
      for (const [color, grow, thin] of [[row.color, 0, 1], [row.rim, 0.035, 0.55]] as const) {
        const part = mesh(feather(length + grow, row.width + grow, row.thick * thin, side * 0.1), glowing(color), { x: side * x, y });
        part.rotation.z = side * ((mix(row.turn) * Math.PI) / 180 - Math.PI / 2);
        // Neighbours overlap like roof tiles instead of cutting through each other.
        part.position.z = (i % 2 ? 1 : -1) * 0.02;
        wing.add(part);
      }
    }
  }
  // The soft arm along the top.
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const part = mesh(new THREE.SphereGeometry(0.17 - t * 0.045, 12, 8), glowing(0xffffff), { x: side * (0.02 + t * 0.94), y: 0.3 + 0.76 * Math.sin((t * Math.PI) / 2) });
    part.scale.z = 1.15;
    wing.add(part);
  }
  return wing;
}

// ---- Butterfly ------------------------------------------------------------

function forewing(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0.02);
  s.bezierCurveTo(0.25, 0.75, 0.95, 1.42, 1.62, 1.4);
  s.bezierCurveTo(1.95, 1.38, 1.82, 0.98, 1.68, 0.72);
  s.bezierCurveTo(1.55, 0.42, 1.5, 0.22, 1.28, 0.08);
  s.bezierCurveTo(0.95, -0.1, 0.4, -0.06, 0, 0.02);
  return s;
}

function hindwing(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0.04);
  s.bezierCurveTo(0.45, 0.12, 1.05, 0.14, 1.3, -0.1);
  s.bezierCurveTo(1.52, -0.36, 1.32, -0.68, 1.1, -0.8);
  s.bezierCurveTo(1.12, -0.95, 1.18, -1.1, 1.06, -1.2);
  s.bezierCurveTo(0.92, -1.26, 0.86, -1.02, 0.78, -0.9);
  s.bezierCurveTo(0.42, -0.86, 0.12, -0.45, 0, 0.04);
  return s;
}

const [ART_W, ART_H, ART_LOW] = [2, 2.8, -1.32];

/** One wing's picture: its colors, veins, dark margin with dots, and eye spot. */
function paintWing(shape: THREE.Shape, hind: boolean): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 717;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const scale = canvas.width / ART_W;
    ctx.setTransform(scale, 0, 0, -scale, 0, canvas.height + ART_LOW * scale);
    const outline = new Path2D();
    shape.getPoints(24).forEach(({ x, y }, i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
    outline.closePath();
    const ink = '#2a2657';
    ctx.fillStyle = ink;
    ctx.fillRect(0, ART_LOW, ART_W, ART_H);
    ctx.save();
    ctx.clip(outline);
    const fade = ctx.createRadialGradient(0, 0, 0.1, 0, 0, hind ? 1.35 : 1.95);
    for (const [at, color] of [[0, '#ffe873'], [0.22, '#ffb36b'], [0.45, '#ff6fc0'], [0.72, '#a267ff'], [1, '#43c3ff']] as const) fade.addColorStop(at, color);
    ctx.fillStyle = fade;
    ctx.fillRect(0, ART_LOW, ART_W, ART_H);
    // Veins fan out from the root.
    ctx.strokeStyle = ink;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.028;
    const veins = hind ? [[1.4, -0.12], [1.35, -0.5], [1.05, -0.95], [0.6, -0.95]] : [[1.7, 1.35], [1.8, 1.0], [1.7, 0.6], [1.45, 0.2]];
    for (const [x, y] of veins as [number, number][]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(x * 0.5, y * (hind ? 0.3 : 0.62), x, y);
      ctx.stroke();
    }
    // A dark margin with pale dots in it.
    ctx.lineWidth = 0.27;
    ctx.stroke(outline);
    const dots = hind ? [[1.37, -0.22], [1.36, -0.42], [1.24, -0.62], [0.72, -0.84], [1.05, -1.1]] : [[1.72, 1.29], [1.77, 1.1], [1.7, 0.9], [1.6, 0.7], [1.52, 0.5], [1.42, 0.31]];
    ctx.fillStyle = '#fff3b0';
    for (const [x, y] of dots as [number, number][]) {
      ctx.beginPath();
      ctx.arc(x, y, 0.04, 0, Math.PI * 2);
      ctx.fill();
    }
    // An eye spot on each wing.
    const [ex, ey, er] = hind ? [0.85, -0.4, 0.17] : [1.16, 0.78, 0.19];
    for (const [r, color] of [[1, ink], [0.78, '#ffd23f'], [0.45, '#43c3ff']] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ex, ey, er * r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Both sides of the body share the two pictures.
function butterflyPainter({ mesh, ramp }: CharacterTools) {
  const made: { dispose(): void }[] = [];
  const wings = [forewing(), hindwing()].map((shape, hind) => {
    const map = paintWing(shape, hind === 1);
    // Lit a little by itself, so the colors stay vivid in the evening.
    const paint = new THREE.MeshToonMaterial({ map, gradientMap: ramp, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.12 });
    made.push(map, paint);
    return { shape, paint };
  });
  return {
    wing(side: number): THREE.Group {
      const wing = new THREE.Group();
      wings.forEach(({ shape, paint }, hind) => {
        const edge = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 14 }), INK);
        const z = hind ? 0.05 : -0.05;
        edge.rotation.y = side > 0 ? 0 : Math.PI;
        edge.position.z = side > 0 ? z - 0.025 : z + 0.025;
        wing.add(edge);
        for (const face of [-1, 1]) {
          const geometry = new THREE.ShapeGeometry(shape, 14);
          const at = geometry.getAttribute('position');
          const uv = geometry.getAttribute('uv');
          for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / ART_W, (at.getY(i) - ART_LOW) / ART_H);
          // Turned round rather than mirrored, so its outside stays outside.
          if (side < 0) geometry.rotateY(Math.PI);
          const part = mesh(geometry, paint, { z: z + face * 0.046, shadow: false });
          wing.add(part);
        }
      });
      return wing;
    },
    dispose: () => made.forEach((one) => one.dispose()),
  };
}

/** The premium wings on hinges at the back, with what they shed. */
export function createPremiumWings(kind: PremiumWings, tools: CharacterTools): Effect3D {
  const object = new THREE.Group();
  object.name = 'wings';
  const painter = kind === 'butterflypremium' ? butterflyPainter(tools) : null;
  // Feathers give off a little light of their own, so they stay bright in the evening.
  const feathers = new Map<number, THREE.MeshToonMaterial>();
  const glowing = (color: number) => {
    const made = feathers.get(color) ?? new THREE.MeshToonMaterial({ color, gradientMap: tools.ramp, emissive: color, emissiveIntensity: 0.22 });
    feathers.set(color, made);
    return made;
  };
  const hinges = [-1, 1].map((side) => {
    const hinge = new THREE.Group();
    hinge.position.set(side * HINGE.x, HINGE.y, HINGE.z);
    hinge.rotation.order = 'YXZ';
    hinge.add(...joined(painter ? painter.wing(side) : angelWing(side, tools, glowing), tools.mesh));
    object.add(hinge);
    return { hinge, side };
  });
  const dust = createParticles(
    DUST_COUNT[kind],
    kind === 'butterflypremium' ? particleMaterial('pollen', [0xffc21a, 0xff9320, 0xfff0a0]) : particleMaterial('dust', [0xffb300, 0xffdf6b, 0x8fa8ff]),
    (i, time, out) => wingDust(kind, i, time, out),
  );
  object.add(dust.object);
  return {
    object,
    step(time, fade) {
      const { swing, lift } = wingBeat(kind, time);
      for (const { hinge, side } of hinges) {
        hinge.rotation.y = side * swing;
        hinge.rotation.z = side * lift;
      }
      dust.step(time, fade);
    },
    dispose() {
      dust.dispose();
      painter?.dispose();
      for (const material of feathers.values()) material.dispose();
    },
  };
}
