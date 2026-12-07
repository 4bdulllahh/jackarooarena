import { expect, test } from 'vitest';
import { BASE, HOME } from './board';
import {
  CARD_MS,
  HOP_MS,
  JUMP_MS,
  KILL_MS,
  SWAP_MS,
  animationMs,
  dealAt,
  dealMs,
  isSwap,
  missTurn,
  tableMs,
} from './timing';

const board = (moves: Record<number, number>) => Array.from({ length: 16 }, (_, m) => moves[m] ?? BASE);

test('a walk takes a hop per hole, backward too', () => {
  expect(animationMs(board({ 0: 5 }), board({ 0: 15 }))).toBe(10 * HOP_MS);
  expect(animationMs(board({ 0: 2 }), board({ 0: 74 }))).toBe(4 * HOP_MS);
});

test('a kill slows the killing step, then waits for the knocked marble to fly home', () => {
  expect(animationMs(board({ 0: 5, 4: 8 }), board({ 0: 8 }))).toBe(2 * HOP_MS + KILL_MS + JUMP_MS);
  // A K killing two on the way: both steps are slow.
  expect(animationMs(board({ 0: 5, 4: 7, 8: 9 }), board({ 0: 10 }))).toBe(3 * HOP_MS + 2 * KILL_MS + JUMP_MS);
});

test('walking into home counts the holes up to the entrance and inside', () =>
  expect(animationMs(board({ 0: 72 }), board({ 0: HOME + 1 }))).toBe(4 * HOP_MS)); // 73, 74, then home 0 and 1

test('a burn still waits for the card to land', () =>
  expect(animationMs(board({}), board({}))).toBe(CARD_MS));

test('a red J swap floats, however far apart the marbles are', () => {
  const before = board({ 0: 3, 4: 40 });
  const after = board({ 0: 40, 4: 3 });
  expect(isSwap(before, after, 0)).toBe(true);
  expect(isSwap(board({ 0: 3 }), board({ 0: 8 }), 0)).toBe(false);
  expect(animationMs(before, after)).toBe(SWAP_MS);
});

test('autoplay plays one missed turn, and stays on after three in a row', () => {
  expect(missTurn(0)).toEqual({ missed: 1, auto: false });
  expect(missTurn(1)).toEqual({ missed: 2, auto: false });
  expect(missTurn(2)).toEqual({ missed: 3, auto: true });
});

test('a deal goes one player at a time, after the card and the marbles', () => {
  expect(dealAt(0, 3, 4)).toBeLessThan(dealAt(1, 0, 4)); // the starter gets all four first
  expect(dealMs(5)).toBeGreaterThan(dealMs(4));
  expect(tableMs(board({ 0: 5 }), board({ 0: 15 }), true, 4)).toBe(CARD_MS + 10 * HOP_MS + dealMs(4));
  expect(tableMs(board({}), board({}), false, 0)).toBe(CARD_MS);
});
