import { expect, test } from 'vitest';
import { CHAT, chatLabel, isChat, isTaunt, isTeamChat, killed } from './taunts';

test('only preset taunts are accepted', () => {
  expect(isTaunt('yalla')).toBe(true);
  expect(isTaunt('<script>')).toBe(false);
  expect(isTaunt(3)).toBe(false);
});

test('spots a kill', () => {
  expect(killed([5, -1], [-1, 0])).toBe(true);
  expect(killed([-1, 5], [0, 7])).toBe(false);
});

test('quick chat: every line has a unique id, plain punctuation, and only Team lines are team-only', () => {
  const ids = CHAT.flatMap((g) => g.lines.map((l) => l.id));
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of ids) {
    expect(isChat(id)).toBe(true);
    expect(chatLabel(id)).not.toMatch(/[–—…]/);
  }
  expect(isChat('yalla')).toBe(true); // taunts are chat lines too
  expect(isChat('<script>')).toBe(false);
  expect(isTeamChat('team-help')).toBe(true);
  expect(isTeamChat('msg-thanks')).toBe(false);
  // Team talk never names a card (no telling your partner what to play).
  const team = CHAT.find((g) => g.id === 'team')!
    .lines.map((l) => l.label)
    .join(' ');
  expect(team).not.toMatch(/\b(A|K|Q|J|[2-9]|10|card|seven|ace|king|queen|jack)\b/i);
});
