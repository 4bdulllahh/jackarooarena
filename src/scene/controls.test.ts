import { expect, test } from 'vitest';
import { HOME } from '../domain/board';
import { cardOf } from '../domain/cards';
import { newMarbles } from '../domain/move';
import { afterPlay, killedBy, landing, optionGroups } from './controls';

const board = (placed: Record<number, number>) => {
  const m = newMarbles();
  for (const [k, v] of Object.entries(placed)) m[Number(k)] = v;
  return m;
};

test('a move lands where the rules say', () =>
  expect(
    landing(board({ 0: 10 }), 0, { kind: 'move', card: cardOf(3, 'clubs'), marble: 0, steps: 3 }),
  ).toEqual({ marble: 0, pos: 13 }));
test('exit lands the first base marble on your start', () =>
  expect(landing(board({}), 0, { kind: 'exit', card: cardOf(1, 'clubs') })).toEqual({ marble: 0, pos: 0 }));
test("an opponent's 5 lands past their home", () =>
  expect(
    landing(board({ 4: 14 }), 0, { kind: 'move', card: cardOf(5, 'clubs'), marble: 4, steps: 5 }),
  ).toEqual({ marble: 4, pos: 19 }));
test("a partner's 5 lands in their home", () =>
  expect(
    landing(board({ 8: 34 }), 0, { kind: 'move', card: cardOf(5, 'clubs'), marble: 8, steps: 5 }),
  ).toEqual({ marble: 8, pos: HOME + 2 }));
test('a swap lands on the target', () =>
  expect(
    landing(board({ 0: 5, 4: 30 }), 0, { kind: 'swap', card: cardOf(11, 'hearts'), marble: 0, target: 4 }),
  ).toEqual({ marble: 0, pos: 30 }));
test('burns have no landing', () =>
  expect(landing(board({}), 0, { kind: 'burn', card: cardOf(2, 'clubs') })).toBeNull());
test('base stays base for exits when the base is empty', () =>
  expect(
    landing(board({ 0: 1, 1: 2, 2: 3, 3: 4 }), 0, { kind: 'exit', card: cardOf(1, 'clubs') }),
  ).toBeNull());

test('a card offers one pill per kind of play (a red 10: Move and Burn)', () => {
  const ten = cardOf(10, 'hearts');
  const groups = optionGroups([
    { kind: 'move', card: ten, marble: 0, steps: 10 },
    { kind: 'move', card: ten, marble: 1, steps: 10 },
    { kind: 'burnNext', card: ten },
  ]);
  expect([...groups.keys()]).toEqual(['Move', 'Next player burns']);
  expect(groups.get('Move')).toHaveLength(2);
});

test('the preview marks every marble a K would kill on its way', () => {
  const before = board({ 0: 10, 4: 12, 8: 20 });
  const after = afterPlay(before, 0, { kind: 'king', card: cardOf(13, 'clubs'), marble: 0 });
  expect(killedBy(before, after).sort()).toEqual([4, 8]);
});
