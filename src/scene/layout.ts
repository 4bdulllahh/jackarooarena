// Where every hole sits on the +-shaped Jackaroo board (the real X board turned 45°) (docs/reference/rework/), in board units
// (-1..1 on x and z, z toward seat 0). Pure maths, shared by the 3D board and the debug page.
//
// Each player's 19 holes, as on the real board: a blank start ring at an arm tip, then 1-5 in along
// the arm, a 45° corner on 5, 5-10 straight past the centre, a 45° corner on 10, 10-15 out along the
// next arm, a 90° corner on 15, then 16, 17 (the home entrance, on the arm's axis) and 18 across
// that arm's tip to the next player's ring, which is a 90° corner too. Corners sit on holes.
import { BASE, HOME, type Player, SECTION, TRACK, entranceOf, ownerOf, startOf } from '../domain/board';

/** Distance between neighbouring holes; keeps the arm tips as far out as the old 72-hole board. */
export const STEP = 0.077;
const Q = STEP / Math.SQRT2;
/** Distance from the centre to the straight row; this value makes the four sections meet. */
const C = 2.5 * STEP + 4 * Q;
/** Base slot radius: a curved slot near the rim on each player's side. */
const BASE_R = 0.92;

type XZ = [number, number];

/** Hole i (0 = ring, then engraved 1..18) of the section in front of seat 0, which runs right to left (clockwise). */
function sectionHole(i: number): XZ {
  if (i <= 5) return [2.5 * STEP + (5 - i) * Q, C + (5 - i) * Q];
  if (i <= 10) return [(7.5 - i) * STEP, C];
  if (i <= 15) return [-2.5 * STEP - (i - 10) * Q, C + (i - 10) * Q];
  return [-2.5 * STEP - (i - 10) * Q, C + (20 - i) * Q];
}

/** Turn a point a quarter clockwise (seen from above) n times. */
function turn([x, z]: XZ, n: number): XZ {
  for (let k = 0; k < ((n % 4) + 4) % 4; k++) [x, z] = [-z, x];
  return [x, z];
}

/** The board is turned this far (from +x toward +z) so each player's arm and home lane point straight at them: a + not an X. */
export const BOARD_TURN = Math.PI / 4;
const spin = ([x, z]: XZ, a: number): XZ => [
  x * Math.cos(a) - z * Math.sin(a),
  x * Math.sin(a) + z * Math.cos(a),
];

/** Track tile 0..TRACK - 1. */
export const trackHole = (tile: number): XZ =>
  spin(turn(sectionHole(tile % SECTION), Math.floor(tile / SECTION)), BOARD_TURN);

/** Which way the track runs at a tile, as a unit vector. */
export function trackDir(tile: number): XZ {
  const [ax, az] = trackHole((tile + TRACK - 1) % TRACK);
  const [bx, bz] = trackHole((tile + 1) % TRACK);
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

/** Base slot i (0..3) of player p: four marbles in a row along the rim, in the open corner by their start ring. */
export function baseHole(p: Player, i: number): XZ {
  const a = seatAngle(p) + BOARD_TURN + ((i - 1.5) * STEP) / BASE_R;
  return [Math.cos(a) * BASE_R, Math.sin(a) * BASE_R];
}

/** Where a marble sits. */
export function holeAt(pos: number, marble: number): XZ {
  const owner = ownerOf(marble);
  if (pos >= HOME) return homeHole(owner, pos - HOME);
  if (pos === BASE) return baseHole(owner, marble % 4);
  return trackHole(pos);
}
