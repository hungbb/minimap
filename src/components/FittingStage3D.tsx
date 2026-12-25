// The fitting room's character in 3D: the same model, desk and animations as the 3D map, on a
// turntable you drag to see the back. Loaded with lazy() by FittingRoom.tsx, which shows the 2D
// character while this loads, and instead of it when 3D can't run (onFail).
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { TeamUser } from '../../shared/types.ts';
import { watchContextLoss } from '../lib/contextLoss.ts';
import { animOf } from '../lib/shopArt.ts';
import { animateWear, createCharacterBuilder } from '../map/character3d.ts';
import { createDesk } from '../map/desk3d.ts';
import { signTexture, startEmote, type Emote3D } from '../map/emote3d.ts';

const DRAG_TURN = 0.012; // Radians for each pixel dragged.
// The desk stands in front of the character, so both move back a little: turned sideways, the
// desk and a pair of wings then both stay in view.
const DESK_SHIFT = -0.6;

interface FittingStage3DProps {
  /** The person with what they wear and try on. */
  user: TeamUser;
  showDesk: boolean;
  /** Plays the animation each time this number changes. Zero plays nothing. */
  play: number;
  /** Turns the character half way round each time this number changes. */
  turn: number;
  reduced: boolean;
  onFail: () => void;
}

interface Stage {
  dress(user: TeamUser, showDesk: boolean): void;
  play(anim: string): void;
  stop(): void;
  turnAround(): void;
}

export default function FittingStage3D(props: FittingStage3DProps) {
  const { user, showDesk, play, turn } = props;
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const root = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (error) {
      console.error('Could not show the 3D fitting room', error);
      latest.current.onFail();
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    root.append(renderer.domElement);
    const stopWatching = watchContextLoss(renderer.domElement, () => latest.current.onFail());

    const ramp = new THREE.DataTexture(new Uint8Array([150, 210, 255]), 3, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
    const materials = new Map<number, THREE.MeshToonMaterial>();
    const mat = (color: number) => {
      let material = materials.get(color);
      if (!material) {
        material = new THREE.MeshToonMaterial({ color, gradientMap: ramp });
        materials.set(color, material);
      }
      return material;
    };
    const mesh = (geometry: THREE.BufferGeometry, color: number | THREE.Material, { x = 0, y = 0, z = 0, shadow = true } = {}) => {
      const node = new THREE.Mesh(geometry, typeof color === 'number' ? mat(color) : color);
      node.position.set(x, y, z);
      node.castShadow = shadow;
      node.receiveShadow = true;
      return node;
    };
    const buildBody = createCharacterBuilder({ ramp, mat, mesh });
    const textures = { note: signTexture('\u266a', '#ff5d9e'), star: signTexture('\u2605', '#ffd23f') };

    const scene = new THREE.Scene();
    // The same light as the 3D map at noon, so colors match. It stays put as the character turns.
    scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc2ff, 1.9));
    const sun = new THREE.DirectionalLight(0xfff4dc, 1.35);
    sun.position.set(-4, 12, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 6, bottom: -5, near: 1, far: 30 });
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const turntable = new THREE.Group();
    turntable.add(mesh(new THREE.CylinderGeometry(2.7, 2.8, 0.25, 48), 0xffe9c9, { y: -0.125, shadow: false }));
    scene.add(turntable);
    // `place` stands still for the animations, which move `inner` and add their extras beside it.
    const place = new THREE.Group();
    const inner = new THREE.Group();
    place.add(inner);
    turntable.add(place);

    let bodyMaterial: THREE.Material | null = null;
    let desk: THREE.Group | null = null;
    let emote: Emote3D | null = null;
    let angle = 0;
    let goal = 0;

    // Colors are shared and kept, so only the shapes and the body's own material go.
    const disposeShapes = (group: THREE.Object3D) =>
      group.traverse((node) => {
        if (node instanceof THREE.Mesh) node.geometry.dispose();
      });

    function stop() {
      emote?.end();
      emote = null;
    }

    function undress() {
      stop();
      disposeShapes(inner);
      inner.clear();
      bodyMaterial?.dispose();
      if (!desk) return;
      disposeShapes(desk);
      place.remove(desk);
      desk = null;
    }

    stage.current = {
      dress(who, withDesk) {
        undress();
        bodyMaterial = buildBody(inner, who);
        if (withDesk) {
          desk = createDesk({ mesh }, who.wear);
          place.add(desk);
        }
        place.position.z = withDesk ? DESK_SHIFT : 0;
      },
      play(anim) {
        stop();
        inner.scale.setScalar(1);
        emote = startEmote(anim, place, inner, latest.current.user.username, textures, performance.now() / 1000);
      },
      stop,
      turnAround() {
        goal += Math.PI;
      },
    };

    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
    // High enough to see what's on the desk, and far enough for wings, a tall hat or a jump.
    camera.position.set(0, 5, 13);
    camera.lookAt(0, 2, 0);

    function fit() {
      const { clientWidth: w, clientHeight: h } = root;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(root);

    let dragX: number | null = null;
    function onDown(event: PointerEvent) {
      if (!event.isPrimary || event.button !== 0) return;
      dragX = event.clientX;
      root.setPointerCapture(event.pointerId);
    }
    function onMove(event: PointerEvent) {
      if (dragX === null || !event.isPrimary) return;
      goal += (event.clientX - dragX) * DRAG_TURN;
      dragX = event.clientX;
    }
    function onUp(event: PointerEvent) {
      if (event.isPrimary) dragX = null;
    }
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointermove', onMove);
    // Also sent after a pointer is lifted or cancelled.
    root.addEventListener('lostpointercapture', onUp);

    let last = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      const time = now / 1000;
      const still = latest.current.reduced;
      angle = still ? goal : angle + (goal - angle) * Math.min(1, dt * 10);
      turntable.rotation.y = angle;
      if (emote && (still || !emote.animate(time))) stop();
      if (!still) {
        if (!emote) {
          const breathe = Math.sin(time * 2.2) * 0.025;
          inner.scale.set(1 + breathe, 1 - breathe, 1 + breathe);
        }
        animateWear(inner, time);
        if (desk) animateWear(desk, time);
      }
      renderer.render(scene, camera);
    });

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      stopWatching();
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('lostpointercapture', onUp);
      stage.current = null;
      undress();
      disposeShapes(scene);
      for (const material of materials.values()) material.dispose();
      ramp.dispose();
      textures.note.dispose();
      textures.star.dispose();
      sun.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // Browsers allow only a few live 3D contexts.
      renderer.domElement.remove();
    };
  }, []);

  // Live updates bring a new `user` object each time, so only a new look builds the body again.
  // The animation isn't part of the look, so buying or picking one doesn't cut it short.
  const look = JSON.stringify([user.username, user.look, user.fund, user.celebration, { ...user.wear, anim: null }]);
  useEffect(() => {
    stage.current?.dress(latest.current.user, showDesk);
  }, [look, showDesk]);

  const anim = animOf(user.wear);
  useEffect(() => {
    if (!anim) stage.current?.stop();
    else if (play && !latest.current.reduced) stage.current?.play(anim);
  }, [play, anim]);

  const turned = useRef(turn);
  useEffect(() => {
    if (turned.current !== turn) stage.current?.turnAround();
    turned.current = turn;
  }, [turn]);

  // Pinned to fill its frame (which must be position: relative). A sideways drag turns the
  // character, and an up or down swipe still scrolls the page.
  return <div ref={host} style={{ position: 'absolute', inset: 0, cursor: 'grab', touchAction: 'pan-y' }} aria-hidden="true" />;
}
