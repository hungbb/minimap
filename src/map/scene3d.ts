// The 3D scene: same rooms and seats as 2D, drawn with three.js. React owns the
// page around it (Map3D.tsx) and renders each person's badge into the label
// elements this scene hands back.
import { officeAssembly } from '../lib/assembly.ts';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { Place, TeamState, TeamUser } from '../../shared/types.ts';
import { resultText, type VoteView } from '../../shared/vote.ts';
import { CLEAR, mixColor, type Ambience, type Conditions } from '../lib/ambience.ts';
import { watchContextLoss } from '../lib/contextLoss.ts';
import { fundArt, userFundTier } from '../lib/fundLook.ts';
import { BODY_RADIUS } from '../lib/drawing.ts';
import { boardNotes, voteLink } from '../lib/noticeBoard.ts';
import { DRAG_START_PX, dropPlace, zoneAt } from '../lib/dragMove.ts';
import { computeLayout, noticeBoardSpot, parkActivities, petSpot, standingArea, type MapLayout, type Zone, type ZoneKind } from '../lib/layout.ts';
import { box, clampTo, contains, grow, hopHeight, pickSpot, steer, type Box } from '../lib/wander.ts';
import type { PetShown } from '../lib/petLook.ts';
import type { Reaction, ReactionKind } from '../lib/voteReactions.ts';
import { parkTrees } from '../lib/parkTrees.ts';
import { partyYear } from '../../shared/newYear.ts';
import { fallingBoxes, partyNow, presentSpots, towerSpot, type PresentSpot } from '../lib/newYearLook.ts';
import { addNewYearLights, createBalloons, createClockTower, newYearMaterials, TOWER_REACH, type ClockTower3D, type NewYearTools } from './newYear3d.ts';
import { createPresents } from './presents3d.ts';
import { christmasTreeScale3d, christmasTreeSpot, hasFireworks, isFestive, isNewYear, isTet, TREE_MODEL, santaSpot, SLEIGH_TRIP_SECONDS, sleighProgress, type Season } from '../lib/season.ts';
import { addLightString, createChristmasTree, createPine, createSanta, createSleigh, createSnowman, createWreath, festiveMaterials, type FestiveTools } from './christmas3d.ts';
import { createTraffic, parkedTraffic, stepTraffic, stepTrafficDodge, streetRoad, type Road, type TrafficDodge } from '../lib/traffic.ts';
import { createTraffic3D } from './traffic3d.ts';
import { lightBulbs } from './bulbs3d.ts';
import { animateMaiTree, createMaiTree, maiMaterials, MAI_MODEL } from './tet3d.ts';
import {
  animateTetTown, cauDoiX, createCauDoi, createFireworks, createHouseTrimmings, createTownLanterns, fireworkSky,
  houseLanternSpots, lampLanternSpots, tetTownMaterials, type LanternSpot, type TownTools,
} from './tetTown3d.ts';
import { fireworksLevel } from '../lib/tetTown.ts';
import { maiTreeSpot, raisedCornerBubble, screenWishBubble, wishBubblePlanSizes, wishBubbleSizes3d, wishBubbleSpot, WISH_BUBBLE_SIZES, WISH_BUBBLE_TAIL, type WishBubbleSize, type WishBubbleSpot } from '../lib/tetLook.ts';
import type { WishCard } from '../lib/tetWishes.ts';
import { createWishCards, type WishCards3D } from './wishCards3d.ts';
import { createMarketStall } from './marketStall3d.ts';
import { createPickerCabinet } from './pickerCabinet3d.ts';
import { createArcadeCabinet } from './arcade3d.ts';
import { createBlimp } from './blimp3d.ts';
import { createOfficeCat, type OfficeCat3D } from './cat3d.ts';
import { animateWear, createCharacterBuilder, fadeWear } from './character3d.ts';
import { createDesk } from './desk3d.ts';
import { signTexture, startEmote, type Emote3D } from './emote3d.ts';
import { emoteTurn } from '../lib/emotes.ts';
import { GREETINGS, greetingFor, pickVisit, STAGE_SCALE } from '../lib/petLook.ts';
import { furLayersFor } from '../lib/catCoat.ts';
import { animOf, deskOf, deskWear, headroom } from '../lib/shopArt.ts';
import { createNoticeBoard, type NoticeBoard3D } from './noticeBoard3d.ts';
import type { VoteMarks } from './types.ts';

export interface CameraPreset {
  id: string;
  name: string;
}

export interface CameraState {
  presets: CameraPreset[];
  active: string | null;
}

export interface ZoneLabelSlot {
  id: string;
  name: string;
  count: number;
  element: HTMLElement;
}

export interface SceneLabels {
  people: ReadonlyMap<string, HTMLElement>;
  zones: ZoneLabelSlot[];
  arcade: HTMLElement | null;
  picker: HTMLElement | null;
  /** Where the market stall's link goes. */
  shop: HTMLElement | null;
  /** Where the notice board's link goes. */
  board: HTMLElement | null;
  /** Where the office cat's name and button go. */
  pet: HTMLElement | null;
  /** Where the mai tree's name tag and button go, at Tết. */
  mai: HTMLElement | null;
  /** Where the clock tower's song button goes, at New Year. */
  tower: HTMLElement | null;
  /** Where the wish bubble goes: under every name, moved by the scene to its spot each frame. */
  wishBubble: HTMLElement | null;
}

export interface Scene3D {
  /** Applies new data, and returns the elements React should render labels into. */
  update(state: TeamState, isDimmed: (user: TeamUser) => boolean): SceneLabels;
  applyPreset(id: string): void;
  focus(username: string): void;
  /** Lets people wander around their room, or sends everyone back to their spot. */
  setWandering(on: boolean): void;
  /** Lights the town for the time of day: sun and sky, moonlight, lamps and windows. */
  setAmbience(look: Ambience): void;
  /** The team's votes, for the notice board. */
  setVotes(votes: VoteView[]): void;
  /** Ballots over people who haven't voted, and the blimp with the latest result. Null hides them. */
  setVoteMarks(marks: VoteMarks | null): void;
  /** Plays characters' reactions to votes once (lib/voteReactions.ts). */
  react(list: Reaction[]): void;
  /** The person logged in on this browser, who may drag their own character to another room. */
  setMover(username: string | null): void;
  /** The office cat's name, size and mood (lib/petLook.ts). Null hides it. */
  setPet(pet: PetShown | null): void;
  /** This person called the cat: it comes over and greets them, and `onCatHere` runs. */
  callCat(username: string): void;
  /**
   * Christmas lights, trees, snow, Santa and his sleigh all December, and the Tết look
   * (lib/season.ts). The town is rebuilt in it on the next update, as Tết changes the seats.
   */
  setSeason(season: Season): void;
  /** Whether the New Year clock tower stands in the park. The town is rebuilt with it on the next update. */
  setTower(on: boolean): void;
  /** Whether New Year presents may fall and lie on the ground. */
  setPresents(on: boolean): void;
  /** The wish cards on the mai tree (wishCards in lib/tetWishes.ts), and which are new or just edited. */
  setWishes(cards: readonly WishCard[], fresh: ReadonlySet<string>): void;
  /** Whether there is a wish for the bubble to show. */
  setWishBubble(on: boolean): void;
  destroy(): void;
}

interface SceneOptions {
  onArcade: (trigger: HTMLElement) => void;
  /** A click on the office cat, with its name tag. */
  onCallCat: (trigger: HTMLElement) => void;
  /** The cat greets the person who called it now. */
  onCatHere: () => void;
  /** A click on the mai tree, at Tết. */
  onMai: (trigger: HTMLElement) => void;
  /** Where the wish bubble fits now, and how big, or null when it doesn't (wishBubbleSpot). */
  onWishBubble: (bubble: WishBubble3D | null) => void;
  /** Whether the bubble is on screen now, so the page can show the wish in the side panel when it isn't. Told the first state too. */
  onWishBubbleVisible: (visible: boolean) => void;
  onPicker: (trigger: HTMLElement) => void;
  /** A click on something that opens a page: the notice board (/vote, or one vote on it), a result's banner or the market stall. */
  onLink: (link: string) => void;
  /** A click on the clock tower, to play or stop its song. */
  onTower: () => void;
  /** A click on a present. */
  onPresent: () => void;
  onPick: (username: string, label: HTMLElement) => void;
  onCamera: (camera: CameraState) => void;
  /** The browser took away the 3D context and didn't give it back. */
  onContextGone: () => void;
  /** The mover dropped their character on another room: its place, or null for Not checked in. */
  onMove: (place: string | null) => void;
}

type Vec3 = [number, number, number];

/** The wish bubble's size and shape on the 3D map, in pixels (from wishBubbleSpot). */
export interface WishBubble3D {
  size: WishBubbleSize;
  mode: WishBubbleSpot['mode'];
  width: number;
  tailX: number;
  /** Corner mode: how far above the corner its bottom sits, in pixels: 0 beside the room's name tab, more when raised over it, less (down over the back wall) to stay under the camera buttons. */
  raise: number;
}

/** The camera buttons' bottom on the 3D map, when they can't be measured (they wrap to two rows on narrow screens). */
const CAMERA_BAR_PX = 56;

interface PresetView extends CameraPreset {
  target: Vec3;
  w: number;
  h: number;
  direction: Vec3;
  tilt: number;
  /**
   * How much nearer the camera the area's front edge is than its middle. The whole width must
   * fit there, where the view is narrowest, or the front corners are cut off.
   */
  near?: number;
}

interface Character {
  username: string;
  group: THREE.Group;
  inner: THREE.Group;
  bodyMaterial: THREE.Material;
  designKey: string;
  label: CSS2DObject;
  labelElement: HTMLElement;
  phase: number;
  /** Their own spot in the room, where they go back to. */
  seat: THREE.Vector3;
  /** Where they're walking to now. */
  goal: THREE.Vector3;
  zoneId: string;
  zoneKind: ZoneKind;
  /** Held outdoors in the rain or snow. */
  umbrella: THREE.Group;
  /** Floats over their head while they haven't voted on a vote shown on the map. */
  ballot: THREE.Sprite;
  ballotOn: boolean;
  /** When the ballot started to pop away, or -1. */
  ballotPopAt: number;
  /** A reaction to a vote that is playing now. */
  reaction: { kind: ReactionKind; start: number; end: number } | null;
  /** 🙌 or 👏 beside their head while they cheer or clap. Made when first needed. */
  emoji: THREE.Sprite | null;
  /** Who they are now, for swapping their look for a moment. */
  user: TeamUser;
  /** The shop animation playing now, and which turn (lib/emotes.ts) they are on. */
  emote: Emote3D | null;
  emoteTurn: number;
  /** Heart eyes from the cat's best friend greeting last until then, or -1. */
  smittenUntil: number;
  /** Whether they hop with joy too. */
  smittenHops: boolean;
  /** Where they may wander, or null when the room is too crowded to. */
  area: Box | null;
  /** travel: hurrying to a new room. walk: wandering. idle: standing still. */
  mode: 'travel' | 'walk' | 'idle';
  goingHome: boolean;
  stopsLeft: number;
  waitUntil: number;
  closest: number;
  closerAt: number;
  placed: boolean;
  /** Picked up by the person dragging themselves to another room. */
  held: boolean;
  trafficDodge: TrafficDodge | null;
  opacity: number;
  targetOpacity: number;
  scale: number;
  cell: number;
  labelScale: number;
}

interface Tween {
  fromTarget: THREE.Vector3;
  fromPosition: THREE.Vector3;
  toTarget: THREE.Vector3;
  toPosition: THREE.Vector3;
  startedAt: number;
}

interface MeshOptions {
  x?: number;
  y?: number;
  z?: number;
  shadow?: boolean;
}

interface Point {
  x: number;
  z: number;
}

const FRAME_MS = 1000 / 30; // 30 fps is plenty, and kinder to an always-on TV.

// ---- Daylight ----------------------------------------------------------------
// In the daytime the town is lit exactly as it always has been. Around sunrise the
// sun comes up low on one side, around sunset it goes down on the other, and at night
// a cool moon lights the town while lamps and windows glow.
const NOON = new THREE.Vector3(-34, 80, 44);
const SUNRISE = new THREE.Vector3(-110, 18, 30);
const SUNSET = new THREE.Vector3(70, 18, 30);
const MOON = new THREE.Vector3(40, 90, 30);
const UMBRELLA_COLOURS = [0xff8fb3, 0x8fc9ff, 0xffe27a, 0xb7a6ff, 0x9fe89a];

/** Each person always carries the same colour of umbrella. */
function umbrellaColour(username: string): number {
  let hash = 0;
  for (const ch of username) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return UMBRELLA_COLOURS[hash % UMBRELLA_COLOURS.length]!;
}

const LIGHT = {
  sun: '#fff4dc', warmSun: '#ffb27a', moon: '#a9b8ff',
  sky: '#ffffff', nightSky: '#6d7ad0',
  ground: '#cfc2ff', nightGround: '#3d3a78',
  glass: '#8fddf5', nightGlass: '#2c3770',
};

// A little paper ballot with a tick box, for people who haven't voted.
function ballotTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#2a2657';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(8, 4, 48, 56, 6);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 14, 12, 12);
  ctx.strokeRect(16, 36, 12, 12);
  ctx.beginPath();
  for (const y of [20, 42]) {
    ctx.moveTo(34, y);
    ctx.lineTo(48, y);
  }
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const BALLOT_POP_S = 0.4;

function emojiTexture(emoji: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 32, 36);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const CONFETTI_COLOURS = [0xff9cc2, 0xffe27a, 0x8fddf5, 0xbdf0d2, 0xb7a6ff];
const CONFETTI_PIECES = 24;

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255, 226, 122, 0.9)');
  gradient.addColorStop(0.4, 'rgba(255, 226, 122, 0.3)');
  gradient.addColorStop(1, 'rgba(255, 226, 122, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}
const WALK_SPEED = 16;
const WANDER_SPEED = 4.2;
// The office cat trots a little slower than people stroll, and is a bit smaller than them when grown.
const CAT_SPEED = 3.4;
const CALLED_CAT_SPEED = 9; // It hurries to someone who called it.
const CAT_SIZE = 2.6;
const CAT_LABEL_CELL = 15; // The biggest seat a room gives, for sizing the cat's name in an empty office.
const CROWDED_CELL = 6; // Below this, people stay put: there's no room to wander.
const STUCK_SECONDS = 3;
const WALL_H = 5;
/** The ✦ ring an assembled office wears over its back wall: its size, and its centre's height above the wall. */
const ASSEMBLY_RING = { radius: 1.2, tube: 0.14, height: 2 } as const;
const INK = 0x2a2657;

// ---- Shared materials and helpers ---------------------------------------

function toonRamp() {
  const texture = new THREE.DataTexture(new Uint8Array([150, 210, 255]), 3, 1, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

function checkerTexture(a: string, b: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = b;
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillRect(32, 32, 32, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createScene3D(root: HTMLElement, { onPick, onCamera, onContextGone, onArcade, onCallCat, onCatHere, onMai, onWishBubble, onWishBubbleVisible, onPicker, onLink, onTower, onPresent, onMove }: SceneOptions): Scene3D {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motion.matches;
  const ramp = toonRamp();
  const materials = new Map<number, THREE.MeshToonMaterial>();
  const mat = (color: number): THREE.MeshToonMaterial => {
    let material = materials.get(color);
    if (!material) {
      material = new THREE.MeshToonMaterial({ color, gradientMap: ramp });
      materials.set(color, material);
    }
    return material;
  };

  function mesh(geometry: THREE.BufferGeometry, color: number | THREE.Material, { x = 0, y = 0, z = 0, shadow = true }: MeshOptions = {}) {
    const m = new THREE.Mesh(geometry, typeof color === 'object' ? color : mat(color));
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  }

  // Windows and lamp bulbs have their own materials, so they can glow at night.
  const windowGlass = new THREE.MeshToonMaterial({ color: LIGHT.glass, gradientMap: ramp });
  const lampBulb = new THREE.MeshToonMaterial({ color: 0xffe27a, gradientMap: ramp });
  const lampGlow = new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });

  // ---- Scene ------------------------------------------------------------

  const scene = new THREE.Scene();
  const trafficModels = createTraffic3D();
  scene.add(trafficModels.group);
  let traffic = createTraffic();
  let road: Road | null = null;
  let trafficDaylight = 1;
  function motionChanged() {
    reducedMotion = motion.matches;
    traffic = createTraffic();
    trafficModels.clear();
    for (const c of characters.values()) {
      c.trafficDodge = null;
      if (reducedMotion && !c.held) {
        c.group.position.copy(c.seat);
        c.goal.copy(c.seat);
        c.mode = 'idle';
        c.inner.position.y = 0;
        c.inner.rotation.set(0, 0, 0);
        c.inner.scale.setScalar(1);
      }
    }
  }
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 600);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  root.append(renderer.domElement);
  const stopWatchingContext = watchContextLoss(renderer.domElement, onContextGone);

  const labels = new CSS2DRenderer();
  Object.assign(labels.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
  // The wish bubble has its own layer between the scene and the names, so no name is ever under it.
  const bubbleLayer = document.createElement('div');
  Object.assign(bubbleLayer.style, { position: 'absolute', inset: '0', overflow: 'hidden', pointerEvents: 'none' });
  const bubbleSlot = document.createElement('div');
  Object.assign(bubbleSlot.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'auto', visibility: 'hidden' });
  bubbleLayer.append(bubbleSlot);
  root.append(bubbleLayer);
  root.append(labels.domElement);

  const sky = new THREE.HemisphereLight(0xffffff, 0xcfc2ff, 1.9);
  scene.add(sky);
  const sun = new THREE.DirectionalLight(0xfff4dc, 1.35);
  sun.position.copy(NOON);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 60, bottom: -60, near: 1, far: 220 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.minDistance = 16;
  controls.maxDistance = 230;
  controls.screenSpacePanning = false;

  let picker: THREE.Group | null = null;
  let pickerSlot: HTMLElement | null = null;
  let stall: THREE.Group | null = null;
  let shopSlot: HTMLElement | null = null;
  let arcade: THREE.Group | null = null;
  let arcadeSlot: HTMLElement | null = null;
  let noticeBoard: NoticeBoard3D | null = null;
  let officeCat: OfficeCat3D | null = null;
  let pet: PetShown | null = null;
  // Where the cat may walk, where it is heading, and when it next sets off.
  let catZoneId = '';
  let catArea: Box | null = null;
  let catGoal: Point | null = null;
  let catAt: Point | null = null;
  let catWaitUntil = 0;
  // Who the cat is on its way to, and when the greeting it is giving ends.
  let catVisit: string | null = null;
  let catGreetUntil = -1;
  let catGreets: string | null = null;
  // Who called it and hasn't been greeted yet, and whether the greeting it is giving answers a call.
  let catCaller: string | null = null;
  let catAnswers = false;
  let catClosest = Infinity;
  let catCloserAt = 0;
  let catLabelScale = 0;
  let catFur = 0; // Layers of fur drawn now.
  let places: Place[] = [];
  let votes: VoteView[] = [];
  let boardDrawnAt = 0;
  let boardPulsing = false;
  let voteMarks: VoteMarks | null = null;
  const ballotMap = ballotTexture();
  // The blimp belongs to the sky, not the town, so it stays when the town is rebuilt.
  const blimp = createBlimp();
  blimp.group.visible = false;
  blimp.group.scale.setScalar(1.5);
  scene.add(blimp.group);
  let blimpText = '';
  const heartMap = signTexture('\u2665', '#ff4f87');
  const emoteTextures = { note: signTexture('\u266a', '#ff5d9e'), star: signTexture('\u2605', '#ffd23f') };
  let hearts: { sprite: THREE.Sprite; start: number; x: number; y: number; z: number; drift: number }[] = [];
  const emojiMaps: Partial<Record<'cheer' | 'clap', THREE.Texture>> = {};
  let bursts: { points: THREE.Points; speeds: number[]; start: number; end: number }[] = [];
  const world = new THREE.Group();
  scene.add(world);
  const desks = new THREE.Group();
  scene.add(desks);

  const characters = new Map<string, Character>();
  const zoneLabels = new Map<string, HTMLElement>();
  let labelElements: ReadonlyMap<string, HTMLElement> = new Map();
  let layout: MapLayout = computeLayout([], []);
  let portraitLayout = false;
  let center: Point = { x: 0, z: 0 };
  let buildKey = '';
  let assembledOffices = new Set<string>();
  let deskKey = '';
  let presets: PresetView[] = [];
  let activePreset: string | null = 'overview';
  let wandering = true;
  // Things on the floor that wandering people walk around.
  let scenery: Box[] = [];
  let deskBoxes = new Map<string, Box>();

  // Marks an area around a point, in world units, as something to walk around.
  const block = (x: number, z: number, halfW: number, halfD: number) => scenery.push(box(x - halfW, z - halfD, halfW * 2, halfD * 2));

  const toWorld = (x: number, y: number): Point => ({ x: x - center.x, z: y - center.z });

  // ---- Lights that come on after dark ------------------------------------
  // Office and lobby ceiling lights, the light at home and the street lamps all light
  // what's around them at night, like the lit rooms and lamp glow in the 2D map.
  // They're switched off in the daytime, so they cost nothing then.
  let nightLights: { light: THREE.PointLight; strength: number }[] = [];
  let lampLevel = 0;

  function addNightLight(parent: THREE.Group, x: number, y: number, z: number, { color = 0xffd9a0, strength, distance }: { color?: number; strength: number; distance: number }) {
    // No decay, just a soft edge at `distance`, so the strengths sit beside the sun and sky's.
    const light = new THREE.PointLight(color, 0, distance, 0);
    light.position.set(x, y, z);
    parent.add(light);
    nightLights.push({ light, strength });
  }

  function applyNightLights() {
    for (const { light, strength } of nightLights) {
      light.intensity = strength * lampLevel;
      light.visible = lampLevel > 0.01;
    }
  }

  // ---- Weather ------------------------------------------------------------
  // The shared foreground overlay draws clouds, precipitation, fog and lightning.
  // The scene keeps their physical effects: shadows, snow caps, puddles, umbrellas and wind.
  let weather: Conditions = CLEAR;
  const cloudArea = () => ({ w: layout.width + 12, d: layout.height + 12 });

  // Draws nothing, but still casts a shadow.
  const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const puff = new THREE.IcosahedronGeometry(1, 1);
  const PUFFS: [number, number, number, number][] = [[0, 0, 0, 4], [3.6, -0.6, 0.4, 3], [-3.6, -0.7, 0, 3.2], [1.4, 1.5, -0.4, 2.8], [-1.6, 1, 0.6, 2.4]];
  function makeCloud() {
    const cloud = new THREE.Group();
    for (const [x, y, z, size] of PUFFS) {
      const part = new THREE.Mesh(puff, shadowOnly);
      part.position.set(x, y, z);
      part.scale.set(size, size * 0.72, size * 0.85);
      part.castShadow = true;
      cloud.add(part);
    }
    scene.add(cloud);
    return cloud;
  }
  const clouds = Array.from({ length: 6 }, (_, i) => ({
    shadow: makeCloud(),
    speed: 1.2 + (i % 3) * 0.5,
    start: i / 6 + Math.random() * 0.1,
    size: 0.8 + ((i * 7) % 5) * 0.12,
    lane: i,
  }));

  function placeClouds(time: number) {
    const { w, d } = cloudArea();
    const span = w + 40;
    const shown = Math.round(weather.clouds * clouds.length);
    for (const [i, cloud] of clouds.entries()) {
      const visible = i < shown;
      cloud.shadow.visible = visible;
      if (!visible) continue;
      const moved = reducedMotion ? 0 : time * cloud.speed;
      const x = ((((cloud.start * span + moved) % span) + span) % span) - span / 2;
      cloud.shadow.scale.setScalar(cloud.size * 1.5);
      cloud.shadow.position.set(x * 0.8, 42, -d / 2 + ((cloud.lane * 0.37) % 1) * d);
    }
  }

  // Snow on walls, roofs and trees, puddles on the road, umbrellas and swaying trees.
  const snowMaterial = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: ramp });
  const puddleMaterial = new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0, depthWrite: false });
  let snowCaps: THREE.Mesh[] = [];
  let trees: { tree: THREE.Group; phase: number }[] = [];

  // ---- Christmas ------------------------------------------------------------
  // All December the town gets its Christmas look, built with the rooms: Santa stands by the
  // big tree and his sleigh flies over (lib/season.ts, christmas3d.ts).
  let season: Season = 'none';
  let festive = false;
  // At Tết, Main Office keeps its bottom-left corner free for the mai tree (lib/tetLook.ts).
  let tet = false;
  const festiveLook = festiveMaterials(ramp);
  const festiveTools: FestiveTools = { mat, mesh, bulbs: festiveLook.bulbs, star: festiveLook.star, snow: snowMaterial };
  let santaWave: THREE.Group | null = null;
  // The sleigh belongs to the sky, like the blimp, so it stays when the town is rebuilt.
  const sleigh = createSleigh(festiveTools);
  sleigh.visible = false;
  sleigh.scale.setScalar(1.3);
  scene.add(sleigh);
  // A soft glow round the sleigh, brighter after dark.
  const sleighGlow = new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const sleighHalo = new THREE.Sprite(sleighGlow);
  sleighHalo.position.set(0.5, 2.2, 0);
  sleighHalo.scale.setScalar(7);
  sleigh.add(sleighHalo);
  // A trail of magic sparkles behind it, along the path it has just flown. Worked out from
  // the sleigh's own path each frame, so it keeps no state of its own.
  const TRAIL = 70;
  const trailPositions = new Float32Array(TRAIL * 3);
  // Each sparkle fades out through its alpha, so the trail stays gold against a bright sky.
  const trailColours = new Float32Array(TRAIL * 4);
  const trailGeometry = new THREE.BufferGeometry();
  trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeometry.setAttribute('color', new THREE.BufferAttribute(trailColours, 4));
  const trailMaterial = new THREE.PointsMaterial({ size: 4.5, map: glowTexture(), vertexColors: true, transparent: true, depthWrite: false, toneMapped: false });
  const trail = new THREE.Points(trailGeometry, trailMaterial);
  trail.frustumCulled = false;
  trail.visible = false;
  scene.add(trail);
  // Each sparkle's own scatter round the path, fixed so the trail doesn't flicker about.
  const scatter = Array.from({ length: TRAIL }, (_, i) => [Math.sin(i * 12.9898) * 0.5, Math.sin(i * 78.233) * 0.5, Math.sin(i * 39.425) * 0.5]);
  const TRAIL_TINTS = [new THREE.Color(0xffe066), new THREE.Color(0xffc21f), new THREE.Color(0xfff6d0), new THREE.Color(0xffc21f)];

  function animateChristmas(time: number) {
    if (!festive) return;
    // Each colour twinkles in its turn, from nearly dark to full, so it shows in daylight
    // too, and the lights glow brighter after dark.
    lightBulbs(festiveLook.bulbs, time, reducedMotion, lampLevel);
    festiveLook.star.emissiveIntensity = 0.55 + lampLevel * 0.6;
    if (santaWave) santaWave.rotation.z = reducedMotion ? 0 : Math.sin(time * 5) * 0.35;
    const progress = sleighProgress(time, reducedMotion);
    sleigh.visible = progress !== null;
    trail.visible = progress !== null;
    if (progress === null) return;
    // Across the sky behind the town, from left to right, bobbing as it goes.
    const span = layout.width * 0.7;
    const height = weather.fog > 0 ? 13 : 20;
    const bobAt = (t: number) => (reducedMotion ? 0 : Math.sin(t * 2.4));
    const bob = bobAt(time);
    sleigh.position.set(-span + progress * 2 * span, height + bob * 0.6, -layout.height * 0.3);
    sleigh.rotation.z = bob * 0.06;
    sleighGlow.opacity = 0.35 + lampLevel * 0.5;

    // Sparkles where the sleigh was a moment ago: the older, the dimmer and the lower they hang.
    const step = 0.0035;
    for (let k = 0; k < TRAIL; k++) {
      const share = Math.max(0, progress - k * step);
      const [sx, sy, sz] = scatter[k]!;
      const spread = 0.3 + k * 0.03;
      trailPositions.set([
        -span + share * 2 * span - 2.4 + sx! * spread,
        height + bobAt(time - k * step * SLEIGH_TRIP_SECONDS) * 0.6 + 1.6 - k * 0.025 + sy! * spread,
        -layout.height * 0.3 + sz! * spread * 2,
      ], k * 3);
      const fade = Math.min(1, 1.4 * (1 - k / TRAIL));
      const glint = reducedMotion ? 1 : 0.55 + 0.45 * Math.sin(time * 9 + k * 2.3);
      const tint = TRAIL_TINTS[k % TRAIL_TINTS.length]!;
      trailColours.set([tint.r, tint.g, tint.b, fade * glint], k * 4);
    }
    trailGeometry.attributes.position!.needsUpdate = true;
    trailGeometry.attributes.color!.needsUpdate = true;
  }

  /** The big tree in the park, with Santa beside it. */
  function addChristmasTree(parent: THREE.Group) {
    const spot = christmasTreeSpot(layout);
    if (!spot || !layout.park) return;
    // Towards the back of the park, so the board and the games in front don't hide it.
    const at = toWorld(spot.x, layout.park.y + layout.park.h * 0.36);
    const { group: tree, star } = createChristmasTree(festiveTools);
    // parkTrees keeps the park's pines out of its reach (christmasTreeReach).
    const size = christmasTreeScale3d(spot);
    tree.position.set(at.x, 1, at.z);
    tree.scale.setScalar(size);
    parent.add(tree);
    block(at.x, at.z, TREE_MODEL.reach * size, TREE_MODEL.reach * size);
    const glow = new THREE.Sprite(lampGlow);
    glow.position.copy(star.position);
    glow.scale.setScalar(6);
    tree.add(glow);
    addNightLight(parent, at.x, 7, at.z + 4, { color: 0xffe2a0, strength: 1.4, distance: 12 });

    const stand = santaSpot(spot);
    const feet = toWorld(stand.x, layout.park.y + layout.park.h * 0.8);
    const santa = createSanta(festiveTools);
    santa.group.position.set(feet.x, 1, feet.z);
    santa.group.scale.setScalar(stand.size / 2.6);
    santa.group.rotation.y = -0.3;
    parent.add(santa.group);
    block(feet.x, feet.z, stand.size / 2, stand.size / 3);
    santaWave = santa.wave;
  }

  // ---- New Year ---------------------------------------------------------------
  // In January the clock tower stands where the big Christmas tree did, and from the last hour of
  // the old year, so its hands can meet at midnight (newYear3d.ts).
  let newYear = false;
  let towerOn = false;
  const newYearLook = newYearMaterials(ramp);
  const newYearTools: NewYearTools = { mat, mesh, ...newYearLook };
  let tower: ClockTower3D | null = null;

  function addClockTower(parent: THREE.Group) {
    const spot = towerSpot(layout);
    if (!spot || !layout.park) return;
    const at = toWorld(spot.x, layout.park.y + layout.park.h * 0.55);
    const size = christmasTreeScale3d(spot) * 0.8;
    tower = createClockTower(newYearTools, lampGlow);
    tower.group.position.set(at.x, 0, at.z);
    tower.group.scale.setScalar(size);
    parent.add(tower.group);
    block(at.x, at.z, TOWER_REACH * size, TOWER_REACH * size);
    addNightLight(parent, at.x, 7, at.z + 5, { color: 0xffe2a0, strength: 1.6, distance: 14 });
  }

  // The presents of the first 15 minutes, on open ground that people and the cat walk around.
  let presentsOn = false;
  let landing: PresentSpot[] = [];
  let landingBoxes: Box[] = [];
  const presents = createPresents(ramp, lampGlow.map);
  scene.add(presents.group);

  function planPresents() {
    landing = presentsOn ? presentSpots(layout, places, Math.min(root.clientWidth / layout.width, root.clientHeight / layout.height)) : [];
    landingBoxes = landing.map((spot) => {
      const at = toWorld(spot.x, spot.y);
      const w = spot.size * 0.56;
      return box(at.x - w / 2, at.z - w, w, w);
    });
  }

  function animatePresents() {
    if (!presentsOn && !presents.group.children.length) return;
    presents.show(fallingBoxes(partyNow(), landing), ({ spot }) => {
      const at = toWorld(spot.x, spot.y - spot.size * 0.32);
      return { x: at.x, y: spot.inPark ? 0 : 1, z: at.z };
    }, reducedMotion);
  }

  function animateNewYear(time: number) {
    animatePresents();
    if (!tower && !newYear) return;
    lightBulbs(newYearLook.bulbs, time, reducedMotion, lampLevel);
    newYearLook.face.emissiveIntensity = lampLevel * 0.5;
    // By the season, so a preview of the look shows the new year on any day.
    const now = partyNow();
    tower?.setTime(now, partyYear(now), newYear);
  }

  // ---- Tết --------------------------------------------------------------------
  // From three weeks before Tết to Rằm tháng Giêng the mai tree stands in the corner Main Office
  // keeps free (lib/tetLook.ts), built with the town and lit by animateMaiTree (tet3d.ts).
  const maiLook = maiMaterials(ramp, lampGlow.map!);
  // The town joins in: lanterns on the lamps and the house, the câu đối, and fireworks in the sky
  // behind the town after dark on the fireworks days (tetTown3d.ts).
  const townLook = tetTownMaterials(ramp);
  const townTools: TownTools = { mat, mesh, mai: maiLook, town: townLook };
  let lanternSpots: LanternSpot[] = [];
  // The fireworks belong to the sky, like the sleigh, so they stay when the town is rebuilt.
  const fireworks = createFireworks();
  scene.add(fireworks.group);
  let fireworkLevel = 0;
  const MAI_FIT = 0.85;
  let maiProxy: THREE.Object3D | null = null;
  let maiCards: WishCards3D | null = null;
  let maiSlot: HTMLElement | null = null;
  let wishCardList: readonly WishCard[] = [];
  // Where the bubble's tail points (the top of the crown), and the room's back-right corner.
  let maiTop: THREE.Vector3 | null = null;
  let bubbleCorner: THREE.Vector3 | null = null;
  let bubbleOn = false;
  let bubbleView: WishBubble3D | null = null;
  let bubbleCheckedAt = 0;

  /** The mai tree, in the same spot as on the 2D map. */
  function addMaiTree(parent: THREE.Group) {
    const spot = maiTreeSpot(layout, places);
    if (!spot) return;
    // A little smaller than the 2D tree, with its pot at the front of the corner: the camera looks
    // down from the front, so a taller tree would hide the desk of the person behind it.
    const scale = (spot.size * MAI_FIT) / MAI_MODEL.width;
    const at = toWorld(spot.x + spot.size / 2, spot.y - MAI_MODEL.potRadius * scale);
    const tree = createMaiTree({ mat, mesh, look: maiLook });
    tree.group.position.set(at.x, 1, at.z);
    tree.group.scale.setScalar(scale);
    parent.add(tree.group);
    maiProxy = tree.proxy;

    // The wish cards hang in the tree's own space, so they scale with it.
    maiCards = createWishCards({ mat, glowTexture: lampGlow.map! });
    tree.group.add(maiCards.group);
    maiCards.set(wishCardList, new Set(), performance.now() / 1000);

    // Nobody walks under the crown: the whole corner seat the layout keeps for the tree is in the
    // way, for people and the cat. Nobody sits there, so it costs no one their spot, the tree
    // never hides anyone, and a click on the crown is always the tree's.
    const corner = layout.freeCorner;
    if (corner) {
      const c = toWorld(corner.x + corner.w / 2, corner.y + corner.h / 2);
      block(c.x, c.z, corner.w / 2, corner.h / 2);
    }

    // Its name tag and button sit on top of the crown, as the cat's name sits over its head: on a
    // phone the name tab of the room in front can cover the pot. The bubble's tail points at the tag.
    const anchor = document.createElement('div');
    maiSlot = document.createElement('div');
    Object.assign(maiSlot.style, { display: 'flex', justifyContent: 'center' });
    anchor.append(maiSlot);
    const tag = new CSS2DObject(anchor);
    tag.position.set(0, MAI_MODEL.height * 0.97, 0);
    // Its left third over the trunk: the tree stands in the room's left corner, so the tag grows
    // into the room rather than past the map's left edge on a phone.
    tag.center.set(0.3, 1);
    tree.group.add(tag);
    maiTop = new THREE.Vector3(at.x, 1 + MAI_MODEL.height * scale * 0.97, at.z);
    const z = layout.zones.find((zone) => zone.id === spot.zoneId)!;
    const back = toWorld(z.x + z.w - 1, z.y);
    bubbleCorner = new THREE.Vector3(back.x, WALL_H + 0.6, back.z + 0.3);
    // Warm light from the lanterns on the floor and the people near the tree, after dark.
    addNightLight(parent, at.x, 4 * scale + 1, at.z + 2 * scale, { color: 0xffb060, strength: 1.6, distance: 9 * scale });
  }

  function addSnow(parent: THREE.Object3D, geometry: THREE.BufferGeometry, { x = 0, y = 0, z = 0, squash = 1, turn = 0 } = {}) {
    const cap = mesh(geometry, snowMaterial, { x, y, z, shadow: false });
    cap.scale.y = squash;
    cap.rotation.y = turn;
    cap.visible = weather.precipitation === 'snow' || festive;
    parent.add(cap);
    snowCaps.push(cap);
  }

  function makeUmbrella(colour: number) {
    const umbrella = new THREE.Group();
    umbrella.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 6), INK, { x: 0.8, y: 2.3, z: 0.3 }));
    umbrella.add(mesh(new THREE.ConeGeometry(2, 0.9, 12), colour, { x: 0.8, y: 4.25, z: 0.3 }));
    umbrella.add(mesh(new THREE.SphereGeometry(0.12, 8, 6), INK, { x: 0.8, y: 4.75, z: 0.3 }));
    umbrella.rotation.z = -0.12;
    umbrella.visible = false;
    return umbrella;
  }

  function showWeatherDetails() {
    // At Christmas snow lies on the roofs and trees whatever the weather.
    const snowing = weather.precipitation === 'snow' || festive;
    for (const cap of snowCaps) cap.visible = snowing;
    const wet = weather.precipitation === 'rain' || weather.precipitation === 'drizzle';
    puddleMaterial.opacity = wet ? 0.35 + weather.intensity * 0.35 : 0;
    puddleMaterial.visible = wet;
  }

  function animateWeather(time: number) {
    placeClouds(time);
    // People outdoors open their umbrellas.
    const raining = weather.precipitation !== 'none';
    for (const c of characters.values()) c.umbrella.visible = raining && (c.zoneKind === 'street' || c.zoneKind === 'off');
    const sway = reducedMotion ? 0 : weather.wind;
    for (const { tree, phase } of trees) tree.rotation.z = sway ? Math.sin(time * (1.1 + sway) + phase) * 0.05 * sway : 0;
  }

  // ---- Building the rooms -----------------------------------------------

  function addPlant(parent: THREE.Group, x: number, z: number) {
    block(x, z, 0.9, 0.9);
    parent.add(mesh(new THREE.CylinderGeometry(0.9, 0.65, 1.3, 10), 0xff9c7a, { x, y: 1.65, z }));
    const leaf = new THREE.ConeGeometry(1.2, 2.9, 7);
    parent.add(mesh(leaf, 0x63c96c, { x, y: 3.7, z }));
    parent.add(mesh(new THREE.ConeGeometry(0.9, 2.2, 7), 0x7ad67f, { x, y: 5, z }));
  }

  function addTree(parent: THREE.Group, x: number, z: number, scale = 1) {
    block(x, z, 1.2 * scale, 1.2 * scale);
    // Built around the foot of its trunk, so it sways from there in the wind.
    const tree = new THREE.Group();
    tree.position.set(x, 1, z);
    tree.scale.setScalar(scale);
    if (festive) {
      // A snowy pine all December.
      tree.add(createPine(festiveTools));
    } else {
      tree.add(mesh(new THREE.CylinderGeometry(0.55, 0.75, 3, 8), 0xc99467, { y: 1.5 }));
      tree.add(mesh(new THREE.IcosahedronGeometry(2.5, 1), 0x63c96c, { y: 4.6 }));
      tree.add(mesh(new THREE.IcosahedronGeometry(1.7, 1), 0x7ad67f, { x: 1, y: 6, z: 0.4 }));
      addSnow(tree, new THREE.IcosahedronGeometry(2.1, 1), { y: 6.1, squash: 0.45 });
      addSnow(tree, new THREE.IcosahedronGeometry(1.4, 1), { x: 1, y: 7.1, z: 0.4, squash: 0.45 });
    }
    parent.add(tree);
    trees.push({ tree, phase: x * 0.37 + z * 0.21 });
  }

  function addOffice(group: THREE.Group, z: Zone, c: Point) {
    const tiles = checkerTexture('#e6deff', '#f4f0ff');
    tiles.repeat.set(z.w / 5, z.h / 5);
    const floor = new THREE.MeshToonMaterial({ map: tiles, gradientMap: ramp });
    group.add(mesh(new THREE.BoxGeometry(z.w, 1, z.h), floor, { ...c, y: 0.5, shadow: false }));

    // Back and left walls only, cut away so the room stays visible.
    const backWall = mesh(new THREE.BoxGeometry(z.w, WALL_H, 0.7), 0xfff4fa, { x: c.x, y: 1 + WALL_H / 2, z: c.z - z.h / 2 + 0.35 });
    const sideWall = mesh(new THREE.BoxGeometry(0.7, WALL_H, z.h), 0xf8ebff, { x: c.x - z.w / 2 + 0.35, y: 1 + WALL_H / 2, z: c.z });
    group.add(backWall, sideWall);
    addSnow(group, new THREE.BoxGeometry(z.w + 0.3, 0.4, 1.1), { x: c.x, y: 1 + WALL_H + 0.2, z: c.z - z.h / 2 + 0.35 });
    addSnow(group, new THREE.BoxGeometry(1.1, 0.4, z.h), { x: c.x - z.w / 2 + 0.35, y: 1 + WALL_H + 0.2, z: c.z });

    // Windows along the back wall.
    const windows = Math.max(1, Math.floor(z.w / 11));
    for (let i = 0; i < windows; i++) {
      const wx = c.x - z.w / 2 + ((i + 0.5) * z.w) / windows;
      group.add(mesh(new THREE.BoxGeometry(5, 2.6, 0.2), windowGlass, { x: wx, y: 3.9, z: c.z - z.h / 2 + 0.75, shadow: false }));
    }
    addPlant(group, c.x + z.w / 2 - 2.2, c.z - z.h / 2 + 2.4);
    if (tet && z.id === places[0]?.id) {
      // The câu đối either side of the first window, under the room's name, as on the 2D map.
      group.add(createCauDoi(townTools, cauDoiX(c.x - z.w / 2, z.w, windows), 3.75, c.z - z.h / 2 + 0.7));
    }
    if (festive) {
      // A little Christmas tree in place of the front plant (the cat sits by the other), and
      // lights along the tops of the walls.
      const tx = c.x - z.w / 2 + 3.1;
      const tz = c.z + z.h / 2 - 3.1;
      block(tx, tz, 2.4, 2.4);
      const tree = createChristmasTree(festiveTools).group;
      tree.position.set(tx, 1, tz);
      tree.scale.setScalar(0.7);
      group.add(tree);
      const top = WALL_H + 0.5;
      const back = c.z - z.h / 2 + 0.9;
      const left = c.x - z.w / 2 + 0.9;
      addLightString(group, festiveTools, new THREE.Vector3(left, top, back), new THREE.Vector3(c.x + z.w / 2 - 0.5, top, back));
      addLightString(group, festiveTools, new THREE.Vector3(left, top, back), new THREE.Vector3(left, top, c.z + z.h / 2 - 0.5));
    } else if (!tet) {
      // At Tết the mai tree stands in this corner of Main Office, so the plant makes way, as
      // on the 2D map.
      // In January balloons float there instead.
      const px = c.x - z.w / 2 + 2.4;
      const pz = c.z + z.h / 2 - 2.4;
      if (newYear) {
        const balloons = createBalloons(newYearTools);
        balloons.position.set(px, 1, pz);
        balloons.scale.setScalar(0.8);
        group.add(balloons);
        block(px, pz, 1.4, 1.4);
        const top = WALL_H + 0.7;
        const back = c.z - z.h / 2 + 0.9;
        const left = c.x - z.w / 2 + 0.9;
        addNewYearLights(group, newYearTools, new THREE.Vector3(left, top, back), new THREE.Vector3(c.x + z.w / 2 - 0.5, top, back));
        addNewYearLights(group, newYearTools, new THREE.Vector3(left, top, back), new THREE.Vector3(left, top, c.z + z.h / 2 - 0.5));
      } else addPlant(group, px, pz);
    }
    addNightLight(group, c.x, WALL_H + 4, c.z - z.h * 0.1, { strength: 2.6, distance: Math.max(z.w, z.h) * 0.72 });
  }

  function addWfh(group: THREE.Group, z: Zone, c: Point) {
    group.add(mesh(new THREE.BoxGeometry(z.w, 1, z.h), 0xa4e8c0, { ...c, y: 0.5, shadow: false }));
    const hx = c.x + z.w / 2 - 7;
    const hz = c.z - z.h / 2 + 6;
    group.add(mesh(new THREE.BoxGeometry(8, 4.6, 7), 0xfff4d6, { x: hx, y: 3.3, z: hz }));
    block(hx, hz, 4.4, 3.9);
    const roof = mesh(new THREE.ConeGeometry(6.8, 3.8, 4), 0xff8fb3, { x: hx, y: 7.5, z: hz });
    roof.rotation.y = Math.PI / 4;
    group.add(roof);
    addSnow(group, new THREE.ConeGeometry(3.6, 2, 4), { x: hx, y: 8.5, z: hz, turn: Math.PI / 4 });
    group.add(mesh(new THREE.BoxGeometry(1.8, 3, 0.2), 0xb7a6ff, { x: hx, y: 2.5, z: hz + 3.55, shadow: false }));
    // Lights up at night like the office windows.
    group.add(mesh(new THREE.BoxGeometry(1.6, 1.4, 0.2), windowGlass, { x: hx + 2.4, y: 3.6, z: hz + 3.55, shadow: false }));
    addNightLight(group, hx, 4.5, hz + 6, { strength: 1.6, distance: 13 });
    if (festive) {
      // A wreath on the door, and lights along the eaves the camera sees.
      const wreath = createWreath(festiveTools);
      wreath.position.set(hx, 3.3, hz + 3.75);
      group.add(wreath);
      const eave = 5.4;
      const half = 5.1;
      const corner = (dx: number, dz: number) => new THREE.Vector3(hx + dx * half, eave, hz + dz * half);
      addLightString(group, festiveTools, corner(-1, 1), corner(1, 1), 0.25);
      addLightString(group, festiveTools, corner(-1, -1), corner(-1, 1), 0.25);
      addLightString(group, festiveTools, corner(1, -1), corner(1, 1), 0.25);
    }
    if (newYear) {
      const eave = 5.4;
      const half = 5.1;
      const corner = (dx: number, dz: number) => new THREE.Vector3(hx + dx * half, eave, hz + dz * half);
      addNewYearLights(group, newYearTools, corner(-1, 1), corner(1, 1), 0.3);
      addNewYearLights(group, newYearTools, corner(-1, -1), corner(-1, 1), 0.3);
      const balloons = createBalloons(newYearTools);
      balloons.position.set(hx - 2.6, 1, hz + 4.6);
      balloons.scale.setScalar(0.75);
      group.add(balloons);
      block(hx - 2.6, hz + 4.6, 0.6, 0.6);
    }
    if (tet) {
      lanternSpots.push(...houseLanternSpots(hx, hz));
      group.add(createHouseTrimmings(townTools, hx, hz));
    }
    addTree(group, c.x - z.w / 2 + 3, c.z + z.h / 2 - 3);
  }

  function addOff(group: THREE.Group, z: Zone, c: Point) {
    const sandW = z.w * 0.64;
    group.add(mesh(new THREE.BoxGeometry(sandW, 1, z.h), 0xffe9b8, { x: c.x - z.w / 2 + sandW / 2, y: 0.5, z: c.z, shadow: false }));
    const waterW = z.w - sandW;
    group.add(mesh(new THREE.BoxGeometry(waterW, 0.8, z.h), 0x8fddf5, { x: c.x + z.w / 2 - waterW / 2, y: 0.4, z: c.z, shadow: false }));
    // Kept low and to one side, so it doesn't block the view of the street behind it.
    const px = c.x - z.w / 2 + sandW * 0.94;
    const pz = c.z - z.h / 2 + 3;
    group.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.4, 6), 0xffffff, { x: px, y: 2.7, z: pz }));
    block(px, pz, 0.6, 0.6);
    group.add(mesh(new THREE.ConeGeometry(3, 1.3, 10), 0xff8fb3, { x: px, y: 4.8, z: pz }));
    if (festive) {
      // A snowman on the sand, where the 2D map has its own.
      const sx = c.x - z.w / 2 + z.w * 0.4;
      const sz = c.z + z.h / 2 - 3;
      const snowman = createSnowman(festiveTools);
      snowman.position.set(sx, 1, sz);
      snowman.scale.setScalar(0.75);
      snowman.rotation.y = -0.3;
      group.add(snowman);
      block(sx, sz, 1.2, 1.2);
    }
  }

  function addLobby(group: THREE.Group, z: Zone, c: Point) {
    group.add(mesh(new THREE.BoxGeometry(z.w, 1, z.h), 0xffe0ec, { ...c, y: 0.5, shadow: false }));
    group.add(mesh(new THREE.BoxGeometry(9, 0.2, 3.6), 0xffe27a, { x: c.x - z.w / 2 + 7, y: 1.1, z: c.z + z.h / 2 - 3, shadow: false }));
    addNightLight(group, c.x, 7, c.z, { strength: 1.8, distance: Math.max(z.w, z.h) * 0.75 });
  }

  function addLampPost(group: THREE.Group, x: number, z: number) {
    block(x, z, 0.5, 0.5);
    group.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 6, 8), INK, { x, y: 4, z }));
    group.add(mesh(new THREE.SphereGeometry(0.6, 12, 8), lampBulb, { x, y: 7.2, z }));
    const glow = new THREE.Sprite(lampGlow);
    glow.position.set(x, 7.2, z);
    glow.scale.setScalar(6);
    group.add(glow);
    addNightLight(group, x, 6.6, z + 0.6, { color: 0xffd27a, strength: 2.8, distance: 17 });
    if (tet) lanternSpots.push(...lampLanternSpots(x, z));
    if (newYear) {
      const balloons = createBalloons(newYearTools);
      balloons.position.set(x, 3.2, z + 0.25);
      balloons.scale.setScalar(0.5);
      group.add(balloons);
    }
    if (festive) {
      // A wreath on the post, facing the camera, as on the 2D map.
      const wreath = createWreath(festiveTools);
      wreath.position.set(x, 4.2, z + 0.25);
      group.add(wreath);
    }
  }

  // Runs off both sides of the island: a pavement, then the road and its markings.
  function addStreet(group: THREE.Group, z: Zone, c: Point) {
    const width = layout.width + 8;
    const origin = toWorld(z.x, z.y);
    // Match the full visible road, which extends past the zone on both sides.
    road = streetRoad({ x: -width / 2, y: origin.z, w: width, h: z.h });
    // Widen across the lane (z) only; front-to-back length (x) stays unchanged.
    road.carWidth *= 1.5;
    const pavement = road.curb - road.minZ;
    const roadDepth = z.h - pavement;
    const pavementZ = c.z - z.h / 2 + pavement / 2;
    const roadZ = c.z + pavement / 2;
    group.add(mesh(new THREE.BoxGeometry(width, 1, roadDepth), 0x8d8ba5, { y: 0.5, z: roadZ, shadow: false }));
    group.add(mesh(new THREE.BoxGeometry(width, 1.15, pavement), 0xefe9f7, { y: 0.575, z: pavementZ, shadow: false }));

    const paint = 0xffffff;
    for (let x = -width / 2 + 3; x < width / 2; x += 7) {
      group.add(mesh(new THREE.BoxGeometry(3.5, 0.05, 0.3), paint, { x, y: 1.03, z: roadZ, shadow: false }));
    }
    const crosswalkX = -2;
    for (let i = 0; i < 5; i++) {
      const stripeZ = roadZ - roadDepth / 2 + 1 + (i * (roadDepth - 1.5)) / 4;
      group.add(mesh(new THREE.BoxGeometry(4, 0.06, 0.7), paint, { x: crosswalkX, y: 1.04, z: stripeZ, shadow: false }));
    }

    // Puddles, which shine while it rains.
    for (const [px, pz, size] of [[-0.16, -0.25, 3.2], [0.08, 0.3, 2.4], [0.27, -0.1, 2.8]] as const) {
      const puddle = mesh(new THREE.CircleGeometry(1, 20), puddleMaterial, { x: width * px, y: 1.02, z: roadZ + roadDepth * pz, shadow: false });
      puddle.rotation.x = -Math.PI / 2;
      puddle.scale.set(size, size * 0.45, 1);
      puddle.receiveShadow = false;
      group.add(puddle);
    }

    addLampPost(group, -width * 0.32, pavementZ);
    addLampPost(group, width * 0.24, pavementZ);
  }

  const BUILDERS: Record<ZoneKind, (group: THREE.Group, z: Zone, c: Point) => void> = { office: addOffice, wfh: addWfh, off: addOff, lobby: addLobby, street: addStreet };

  function zoneCenter(z: Zone): Point {
    return toWorld(z.x + z.w / 2, z.y + z.h / 2);
  }

  function buildWorld() {
    trafficModels.clear();
    traffic = createTraffic();
    road = null;
    for (const c of characters.values()) c.trafficDodge = null;
    // The cat is the same whatever the town looks like, and its fur is slow to make, so it stays.
    officeCat?.group.removeFromParent();
    disposeGroup(world);
    nightLights = [];
    snowCaps = [];
    trees = [];
    santaWave = null;
    tower = null;
    zoneLabels.clear();
    scenery = [];
    maiProxy = null;
    maiCards?.dispose();
    maiCards = null;
    maiSlot = null;
    maiTop = null;
    bubbleCorner = null;
    bubbleCheckedAt = 0;
    lanternSpots = [];
    center = { x: layout.width / 2, z: layout.height / 2 };
    fireworks.place(fireworkSky(layout.width, layout.height));

    // A rounded grass island under everything.
    const shape = new THREE.Shape();
    const w = layout.width + 8;
    const h = layout.height + 8;
    const r = 7;
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    const island = mesh(new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: false }), 0xbdf0d2, { y: 0, shadow: false });
    island.rotation.x = Math.PI / 2;
    world.add(island);

    if (layout.park) {
      for (const tree of parkTrees(layout.park, { festive, tower: towerOn })) {
        const at = toWorld(tree.x, tree.y);
        addTree(world, at.x, at.z, tree.size / 7.7);
      }
      if (towerOn) addClockTower(world);
      else if (festive) addChristmasTree(world);
    }
    if (tet) addMaiTree(world);

    for (const z of layout.zones) {
      const c = zoneCenter(z);
      BUILDERS[z.kind](world, z, c);
      if (assembledOffices.has(z.id)) {
        const ring = mesh(new THREE.TorusGeometry(ASSEMBLY_RING.radius,ASSEMBLY_RING.tube,10,48),0xffdb7d,{x:c.x,y:WALL_H+ASSEMBLY_RING.height,z:c.z-z.h/2});
        world.add(ring);
        world.add(mesh(new THREE.OctahedronGeometry(.65),0xffe9a8,{x:c.x,y:WALL_H+2,z:c.z-z.h/2+.15}));
        const bulbs=Math.max(3,Math.floor(z.w/4));
        for (let i=0;i<bulbs;i++) world.add(mesh(new THREE.SphereGeometry(.32,10,8),i%2 ? 0x9debd0 : 0xffd779,{x:c.x-z.w/2+2+i*(z.w-4)/Math.max(1,bulbs-1),y:WALL_H+.25,z:c.z-z.h/2+.25}));
      }

      const label = document.createElement('div');
      const object = new CSS2DObject(label);
      object.position.set(c.x - z.w / 2 + 2, z.kind === 'office' ? WALL_H + 2.5 : 3, c.z - z.h / 2 + 0.5);
      object.center.set(0, 0.5);
      world.add(object);
      zoneLabels.set(z.id, label);
    }
    // Every lantern in the town at once: three draw calls however many there are.
    if (tet && lanternSpots.length) world.add(createTownLanterns(townTools, lanternSpots));

    arcade = null; arcadeSlot = null; picker = null; pickerSlot = null; stall = null; shopSlot = null;
    const activities = parkActivities(layout);
    if (activities) {
      for (const kind of ['arcade', 'picker'] as const) {
        const spot = activities[kind];
        const at = toWorld(spot.x + spot.w / 2, spot.y + spot.h * 0.8);
        const cabinet = kind === 'arcade' ? createArcadeCabinet() : createPickerCabinet();
        cabinet.group.position.set(at.x, 0.1, at.z);
        cabinet.group.rotation.y = -0.12;
        cabinet.group.scale.setScalar(spot.w / 8);
        world.add(cabinet.group);
        block(at.x, at.z, spot.w / 2, spot.w / 3);
        if (kind === 'arcade') { arcade = cabinet.group; arcadeSlot = cabinet.playElement; }
        else { picker = cabinet.group; pickerSlot = cabinet.playElement; }
      }
      const spot = activities.shop;
      const at = toWorld(spot.x + spot.w / 2, spot.y + spot.h * 0.8);
      const market = createMarketStall();
      market.group.position.set(at.x, 0.1, at.z);
      market.group.rotation.y = -0.12;
      market.group.scale.setScalar(spot.w / 8);
      world.add(market.group);
      block(at.x, at.z, spot.w / 2, spot.w / 3);
      stall = market.group;
      shopSlot = market.linkElement;
    }

    // The office cat starts by the plant in the main office, or where it was before the town
    // was rebuilt, and wanders that room's floor (see "The office cat" below).
    catArea = null;
    catGoal = null;
    const catSpot = petSpot(layout, places);
    const catZone = catSpot && layout.zones.find((z) => z.id === catSpot.zoneId);
    if (catSpot && catZone) {
      officeCat ??= createOfficeCat(CAT_SIZE);
      catZoneId = catZone.id;
      catArea = wanderArea(catZone, 1);
      const start = toWorld(catSpot.x, catSpot.y - catSpot.size * 0.3);
      const at = catAt && contains(catArea, catAt) ? catAt : clampTo(catArea, start);
      officeCat.group.position.set(at.x, 1, at.z);
      officeCat.group.visible = Boolean(pet);
      if (pet) officeCat.set(pet);
      world.add(officeCat.group);
      catWaitUntil = 0;
      catLabelScale = 0;
    } else if (officeCat) {
      const gone = new THREE.Group();
      gone.add(officeCat.group);
      disposeGroup(gone);
      officeCat = null;
    }

    // The notice board stands at the back of its spot, facing the camera, lit after dark.
    noticeBoard = null;
    const spot = noticeBoardSpot(layout);
    if (spot) {
      const at = toWorld(spot.x + spot.w / 2, spot.y + spot.h * 0.75);
      noticeBoard = createNoticeBoard();
      noticeBoard.group.position.set(at.x, 1, at.z);
      noticeBoard.group.scale.setScalar(spot.w / 10.5);
      world.add(noticeBoard.group);
      block(at.x, at.z, spot.w / 2, 1);
      addNightLight(world, at.x, 9, at.z + 5, { strength: 1.6, distance: 14 });
      drawBoard(0);
    }

    buildPresets();
    applyNightLights();
  }

  // Shows or hides someone's ballot. One that goes away while the map is open pops.
  function markBallot(c: Character, animate: boolean) {
    const on = voteMarks?.waiting.has(c.username) ?? false;
    if (on === c.ballotOn) return;
    c.ballotOn = on;
    if (on) {
      c.ballotPopAt = -1;
      c.ballot.material.opacity = 1;
      c.ballot.visible = true;
    } else if (animate && !reducedMotion && c.ballot.visible) {
      c.ballotPopAt = performance.now() / 1000;
    } else {
      c.ballot.visible = false;
    }
  }

  // Plays a reaction on top of whatever someone is doing: hops, a wiggle, and 🙌 or 👏.
  function animateReaction(c: Character, time: number) {
    const r = c.reaction;
    if (!r) return;
    const t = time - r.start;
    if (time >= r.end) {
      c.reaction = null;
      c.inner.rotation.z = 0;
      if (c.emoji) c.emoji.visible = false;
      return;
    }
    if (r.kind === 'cheer') c.inner.position.y += hopHeight(t % 0.5, 0.5, 1.1);
    else if (r.kind === 'clap') c.inner.rotation.z = Math.sin(t * 22) * 0.1;
    else c.inner.position.y += hopHeight(t, 0.6);
    if (c.emoji) c.emoji.position.y = 2.9 + Math.min(t * 2, 0.5);
  }

  function confettiAt(position: THREE.Vector3, time: number) {
    const positions = new Float32Array(CONFETTI_PIECES * 3);
    const colours = new Float32Array(CONFETTI_PIECES * 3);
    const speeds: number[] = [];
    const colour = new THREE.Color();
    for (let i = 0; i < CONFETTI_PIECES; i++) {
      const angle = (i / CONFETTI_PIECES) * Math.PI * 2;
      const out = 3 + (i % 4);
      speeds.push(Math.cos(angle) * out, 7 + (i % 3) * 2, Math.sin(angle) * out);
      positions.set([position.x, position.y + 2.5, position.z], i * 3);
      colour.set(CONFETTI_COLOURS[i % CONFETTI_COLOURS.length]!);
      colours.set([colour.r, colour.g, colour.b], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.7, vertexColors: true, transparent: true }));
    scene.add(points);
    bursts.push({ points, speeds, start: time, end: time + 1.5 });
  }

  /** Hearts that float up from a place, one after another. */
  function heartsAt(position: THREE.Vector3, count: number, time: number, gap = 0.12) {
    for (let i = 0; i < count; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartMap, transparent: true, depthWrite: false, opacity: 0 }));
      sprite.scale.setScalar(0.9 + Math.random() * 0.9);
      scene.add(sprite);
      const spread = count > 1 ? 2.4 : 0;
      hearts.push({
        sprite,
        start: time + i * gap,
        x: position.x + (Math.random() - 0.5) * spread,
        y: position.y + 2.2,
        z: position.z + (Math.random() - 0.5) * spread + 0.6,
        drift: (Math.random() - 0.5) * 2,
      });
    }
  }

  function animateHearts(time: number) {
    hearts = hearts.filter(({ sprite, start, x, y, z, drift }) => {
      const t = (time - start) / 1.6;
      if (t >= 1) {
        scene.remove(sprite);
        sprite.material.dispose();
        return false;
      }
      if (t >= 0) {
        sprite.position.set(x + drift * t, y + t * 4, z);
        sprite.material.opacity = Math.min(1, t * 6, (1 - t) * 2);
      }
      return true;
    });
  }

  // Plays the shop animation someone owns when their next turn comes, while they stand still.
  function animateEmote(c: Character, time: number) {
    if (c.emote) {
      if (c.mode !== 'idle' || c.opacity < 0.99 || !c.emote.animate(time)) endEmote(c);
      return;
    }
    const turn = emoteTurn(c.username, Date.now());
    if (turn === c.emoteTurn) return;
    const anim = animOf(c.user.wear);
    // Busy now: they play it as soon as they stand still again.
    if (anim && (c.mode !== 'idle' || c.reaction || c.smittenUntil >= 0)) return;
    c.emoteTurn = turn;
    if (!anim || c.opacity < 0.99 || c.targetOpacity < 1) return;
    c.emote = startEmote(anim, c.group, c.inner, c.username, emoteTextures, time);
  }

  // Heart eyes while the cat rolls over for them or cuddles up, with hops for the first. Their own
  // look comes back after.
  function smitten(c: Character, until: number, hops: boolean) {
    redecorate(c, { ...c.user, wear: { ...c.user.wear, eyes: 'eyes.heart' } }, c.designKey);
    c.smittenUntil = until;
    c.smittenHops = hops;
  }

  function animateBursts(dt: number, time: number) {
    bursts = bursts.filter((burst) => {
      const done = time >= burst.end;
      if (done) {
        scene.remove(burst.points);
        burst.points.geometry.dispose();
        (burst.points.material as THREE.Material).dispose();
        return false;
      }
      const position = burst.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < CONFETTI_PIECES; i++) {
        burst.speeds[i * 3 + 1]! -= 14 * dt;
        position.setXYZ(i, position.getX(i) + burst.speeds[i * 3]! * dt, position.getY(i) + burst.speeds[i * 3 + 1]! * dt, position.getZ(i) + burst.speeds[i * 3 + 2]! * dt);
      }
      position.needsUpdate = true;
      (burst.points.material as THREE.PointsMaterial).opacity = 1 - (time - burst.start) / (burst.end - burst.start);
      return true;
    });
  }

  function animateVoteMarks(time: number) {
    for (const c of characters.values()) {
      if (!c.ballot.visible) continue;
      if (c.ballotPopAt >= 0) {
        const t = (time - c.ballotPopAt) / BALLOT_POP_S;
        c.ballot.scale.setScalar(1.1 * (1 + t));
        c.ballot.material.opacity = Math.max(0, 1 - t);
        if (t >= 1) {
          c.ballot.visible = false;
          c.ballotPopAt = -1;
        }
        continue;
      }
      c.ballot.scale.setScalar(1.1);
      c.ballot.position.y = 2.9 + (reducedMotion ? 0 : Math.sin(time * 2.4 + c.phase) * 0.15);
    }

    if (!blimp.group.visible) return;
    // A slow, flat loop behind the town, so the banner mostly faces the camera. It flies
    // lower in fog so the banner stays readable. Without motion it waits at the back, facing us.
    const angle = reducedMotion ? -Math.PI / 2 : time * 0.05;
    const rx = layout.width * 0.36;
    const rz = layout.height * 0.12;
    const height = weather.fog > 0 ? 11 : 16;
    blimp.group.position.set(Math.cos(angle) * rx, height + (reducedMotion ? 0 : Math.sin(time * 0.7) * 0.4), Math.sin(angle) * rz - layout.height * 0.05);
    blimp.group.rotation.y = Math.atan2(-Math.cos(angle) * rz, -Math.sin(angle) * rx);
  }

  function drawBoard(time: number) {
    if (!noticeBoard) return;
    const pulse = reducedMotion ? 0 : (Math.sin(time * 3.5) + 1) / 2;
    const board = boardNotes(votes, new Date());
    noticeBoard.draw(board, pulse);
    boardDrawnAt = time;
    boardPulsing = !reducedMotion && board.notes.some((n) => n.urgent);
  }

  function buildDesks(users: readonly TeamUser[]) {
    disposeGroup(desks);
    deskBoxes = new Map();
    for (const [username, seat] of layout.seats) {
      if (seat.zone.kind !== 'office') continue;
      const { x, z } = toWorld(seat.x, seat.y);
      const size = deskSize(seat.cell);
      deskBoxes.set(username, box(x - 1.7 * size, z + 1.65 * size, 3.4 * size, 1.4 * size));
      const user = users.find((u) => u.username === username);
      const desk = createDesk({ mesh }, user && deskWear(user, places));
      desk.position.set(x, 1, z);
      desk.scale.setScalar(size);
      desks.add(desk);
    }
  }

  // Scales furniture and people down when a room gets crowded.
  function deskSize(cell: number): number {
    return Math.max(0.9, Math.min(cell / 7, 1.5));
  }

  function disposeGroup(group: THREE.Group) {
    for (const child of [...group.children]) {
      group.remove(child);
      // Trees are groups of their own, so look inside everything.
      child.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          // Tiled floors have their own material and texture; the rest are shared. A textured
          // material kept for the next build (the Tết look's) is marked sharedMaterial: freeing it
          // would make three.js upload it and compile its shader again after every rebuild.
          const material = node.material as THREE.MeshToonMaterial;
          if ((material.map && !node.userData.sharedMaterial) || node.userData.ownedMaterial) {
            material.map?.dispose();
            material.dispose();
          }
        }
        if (node instanceof CSS2DObject) node.element.remove();
      });
    }
  }

  // ---- Characters -------------------------------------------------------

  const buildBody = createCharacterBuilder({ ramp, mat, mesh });

  // A new fund standing, or a birthday starting or ending, redraws the body too.
  const designKeyOf = (user: TeamUser) => JSON.stringify([user.look, userFundTier(user), user.celebration ?? null, user.wear ?? null]);
  // The name tag sits above a fund rain cloud or a party hat, so they stay in sight.
  const labelHeight = (user: TeamUser) => (user.celebration ? 4.6 : fundArt(userFundTier(user)).cloud ? 4.3 : headroom(user.wear));

  function createCharacter(user: TeamUser, phase: number): Character {
    const group = new THREE.Group();
    const inner = new THREE.Group();
    group.add(inner);
    const bodyMaterial = buildBody(inner, user);

    // CSS2DRenderer owns the anchor's transform, so this inner element can scale.
    const labelElement = document.createElement('div');
    Object.assign(labelElement.style, { display: 'flex', justifyContent: 'center', transformOrigin: '50% 100%' });
    const anchor = document.createElement('div');
    anchor.append(labelElement);
    const label = new CSS2DObject(anchor);
    label.position.set(0, labelHeight(user), 0);
    label.center.set(0.5, 1);
    group.add(label);
    const umbrella = makeUmbrella(umbrellaColour(user.username));
    group.add(umbrella);
    const ballot = new THREE.Sprite(new THREE.SpriteMaterial({ map: ballotMap, transparent: true, depthWrite: false }));
    ballot.position.set(1.7, 2.9, 0);
    ballot.visible = false;
    group.add(ballot);
    scene.add(group);

    return {
      umbrella,
      ballot,
      ballotOn: false,
      ballotPopAt: -1,
      reaction: null,
      emoji: null,
      user,
      emote: null,
      emoteTurn: emoteTurn(user.username, Date.now()),
      smittenUntil: -1,
      smittenHops: false,
      username: user.username,
      designKey: designKeyOf(user),
      bodyMaterial,
      group,
      inner,
      label,
      labelElement,
      phase,
      seat: new THREE.Vector3(),
      goal: new THREE.Vector3(),
      zoneId: '',
      zoneKind: 'lobby',
      area: null,
      mode: 'idle',
      goingHome: true,
      stopsLeft: 0,
      waitUntil: 0,
      closest: Infinity,
      closerAt: 0,
      placed: false,
      held: false,
      trafficDodge: null,
      opacity: 1,
      targetOpacity: 1,
      scale: 1,
      cell: 10,
      labelScale: 0,
    };
  }

  function endEmote(character: Character) {
    character.emote?.end();
    character.emote = null;
  }

  function clearBody(character: Character) {
    endEmote(character);
    character.inner.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      (node.userData.fadeMaterial as THREE.Material | undefined)?.dispose();
    });
    character.bodyMaterial.dispose();
    character.inner.clear();
  }

  function destroyCharacter(character: Character) {
    scene.remove(character.group);
    character.ballot.material.dispose();
    character.emoji?.material.dispose();
    character.label.element.remove();
    clearBody(character);
    character.umbrella.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      (node.userData.fadeMaterial as THREE.Material | undefined)?.dispose();
    });
  }

  // Someone saved a new look, so swap it in without moving them.
  function redecorate(character: Character, user: TeamUser, designKey: string) {
    clearBody(character);
    character.bodyMaterial = buildBody(character.inner, user);
    character.designKey = designKey;
    character.label.position.y = labelHeight(user);
    if (character.opacity < 1) setOpacity(character, character.opacity);
  }

  function setOpacity(character: Character, value: number) {
    character.opacity = value;
    character.group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if (!node.userData.fadeMaterial) {
        node.userData.solidMaterial = node.material;
        node.userData.fadeMaterial = (node.material as THREE.Material).clone();
      }
      // Some parts are see-through to begin with (a painted face, the glow under an aura).
      const own = node.userData.solidMaterial as THREE.Material;
      const material = node.userData.fadeMaterial as THREE.Material;
      node.material = material;
      material.transparent = own.transparent || value < 1;
      material.opacity = own.opacity * value;
      material.depthWrite = own.depthWrite && value >= 1;
    });
    fadeWear(character.inner, value);
  }

  // ---- Camera -----------------------------------------------------------

  // How far back the camera must sit for an area of this size to fit on screen.
  function fitDistance(w: number, h: number, tilt: number, near = 0): number {
    const span = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return Math.max(w / (span * camera.aspect) + near, (h * tilt) / span);
  }

  function buildPresets() {
    const all = { w: layout.width + 8, h: layout.height + 8 };
    presets = [
      { id: 'overview', name: 'Overview', target: [0, 0, 1], ...all, direction: [0, 0.76, 0.64], tilt: portraitLayout ? 1.15 : 0.86 },
      { id: 'top', name: 'From above', target: [0, 0, 0], ...all, direction: [0, 1, 0.001], tilt: 1.12 },
    ];
    if (layout.park) {
      const park = layout.park;
      const center = toWorld(park.x + park.w / 2, park.y + park.h / 2);
      presets.push({ id: 'park', name: 'Park', target: [center.x, 4, center.z], w: park.w + 18, h: park.h + 24, direction: [0, 0.76, 0.64], tilt: 0.9 });
    }
    for (const z of layout.zones) {
      if (z.kind === 'lobby') continue;
      const c = zoneCenter(z);
      // The street spans the whole map, so its view frames the middle where people stroll.
      const viewWidth = z.kind === 'street' ? z.w * 0.7 : z.w + 6;
      const direction: Vec3 = [0, 0.6, 0.8];
      // A room's front corners (an office's plant, or its mai tree at Tết) stay in view.
      const near = z.kind === 'street' ? 0 : (z.h / 2) * direction[2];
      presets.push({ id: z.id, name: z.name, target: [c.x, 0, c.z], w: viewWidth, h: z.h + 6, direction, tilt: 0.85, near });
    }
    reportCamera();
  }

  // In a room's own view the other rooms' name tabs step aside, so none covers this room's front
  // corners (the mai tree, the plant), as the tab of the room in front does on a phone. They
  // come back when the camera is moved or another view is picked.
  function showZoneLabels() {
    const room = activePreset && layout.zones.some((z) => z.id === activePreset) ? activePreset : null;
    for (const [id, label] of zoneLabels) label.style.visibility = room && id !== room ? 'hidden' : '';
  }

  function reportCamera() {
    showZoneLabels();
    onCamera({ presets: presets.map(({ id, name }) => ({ id, name })), active: activePreset });
  }

  let tween: Tween | null = null;

  function flyTo(targetVec: THREE.Vector3, positionVec: THREE.Vector3, immediate = false) {
    // Clears leftover momentum from a drag, which would otherwise skew the landing.
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;

    if (immediate || reducedMotion) {
      controls.target.copy(targetVec);
      camera.position.copy(positionVec);
      tween = null;
      controls.update();
      return;
    }
    tween = {
      fromTarget: controls.target.clone(),
      fromPosition: camera.position.clone(),
      toTarget: targetVec,
      toPosition: positionVec,
      startedAt: performance.now(),
    };
  }

  function applyPreset(id: string, immediate = false) {
    const preset = presets.find((p) => p.id === id) ?? presets[0];
    if (!preset) return;
    activePreset = preset.id;
    const target = new THREE.Vector3(...preset.target);
    const direction = new THREE.Vector3(...preset.direction).normalize();
    const distance = fitDistance(preset.w, preset.h, preset.tilt, preset.near);
    // A tall town needs more distance than the old landscape-only orbit limit allowed.
    const overview = presets[0]!;
    const overviewDistance = fitDistance(overview.w, overview.h, overview.tilt);
    controls.maxDistance = Math.max(230, overviewDistance * 1.5, distance * 1.25);
    camera.far = controls.maxDistance + Math.hypot(layout.width, layout.height);
    camera.updateProjectionMatrix();
    const position = target.clone().addScaledVector(direction, distance);
    flyTo(target, position, immediate);
    reportCamera();
  }

  controls.addEventListener('start', () => {
    tween = null;
    activePreset = null;
    reportCamera();
  });

  // ---- Clicking characters ----------------------------------------------

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downAt: { x: number; y: number } | null = null;

  function onPointerDown(e: PointerEvent) {
    downAt = { x: e.clientX, y: e.clientY };
  }

  /** What a click at this point would open, by the same rules for clicks and the hover cursor. */
  function clickableAt(clientX: number, clientY: number): THREE.Intersection | undefined {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const meshes: THREE.Object3D[] = [...characters.values()].map((c) => c.group);
    if (arcade) meshes.push(arcade);
    if (picker) meshes.push(picker);
    if (stall) meshes.push(stall);
    if (tower) meshes.push(tower.group);
    meshes.push(presents.group);
    if (noticeBoard) meshes.push(noticeBoard.group);
    if (officeCat?.group.visible) meshes.push(officeCat.group);
    if (blimp.group.visible) meshes.push(blimp.group);
    if (maiProxy) meshes.push(maiProxy);
    const hits = raycaster.intersectObjects(meshes, true);
    const hit = hits.find(
      (h) => h.object.userData.username || h.object.userData.pet || h.object.userData.arcade || h.object.userData.picker || h.object.userData.marketStall || h.object.userData.clockTower || h.object.userData.present || h.object.userData.noticeBoard || h.object.userData.resultBanner || h.object.userData.maiTree,
    );
    // The tree's click shape is a big invisible cone round the crown: someone seen through it wins.
    if (hit?.object.userData.maiTree) return hits.find((h) => h.object.userData.username || h.object.userData.pet) ?? hit;
    return hit;
  }

  function onPointerUp(e: PointerEvent) {
    if (e.button !== 0 || !downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return;
    const hit = clickableAt(e.clientX, e.clientY);
    if (hit?.object.userData.maiTree && maiSlot) {
      onMai(maiSlot.querySelector<HTMLElement>('[data-mai-tree]') ?? maiSlot);
      return;
    }
    if (hit?.object.userData.resultBanner && voteMarks?.result) {
      onLink(voteLink(voteMarks.result.vote.id));
      return;
    }
    if (hit?.object.userData.noticeBoard && noticeBoard) {
      onLink(hit.object.userData.noticeFace && hit.uv ? noticeBoard.linkAt(hit.uv) : '/vote');
      return;
    }
    if (hit?.object.userData.present) {
      onPresent();
      return;
    }
    if (hit?.object.userData.clockTower) {
      onTower();
      return;
    }
    if (hit?.object.userData.marketStall) {
      onLink('/shop');
      return;
    }
    if (hit?.object.userData.picker && pickerSlot) {
      const control = pickerSlot.querySelector<HTMLButtonElement>('[data-picker-play]');
      if (control && !control.disabled) onPicker(control);
      return;
    }
    if (hit?.object.userData.pet && officeCat) {
      onCallCat(officeCat.slot.querySelector<HTMLElement>('[data-office-cat]') ?? officeCat.slot);
      return;
    }
    if (hit?.object.userData.arcade && arcadeSlot) {
      onArcade(arcadeSlot.querySelector<HTMLElement>('[data-arcade-play]') ?? arcadeSlot);
      return;
    }
    const username = hit?.object.userData.username as string | undefined;
    const character = username ? characters.get(username) : undefined;
    if (username && character) onPick(username, character.labelElement);
  }

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  // A pointer cursor over anything a click opens (people, the cat, the tree, the cabinets, the
  // board), so the 3D map says what is clickable as the 2D one does. Looked up at most every
  // 100 ms, and not while a button is down (turning the camera, or dragging yourself).
  let hoverAt = 0;
  function onHover(e: PointerEvent) {
    if (e.buttons || hold || e.timeStamp - hoverAt < 100) return;
    hoverAt = e.timeStamp;
    renderer.domElement.style.cursor = clickableAt(e.clientX, e.clientY) ? 'pointer' : '';
  }
  renderer.domElement.addEventListener('pointermove', onHover);
  renderer.domElement.addEventListener('pointerleave', () => {
    renderer.domElement.style.cursor = '';
  });

  // ---- Dragging yourself to another room ----------------------------------
  // The person logged in on this browser can pick up their own character, by its body
  // or its name, and drop it on another room. This listens before the camera controls,
  // so dragging yourself doesn't turn the camera.

  let mover: string | null = null;
  let hold: { character: Character; pointerId: number; x: number; y: number; moved: boolean } | null = null;
  let dropZone: string | null = null;
  // Characters stand on y = 1.
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1);
  const floorPoint = new THREE.Vector3();
  const HELD_LIFT = 1.2;

  function aim(e: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
  }

  function showDropZone(id: string | null) {
    if (id === dropZone) return;
    if (dropZone) delete zoneLabels.get(dropZone)?.dataset.dropTarget;
    dropZone = id;
    const label = id ? zoneLabels.get(id) : undefined;
    if (label) label.dataset.dropTarget = '';
  }

  // The floor under the pointer, in layout units, kept on the map.
  function layoutPointAt(e: PointerEvent): { x: number; y: number } | null {
    aim(e);
    if (!raycaster.ray.intersectPlane(floor, floorPoint)) return null;
    return {
      x: THREE.MathUtils.clamp(floorPoint.x + center.x, 0, layout.width),
      y: THREE.MathUtils.clamp(floorPoint.z + center.z, 0, layout.height),
    };
  }

  function onHoldStart(e: PointerEvent) {
    const character = mover ? characters.get(mover) : undefined;
    if (!character || hold || e.button !== 0 || !(e.target instanceof Node)) return;
    const onCanvas = e.target === renderer.domElement;
    if (onCanvas) {
      aim(e);
      if (!raycaster.intersectObject(character.group, true).some((h) => h.object.userData.username)) return;
    } else if (!character.labelElement.contains(e.target)) {
      return;
    }
    e.stopPropagation();
    hold = { character, pointerId: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    // A press that doesn't move is still a click, which opens their card.
    if (onCanvas) downAt = { x: e.clientX, y: e.clientY };
  }

  function onHoldMove(e: PointerEvent) {
    if (!hold || hold.pointerId !== e.pointerId) return;
    const { character } = hold;
    if (!hold.moved) {
      if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < DRAG_START_PX) return;
      hold.moved = true;
      character.held = true;
      character.trafficDodge = null;
      root.setPointerCapture(e.pointerId);
      tween = null;
    }
    const point = layoutPointAt(e);
    if (!point) return;
    const { x, z } = toWorld(point.x, point.y);
    character.group.position.set(x, 1 + HELD_LIFT, z);
    const zone = zoneAt(layout, point.x, point.y);
    showDropZone(zone && zone.id !== character.zoneId ? zone.id : null);
  }

  function onHoldEnd(e: PointerEvent) {
    if (!hold || hold.pointerId !== e.pointerId) return;
    const { character, moved } = hold;
    hold = null;
    if (!moved) return;
    const point = e.type === 'pointerup' ? layoutPointAt(e) : null;
    letGo(character);
    const place = point ? dropPlace(layout, character.username, point.x, point.y) : undefined;
    if (place !== undefined) onMove(place);
  }

  // Back to their own spot. A drop on another room moves the spot itself.
  function letGo(character: Character) {
    showDropZone(null);
    character.held = false;
    character.inner.rotation.z = 0;
    character.group.position.y = 1;
    character.goal.copy(character.seat);
    character.goingHome = true;
    if (reducedMotion) {
      character.group.position.copy(character.seat);
      character.mode = 'idle';
    } else {
      character.mode = 'travel';
    }
  }

  // Lets the page style the mover's name as something to grab.
  function markMover() {
    const label = mover ? characters.get(mover)?.labelElement : undefined;
    if (label) label.dataset.mover = '';
  }

  root.addEventListener('pointerdown', onHoldStart, { capture: true });
  root.addEventListener('pointermove', onHoldMove);
  root.addEventListener('pointerup', onHoldEnd);
  root.addEventListener('pointercancel', onHoldEnd);

  // ---- Applying data ----------------------------------------------------

  function apply(state: TeamState, isDimmed: (user: TeamUser) => boolean): SceneLabels {
    const portrait = root.clientHeight > 0 && root.clientWidth / root.clientHeight < 0.95;
    const reflow = portrait !== portraitLayout;
    portraitLayout = portrait;
    places = state.places;
    layout = computeLayout(state.places, state.users, { portrait, keepCorner: tet });

    // Rooms change size with their people, which means rebuilding the town.
    const attendance = officeAssembly(state);
    assembledOffices = new Set(attendance.unlocked ? attendance.members.map(user=>user.place!) : []);
    const key = layout.zones.map((z) => [z.id, z.name, z.x, z.y, z.w, z.h].join()).join(';') + ':' + [...assembledOffices].sort().join(',') + ':' + season + ':' + towerOn;
    const isFirstBuild = !buildKey;
    if (key !== buildKey) {
      buildKey = key;
      buildWorld();
    }
    planPresents();
    if (isFirstBuild || reflow) applyPreset(activePreset ?? 'overview', true);

    const nextDeskKey = [...layout.seats.entries()].map(([u, s]) => `${u}:${s.x}:${s.y}:${s.zone.kind}`).join() + JSON.stringify(state.users.map((u) => Object.values(deskOf(deskWear(u, places)))));
    if (nextDeskKey !== deskKey) {
      deskKey = nextDeskKey;
      buildDesks(state.users);
    }

    const now = performance.now() / 1000;
    const seen = new Set<string>();
    let changed = false;
    state.users.forEach((user, i) => {
      const seat = layout.seats.get(user.username);
      if (!seat) return;
      seen.add(user.username);
      let character = characters.get(user.username);
      if (!character) {
        character = createCharacter(user, i * 0.7);
        characters.set(user.username, character);
        markBallot(character, false);
        changed = true;
      }
      const designKey = designKeyOf(user);
      character.user = user;
      if (designKey !== character.designKey) redecorate(character, user, designKey);
      const { x, z } = toWorld(seat.x, seat.y);
      const seatMoved = character.seat.distanceTo(new THREE.Vector3(x, 1, z)) > 0.05;
      const changedRoom = character.zoneId !== seat.zone.id;
      character.seat.set(x, 1, z);
      character.zoneId = seat.zone.id;
      character.zoneKind = seat.zone.kind;
      character.scale = deskSize(seat.cell);
      character.cell = seat.cell;
      if (changedRoom || seatMoved || reflow) character.trafficDodge = null;
      character.area = seat.cell >= CROWDED_CELL ? wanderArea(seat.zone, character.scale) : null;
      character.targetOpacity = isDimmed(user) ? 0.22 : 1;
      // Someone being dragged stays under the pointer, and heads to their spot when let go.
      if (character.held) return;
      if (!character.placed || reducedMotion || reflow) {
        character.group.position.copy(character.seat);
        character.goal.copy(character.seat);
        character.mode = 'idle';
        character.goingHome = true;
        // Spread out when people first set off, so they don't all move at once.
        character.waitUntil = now + Math.random() * restAtSeat(character);
        character.placed = true;
      } else if (changedRoom || (character.goingHome && seatMoved) || !character.area || !contains(character.area, character.goal)) {
        // Moved room, or the room changed shape: hurry to the new spot, as before.
        character.goal.copy(character.seat);
        character.goingHome = true;
        if (character.group.position.distanceTo(character.seat) > 0.05) character.mode = 'travel';
      }
    });

    for (const [username, character] of characters) {
      if (!seen.has(username)) {
        destroyCharacter(character);
        characters.delete(username);
        changed = true;
      }
    }

    // A new map only when people come or go, so React re-renders just for that.
    if (changed) labelElements = new Map([...characters].map(([username, c]) => [username, c.labelElement]));
    markMover();

    const zones = layout.zones.flatMap(({ id, name, count }) => {
      const element = zoneLabels.get(id);
      return element ? [{ id, name, count, element }] : [];
    });
    return { people: labelElements, zones, arcade: arcadeSlot, picker: pickerSlot, shop: shopSlot, board: noticeBoard?.slot ?? null, pet: officeCat?.slot ?? null, mai: maiSlot, tower: tower?.slot ?? null, wishBubble: bubbleSlot };
  }

  // ---- Animation --------------------------------------------------------

  function animate(dt: number, time: number) {
    if (tween) {
      // Based on real time, so a slow machine lands on schedule with fewer frames.
      const t = Math.min(1, (performance.now() - tween.startedAt) / 900);
      const k = t * t * (3 - 2 * t);
      controls.target.lerpVectors(tween.fromTarget, tween.toTarget, k);
      camera.position.lerpVectors(tween.fromPosition, tween.toPosition, k);
      if (t >= 1) tween = null;
    }
    controls.update();

    // Notes count down every half minute; ones in their last hour pulse.
    if (time - boardDrawnAt > (boardPulsing ? 0.1 : 30)) drawBoard(time);
    animateVoteMarks(time);
    animateBursts(dt, time);
    animateHearts(time);
    animateCat(dt, time);
    animateChristmas(time);
    animateNewYear(time);
    if (tet) {
      animateMaiTree(maiLook, time, lampLevel, reducedMotion);
      animateTetTown(townLook, lampLevel);
    }
    // Fireworks after dark on the fireworks days; step hides the show at level 0.
    fireworks.step(time, hasFireworks(season) ? fireworkLevel : 0, reducedMotion);
    maiCards?.animate(time, reducedMotion);

    if (road) {
      const people = [...characters.values()].filter(c => !c.held).map(c => ({
        x: c.group.position.x, z: c.group.position.z, radius: bodyRadius(c),
      }));
      if (!reducedMotion) traffic = stepTraffic(traffic, road, dt, people);
      trafficModels.update(reducedMotion ? parkedTraffic(road) : traffic.cars, trafficDaylight, road);
    }

    if (!reducedMotion) for (const desk of desks.children) animateWear(desk, time);

    for (const c of characters.values()) {
      const { group, inner } = c;
      const size = c.scale;
      group.scale.setScalar(size);

      const labelScale = labelScaleAt(group.position, c.cell);
      if (labelScale !== c.labelScale) {
        c.labelScale = labelScale;
        c.labelElement.style.transform = `scale(${labelScale})`;
      }

      if (c.held || hold?.character === c) {
        endEmote(c);
        // Wriggles while picked up. Nothing else moves them until they're let go.
        inner.position.y = 0;
        if (c.held && !reducedMotion) inner.rotation.z = Math.sin(time * 12) * 0.12;
      } else {
        const dodging = dodgeTraffic(c, dt, time);
        if (!dodging && !c.emote && c.username !== catVisit && c.username !== catGreets && c.username !== catCaller && c.mode === 'idle' && time >= c.waitUntil && wandering && c.area && !reducedMotion) setOff(c, time);

        if (dodging) {
          inner.position.y = Math.abs(Math.sin(time * 11 + c.phase)) * 0.35;
          inner.scale.setScalar(1);
        } else if (c.mode === 'idle') {
          // Standing still: turn to face the camera and breathe.
          inner.position.y = 0;
          inner.rotation.y += shortestAngle(-inner.rotation.y) * Math.min(1, dt * 4);
          if (!reducedMotion) {
            const breathe = Math.sin(time * 2.2 + c.phase) * 0.025;
            inner.scale.set(1 + breathe, 1 - breathe, 1 + breathe);
          }
        } else {
          walk(c, dt, time);
        }
        animateReaction(c, time);
        if (c.smittenUntil >= 0) {
          if (time >= c.smittenUntil) {
            c.smittenUntil = -1;
            redecorate(c, c.user, designKeyOf(c.user));
          } else if (c.smittenHops && c.mode === 'idle') inner.position.y += hopHeight(time % 0.6, 0.6, 0.9);
        }
        if (dodging) endEmote(c);
        else if (!reducedMotion) animateEmote(c, time);
        else endEmote(c);
      }
      if (!reducedMotion) animateWear(inner, time);

      if (Math.abs(c.opacity - c.targetOpacity) > 0.005) {
        setOpacity(c, c.opacity + (c.targetOpacity - c.opacity) * Math.min(1, dt * 8));
      }
    }
  }

  // Sidesteps also work for idle people and crowded streets where wandering is off.
  function dodgeTraffic(c: Character, dt: number, time: number): boolean {
    if (!road || reducedMotion) return false;
    const position = c.group.position;
    const result = stepTrafficDodge({ x: position.x, z: position.z, radius: bodyRadius(c) }, c.trafficDodge, road, traffic.cars, dt);
    if (!result) return false;
    c.trafficDodge = result.dodge;
    const next = result.position;
    const facing = Math.atan2(next.x - position.x, next.z - position.z);
    if (Math.hypot(next.x - position.x, next.z - position.z) > 0.001)
      c.inner.rotation.y += shortestAngle(facing - c.inner.rotation.y) * Math.min(1, dt * 10);
    position.x = next.x;
    position.z = next.z;
    // A dodge isn't a failed wander; don't trigger the stuck timer while waiting.
    c.closerAt = time;
    return true;
  }

  // ---- Wandering ----------------------------------------------------------

  // A room's floor, kept far enough in from its edges that bodies stay inside.
  function wanderArea(z: Zone, scale: number): Box {
    const area = standingArea(z);
    const { x, z: top } = toWorld(area.x, area.y);
    return grow(box(x, top, area.w, area.h), -Math.min(BODY_RADIUS * scale * 0.5, area.w / 4, area.h / 4));
  }

  // People at a desk mostly work, and only now and then get up for a stroll.
  function restAtSeat(c: Character): number {
    return c.zoneKind === 'office' ? 12 + Math.random() * 25 : 3 + Math.random() * 5;
  }

  function bodyRadius(c: Character): number {
    return BODY_RADIUS * c.scale;
  }

  function obstaclesFor(c: Character): Box[] {
    const own = deskBoxes.get(c.username);
    return [...scenery, ...landingBoxes, ...[...deskBoxes.values()].filter((d) => d !== own)];
  }

  function walkTo(c: Character, x: number, z: number, home: boolean, time: number) {
    c.goal.set(x, 1, z);
    c.goingHome = home;
    c.mode = 'walk';
    c.closest = Infinity;
    c.closerAt = time;
  }

  function goHome(c: Character, time: number) {
    walkTo(c, c.seat.x, c.seat.z, true, time);
  }

  // Done standing around: pick the next place to wander to, or head back.
  function setOff(c: Character, time: number) {
    if (!c.area) return;
    if (c.goingHome) c.stopsLeft = c.zoneKind === 'office' ? 1 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 4);
    if (c.stopsLeft <= 0) {
      goHome(c, time);
      return;
    }
    const others = [...characters.values()].filter((o) => o !== c && o.zoneId === c.zoneId).flatMap((o) => [o.group.position, o.goal]);
    const blocked = obstaclesFor(c).map((b) => grow(b, bodyRadius(c)));
    const spot = pickSpot(c.area, c.group.position, others, blocked);
    if (!spot) {
      c.waitUntil = time + 2;
      return;
    }
    c.stopsLeft -= 1;
    walkTo(c, spot.x, spot.z, false, time);
  }

  function arrive(c: Character, time: number) {
    c.mode = 'idle';
    c.waitUntil = time + (c.goingHome ? restAtSeat(c) : 1.5 + Math.random() * 3);
  }

  function walk(c: Character, dt: number, time: number) {
    const { group, inner, goal } = c;
    const position = group.position;
    const distance = Math.hypot(goal.x - position.x, goal.z - position.z);
    const travelling = c.mode === 'travel';
    if (distance <= (travelling ? 0.05 : 0.3)) {
      position.x = goal.x;
      position.z = goal.z;
      arrive(c, time);
      return;
    }

    let direction = { x: (goal.x - position.x) / distance, z: (goal.z - position.z) / distance };
    if (!travelling) {
      const radius = bodyRadius(c);
      direction = steer(position, goal, obstaclesFor(c), radius * 0.9 + 0.3);
      // Step around other people in the same room.
      for (const o of characters.values()) {
        if (o === c || o.zoneId !== c.zoneId) continue;
        const dx = position.x - o.group.position.x;
        const dz = position.z - o.group.position.z;
        const apart = Math.hypot(dx, dz);
        const room = (radius + bodyRadius(o)) * 0.95;
        if (apart > 1e-6 && apart < room) {
          const push = ((room - apart) / room) * 1.5;
          direction = { x: direction.x + (dx / apart) * push, z: direction.z + (dz / apart) * push };
        }
      }
      const length = Math.hypot(direction.x, direction.z) || 1;
      direction = { x: direction.x / length, z: direction.z / length };
    }

    const step = Math.min(distance, (travelling ? WALK_SPEED : WANDER_SPEED) * dt);
    position.x += direction.x * step;
    position.z += direction.z * step;
    if (!travelling && c.area) {
      const inside = clampTo(c.area, position);
      // The seat itself can sit right at the edge of where people wander.
      if (!c.goingHome || distance > 2) {
        position.x = inside.x;
        position.z = inside.z;
      }
    }

    const facing = Math.atan2(direction.x, direction.z);
    inner.rotation.y += shortestAngle(facing - inner.rotation.y) * Math.min(1, dt * (travelling ? 12 : 7));
    inner.position.y = travelling ? Math.abs(Math.sin(time * 11 + c.phase)) * 0.75 : Math.abs(Math.sin(time * 9 + c.phase)) * 0.3;
    inner.scale.set(1, 1, 1);

    // Boxed in by furniture or people: give up on this spot.
    if (!travelling) {
      if (distance < c.closest - 0.5) {
        c.closest = distance;
        c.closerAt = time;
      } else if (time - c.closerAt > STUCK_SECONDS) {
        if (c.goingHome) c.mode = 'travel';
        else goHome(c, time);
      }
    }
  }

  // Shrink labels when neighbours would overlap at the current zoom. The cat's name uses this
  // too, so it is the same size as the names of the people around it.
  function pixelsPerUnitAt(position: THREE.Vector3): number {
    return root.clientHeight / (2 * position.distanceTo(camera.position) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }

  function labelScaleAt(position: THREE.Vector3, cell: number): number {
    return Math.round(Math.max(root.clientWidth < 600 ? 0.42 : 0.55, Math.min((cell * pixelsPerUnitAt(position)) / 104, 1)) * 20) / 20;
  }

  // ---- The office cat ------------------------------------------------------
  // It wanders the main office like people do, using the same rules to pick spots and walk
  // round desks and people. Now and then it trots over to someone in the room, and it hurries
  // over when the person using this browser calls it. It stays put while asleep, when motion is
  // turned down, and while wandering is off unless it is called.

  function catObstacles(): Box[] {
    return [...scenery, ...landingBoxes, ...deskBoxes.values()];
  }

  function nextCatSpot(cat: OfficeCat3D): Point | null {
    const from = cat.group.position;
    const people = [...characters.values()].filter((c) => c.zoneId === catZoneId);
    const blocked = catObstacles().map((b) => grow(b, cat.radius()));
    // It goes to the people it likes more often.
    // Someone walking would be gone by the time it gets there.
    const chosen = catCaller ?? pickVisit(people.filter((c) => c.mode === 'idle' && !c.held).map((c) => c.username), pet?.levels ?? new Map());
    const visit = people.find((c) => c.username === chosen);
    catVisit = null;
    if (visit && catArea) {
      // Stop beside them or in front of them, where the person doesn't hide it from the camera, or
      // else on the side the cat is coming from.
      const p = visit.group.position;
      const away = Math.hypot(from.x - p.x, from.z - p.z) || 1;
      const gap = bodyRadius(visit) + cat.radius() + 0.4;
      const near = Math.sign(from.x - p.x) || 1;
      const sides = [[near, 0.15], [near * 0.7, 0.7], [-near, 0.15], [-near * 0.7, 0.7], [(from.x - p.x) / away, (from.z - p.z) / away]];
      for (const [x, z] of sides) {
        const at = { x: p.x + x! * gap, z: p.z + z! * gap };
        if (!contains(catArea, at) || blocked.some((b) => contains(b, at))) continue;
        catVisit = visit.username;
        return at;
      }
    }
    if (catCaller) return null;
    return catArea && pickSpot(catArea, from, people.map((c) => c.group.position), blocked);
  }

  // The cat reached someone: it greets them if they are still there.
  function greetVisited(cat: OfficeCat3D, time: number) {
    const c = catVisit ? characters.get(catVisit) : undefined;
    catVisit = null;
    if (!c || c.zoneId !== catZoneId) return;
    const position = cat.group.position;
    if (Math.hypot(c.group.position.x - position.x, c.group.position.z - position.z) > bodyRadius(c) + cat.radius() + 2.5) return;
    greet(cat, c, time);
  }

  // Greets someone the way it feels about them, from where it sits.
  function greet(cat: OfficeCat3D, c: Character, time: number) {
    const position = cat.group.position;
    const kind = greetingFor(pet?.levels.get(c.username) ?? 1);
    const { seconds, hearts: count, gap } = GREETINGS[kind];
    catGreets = c.username;
    catGreetUntil = time + seconds;
    cat.setWalking(false);
    cat.greet(kind);
    heartsAt(position, count, time, gap);
    if (c.username === catCaller) {
      catCaller = null;
      catAnswers = true;
      onCatHere();
    }
    if ((kind !== 'roll' && kind !== 'cuddle') || c.zoneId !== catZoneId) return;
    if (kind === 'roll') heartsAt(c.group.position, 6, time);
    // Someone walking off, or in the middle of their own animation, just gets the hearts.
    if (c.mode === 'idle' && !c.emote && !c.held) smitten(c, catGreetUntil, kind === 'roll');
  }

  function stopGreeting(cat: OfficeCat3D) {
    catGreetUntil = -1;
    catGreets = null;
    catAnswers = false;
    cat.greet(null);
  }

  function turnCat(cat: OfficeCat3D, angle: number, dt: number) {
    cat.group.rotation.y += shortestAngle(angle - cat.group.rotation.y) * Math.min(1, dt * 6);
  }

  function animateCat(dt: number, time: number) {
    const cat = officeCat;
    if (!cat?.group.visible) return;
    const position = cat.group.position;
    catAt = { x: position.x, z: position.z };
    // Sized like the names of people in the same room; an empty room uses its biggest seat.
    const cell = [...layout.seats.values()].find((s) => s.zone.id === catZoneId)?.cell ?? CAT_LABEL_CELL;
    const scale = labelScaleAt(position, cell);
    if (scale !== catLabelScale) {
      catLabelScale = scale;
      cat.slot.style.transform = `scale(${scale})`;
    }
    catFur = furLayersFor(CAT_SIZE * STAGE_SCALE[pet?.stage ?? 'cat'] * pixelsPerUnitAt(position), catFur);
    cat.setDetail(catFur);
    if (reducedMotion) cat.still();
    else cat.animate(time);

    if (catCaller && reducedMotion) {
      // It stays where it is, but still says hello.
      catCaller = null;
      onCatHere();
    }
    if (reducedMotion || (!wandering && !catCaller && !catAnswers) || pet?.mood === 'sleeping' || !catArea) {
      catCaller = null;
      catGoal = null;
      catVisit = null;
      cat.setWalking(false);
      if (catGreets) stopGreeting(cat);
      return;
    }
    if (catGreets) {
      const friend = characters.get(catGreets);
      if (friend && time < catGreetUntil) {
        // Half turned to its friend, so its face still shows.
        const to = Math.atan2(friend.group.position.x - position.x, friend.group.position.z - position.z);
        turnCat(cat, to * 0.5, dt);
        return;
      }
      stopGreeting(cat);
    }
    if (!catGoal) {
      // Sitting: turn to face the camera, then set off again after a while.
      cat.setWalking(false);
      turnCat(cat, 0, dt);
      if (time < catWaitUntil) return;
      catGoal = nextCatSpot(cat);
      const caller = catCaller ? characters.get(catCaller) : undefined;
      if (catCaller && !catGoal) {
        // In another room, or with no way to get beside them: it greets them from where it is.
        if (caller) greet(cat, caller, time);
        else catCaller = null;
        return;
      }
      catClosest = Infinity;
      catCloserAt = time;
      if (!catGoal) catWaitUntil = time + 2;
      return;
    }

    const distance = Math.hypot(catGoal.x - position.x, catGoal.z - position.z);
    if (distance < 0.3) {
      catGoal = null;
      catWaitUntil = time + 3 + Math.random() * 6;
      greetVisited(cat, time);
      // Whoever called it moved on meanwhile, so it goes after them.
      if (catCaller) catWaitUntil = time;
      return;
    }
    cat.setWalking(true);
    const radius = cat.radius();
    let direction = steer(position, catGoal, catObstacles(), radius + 0.3);
    for (const c of characters.values()) {
      if (c.zoneId !== catZoneId) continue;
      const dx = position.x - c.group.position.x;
      const dz = position.z - c.group.position.z;
      const apart = Math.hypot(dx, dz);
      const room = (radius + bodyRadius(c)) * 0.95;
      if (apart > 1e-6 && apart < room) {
        const push = ((room - apart) / room) * 1.5;
        direction = { x: direction.x + (dx / apart) * push, z: direction.z + (dz / apart) * push };
      }
    }
    const length = Math.hypot(direction.x, direction.z) || 1;
    direction = { x: direction.x / length, z: direction.z / length };
    const step = Math.min(distance, (catCaller ? CALLED_CAT_SPEED : CAT_SPEED) * dt);
    const inside = clampTo(catArea, { x: position.x + direction.x * step, z: position.z + direction.z * step });
    position.x = inside.x;
    position.z = inside.z;
    turnCat(cat, Math.atan2(direction.x, direction.z), dt * 1.5);

    // Boxed in: give up on this spot and sit for a bit.
    if (distance < catClosest - 0.5) {
      catClosest = distance;
      catCloserAt = time;
    } else if (time - catCloserAt > STUCK_SECONDS) {
      catGoal = null;
      catWaitUntil = time + 2;
      // Close enough to the person it was visiting still counts.
      greetVisited(cat, time);
      const caller = catCaller ? characters.get(catCaller) : undefined;
      if (caller) greet(cat, caller, time);
    }
  }

  function shortestAngle(angle: number): number {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
  }

  let raf = 0;
  let last = 0;
  let lastFrame = 0;

  // requestAnimationFrame stops by itself while the tab is hidden.
  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    if (now - lastFrame < FRAME_MS) return;
    const dt = Math.min((now - last) / 1000 || 0, 0.1);
    last = now;
    lastFrame = now;
    animate(dt, now / 1000);
    animateWeather(now / 1000);
    renderer.render(scene, camera);
    placeWishBubble(now / 1000);
    labels.render(scene, camera);
  }

  // ---- The wish bubble -------------------------------------------------------
  // It goes where the 2D map would put it on this screen: wishBubbleSpot, at the scale the 2D
  // plan would have in this same box, says over the tree or in Main Office's top-right corner.
  // Here that means the top of the crown, or the room's back-right corner above the wall. Its
  // size and width on this screen come from screenWishBubble (lib/tetLook.ts). Each frame it
  // follows its anchor, and it hides while the anchor is off screen or the room is too small for
  // it. Its layer is under the names, so wanderers' names stay on top of it.

  const projected = new THREE.Vector3();
  /** The mai tree's name tag's height on screen, which the bubble's tail stops above. */
  const MAI_TAG_PX = 22;
  function onScreen(point: THREE.Vector3): { x: number; y: number } | null {
    projected.copy(point).project(camera);
    if (projected.z > 1 || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1) return null;
    return { x: ((projected.x + 1) / 2) * root.clientWidth, y: ((1 - projected.y) / 2) * root.clientHeight };
  }

  /** The assembled office's ✦ ring over its back wall, on screen, which the bubble leaves in sight. Null when it isn't there or is off screen. */
  function assemblyRingOnScreen(zone: Zone): { left: number; right: number; top: number; bottom: number } | null {
    if (!assembledOffices.has(zone.id)) return null;
    const c = zoneCenter(zone);
    const r = ASSEMBLY_RING.radius + ASSEMBLY_RING.tube;
    const corners = [[-r, -r], [r, -r], [-r, r], [r, r]].map(([dx, dy]) => onScreen(new THREE.Vector3(c.x + dx!, WALL_H + ASSEMBLY_RING.height + dy!, c.z - zone.h / 2)));
    if (corners.some((p) => !p)) return null;
    const xs = corners.map((p) => p!.x);
    const ys = corners.map((p) => p!.y);
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  }

  /** The bottom of Map3D's camera buttons ([data-camera-bar]), from the top of the scene: the bubble stays below it. */
  function cameraBarBottom(): number {
    const bar = root.parentElement?.querySelector('[data-camera-bar]');
    return bar ? bar.getBoundingClientRect().bottom - root.getBoundingClientRect().top : CAMERA_BAR_PX;
  }

  function pickWishBubble(): WishBubble3D | null {
    const zone = layout.zones.find((z) => z.id === places[0]?.id);
    if (!zone) return null;
    const plan2d = Math.min(root.clientWidth / layout.width, root.clientHeight / layout.height);
    const spot = wishBubbleSpot(layout, places, { pxPerUnit: plan2d, sizes: wishBubblePlanSizes(root.clientWidth), assembled: assembledOffices.has(zone.id) });
    const mode = spot?.mode ?? 'corner';
    // Main Office's width on screen, across its middle.
    const c = toWorld(zone.x + zone.w / 2, zone.y + zone.h / 2);
    const a = onScreen(new THREE.Vector3(c.x - zone.w / 2, 1, c.z));
    const b = onScreen(new THREE.Vector3(c.x + zone.w / 2, 1, c.z));
    if (!a || !b) return null;
    // In the corner it ends at the room's back-right and must stop short of the room's name tab.
    let free = Infinity;
    const corner = mode === 'corner' && bubbleCorner && onScreen(bubbleCorner);
    const tab = zoneLabels.get(zone.id)?.firstElementChild?.getBoundingClientRect();
    if (corner && tab?.width) free = corner.x - (tab.right - root.getBoundingClientRect().left) - 8;
    const sizes = wishBubbleSizes3d(root.clientWidth);
    const ring = assemblyRingOnScreen(zone);
    const bar = cameraBarBottom();
    const home = (mode === 'tree' ? maiTop && onScreen(maiTop) : corner) || null;
    const fitted = screenWishBubble({ mode, room: Math.hypot(b.x - a.x, b.y - a.y), home, free, barBottom: bar, ring, tagPx: MAI_TAG_PX }, sizes);
    if (fitted) return { ...fitted, mode };
    // In the corner, beside a narrow room's name tab there may be no room: then over the tab,
    // as wide as the room's back wall, in the sky under the camera buttons (raisedCornerBubble).
    const back = mode === 'corner' && corner && tab?.width ? onScreen(new THREE.Vector3(c.x - zone.w / 2, WALL_H + 0.6, c.z - zone.h / 2 + 0.3)) : null;
    if (back && corner && tab) {
      const raised = raisedCornerBubble({ corner, backLeftX: back.x, tabTop: tab.top - root.getBoundingClientRect().top, barBottom: bar, ring }, sizes);
      if (raised) return { ...raised, mode, tailX: 0 };
    }
    return null;
  }

  // Tells the page when the bubble comes into sight or goes, so the side panel can stand in for
  // it. Unknown at first, so the first state is told too: a view where it never fits must say so.
  let bubbleVisible: boolean | null = null;
  function showBubble(visible: boolean) {
    bubbleSlot.style.visibility = visible ? 'visible' : 'hidden';
    if (visible === bubbleVisible) return;
    bubbleVisible = visible;
    onWishBubbleVisible(visible);
  }

  function placeWishBubble(time: number) {
    if (!bubbleOn || !maiTop || !bubbleCorner) {
      showBubble(false);
      if (bubbleView) {
        bubbleView = null;
        onWishBubble(null);
      }
      return;
    }
    // Four times a second: the camera may have moved.
    if (time - bubbleCheckedAt > 0.25) {
      bubbleCheckedAt = time;
      const next = pickWishBubble();
      const key = (v: WishBubble3D | null) => (v ? `${v.mode} ${v.size} ${Math.round(v.width / 8)}` : '');
      if (key(next) !== key(bubbleView)) {
        bubbleView = next;
        onWishBubble(next);
      }
    }
    const anchor = bubbleView && (bubbleView.mode === 'tree' ? maiTop : bubbleCorner);
    const at = anchor && onScreen(anchor);
    const box = bubbleSlot.firstElementChild as HTMLElement | null;
    if (!bubbleView || !at || !box) {
      showBubble(false);
      return;
    }
    const h = WISH_BUBBLE_SIZES[bubbleView.size].h;
    const tree = bubbleView.mode === 'tree';
    const left = tree ? at.x - bubbleView.tailX : at.x - box.offsetWidth;
    // Over the tree, the tail's tip stops just above the name tag.
    const top = tree ? at.y - h - WISH_BUBBLE_TAIL - MAI_TAG_PX : at.y - h - bubbleView.raise;
    bubbleSlot.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    showBubble(true);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = root;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    labels.setSize(w, h);
    if (activePreset && presets.length) applyPreset(activePreset, true);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(root);
  motion.addEventListener('change', motionChanged);
  resize();
  raf = requestAnimationFrame(loop);

  return {
    update: apply,
    applyPreset: (id) => applyPreset(id),
    setAmbience({ daylight, warmth, phase, lamps, weather: now }) {
      weather = now;
      trafficDaylight = daylight;
      showWeatherDetails();
      sky.color.set(mixColor(LIGHT.nightSky, LIGHT.sky, daylight));
      sky.groundColor.set(mixColor(LIGHT.nightGround, LIGHT.ground, daylight));
      sky.intensity = 1.4 + 0.5 * daylight;

      sun.color.set(mixColor(LIGHT.moon, mixColor(LIGHT.sun, LIGHT.warmSun, warmth), daylight));
      // Grey skies soften the sunlight and its shadows.
      sun.intensity = (0.65 + 0.7 * daylight) * (1 - now.gloom * 0.55);

      // Low on the rising or setting side, swinging up to midday as it gets light.
      const low = phase === 'dusk' ? SUNSET : SUNRISE;
      const daySun = low.clone().lerp(NOON, daylight);
      sun.position.copy(MOON).lerp(daySun, Math.min(1, daylight * 3));

      windowGlass.color.set(mixColor(LIGHT.glass, LIGHT.nightGlass, lamps * 0.7));
      windowGlass.emissive.set(0xffc861);
      windowGlass.emissiveIntensity = lamps * 0.9;
      lampBulb.emissive.set(0xffe27a);
      lampBulb.emissiveIntensity = lamps * 0.8;
      lampGlow.opacity = lamps * 0.85;
      lampLevel = lamps;
      fireworkLevel = fireworksLevel({ daylight, weather: now });
      applyNightLights();
      blimp.setLit(lamps);
    },

    react(list) {
      if (reducedMotion) return;
      const time = performance.now() / 1000;
      for (const { username, kind, ms } of list) {
        const c = characters.get(username);
        if (!c) continue;
        c.reaction = { kind, start: time, end: time + ms / 1000 };
        c.inner.rotation.z = 0;
        if (kind === 'confetti') confettiAt(c.group.position, time);
        if (kind === 'cheer' || kind === 'clap') {
          const map = (emojiMaps[kind] ??= emojiTexture(kind === 'cheer' ? '🙌' : '👏'));
          if (!c.emoji) {
            c.emoji = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
            c.emoji.position.set(-1.7, 2.9, 0);
            c.emoji.scale.setScalar(1.6);
            c.group.add(c.emoji);
          }
          c.emoji.material.map = map;
          c.emoji.visible = true;
        } else if (c.emoji) {
          c.emoji.visible = false;
        }
      }
    },

    setPet(next) {
      // A few hearts for each feed.
      if (pet && next && next.cheer > pet.cheer && officeCat && !reducedMotion) heartsAt(officeCat.group.position, 4, performance.now() / 1000);
      pet = next;
      if (!officeCat) return;
      officeCat.group.visible = Boolean(next);
      if (next) officeCat.set(next);
    },

    callCat(username) {
      // Calls while it is on its way, or greeting its caller, are already being answered.
      if (!officeCat?.group.visible || pet?.mood === 'sleeping' || catCaller || catAnswers) return;
      if (catGreets) stopGreeting(officeCat);
      catCaller = username;
      catVisit = null;
      catGoal = null;
      catWaitUntil = 0;
    },

    setWishes(cards, fresh) {
      wishCardList = cards;
      maiCards?.set(cards, fresh, performance.now() / 1000);
    },

    setWishBubble(on) {
      bubbleOn = on;
    },

    setSeason(next) {
      if (next === season) return;
      season = next;
      festive = isFestive(next);
      tet = isTet(next);
      newYear = isNewYear(next);
      sleigh.visible = false;
      trail.visible = false;
      // The trees, lights and Santa are part of the town, and Tết moves seats, so the next
      // update lays the town out and builds it again (the season is in its build key).
      showWeatherDetails();
    },

    setTower(on) {
      towerOn = on;
    },

    setPresents(on) {
      presentsOn = on;
      planPresents();
    },

    setVoteMarks(marks) {
      voteMarks = marks;
      for (const c of characters.values()) markBallot(c, true);
      const text = marks?.result ? resultText(marks.result) : '';
      blimp.group.visible = Boolean(text);
      if (text && text !== blimpText) blimp.setText(text);
      blimpText = text;
    },

    setVotes(next) {
      votes = next;
      drawBoard(performance.now() / 1000);
    },

    setWandering(on) {
      wandering = on;
      const time = performance.now() / 1000;
      for (const c of characters.values()) {
        // Turned back on: set off at different times, not all at once.
        if (on) c.waitUntil = time + Math.random() * restAtSeat(c);
        else if (!c.goingHome) goHome(c, time);
      }
    },
    focus(username) {
      const c = characters.get(username);
      if (!c) return;
      activePreset = null;
      const target = c.group.position.clone();
      target.y = 0;
      const position = target.clone().addScaledVector(new THREE.Vector3(0, 0.6, 0.8), fitDistance(34, 26, 0.85));
      flyTo(target, position);
      reportCamera();
    },
    setMover(username) {
      if (mover === username) return;
      if (mover) delete characters.get(mover)?.labelElement.dataset.mover;
      if (hold && hold.character.username !== username) {
        if (hold.moved) letGo(hold.character);
        hold = null;
      }
      mover = username;
      markMover();
    },
    destroy() {
      motion.removeEventListener('change', motionChanged);
      trafficModels.dispose();
      root.removeEventListener('pointerdown', onHoldStart, { capture: true });
      root.removeEventListener('pointermove', onHoldMove);
      root.removeEventListener('pointerup', onHoldEnd);
      root.removeEventListener('pointercancel', onHoldEnd);
      cancelAnimationFrame(raf);
      observer.disconnect();
      controls.dispose();
      scene.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.geometry.dispose();
        (node.material as THREE.Material).dispose();
        if (node.userData.ownedMaterial) (node.material as THREE.MeshStandardMaterial).map?.dispose();
        (node.userData.fadeMaterial as THREE.Material | undefined)?.dispose();
      });
      for (const character of characters.values()) {
        endEmote(character);
        character.bodyMaterial.dispose();
      }
      for (const { sprite } of hearts) sprite.material.dispose();
      heartMap.dispose();
      emoteTextures.note.dispose();
      emoteTextures.star.dispose();
      for (const material of materials.values()) material.dispose();
      lampGlow.map?.dispose();
      lampGlow.dispose();
      ballotMap.dispose();
      for (const map of Object.values(emojiMaps)) map.dispose();
      for (const burst of bursts) {
        burst.points.geometry.dispose();
        (burst.points.material as THREE.Material).dispose();
      }
      puff.dispose();
      shadowOnly.dispose();
      snowMaterial.dispose();
      for (const material of [...festiveLook.bulbs, festiveLook.star]) material.dispose();
      for (const material of [...newYearLook.bulbs, newYearLook.face]) material.dispose();
      presents.dispose();
      maiLook.dispose();
      townLook.dispose();
      fireworks.dispose();
      sleighGlow.map?.dispose();
      sleighGlow.dispose();
      trailGeometry.dispose();
      trailMaterial.map?.dispose();
      trailMaterial.dispose();
      puddleMaterial.dispose();
      ramp.dispose();
      stopWatchingContext();
      renderer.dispose();
      renderer.forceContextLoss(); // Browsers allow only a few live 3D contexts.
      renderer.domElement.remove();
      labels.domElement.remove();
      bubbleLayer.remove();
    },
  };
}
