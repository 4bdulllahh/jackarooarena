// Where every hole sits on the X-shaped Jackaroo board (docs/reference/rework/), in board units
// (-1..1 on x and z, z toward seat 0). Pure maths, shared by the 3D board and the debug page.
//
// Each player's 18 holes, as on the real board: the start ring (1) at an arm tip, 1-5 in along
// the arm, a 45° turn, 6-10 straight past the centre, a 45° turn, 11-15 out along the next arm,
// a 90° turn, then 16, 17 (the home entrance, on the arm's axis) and 18 across that arm's tip,
// and the next player's start. Every turn is a half-angle step so each line is symmetric.
import { BASE, HOME, type Player, SECTION, entranceOf, ownerOf, startOf } from '../domain/board';

/** Distance between neighbouring holes. */
export const STEP = 0.0825;
const Q = STEP / Math.SQRT2;
const COS = Math.cos(Math.PI / 8) * STEP;
const SIN = Math.sin(Math.PI / 8) * STEP;
/** Distance from the centre to the straight row; this value makes the four sections meet. */
const C = 3 * STEP + 2 * Q + COS - SIN;
/** Base slot radius: a curved slot near the rim on each player's side. */
const BASE_R = 0.92;

type XZ = [number, number];

/** Hole i (0..17, engraved i + 1) of the section in front of seat 0, which runs right to left (clockwise). */
function sectionHole(i: number): XZ {
  if (i < 5) return [2 * STEP + COS + (4 - i) * Q, C + SIN + (4 - i) * Q];
  if (i < 10) return [(7 - i) * STEP, C];
  const [x11, z11] = [-2 * STEP - COS, C + SIN];
  if (i < 15) return [x11 - (i - 10) * Q, z11 + (i - 10) * Q];
  return [x11 - 4 * Q - STEP - (i - 15) * Q, z11 + 4 * Q - (i - 15) * Q];
}

/** Turn a point a quarter clockwise (seen from above) n times. */
function turn([x, z]: XZ, n: number): XZ {
  for (let k = 0; k < ((n % 4) + 4) % 4; k++) [x, z] = [-z, x];
  return [x, z];
}

/** Track tile 0..71. */
export const trackHole = (tile: number): XZ => turn(sectionHole(tile % SECTION), Math.floor(tile / SECTION));

/** Which way the track runs at a tile, as a unit vector. */
export function trackDir(tile: number): XZ {
  const [ax, az] = trackHole((tile + 71) % 72);
  const [bx, bz] = trackHole((tile + 1) % 72);
  const len = Math.hypot(bx - ax, bz - az);
  return [(bx - ax) / len, (bz - az) / len];
}

/** Home hole 0..3 of player p: from the entrance straight in along the arm. */
export function homeHole(p: Player, h: number): XZ {
  const e = entranceOf(p);
  const [x, z] = trackHole(e);
  const [dx, dz] = trackDir(e);
  // The entrance sits on an arm's tip cap; the arm runs in at right angles to the cap.
  return [x - dz * STEP * (h + 1), z + dx * STEP * (h + 1)];
}

/** Angle (from +x toward +z) of the side of the board where player p sits. */
export const seatAngle = (p: Player): number => Math.PI / 2 + ((startOf(p) / SECTION) * Math.PI) / 2;

/** Base slot i (0..3) of player p: four marbles in a row along the rim on their side. */
export function baseHole(p: Player, i: number): XZ {
  const a = seatAngle(p) + ((i - 1.5) * STEP) / BASE_R;
  return [Math.cos(a) * BASE_R, Math.sin(a) * BASE_R];
}

/** Where a marble sits. */
export function holeAt(pos: number, marble: number): XZ {
  const owner = ownerOf(marble);
  if (pos >= HOME) return homeHole(owner, pos - HOME);
  if (pos === BASE) return baseHole(owner, marble % 4);
  return trackHole(pos);
}
