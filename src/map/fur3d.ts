// Short soft fur in 3D. Each furry part is drawn again as a stack of thin layers pushed out along
// its surface, and only the strands are kept in each layer, so together they look like fur. All
// layers of a part are one draw call. Works with the scene's own lights, shadows and night.
import * as THREE from 'three';

export const MAX_LAYERS = 20;

interface Fur {
  /** The furry twin of a part. `geometry` needs `color`, `furLength` and `comb` for each corner. */
  over(base: THREE.Mesh): THREE.Mesh;
  /** How many layers to draw. 0 hides the fur. */
  setLayers(count: number): void;
  setFluff(amount: number): void;
  /** 0 is fluffy, 1 is sleek: finer, closer strands of even length that lie flat, with a sheen. */
  setSmooth(amount: number): void;
}

export function createFur(): Fur {
  const uniforms = { furLayers: { value: MAX_LAYERS }, furFluff: { value: 1 }, furSmooth: { value: 0 } };
  const twins: { mesh: THREE.Mesh; geometry: THREE.InstancedBufferGeometry }[] = [];
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float furLayer; attribute float furLength; attribute vec3 comb; attribute float furThick;
        uniform float furLayers; uniform float furFluff; uniform float furSmooth;
        varying float vHeight; varying vec3 vRoot; varying float vThick;`)
      .replace('#include <begin_vertex>', `
        vHeight = (furLayer + 1.0) / furLayers;
        vRoot = position;
        vThick = furThick;
        // Strands lean over towards their tips, the way they were combed.
        vec3 lean = normalize(objectNormal + comb * vHeight * mix(0.9, 1.5, furSmooth * (1.0 - furThick)));
        vec3 transformed = position + lean * mix(furLength, min(furLength, 0.1) * 0.8, furSmooth) * furFluff * vHeight;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vHeight; varying vec3 vRoot; varying float vThick; uniform float furSmooth;
        vec3 furHash(vec3 p) {
          p = fract(p * vec3(0.1031, 0.1030, 0.0973));
          p += dot(p, p.yxz + 33.33);
          return fract((p.xxy + p.yxx) * p.zyx);
        }
        // How far this point is from the nearest strand, and that strand's own number.
        vec2 strand(vec3 p) {
          vec3 cell = floor(p);
          vec2 best = vec2(9.0, 0.0);
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
            vec3 at = cell + vec3(x, y, z);
            vec3 h = furHash(at + 71.0);
            float d = length(at + h - p);
            if (d < best.x) best = vec2(d, fract(h.x * 7.0 + h.y * 13.0));
          }
          return best;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 s = strand(vRoot * mix(37.0, 60.0, furSmooth));
        float even = max(vThick, furSmooth);
        float tall = 1.0 - mix(0.45, mix(0.22, 0.14, furSmooth), even) * (1.0 - s.y);
        if (vHeight > tall || s.x > mix(0.72, mix(0.95, 1.05, furSmooth), even) * (1.0 - mix(0.8, 0.6, even) * vHeight / tall)) discard;
        diffuseColor.rgb *= mix(mix(0.74, 0.88, furSmooth), mix(1.14, 1.08, furSmooth), vHeight) * (1.0 + mix(0.12, 0.05, furSmooth) * (s.y - 0.5));
        // Light catches the tips at the edge of the shape.
        diffuseColor.rgb *= 1.0 + 0.3 * pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0);`);
  };

  return {
    over(base) {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.index = base.geometry.index;
      for (const [name, attribute] of Object.entries(base.geometry.attributes)) geometry.setAttribute(name, attribute);
      geometry.setAttribute('furLayer', new THREE.InstancedBufferAttribute(Float32Array.from({ length: MAX_LAYERS }, (_, i) => i), 1));
      geometry.instanceCount = MAX_LAYERS;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      // The part underneath takes the clicks.
      mesh.raycast = () => {};
      base.add(mesh);
      twins.push({ mesh, geometry });
      return mesh;
    },
    setLayers(count) {
      const layers = Math.max(0, Math.min(MAX_LAYERS, Math.round(count)));
      uniforms.furLayers.value = Math.max(1, layers);
      for (const { mesh, geometry } of twins) {
        mesh.visible = layers > 0;
        geometry.instanceCount = layers;
      }
    },
    setSmooth(amount) {
      uniforms.furSmooth.value = amount;
      // A sleek coat catches a soft shine.
      material.roughness = 1 - 0.42 * amount;
    },
    setFluff(amount) {
      uniforms.furFluff.value = amount;
    },
  };
}
