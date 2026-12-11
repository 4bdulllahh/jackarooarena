// Match stats for the end screen, counted as plays are applied. Everything here is public:
// every player saw these moves happen.
import { BASE, HOME, type Player, ownerOf, sameTeam } from './board';
import type { Game, Play } from './game';

export interface Stats {
  kills: number[]; // opponents' marbles each player sent back to base
  burned: number[]; // cards each player burned: their own, a whole hand, or a victim's with a red 10 or Q
  home: number[]; // marbles each player moved into a home lane
  longest: number[]; // each player's longest single move, in holes
  swaps: number[]; // red J swaps each player made
  blocks: number[]; // times a player's marble stopped an opponent's move (countBlocks in game.ts)
  ragebaits: number[]; // Ragebait quick chat lines each player sent (counted by the server)
}

export const emptyStats = (): Stats => ({
  kills: [0, 0, 0, 0],
  burned: [0, 0, 0, 0],
  home: [0, 0, 0, 0],
  longest: [0, 0, 0, 0],
  swaps: [0, 0, 0, 0],
  blocks: [0, 0, 0, 0],
  ragebaits: [0, 0, 0, 0],
});

/** Count one play into `stats`: `before` is the game it was played on, `after` the marbles it left. */
export function recordPlay(
  stats: Stats,
  before: Game,
  player: Player,
  play: Play,
  after: readonly number[],
): void {
  before.marbles.forEach((from, m) => {
    const to = after[m]!;
    if (from !== BASE && to === BASE && !sameTeam(ownerOf(m), player)) stats.kills[player]! += 1;
    if (from < HOME && to >= HOME) stats.home[player]! += 1;
  });
  const steps =
    play.kind === 'move'
      ? Math.abs(play.steps)
      : play.kind === 'king'
        ? 13
        : play.kind === 'split'
          ? Math.max(play.a.steps, play.b.steps)
          : 0;
  stats.longest[player] = Math.max(stats.longest[player]!, steps);
  if (play.kind === 'swap') stats.swaps[player]! += 1;
  // A red 10's forced burn and a red Q's pick count for whoever played the red card.
  const pending = before.pending;
  if (play.kind === 'pickBurn' && pending?.kind === 'pick') stats.burned[pending.by]! += 1;
  else if (play.kind === 'burn') stats.burned[pending?.kind === 'mustBurn' ? pending.by : player]! += 1;
  else if (play.kind === 'burnAll') stats.burned[player]! += before.hands[player]!.length;
}

/** MVP points: a kill is worth 3, a marble home 2, a burned card 1. */
export const mvpScore = (stats: Stats, p: number): number =>
  stats.kills[p]! * 3 + stats.home[p]! * 2 + stats.burned[p]!;

/** The player with the highest value (the winning team first on a tie), or null when all are 0. */
export function leader(values: readonly number[], winner: 0 | 1 | null): number | null {
  let best: number | null = null;
  for (let p = 0; p < values.length; p++) {
    const v = values[p]!;
    if (v <= 0) continue;
    const b = best === null ? -1 : values[best]!;
    if (v > b || (v === b && p % 2 === winner && best! % 2 !== winner)) best = p;
  }
  return best;
}
