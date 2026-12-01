import { expect, test } from 'vitest';
import { BASE, HOME } from './board';
import { type Game, newGame } from './game';
import { emptyStats, leader, mvpScore, recordPlay } from './stats';

const game = (marbles: Record<number, number>, extra: Partial<Game> = {}): Game => ({
  ...newGame(() => 0.5),
  marbles: Array.from({ length: 16 }, (_, m) => marbles[m] ?? BASE),
  ...extra,
});
const after = (marbles: Record<number, number>) => Array.from({ length: 16 }, (_, m) => marbles[m] ?? BASE);

test('kills count opponents only, and moves count their holes and marbles home', () => {
  const stats = emptyStats();
  // Player 0 moves 5 holes onto an opponent (marble 4) and knocks its partner's marble 8 off too.
  recordPlay(
    stats,
    game({ 0: 3, 4: 8, 8: 6 }),
    0,
    { kind: 'move', card: 4, marble: 0, steps: 5 },
    after({ 0: 8 }),
  );
  expect(stats.kills[0]).toBe(1);
  expect(stats.longest[0]).toBe(5);
  recordPlay(stats, game({ 0: 70 }), 0, { kind: 'king', card: 12, marble: 0 }, after({ 0: HOME + 1 }));
  expect(stats.home[0]).toBe(1);
  expect(stats.longest[0]).toBe(13);
});

test('burns: your own, a whole hand, and red 10 or Q burns count for the attacker', () => {
  const stats = emptyStats();
  const hands = [[1, 2, 3, 4], [5], [], []];
  recordPlay(stats, game({}, { hands }), 0, { kind: 'burnAll' }, after({}));
  expect(stats.burned[0]).toBe(4);
  recordPlay(
    stats,
    game({}, { pending: { kind: 'mustBurn', by: 3 } }),
    0,
    { kind: 'burn', card: 1 },
    after({}),
  );
  expect(stats.burned[3]).toBe(1);
  recordPlay(
    stats,
    game({}, { pending: { kind: 'pick', by: 2, victim: 1 } }),
    1,
    { kind: 'pickBurn', index: 0 },
    after({}),
  );
  expect(stats.burned[2]).toBe(1);
  expect(mvpScore(stats, 0)).toBe(4);
});

test('the leader is the highest, the winning team on a tie, nobody when all are 0', () => {
  expect(leader([1, 3, 2, 0], 0)).toBe(1);
  expect(leader([0, 2, 2, 0], 0)).toBe(2);
  expect(leader([2, 2, 0, 0], 1)).toBe(1);
  expect(leader([0, 0, 0, 0], 0)).toBeNull();
});
