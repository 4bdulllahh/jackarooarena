// The round wooden Jackaroo board on the table, and the marbles that hop from groove to groove.
// Holes, numbers and base slots are painted into one texture plus a matching height map that carves
// them in (cheap); the card well in the middle is real geometry. Marbles sit sunk into the holes.
import * as THREE from 'three';
import { blobTexture, wood as woodTexture } from './textures';
import { BOARD_STYLES, type BoardStyle } from './boards';
import {
  BASE,
  HOME,
  PLAYERS,
  type Player,
  SECTION,
  TRACK,
  entranceOf,
  ownerOf,
  startOf,
} from '../domain/board';
import { HOP_MS, JUMP_MS, KILL_MS, SWAP_MS, isSwap } from '../domain/timing';

const FLASH_MS = 500; // the white flash on a killed marble
import {
  BOARD_TURN,
  CORNER_R,
  STEP,
  baseHole,
  holeAt,
  homeHole,
  seatAngle,
  setRest,
  trackDir,
  trackHole,
} from './layout';
import type { Finish, Pose, Rest } from '../domain/lobby';
import { TABLE_HEIGHT } from './majlis';

export const BOARD_RADIUS = 0.7;
const THICKNESS = 0.035;
export const BOARD_TOP = TABLE_HEIGHT + THICKNESS;
const TEX = 512; // drawing units; the canvas is SHARP times larger
const SHARP = 4;
const HOLE = 0.028; // groove radius, as a fraction of the board radius
/** Card well radius (fraction of the board radius) and depth in metres. */
export const WELL = 0.34;
const WELL_DEPTH = 0.006;
export const MARBLE = HOLE * BOARD_RADIUS * 0.85;
// Deep, saturated colours that stand out from the honey holes. Yellow is a bright lemon with bold
// dark bands and a soft glow of its own: amber gold sank into the holes (user, round 6).
export const PLAYER_COLORS = ['#c81e1e', '#1d5fd6', '#ffea2e', '#16924a'];

/**
 * The board's face in a style (wood veneer or stone) with holes drilled through, engraved numbers,
 * start rings and base slots. With `height` it draws the matching bump map instead (mid grey face,
 * holes and slots deep, engravings shallow).
 */
function boardTexture(
  style: BoardStyle,
  rest: Rest,
  colors: readonly string[],
  height = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEX * SHARP;
  const g = canvas.getContext('2d')!;
  g.scale(SHARP, SHARP);
  const px = (n: number) => ((n + 1) / 2) * TEX;
  const size = (n: number) => (n / 2) * TEX;
  const engraved = height ? '#606060' : style.line;
  let seed = style.seed;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  g.fillStyle = height ? '#808080' : style.face;
  g.fillRect(0, 0, TEX, TEX);
  if (style.kind === 'wood') {
    // Veneer: long straight grain with broad streaks, in two book-matched halves.
    if (!height)
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(${style.streaks[i % style.streaks.length]},${0.15 + rnd() * 0.3})`;
        g.fillRect(rnd() * TEX, 0, 2 + rnd() * 14, TEX);
      }
    for (let x = 0; x < TEX; x += 0.6 + rnd() * 2.2) {
      g.strokeStyle = height
        ? `rgba(0,0,0,${rnd() * 0.06})`
        : `rgba(${rnd() < 0.3 ? style.fibre : '0,0,0'},${0.06 + rnd() * 0.18})`;
      g.lineWidth = 0.25 + rnd() * 0.8;
      const wave = rnd() * 1.5;
      const phase = rnd() * 6;
      g.beginPath();
      for (let y = 0; y <= TEX; y += 8) g.lineTo(x + Math.sin(y / 70 + phase) * wave, y);
      g.stroke();
    }
    g.fillStyle = height ? '#787878' : 'rgba(0,0,0,0.35)'; // the seam between the two halves
    g.fillRect(TEX / 2 - 0.3, 0, 0.6, TEX);
  } else if (!height) {
    // Polished stone: soft clouds, then veins that wander and fork.
    for (let i = 0; i < 26; i++) {
      const [x, y, r] = [rnd() * TEX, rnd() * TEX, 30 + rnd() * 110];
      const cloud = g.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, `rgba(${style.streaks[i % style.streaks.length]},${0.12 + rnd() * 0.18})`);
      cloud.addColorStop(1, `rgba(${style.streaks[i % style.streaks.length]},0)`);
      g.fillStyle = cloud;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const vein = (x: number, y: number, angle: number, width: number, steps: number) => {
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x, y);
      for (let i = 0; i < steps; i++) {
        angle += (rnd() - 0.5) * 0.7;
        x += Math.cos(angle) * 6;
        y += Math.sin(angle) * 6;
        g.lineTo(x, y);
        if (width > 0.5 && rnd() < 0.04) {
          g.stroke();
          vein(x, y, angle + (rnd() - 0.5) * 1.6, width * 0.55, steps / 3);
          g.lineWidth = width;
          g.beginPath();
          g.moveTo(x, y);
        }
      }
      g.stroke();
    };
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = `rgba(${style.fibre},${0.25 + rnd() * 0.35})`;
      vein(rnd() * TEX, rnd() * TEX, rnd() * Math.PI * 2, 0.6 + rnd() * 1.4, 60 + rnd() * 60);
    }
  }

  // An engraved line just inside the rim.
  g.strokeStyle = engraved;
  g.lineWidth = 0.6;
  g.beginPath();
  g.arc(TEX / 2, TEX / 2, size(0.975), 0, Math.PI * 2);
  g.stroke();

  // A hole drilled through the veneer into the light wood below.
  const hole = ([x, z]: [number, number], r = size(HOLE)) => {
    const cx = px(x);
    const cy = px(z);
    if (height) {
      const dish = g.createRadialGradient(cx, cy, r * 0.55, cx, cy, r);
      dish.addColorStop(0, '#000000');
      dish.addColorStop(0.85, '#101010');
      dish.addColorStop(1, '#808080');
      g.fillStyle = dish;
    } else {
      const lit = g.createRadialGradient(cx + r * 0.25, cy + r * 0.25, r * 0.2, cx, cy, r);
      lit.addColorStop(0, style.hole[0]);
      lit.addColorStop(0.8, style.hole[1]);
      lit.addColorStop(1, style.hole[2]); // the wall in shadow
      g.fillStyle = lit;
    }
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
  };
  const ring = ([x, z]: [number, number], r: number, color = engraved) => {
    g.strokeStyle = color;
    g.lineWidth = 0.7;
    g.beginPath();
    g.arc(px(x), px(z), size(r), 0, Math.PI * 2);
    g.stroke();
  };

  // Numbers, upright for the player whose section they are in.
  g.font = `300 ${Math.round(size(0.04))}px "Segoe UI", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let t = 0; t < TRACK; t++) {
    const [x, z] = trackHole(t);
    hole([x, z]);
    const owner = PLAYERS.find((p) => startOf(p) === t);
    if (owner !== undefined) {
      ring([x, z], HOLE * 1.55);
      if (!height) ring([x, z], HOLE * 1.25, colors[owner] + 'aa');
    }
    const [dx, dz] = trackDir(t);
    g.save();
    g.translate(px(x + dz * 0.056), px(z - dx * 0.056));
    g.rotate((Math.floor(t / SECTION) * Math.PI) / 2 + BOARD_TURN);
    g.fillStyle = engraved;
    if (t % SECTION) g.fillText(String(t % SECTION), 0, 0); // the start ring is blank
    g.restore();
  }
  for (const p of PLAYERS) {
    for (let h = 0; h < 4; h++) hole(homeHole(p, h), size(HOLE * 0.9));
    const corner = seatAngle(p) + BOARD_TURN; // the open corner by p's start
    const SUITS = ['\u2660', '\u2665', '\u2663', '\u2666'];
    const suitFont = (r: number) => `${Math.round(size(r))}px "Segoe UI Symbol", "Noto Sans Symbols", serif`;
    if (rest === 'rim') {
      // A curved slot along the rim that holds four marbles in a row, framed by a line.
      const [ax, az] = baseHole(p, 0, rest);
      const [bx, bz] = baseHole(p, 3, rest);
      const r = size(Math.hypot(ax, az));
      const a0 = Math.atan2(az, ax);
      const a1 = a0 + Math.acos((ax * bx + az * bz) / (ax * ax + az * az)); // no wrap at ±180°
      g.lineCap = 'round';
      g.strokeStyle = height ? '#000000' : style.hole[1];
      g.lineWidth = size(HOLE) * 1.9;
      g.beginPath();
      g.arc(TEX / 2, TEX / 2, r, a0, a1);
      g.stroke();
      g.strokeStyle = engraved;
      g.lineWidth = 0.6;
      const pad = size(HOLE) * 1.9;
      const spread = pad / r;
      g.beginPath();
      g.arc(TEX / 2, TEX / 2, r + pad, a0 - spread, a1 + spread);
      g.arc(TEX / 2, TEX / 2, r - pad, a1 + spread, a0 - spread, true);
      g.closePath();
      g.stroke();
    } else {
      g.save();
      g.translate(px(Math.cos(corner) * CORNER_R), px(Math.sin(corner) * CORNER_R));
      g.rotate(corner + Math.PI / 2);
      g.strokeStyle = engraved;
      g.lineWidth = 0.7;
      if (rest === 'box') {
        // A square box with rounded corners round a 2 by 2 block of holes.
        const half = size(STEP * 0.5 + HOLE * 1.9);
        g.beginPath();
        g.roundRect(-half, -half, half * 2, half * 2, half * 0.3);
        g.stroke();
      } else {
        // A big engraved card suit, its four holes in a diamond inside it.
        g.font = suitFont(0.52);
        g.fillStyle = height ? '#747474' : 'rgba(0,0,0,0.18)';
        g.fillText(SUITS[p]!, 0, size(0.012));
        g.strokeText(SUITS[p]!, 0, size(0.012));
      }
      g.restore();
      for (let i = 0; i < 4; i++) hole(baseHole(p, i, rest));
    }
    // Decoration on some boards: a small suit engraved in the open corner past the base.
    if (style.suits && rest !== 'suit') {
      const d = size(rest === 'rim' ? 0.66 : 0.56);
      g.save();
      g.translate(TEX / 2 + Math.cos(corner) * d, TEX / 2 + Math.sin(corner) * d);
      g.rotate(corner + Math.PI / 2);
      g.fillStyle = height ? '#6a6a6a' : style.suits;
      g.font = suitFont(0.14);
      g.fillText(SUITS[p]!, 0, 0);
      g.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (!height) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** The board's edge and card well: solid wood (or stone) in the style's edge colour. */
const edgeTexture = (style: BoardStyle) => {
  const tex = woodTexture(style.edge, 5);
  tex.repeat.set(3, 3);
  return tex;
};

/** Light colours get bold dark bands and a glow of their own, so they never melt into light holes. */
export function isLight(color: string): boolean {
  const { r, g, b } = new THREE.Color(color).convertSRGBToLinear();
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3;
}

/**
 * Dress a marble in its colour and finish (swirl is the usual glass with pale swirls). Light colours
 * get a glow of their own. Returns that glow, so highlights never dim the marble below it.
 */
export function dressMarble(
  material: THREE.MeshPhysicalMaterial,
  hex: string,
  finish: Finish,
  turn = 0,
): number {
  const light = isLight(hex);
  material.map?.dispose();
  const swirled = finish === 'swirl' || finish === 'pearl';
  const map = !swirled
    ? null
    : finish === 'pearl'
      ? marbleTexture(hex, '255,255,255')
      : light
        ? marbleTexture(hex, '45,22,0', true)
        : marbleTexture(hex);
  if (map) {
    map.wrapS = THREE.RepeatWrapping;
    map.offset.x = turn; // every marble shows its swirl turned a different way
  }
  material.map = map;
  material.color.set(map ? '#ffffff' : hex);
  const [roughness, clearcoat, metalness, iridescence, opacity] = (
    {
      swirl: [0.15, 1, 0, 0, 1],
      glossy: [0.08, 1, 0, 0, 1],
      matte: [0.75, 0, 0, 0, 1],
      glass: [0.05, 1, 0, 0, 0.62],
      metal: [0.28, 0.4, 1, 0, 1],
      pearl: [0.3, 1, 0, 1, 1],
    } satisfies Record<Finish, number[]>
  )[finish] as [number, number, number, number, number];
  Object.assign(material, {
    roughness,
    clearcoat,
    metalness,
    iridescence,
    opacity,
    transparent: opacity < 1,
  });
  const glow = light ? 0.2 : 0;
  material.emissiveMap = map;
  material.emissive.set(map ? '#ffffff' : hex).multiplyScalar(glow);
  material.needsUpdate = true;
  return glow;
}

/**
 * A winning marble's victory pose at time `t` (seconds): an offset in marble sizes and a spin.
 * `i` staggers the marbles of one player (0-3). Shared by the board and the Customise preview.
 */
export function poseOffset(pose: Pose, t: number, i: number): { x: number; y: number; spin: number } {
  switch (pose) {
    case 'spin':
      return { x: 0, y: Math.abs(Math.sin(t * 3 + i)) * 0.6, spin: t * 9 };
    case 'dance':
      return { x: Math.sin(t * 5 + (i * Math.PI) / 2) * 0.6, y: Math.abs(Math.sin(t * 10)) * 0.35, spin: 0 };
    case 'wave':
      return { x: 0, y: Math.max(0, Math.sin(t * 5 - i * 0.9)) * 1.6, spin: 0 };
    default:
      return { x: 0, y: Math.abs(Math.sin(t * 6 + i * 0.4)) * 1.3, spin: 0 };
  }
}

/** A glass marble's colour with two pale swirls through it. */
export function marbleTexture(color: string, swirl = '255,250,235', bold = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 128, 64);
  g.lineCap = 'round';
  // Bold: wide dark bands that read at a glance on any board, whatever colours you can tell apart.
  for (const [alpha, shift, width] of bold
    ? ([
        [0.9, 0, 16],
        [0.75, 40, 10],
      ] as const)
    : ([
        [0.55, 0, 5],
        [0.3, 40, 3],
      ] as const)) {
    g.strokeStyle = `rgba(${swirl},${alpha})`;
    g.lineWidth = width;
    g.beginPath();
    for (let x = 0; x <= 128; x += 4) g.lineTo(x, 32 + Math.sin((x + shift) / 13) * 18);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface Hop {
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
  duration: number;
  height: number;
}

/** World position of a marble sitting in a hole. */
export const holeWorld = (pos: number, marble: number) => toWorld(holeAt(pos, marble));
const toWorld = ([x, z]: [number, number]) =>
  new THREE.Vector3(x * BOARD_RADIUS, BOARD_TOP + MARBLE * 0.45, z * BOARD_RADIUS);

/** The positions a marble passes through, hole by hole, or null when it jumps (exit, kill, swap). */
export function route(from: number, to: number, owner: Player): number[] | null {
  if (from === BASE || to === BASE) return null;
  for (const dir of [1, -1]) {
    const path: number[] = [];
    let cur = from;
    for (let i = 0; i < 14; i++) {
      if (dir < 0) cur = cur >= HOME ? -99 : (cur - 1 + TRACK) % TRACK;
      else if (cur >= HOME) cur += 1;
      else if (cur === entranceOf(owner) && to >= HOME) cur = HOME;
      else cur = (cur + 1) % TRACK;
      path.push(cur);
      if (cur === to) return path;
    }
  }
  return null;
}

export class Board {
  readonly group = new THREE.Group();
  private marbles: THREE.Mesh[] = [];
  /** Where each marble is going (its last queued hole). */
  readonly positions: number[] = Array<number>(16).fill(BASE);
  private hops: Hop[][] = Array.from({ length: 16 }, () => []);
  /** Called with the marble number whenever a marble settles into a groove (for sounds later). */
  onLand: (marble: number, final: boolean) => void = () => {};
  /** Called the moment a killed marble is knocked off (when the killer lands; no killer if unknown). */
  onKill: (victim: number, killer?: number) => void = () => {};

  /** `blobs`: soft fake shadows under the marbles, for Low graphics where real shadows are off. */
  constructor(blobs: boolean) {
    // The light core wood shows on the edge and in the card well, like a veneered board.
    const wood = (this.edge = new THREE.MeshStandardMaterial({ roughness: 0.7 }));
    // Oiled, not lacquered (roughness from the style): a glossy face glares under the table spotlight.
    const top = (this.top = new THREE.MeshStandardMaterial({ bumpScale: 4 }));
    this.wellWall = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.BackSide });
    this.setLook(BOARD_STYLES.rosewood, 'rim');
    // The board's edge: tapered sides and a rounded top lip, open in the middle for the face.
    const R = BOARD_RADIUS;
    const edge = [
      [R * 0.97, TABLE_HEIGHT],
      [R, TABLE_HEIGHT + 0.008],
      [R + 0.004, BOARD_TOP - 0.012],
      [R + 0.003, BOARD_TOP - 0.004],
      [R, BOARD_TOP - 0.0005],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(edge, 96), wood);
    const face = new THREE.Mesh(new THREE.RingGeometry(WELL * BOARD_RADIUS, BOARD_RADIUS, 96, 1), top);
    face.rotation.x = -Math.PI / 2;
    face.position.y = BOARD_TOP; // the cylinder is open-ended so the face cannot z-fight with its cap
    // The card well: a shallow round recess in the middle where played cards land.
    const wellR = WELL * BOARD_RADIUS;
    const wellWall = new THREE.Mesh(
      new THREE.CylinderGeometry(wellR, wellR, WELL_DEPTH, 96, 1, true),
      this.wellWall,
    );
    wellWall.position.y = BOARD_TOP - WELL_DEPTH / 2;
    const wellFloor = new THREE.Mesh(new THREE.CircleGeometry(wellR, 96), wood);
    wellFloor.rotation.x = -Math.PI / 2;
    wellFloor.position.y = BOARD_TOP - WELL_DEPTH;
    this.group.add(body, face, wellWall, wellFloor);

    const geometry = new THREE.SphereGeometry(MARBLE, 32, 20);
    const blob = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
    // A dark halo under every marble keeps it apart from the light holes (bigger on Low, where it is the shadow).
    const blobSize = MARBLE * 3.2;
    const blobGeometry = new THREE.PlaneGeometry(blobSize, blobSize).rotateX(-Math.PI / 2);
    for (let m = 0; m < 16; m++) {
      // Glassy, with a clear coat: the room shows in it through the environment map.
      const material = new THREE.MeshPhysicalMaterial({
        roughness: 0.15,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
      });
      const mesh = new THREE.Mesh(geometry, material);
      {
        const shadow = new THREE.Mesh(blobGeometry, blob);
        this.blobs.push(shadow);
        shadow.position.y = -MARBLE + 0.001;
        mesh.add(shadow);
      }
      mesh.position.copy(toWorld(holeAt(BASE, m)));
      mesh.userData.marble = m;
      this.marbles.push(mesh);
      this.group.add(mesh);
    }
    // A small arrow in each owner's colour past the end of their home lane, pointing into it.
    const a = STEP * 0.32 * BOARD_RADIUS;
    const arrow = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(a, 0, 0),
      new THREE.Vector3(-a * 0.7, 0, -a * 0.8),
      new THREE.Vector3(-a * 0.7, 0, a * 0.8),
    ]);
    for (const p of PLAYERS) {
      const mesh = new THREE.Mesh(arrow, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      const [x, z] = homeHole(p, 3.95);
      const [ix, iz] = homeHole(p, 0);
      mesh.position.set(x * BOARD_RADIUS, BOARD_TOP + 0.0015, z * BOARD_RADIUS);
      mesh.rotation.y = Math.atan2(-(iz - z), ix - x);
      this.arrows.push(mesh);
      this.group.add(mesh);
    }
    this.lowBlobs = blobs;
    this.setColors(PLAYER_COLORS);
  }

  private arrows: THREE.Mesh[] = [];
  /** Winners' marbles doing their victory pose (empty: nobody celebrating). */
  party: { seat: Player; pose: Pose }[] = [];
  private finishes: Finish[] = ['swirl', 'swirl', 'swirl', 'swirl'];
  /** Each seat's marble finish. */
  setFinishes(finishes: Finish[]): void {
    if (finishes.join() === this.finishes.join()) return;
    this.finishes = finishes;
    this.setColors(this.colors);
  }
  /** Your seat: your home arrow is bigger and pulses. */
  you: Player = 0;

  private colors: readonly string[] = PLAYER_COLORS;
  private lowBlobs = false;

  /**
   * Each seat's marble colour. Light colours get bold dark bands, a soft glow of their own and a
   * wider dark halo, so they never melt into light holes; dark ones get pale swirls.
   */
  setColors(colors: readonly string[]): void {
    const changed = colors.join() !== this.colors.join();
    this.colors = [...colors];
    this.marbles.forEach((mesh, m) => {
      const material = mesh.material as THREE.MeshPhysicalMaterial;
      const owner = ownerOf(m);
      mesh.userData.glow = dressMarble(material, colors[owner]!, this.finishes[owner] ?? 'swirl', m * 0.27);
      mesh.userData.wide = isLight(colors[owner]!);
    });
    this.arrows.forEach((a, p) => (a.material as THREE.MeshBasicMaterial).color.set(colors[p]!));
    this.setBlobs(this.lowBlobs);
    if (changed && this.style) this.paint();
  }

  private ends: number[] = Array<number>(16).fill(0);

  /** Low graphics: the halos grow into soft shadows, as real shadows are off. */
  setBlobs(on: boolean): void {
    this.lowBlobs = on;
    for (const b of this.blobs) b.scale.setScalar((on ? 1 : 2.5 / 3.2) * (b.parent?.userData.wide ? 1.3 : 1));
  }

  /** Move marbles to a new game state, animating each one along its path. Killed marbles fly home last. */
  /** Put every marble straight into its hole, no animation (the replay rewinds with it). */
  place(positions: readonly number[]): void {
    positions.forEach((pos, m) => {
      this.hops[m] = [];
      this.positions[m] = pos;
      this.marbles[m]!.position.copy(holeWorld(pos, m));
    });
  }

  setPositions(next: readonly number[], now = performance.now()): void {
    let latest = now;
    const before = [...this.positions];
    // Hole -> the marble killed there, and when its killer lands on it.
    const victims = new Map<number, number>();
    next.forEach((to, m) => {
      if (to === BASE && this.positions[m] !== BASE) victims.set(this.positions[m]!, m);
    });
    const hits = new Map<number, [at: number, killer: number]>();
    next.forEach((to, m) => {
      if (this.positions[m] === to || to === BASE) return;
      latest = Math.max(latest, this.queueMove(m, to, now, isSwap(before, next, m), victims, hits));
    });
    for (const m of victims.values()) {
      const [at, killer] = hits.get(m) ?? [latest]; // no matching hole: knock it off at the end
      this.queueMove(m, BASE, at);
      setTimeout(() => {
        this.flashes.set(m, performance.now());
        this.onKill(m, killer);
      }, at - now);
    }
  }

  /** Queue a marble's hops after `after`; returns when it lands. */
  private queueMove(
    m: number,
    to: number,
    after: number,
    swap = false,
    victims = new Map<number, number>(),
    hits = new Map<number, [number, number]>(),
  ): number {
    const steps = swap ? null : route(this.positions[m]!, to, ownerOf(m));
    const queue = this.hops[m]!;
    let at = queue.at(-1)?.to ?? this.marbles[m]!.position.clone();
    let start = Math.max(after, this.ends[m]!);
    for (const pos of steps ?? [to]) {
      const target = toWorld(holeAt(pos, m));
      const victim = swap ? undefined : victims.get(pos);
      // A kill is one slow, high step that lands on the victim; swapped marbles arc at
      // different heights so they pass over each other.
      const duration = victim !== undefined ? KILL_MS : steps ? HOP_MS : swap ? SWAP_MS : JUMP_MS;
      const height = victim !== undefined ? 0.07 : steps ? 0.025 : swap ? 0.08 + (m % 2) * 0.07 : 0.12;
      if (victim !== undefined) hits.set(victim, [start + duration, m]);
      queue.push({ from: at, to: target, start, duration, height });
      at = target;
      start += duration;
    }
    this.positions[m] = to;
    this.ends[m] = start;
    return start;
  }

  private top: THREE.MeshStandardMaterial;
  private edge: THREE.MeshStandardMaterial;
  private wellWall: THREE.MeshStandardMaterial;
  private style: BoardStyle | null = null;
  private rest: Rest = 'rim';

  /** Paint the board in a style with a rest style for the waiting marbles (the host's picks online). */
  setLook(style: BoardStyle, rest: Rest): void {
    if (style === this.style && rest === this.rest) return;
    this.style = style;
    this.rest = rest;
    setRest(rest);
    // Waiting marbles jump to their new spots.
    this.marbles.forEach((mesh, m) => {
      if (this.positions[m] === BASE && !this.hops[m]!.length) mesh.position.copy(toWorld(holeAt(BASE, m)));
    });
    this.paint();
  }

  private paint(): void {
    const style = this.style!;
    for (const t of [this.top.map, this.top.bumpMap, this.edge.map]) t?.dispose();
    this.top.map = boardTexture(style, this.rest, this.colors);
    this.top.bumpMap = boardTexture(style, this.rest, this.colors, true);
    this.top.roughness = style.roughness;
    this.edge.map = this.wellWall.map = edgeTexture(style);
    for (const m of [this.top, this.edge, this.wellWall]) m.needsUpdate = true;
  }

  private lit = new Set<number>();
  private blobs: THREE.Mesh[] = [];
  /** The marbles you picked (a 7 split holds two): they float a little above their holes. */
  raised: readonly number[] = [];
  private flashes = new Map<number, number>(); // killed marble -> when the flash started

  /** Marble meshes, for clicking. Each has `userData.marble`. */
  marbleMeshes(): THREE.Object3D[] {
    return this.marbles;
  }

  /** Make these marbles blink white (the ones the chosen card can move, or a red J can swap with). */
  highlight(marbles: Iterable<number>): void {
    this.lit = new Set(marbles);
    this.marbles.forEach((mesh, m) => {
      if (!this.lit.has(m))
        (mesh.material as THREE.MeshPhysicalMaterial).emissive.setScalar(mesh.userData.glow as number);
    });
  }

  update(now = performance.now()): void {
    this.arrows.forEach((a, p) => a.scale.setScalar(p === this.you ? 1.5 + 0.15 * Math.sin(now / 300) : 1));
    // A white blink: clearly on, then nearly off, so the marbles you can move stand out.
    const wave = 0.5 + 0.5 * Math.sin(now / 170);
    const glow = 0.05 + 0.75 * wave * wave;
    for (const m of this.lit)
      (this.marbles[m]!.material as THREE.MeshPhysicalMaterial).emissive.setScalar(
        Math.max(this.marbles[m]!.userData.glow as number, glow),
      );
    for (const [m, start] of this.flashes) {
      const fade = 1 - Math.min(1, (now - start) / FLASH_MS);
      // Bright enough to catch the bloom on Medium and High.
      const base = this.marbles[m]!.userData.glow as number;
      (this.marbles[m]!.material as THREE.MeshPhysicalMaterial).emissive.setScalar(
        Math.max(base, 3 * fade * fade),
      );
      if (fade === 0) this.flashes.delete(m);
    }
    this.marbles.forEach((mesh, m) => {
      if (this.hops[m]!.length) return void (mesh.userData.lift = 0); // a hop places it exactly
      const before = (mesh.userData.lift as number | undefined) ?? 0;
      const lift = THREE.MathUtils.lerp(before, this.raised.includes(m) ? 0.022 : 0, 0.2);
      mesh.userData.lift = lift;
      mesh.position.y += lift - before;
    });
    this.hops.forEach((queue, m) => {
      const hop = queue[0];
      if (!hop || now < hop.start) return;
      const linear = Math.min(1, (now - hop.start) / hop.duration);
      const t = linear * linear * (3 - 2 * linear); // ease in and out of every hole
      const mesh = this.marbles[m]!;
      mesh.position.lerpVectors(hop.from, hop.to, t);
      mesh.position.y += Math.sin(t * Math.PI) * hop.height;
      if (t === 1) {
        queue.shift();
        this.onLand(m, queue.length === 0);
      }
    });
    for (const { seat, pose } of this.party)
      this.marbles.forEach((mesh, m) => {
        if (ownerOf(m) !== seat || this.hops[m]!.length) return;
        const o = poseOffset(pose, now / 1000, m % 4);
        mesh.position.copy(holeWorld(this.positions[m]!, m));
        mesh.position.x += o.x * MARBLE;
        mesh.position.y += o.y * MARBLE;
        mesh.rotation.y = o.spin;
      });
  }

  /** True while any marble is still on its way. */
  get moving(): boolean {
    return this.hops.some((queue) => queue.length > 0);
  }
}
