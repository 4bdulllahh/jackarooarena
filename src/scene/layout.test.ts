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
