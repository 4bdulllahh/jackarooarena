import {
  BASE,
  HOME,
  PLAYERS,
  type Player,
  TRACK,
  isTrack,
  marblesOf,
  ownerOf,
  sameTeam,
  startOf,
} from './board';
import { type Card, rankOf } from './cards';
import { type Game, type Play, applyPlay, legalPlays } from './game';
import { type Read, skillOf } from './adaptive';

/** How far a marble has got: base 0, then distance from its start, then home holes. */
function progress(pos: number, owner: Player): number {
  if (pos === BASE) return 0;
  if (pos >= HOME) return 100 + (pos - HOME) * 3;
  return 10 + ((pos - startOf(owner) + TRACK) % TRACK);
}

/**
 * The board from `player`'s team's side: our progress minus theirs. A team only wins with all
 * 8 marbles home, so the player lagging behind counts extra: bots help a partner who is behind.
 */
export function score(game: Game, player: Player): number {
  if (game.winner !== null) return game.winner === player % 2 ? 1e6 : -1e6;
  const each = PLAYERS.map((p) => marblesOf(p).reduce((sum, m) => sum + progress(game.marbles[m]!, p), 0));
  const team = (t: number) => each[t]! + each[t + 2]! + 0.5 * Math.min(each[t]!, each[t + 2]!);
  return team(player % 2) - team((player + 1) % 2);
}

// Cards worth keeping: exits (A, K), the flexible 5 and 7, the red specials.
function keepValue(card: Card): number {
  return [0, 6, 1, 1, 3, 5, 1, 4, 1, 1, 2, 2, 2, 6][rankOf(card)]!;
}

export type Level = 'easy' | 'medium' | 'hard' | 'adaptive';
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard', 'adaptive'];

/**
 * Our marbles an opponent could land on next turn (1 to 12 tiles behind them), not safe on a start.
 * `odds` weighs each distance by how likely a card for it is still out there (card counting).
 */
export function danger(game: Game, player: Player, odds: (steps: number) => number = () => 1): number {
  let risk = 0;
  game.marbles.forEach((pos, m) => {
    const owner = ownerOf(m);
    if (!sameTeam(owner, player) || !isTrack(pos) || pos === startOf(owner)) return;
    for (const enemy of PLAYERS.filter((p) => !sameTeam(p, player)))
      for (const e of game.marbles.slice(enemy * 4, enemy * 4 + 4))
        if (isTrack(e) && (pos - e + TRACK) % TRACK >= 1 && (pos - e + TRACK) % TRACK <= 12)
          risk += odds((pos - e + TRACK) % TRACK);
  });
  return risk;
}

/**
 * Card counting from what is public: of the cards nobody has seen played (not in the discard, not
 * in our own hand), the share that moves a marble exactly `steps` (7s split any way, A also 11).
 */
export function cardOdds(game: Game, player: Player): (steps: number) => number {
  const seen = new Set([...game.discard, ...game.hands[player]!]);
  const left = Array.from({ length: 52 }, (_, c) => c).filter((c) => !seen.has(c));
  const moves = (r: number, steps: number) =>
    r === steps || (r === 7 && steps <= 7) || (r === 1 && steps === 11);
  const share = (ranks: number[], steps: number) =>
    ranks.filter((r) => moves(r, steps)).length / Math.max(1, ranks.length);
  const fresh = Array.from({ length: 52 }, (_, c) => rankOf(c));
  const ranks = left.map(rankOf);
  return (steps) => share(ranks, steps) / share(fresh, steps); // 1 = as likely as in a fresh deck
}

/**
 * How hard an adaptive bot plays, 0..1: a little above the people on the other team (their read),
 * harder when its team is behind, softer when far ahead. Competitive, never out of reach.
 */
export function adaptiveStrength(game: Game, player: Player, reads?: readonly Read[]): number {
  const watched = [(player + 1) % 4, (player + 3) % 4].map((p) => reads?.[p]).filter((r) => r && r.plays > 0);
  const target = watched.length ? watched.reduce((s, r) => s + skillOf(r!), 0) / watched.length : 0.6;
  const lead = Math.max(-1, Math.min(1, score(game, player) / 150)); // our team ahead > 0
  return Math.max(0.15, Math.min(1, target + 0.1 - lead * 0.3));
}

/**
 * Pick a play for a bot. Easy mostly plays whatever, medium plays well but sloppily, hard also
 * keeps its marbles out of reach of the opponents.
 *
 * Scoring: the play that leaves our team furthest ahead wins, saving good cards on ties.
 * Burning a card from an opponent's hand counts as a small win; from our partner's, a loss.
 */
export function botPlay(
  game: Game,
  player: Player,
  random: () => number,
  level: Level = 'hard',
  reads?: readonly Read[],
): Play {
  const plays = legalPlays(game, player);
  if (plays.length === 0) throw new Error(`Player ${player} has nothing to play`);
  const any = () => plays[Math.floor(random() * plays.length)]!;
  // Each level as a strength: easy 0.1, medium 0.45, hard 0.85; adaptive moves with the table.
  const strength =
    level === 'adaptive'
      ? adaptiveStrength(game, player, reads)
      : { easy: 0.1, medium: 0.45, hard: 0.85 }[level];
  if (plays[0]!.kind === 'pickBurn' || (level === 'easy' && random() < 0.6)) return any();
  if (level === 'adaptive' && random() < Math.max(0, 0.3 - strength)) return any(); // a weak moment
  const odds = level === 'adaptive' && strength > 0.75 ? cardOdds(game, player) : undefined;
  const careful = level === 'hard' ? 1.5 : level === 'adaptive' ? 1.8 * strength : 0;
  const noise = level === 'hard' ? 0.5 : level === 'adaptive' ? 0.5 + 11.5 * (1 - strength) : 12;

  let best: Play = plays[0]!;
  let bestValue = -Infinity;
  for (const play of plays) {
    const after = applyPlay(game, player, play, random)!;
    let value = score(after, player);
    if (play.kind === 'burnNext' || play.kind === 'pickNext') {
      const victim =
        after.pending?.kind === 'pick'
          ? after.pending.victim
          : after.pending?.kind === 'mustBurn'
            ? after.turn
            : null;
      if (victim !== null) value += sameTeam(victim, player) ? -8 : 8;
    }
    value -= 'card' in play ? keepValue(play.card) : 0;
    // Burning the whole hand gives up the round: only when every card is worth nothing anyway.
    if (play.kind === 'burnAll') value -= 1 + game.hands[player]!.reduce((sum, c) => sum + keepValue(c), 0);
    if (careful) value -= danger(after, player, odds) * careful;
    value += random() * noise; // ties broken at random; lower levels misjudge
    if (value > bestValue) [best, bestValue] = [play, value];
  }
  return best;
}
