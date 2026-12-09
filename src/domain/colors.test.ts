import { expect, test } from 'vitest';
import { COLOR_IDS, MARBLE_COLORS, resolveColors } from './colors';

test('20 colours, all different', () => {
  expect(new Set(COLOR_IDS).size).toBe(20);
  expect(new Set(MARBLE_COLORS.map((c) => c.hex)).size).toBe(20);
});

test('seats keep their picks, the rest get their usual colour or the first free one, never twice', () => {
  expect(resolveColors([null, null, null, null])).toEqual(['red', 'blue', 'yellow', 'green']);
  expect(resolveColors(['pink', null, null, null])).toEqual(['pink', 'blue', 'yellow', 'green']);
  expect(resolveColors(['blue', null, null, null])).toEqual(['blue', 'red', 'yellow', 'green']);
  expect(resolveColors(['teal', 'teal', null, 'green'])).toEqual(['teal', 'blue', 'yellow', 'green']);
  for (const c of resolveColors(['yellow', 'red', 'green', 'blue'])) expect(c).toBeTruthy();
  expect(new Set(resolveColors(['red', 'red', 'red', 'red'])).size).toBe(4);
});
