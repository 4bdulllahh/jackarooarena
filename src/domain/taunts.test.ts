import { describe, expect, test } from 'vitest';
import { cardOf } from './cards';
import { type Game, type Play, applyPlay } from './game';
import { newMarbles } from './move';
import { CHAT, botMoods, chatLabel, isChat, isTaunt, isTeamChat, killed, reactionLabel } from './taunts';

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

describe('bot moods', () => {
  const g = (placed: Record<number, number>): Game => {
    const marbles = newMarbles();
    for (const [m, pos] of Object.entries(placed)) marbles[Number(m)] = pos;
    const five = cardOf(5, 'clubs');
    return {
      marbles,
      hands: [[five], [], [], []],
      deck: [],
      discard: [],
      dealer: 3,
      deal: 0,
      turn: 0,
      pending: null,
      winner: null,
    };
  };
  const always = () => 0;
  const bots = [false, true, true, true];

  test('a bot whose marble you shove with a 5 gets cross; a human never speaks for themselves', () => {
    const before = g({ 4: 55 });
    const play: Play = { kind: 'move', card: cardOf(5, 'clubs'), marble: 4, steps: 5 };
    const after = applyPlay(before, 0, play, always)!;
    const moods = botMoods(before, after, 0, play, bots, always);
    expect(moods).toHaveLength(1);
    expect(moods[0]!.seat).toBe(1);
    expect(botMoods(before, after, 0, play, [false, false, false, false], always)).toEqual([]);
  });

  test('a killed bot sulks, the bot that killed gloats', () => {
    const before = { ...g({ 8: 10, 4: 13 }), hands: [[], [], [cardOf(3, 'clubs')], []], turn: 2 as const };
    const play: Play = { kind: 'move', card: cardOf(3, 'clubs'), marble: 8, steps: 3 };
    const after = applyPlay(before, 2, play, always)!;
    const seats = botMoods(before, after, 2, play, bots, always)
      .map((m) => m.seat)
      .sort();
    expect(seats).toEqual([1, 2]);
  });

  test('nobody says a word when chance says no', () => {
    const before = g({ 4: 55 });
    const play: Play = { kind: 'move', card: cardOf(5, 'clubs'), marble: 4, steps: 5 };
    expect(botMoods(before, applyPlay(before, 0, play, always)!, 0, play, bots, () => 0.99)).toEqual([]);
  });
});

test('watcher reactions: known ids have labels, anything else is refused', () => {
  expect(reactionLabel('react-gg')).toBe('GG');
  expect(reactionLabel('rage-easy')).toBeNull();
});
