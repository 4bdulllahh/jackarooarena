import { expect, test } from 'vitest';
import { PLAYERS, TRACK } from '../domain/board';
import { STEP, baseHole, homeHole, trackHole } from './layout';

const dist = ([ax, az]: [number, number], [bx, bz]: [number, number]) => Math.hypot(ax - bx, az - bz);
const holes = [
  ...Array.from({ length: TRACK }, (_, t) => trackHole(t)),
  ...PLAYERS.flatMap((p) => [0, 1, 2, 3].flatMap((i) => [homeHole(p, i), baseHole(p, i)])),
];

test('neighbouring track holes are one step apart, all the way round', () => {
  for (let t = 0; t < TRACK; t++) expect(dist(trackHole(t), trackHole((t + 1) % TRACK))).toBeCloseTo(STEP);
});

test('no two holes overlap and everything fits on the board', () => {
  for (const [i, a] of holes.entries()) {
    expect(Math.hypot(...a)).toBeLessThan(0.96);
    for (const b of holes.slice(i + 1)) expect(dist(a, b)).toBeGreaterThan(STEP * 0.9);
  }
});

test("seat 0's start is in front of them on the right, and marbles go clockwise", () => {
  const [x, z] = trackHole(0);
  expect(x).toBeGreaterThan(0);
  expect(z).toBeGreaterThan(0);
  expect(trackHole(5)[0]).toBeLessThan(trackHole(4)[0]); // seat 0's straight runs right to left
});

test('each section reads like the real board: 1-5, 45°, 6-10, 45°, 11-15, 90°, 16-18', () => {
  const dir = (a: number, b: number) => {
    const [ax, az] = trackHole(a);
    const [bx, bz] = trackHole(b);
    return (Math.atan2(bz - az, bx - ax) * 180) / Math.PI;
  };
  const turn = (a: number, b: number) => ((b - a + 540) % 360) - 180;
  // Engraved n is tile n - 1. Each run is one straight line.
  for (const [from, to] of [
    [0, 4],
    [5, 9],
    [10, 14],
    [15, 17],
  ] as const)
    for (let t = from; t < to - 1; t++) expect(turn(dir(t, t + 1), dir(t + 1, t + 2))).toBeCloseTo(0);
  expect(Math.abs(turn(dir(3, 4), dir(5, 6)))).toBeCloseTo(45);
  expect(Math.abs(turn(dir(8, 9), dir(10, 11)))).toBeCloseTo(45);
  expect(Math.abs(turn(dir(13, 14), dir(15, 16)))).toBeCloseTo(90);
  // 17, the home entrance, sits on the arm's axis in the middle of the tip, and the lane runs inward.
  const [ex, ez] = trackHole(16);
  expect(Math.abs(ex)).toBeCloseTo(Math.abs(ez));
  expect(Math.hypot(...homeHole(1, 3))).toBeLessThan(Math.hypot(...homeHole(1, 0)));
});
