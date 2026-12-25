// The moving effects on 3D characters: aura particles (flames, sparkles, bubbles), the glow they
// throw on the floor, and special skins that drift and glint. How each particle moves is worked
// out in lib/wearFx.ts; this draws them. One aura is one draw call, and its shapes are drawn by
// the shader, so there are no pictures to load or free.
import * as THREE from 'three';
import { AURA_COUNT, auraParticle, GLINT_COUNT, skinGlint, type AuraKind, type GlintKind, type Particle } from '../lib/wearFx.ts';
import { SKINS } from '../lib/shopArt.ts';

/** An effect that moves: `step` poses it at `time` (seconds), as strongly as `fade` (0 to 1). */
export interface Effect3D {
  object: THREE.Object3D;
  step(time: number, fade: number): void;
  dispose(): void;
}

const VERTEX = /* glsl */ `
  uniform float halfHeight;
  attribute float size;
  attribute vec2 look;
  varying float vAlpha;
  varying float vTone;
  void main() {
    vAlpha = look.x;
    vTone = look.y;
    vec4 at = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * at;
    // As big on screen as a thing of this size would be there, whatever the character's scale.
    gl_PointSize = size * length(modelMatrix[0].xyz) * projectionMatrix[1][1] * halfHeight / gl_Position.w;
  }
`;

// Each shape gives the particle's color and how solid it is at `p`, from (-1, -1) to (1, 1), y up.
const SHAPES: Record<'star' | 'bubble' | 'flame' | 'dust' | 'pollen', string> = {
  star: /* glsl */ `
    vec2 q = abs(p);
    float glow = 0.35 * pow(max(0.0, 1.0 - length(p)), 1.5);
    float rays = 1.0 - smoothstep(0.24, 0.34, sqrt(q.x) * sqrt(q.y) + 0.24 * length(p));
    float solid = max(glow, rays * (1.0 - smoothstep(0.85, 1.0, length(p))));
    vec3 color = mix(colorA, colorB, vTone);
  `,
  // A four-pointed star with a bright heart.
  dust: /* glsl */ `
    vec2 q = abs(p);
    float glow = 0.4 * pow(max(0.0, 1.0 - length(p)), 1.6);
    float rays = 1.0 - smoothstep(0.24, 0.34, sqrt(q.x) * sqrt(q.y) + 0.24 * length(p));
    float solid = max(glow, rays * (1.0 - smoothstep(0.85, 1.0, length(p))));
    vec3 color = vTone < 0.6 ? mix(colorA, colorB, vTone / 0.6) : colorC;
    color = mix(color, vec3(1.0), 0.8 * (1.0 - smoothstep(0.0, 0.3, length(p))));
  `,
  // A round grain in a soft haze.
  pollen: /* glsl */ `
    float r = length(p);
    float grain = 1.0 - smoothstep(0.42, 0.52, r);
    float solid = max(grain, 0.4 * pow(max(0.0, 1.0 - r), 1.2));
    vec3 color = mix(mix(colorA, colorB, vTone), colorC, 1.0 - smoothstep(0.05, 0.3, length(p - vec2(-0.12, 0.14))));
  `,
  bubble: /* glsl */ `
    float r = length(p);
    float edge = 1.0 - smoothstep(0.9, 0.98, r);
    float shine = 1.0 - smoothstep(0.12, 0.24, length((p - vec2(-0.36, 0.42)) * vec2(0.8, 1.2)));
    float solid = edge * max(mix(0.12, 0.95, smoothstep(0.45, 0.95, r)), shine);
    vec3 color = mix(mix(colorA, colorB, smoothstep(0.5, 0.95, r)), vec3(1.0), shine);
  `,
  flame: /* glsl */ `
    // A teardrop: round at the bottom, drawn out to a point at the top.
    float up = (p.y + 0.95) / 1.9;
    float width = 0.62 * sqrt(max(0.0, up)) * pow(max(0.0, 1.0 - up), 0.75) * 1.9;
    float solid = (1.0 - smoothstep(width * 0.55, width + 0.02, abs(p.x))) * step(0.0, up) * step(up, 1.0);
    vec3 color = vTone < 0.35 ? mix(colorA, colorB, vTone / 0.35) : mix(colorB, colorC, (vTone - 0.35) / 0.65);
  `,
};

export function particleMaterial(shape: keyof typeof SHAPES, colors: [number, number, number]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      halfHeight: { value: 400 },
      colorA: { value: new THREE.Color(colors[0]) },
      colorB: { value: new THREE.Color(colors[1]) },
      colorC: { value: new THREE.Color(colors[2]) },
    },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      uniform vec3 colorA;
      uniform vec3 colorB;
      uniform vec3 colorC;
      varying float vAlpha;
      varying float vTone;
      void main() {
        vec2 p = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * 2.0 - 1.0;
        ${SHAPES[shape]}
        gl_FragColor = vec4(color, solid * vAlpha);
        if (gl_FragColor.a < 0.01) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

const screen = new THREE.Vector2();
const particle: Particle = { x: 0, y: 0, z: 0, size: 0, alpha: 0, tone: 0 };

export function createParticles(count: number, material: THREE.ShaderMaterial, place: (i: number, time: number, out: Particle) => void): Effect3D {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const size = new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
  const look = new THREE.BufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('size', size);
  geometry.setAttribute('look', look);
  // The particles move, so the space they can reach is set here instead of measured.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.9, 0), 3.6);
  const points = new THREE.Points(geometry, material);
  points.renderOrder = 3;
  // Clicks go to the character, not to the air around it.
  points.raycast = () => {};
  points.onBeforeRender = (renderer) => {
    material.uniforms.halfHeight!.value = renderer.getDrawingBufferSize(screen).y / 2;
  };
  return {
    object: points,
    step(time, fade) {
      for (let i = 0; i < count; i++) {
        place(i, time, particle);
        position.setXYZ(i, particle.x, particle.y, particle.z);
        size.setX(i, particle.size);
        // Squared, as particles pile up on each other and would fade less than the body does.
        look.setXY(i, particle.alpha * fade * fade, particle.tone);
      }
      position.needsUpdate = size.needsUpdate = look.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

const AURAS: Record<AuraKind, { shape: keyof typeof SHAPES; colors: [number, number, number]; glow: number; strength: number }> = {
  sparkle: { shape: 'star', colors: [0xffb800, 0xffe066, 0xffe066], glow: 0xffd23f, strength: 0.5 },
  bubbles: { shape: 'bubble', colors: [0xbfe8ff, 0x5db8ff, 0x5db8ff], glow: 0x7fd0ff, strength: 0.4 },
  flame: { shape: 'flame', colors: [0xffe45c, 0xff7a1a, 0xe5383b], glow: 0xff8a2a, strength: 0.65 },
};

const GLOW_RADIUS = 2.6;

// A pool of light on the floor: a disc that fades to nothing at its edge.
function createFloorGlow(color: number, strength: number): THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> {
  const geometry = new THREE.RingGeometry(0.01, GLOW_RADIUS, 32, 6);
  const at = geometry.getAttribute('position');
  const { r, g, b } = new THREE.Color(color);
  const colors = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) {
    const out = Math.min(1, Math.hypot(at.getX(i), at.getY(i)) / GLOW_RADIUS);
    colors.set([r, g, b, (1 - out) ** 1.5], i * 4);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: strength, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const glow = new THREE.Mesh(geometry, material);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.04;
  glow.raycast = () => {};
  return glow;
}

export function createAura(kind: AuraKind): Effect3D {
  const { shape, colors, glow: glowColor, strength } = AURAS[kind];
  const particles = createParticles(AURA_COUNT[kind], particleMaterial(shape, colors), (i, time, out) => auraParticle(kind, i, time, out));
  const glow = createFloorGlow(glowColor, strength);
  const { geometry, material } = glow;
  const object = new THREE.Group();
  object.add(glow, particles.object);
  return {
    object,
    step(time, fade) {
      particles.step(time, fade);
      // Firelight flickers; the others breathe slowly.
      const beat = kind === 'flame' ? Math.sin(time * 11) * Math.sin(time * 7.3) * 0.08 : Math.sin(time * 2) * 0.04;
      glow.scale.setScalar(1 + beat);
    },
    dispose() {
      particles.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createGlints(kind: GlintKind): Effect3D {
  const color = kind === 'gold' ? 0xfffbe0 : 0xffffff;
  return createParticles(GLINT_COUNT[kind], particleMaterial('star', [color, color, color]), (i, time, out) => skinGlint(kind, i, time, out));
}

/**
 * The picture a special skin wraps round the body: two colors from top to bottom, with clouds of
 * color and small stars for the galaxy and streaks of light for gold. Its left and right edges
 * meet, so it can slide round without a seam.
 */
export function createSkinTexture(kind: string): THREE.Texture {
  const skin = SKINS[kind] ?? { top: '#ffffff', bottom: '#ffffff', stars: false, shine: false };
  const [width, height] = [512, 256];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // The same picture every time, so someone's galaxy doesn't change when they redress.
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const fade = ctx.createLinearGradient(0, 0, 0, height);
    fade.addColorStop(0, skin.top);
    fade.addColorStop(1, skin.bottom);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, width, height);
    if (skin.stars) {
      for (let i = 0; i < 10; i++) {
        const x = random() * width;
        const y = 40 + random() * 180;
        const radius = 50 + random() * 60;
        const color = ['255,110,220', '90,170,255', '160,110,255'][i % 3];
        for (const at of [x - width, x, x + width]) {
          const cloud = ctx.createRadialGradient(at, y, 0, at, y, radius);
          cloud.addColorStop(0, `rgba(${color},.5)`);
          cloud.addColorStop(1, `rgba(${color},0)`);
          ctx.fillStyle = cloud;
          ctx.fillRect(at - radius, y - radius, radius * 2, radius * 2);
        }
      }
      for (let i = 0; i < 170; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.35 + random() * 0.6})`;
        ctx.beginPath();
        ctx.arc(random() * width, random() * height, 0.5 + random() * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (skin.shine) {
      for (const [x, half, strength] of [[60, 34, 0.6], [150, 10, 0.4], [330, 46, 0.5], [420, 8, 0.35]] as const) {
        for (const at of [x - width, x, x + width]) {
          const streak = ctx.createLinearGradient(at - half, 0, at + half, 0);
          streak.addColorStop(0, 'rgba(255,255,240,0)');
          streak.addColorStop(0.5, `rgba(255,255,240,${strength})`);
          streak.addColorStop(1, 'rgba(255,255,240,0)');
          ctx.setTransform(1, 0, -0.45, 1, 60, 0);
          ctx.fillStyle = streak;
          ctx.fillRect(at - half, 0, half * 2, height);
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}
