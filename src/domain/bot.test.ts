import { describe, expect, test } from 'vitest';
import type { Player } from './board';
import { WEIGHTS, adaptiveStrength, evaluate, botPlay, cardOdds, counterStyle, styled } from './bot';
import { cardOf } from './cards';
import { type Game, applyPlay, legalPlays, newGame } from './game';
import { newMarbles } from './move';

function seeded(seed: number): () => number {
  return () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
}

function game(hands: number[][], placed: Record<number, number>): Game {
  const marbles = newMarbles();
  for (const [m, pos] of Object.entries(placed)) marbles[Number(m)] = pos;
  return { marbles, hands, deck: [], discard: [], dealer: 3, deal: 0, turn: 0, pending: null, winner: null };
}

test('takes a kill over a plain move', () => {
  const SIX = cardOf(6, 'clubs');
  const play = botPlay(game([[SIX], [], [], []], { 0: 10, 1: 30, 4: 16 }), 0, seeded(1));
  expect(play).toEqual({ kind: 'move', card: SIX, marble: 0, steps: 6 });
});

test("doesn't kill its partner", () => {
  const SIX = cardOf(6, 'clubs');
  const play = botPlay(game([[SIX], [], [], []], { 0: 10, 1: 30, 8: 16 }), 0, seeded(1));
  expect(play).toEqual({ kind: 'move', card: SIX, marble: 1, steps: 6 });
});

test('uses a 5 to push an opponent past their home', () => {
  const FIVE = cardOf(5, 'clubs');
  // Player 3's marble waits at 14, two tiles before its entrance (16).
  const play = botPlay(game([[FIVE], [], [], []], { 0: 40, 12: 14 }), 0, seeded(1));
  expect(play).toEqual({ kind: 'move', card: FIVE, marble: 12, steps: 5 });
});

test('a Helper helps a partner who is behind', () => {
  const FIVE = cardOf(5, 'clubs');
  // Player 0 has three marbles out; partner 2 has one, 14 holes past its start (36).
  // A Helper, judged on the board alone (no look-ahead): moving the partner's marble beats moving our own.
  const g = game([[FIVE], [], [], []], { 0: 20, 1: 30, 2: 40, 8: 50 });
  const value = (marble: number) =>
    evaluate(
      applyPlay(g, 0, { kind: 'move', card: FIVE, marble, steps: 5 }, seeded(1))!,
      0,
      styled(WEIGHTS, 'helper'),
    );
  for (const own of [0, 1, 2]) expect(value(8)).toBeGreaterThan(value(own));
});

test('bots beat random players most of the time', () => {
  let botWins = 0;
  const games = 20;
  for (let seed = 1; seed <= games; seed++) {
    const random = seeded(seed);
    let g = newGame(random, (seed % 4) as Player);
    for (let turn = 0; turn < 5000 && g.winner === null; turn++) {
      const actor = (g.pending?.kind === 'pick' ? g.pending.by : g.turn) as Player;
      const plays = legalPlays(g, actor);
      const play = actor % 2 === 0 ? botPlay(g, actor, random) : plays[Math.floor(random() * plays.length)]!;
      g = applyPlay(g, actor, play, random)!;
    }
    if (g.winner === 0) botWins++;
  }
  expect(botWins).toBeGreaterThanOrEqual(games * 0.8);
}, 20_000); // 20 whole games with Hard's look-ahead

test('hard bots beat easy bots most of the time', () => {
  let hardWins = 0;
  const games = 12;
  for (let seed = 1; seed <= games; seed++) {
    const random = seeded(seed * 7);
    let g = newGame(random, (seed % 4) as Player);
    for (let turn = 0; turn < 5000 && g.winner === null; turn++) {
      const actor = (g.pending?.kind === 'pick' ? g.pending.by : g.turn) as Player;
      g = applyPlay(g, actor, botPlay(g, actor, random, actor % 2 === 0 ? 'hard' : 'easy'), random)!;
    }
    if (g.winner === 0) hardWins++;
  }
  expect(hardWins).toBeGreaterThan(games * 0.6);
});

test('adaptive bots play harder against strong players and when behind, softer when far ahead', () => {
  const g = newGame(seeded(3));
  const read = (skill: number) => ({ plays: 10, quality: skill, caution: skill });
  const weak = [read(0.2), read(0.2), read(0.2), read(0.2)];
  const strong = [read(0.95), read(0.95), read(0.95), read(0.95)];
  expect(adaptiveStrength(g, 0, strong)).toBeGreaterThan(adaptiveStrength(g, 0, weak) + 0.5);
  const ahead = game([[]], { 0: 70, 1: 60, 8: 50 }); // our marbles far along, theirs at base
  const behind = game([[]], { 4: 70, 5: 60, 12: 50 });
  expect(adaptiveStrength(behind, 0, weak)).toBeGreaterThan(adaptiveStrength(ahead, 0, weak));
});

test('card counting: a marble only a played-out card could reach is safe', () => {
  const threes = (['clubs', 'diamonds', 'hearts', 'spades'] as const).map((s) => cardOf(3, s));
  const odds = cardOdds({ ...game([[], [], [], []], {}), discard: threes }, 0);
  expect(odds(3)).toBeLessThan(0.6); // only the 7s can still make a 3
  expect(odds(4)).toBeGreaterThan(1); // the rest are a little likelier now
});

test('adaptive bots facing strong players beat easy bots most of the time', () => {
  let wins = 0;
  const games = 12;
  const strong = Array.from({ length: 4 }, () => ({ plays: 10, quality: 0.95, caution: 0.95 }));
  for (let seed = 1; seed <= games; seed++) {
    const random = seeded(seed * 11);
    let g = newGame(random, (seed % 4) as Player);
    for (let turn = 0; turn < 5000 && g.winner === null; turn++) {
      const actor = (g.pending?.kind === 'pick' ? g.pending.by : g.turn) as Player;
      const play = botPlay(g, actor, random, actor % 2 === 0 ? 'adaptive' : 'easy', strong);
      g = applyPlay(g, actor, play, random)!;
    }
    if (g.winner === 0) wins++;
  }
  expect(wins).toBeGreaterThan(games * 0.6);
});

describe('personalities', () => {
  test('each style leans one way from the same weights', () => {
    expect(styled(WEIGHTS, 'racer').home).toBeGreaterThan(WEIGHTS.home);
    expect(styled(WEIGHTS, 'helper').partner).toBeGreaterThan(WEIGHTS.partner);
    expect(styled(WEIGHTS, 'blocker').block).toBeGreaterThan(WEIGHTS.block);
    expect(styled(WEIGHTS, 'hunter').threat).toBeGreaterThan(WEIGHTS.threat);
    expect(styled(WEIGHTS)).toBe(WEIGHTS);
  });

  test('adaptive counters the people across the table once it has a read', () => {
    const read = (caution: number, quality = 0.5) => ({ plays: 6, quality, caution });
    const reads = (r: ReturnType<typeof read>) => [read(0.5), r, read(0.5), r];
    expect(counterStyle(0)).toBeUndefined();
    expect(counterStyle(0, reads(read(0.2)))).toBe('hunter');
    expect(counterStyle(0, reads(read(0.8)))).toBe('racer');
    expect(counterStyle(0, reads(read(0.5, 0.9)))).toBe('blocker');
    expect(counterStyle(0, reads(read(0.5, 0.3)))).toBe('helper');
  });
});
