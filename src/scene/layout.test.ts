import { expect, test } from 'vitest';
import { PLAYERS, TRACK } from '../domain/board';
import { RESTS, type Rest } from '../domain/lobby';
import { BOARD_TURN, STEP, baseHole, homeHole, trackHole as turnedHole } from './layout';

/** The board as drawn before its 45° turn (the real X board), so the shape checks read plainly. */
const trackHole = (t: number): [number, number] => {
  const [x, z] = turnedHole(t);
  const a = -BOARD_TURN;
  return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
};

const dist = ([ax, az]: [number, number], [bx, bz]: [number, number]) => Math.hypot(ax - bx, az - bz);
const holesWith = (rest: Rest) => [
  ...Array.from({ length: TRACK }, (_, t) => turnedHole(t)),
  ...PLAYERS.flatMap((p) => [0, 1, 2, 3].flatMap((i) => [homeHole(p, i), baseHole(p, i, rest)])),
];
const holes = holesWith('rim');

test('neighbouring track holes are one step apart, all the way round', () => {
  for (let t = 0; t < TRACK; t++) expect(dist(trackHole(t), trackHole((t + 1) % TRACK))).toBeCloseTo(STEP);
});

test("the board is a +: seat 0's home lane points straight at them, their base sits in the corner by their start", () => {
  for (let h = 0; h < 4; h++) expect(homeHole(0, h)[0]).toBeCloseTo(0);
  expect(homeHole(0, 3)[1]).toBeGreaterThan(0);
  const [sx, sz] = turnedHole(0);
  const [bx, bz] = baseHole(0, 0);
  expect(sx).toBeLessThan(0);
  expect(bx).toBeLessThan(0);
  expect(sz).toBeGreaterThan(0);
  expect(bz).toBeGreaterThan(0);
});

test('no two holes overlap and everything fits on the board, whatever the rest style', () => {
  for (const rest of RESTS)
    for (const [i, a] of holesWith(rest).entries()) {
      expect(Math.hypot(...a)).toBeLessThan(0.96);
      for (const b of holesWith(rest).slice(i + 1)) expect(dist(a, b)).toBeGreaterThan(STEP * 0.9);
    }
});

test("seat 0's start is in front of them on the right, and marbles go clockwise", () => {
  const [x, z] = trackHole(0);
  expect(x).toBeGreaterThan(0);
  expect(z).toBeGreaterThan(0);
  expect(trackHole(5)[0]).toBeLessThan(trackHole(4)[0]); // seat 0's straight runs right to left
});

test('each section reads like the real board: ring, 1-5, 45° on 5, 5-10, 45° on 10, 10-15, 90° on 15, 15-18-ring, 90° on the ring', () => {
  const dir = (a: number, b: number) => {
    const [ax, az] = trackHole(a % TRACK);
    const [bx, bz] = trackHole(b % TRACK);
    return (Math.atan2(bz - az, bx - ax) * 180) / Math.PI;
  };
  const turn = (a: number, b: number) => ((b - a + 540) % 360) - 180;
  // Tile n is engraved n; tile 0 is the blank ring, tile 19 the next player's ring. Each run is one straight line.
  for (const [from, to] of [
    [0, 5],
    [5, 10],
    [10, 15],
    [15, 19],
  ] as const)
    for (let t = from; t < to - 1; t++) expect(turn(dir(t, t + 1), dir(t + 1, t + 2))).toBeCloseTo(0);
  // Turning at a corner hole c: the step into c against the step out of c.
  const at = (c: number) => turn(dir(c + TRACK - 1, c + TRACK), dir(c + TRACK, c + TRACK + 1));
  expect(Math.abs(at(5))).toBeCloseTo(45);
  expect(Math.abs(at(10))).toBeCloseTo(45);
  expect(Math.abs(at(15))).toBeCloseTo(90);
  expect(Math.abs(at(19))).toBeCloseTo(90);
  expect(Math.abs(at(0))).toBeCloseTo(90);
  // 5 to 10 is the row across the middle of the board, mirrored left to right.
  expect(trackHole(5)[0]).toBeCloseTo(-trackHole(10)[0]);
  // 17, the home entrance, sits on the arm's axis in the middle of the tip, and the lane runs inward.
  const [ex, ez] = trackHole(17);
  expect(Math.abs(ex)).toBeCloseTo(Math.abs(ez));
  expect(dist(trackHole(17), trackHole(15))).toBeCloseTo(dist(trackHole(17), trackHole(19)));
  expect(Math.hypot(...homeHole(1, 3))).toBeLessThan(Math.hypot(...homeHole(1, 0)));
});
