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

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard'];

/** Our marbles an opponent could land on next turn (1 to 12 tiles behind them), not safe on a start. */
export function danger(game: Game, player: Player): number {
  let risk = 0;
  game.marbles.forEach((pos, m) => {
    const owner = ownerOf(m);
    if (!sameTeam(owner, player) || !isTrack(pos) || pos === startOf(owner)) return;
    for (const enemy of PLAYERS.filter((p) => !sameTeam(p, player)))
      for (const e of game.marbles.slice(enemy * 4, enemy * 4 + 4))
        if (isTrack(e) && (pos - e + TRACK) % TRACK >= 1 && (pos - e + TRACK) % TRACK <= 12) risk += 1;
  });
  return risk;
}

/**
 * Pick a play for a bot. Easy mostly plays whatever, medium plays well but sloppily, hard also
 * keeps its marbles out of reach of the opponents.
 *
 * Scoring: the play that leaves our team furthest ahead wins, saving good cards on ties.
 * Burning a card from an opponent's hand counts as a small win; from our partner's, a loss.
 */
export function botPlay(game: Game, player: Player, random: () => number, level: Level = 'hard'): Play {
  const plays = legalPlays(game, player);
  if (plays.length === 0) throw new Error(`Player ${player} has nothing to play`);
  const any = () => plays[Math.floor(random() * plays.length)]!;
  if (plays[0]!.kind === 'pickBurn' || (level === 'easy' && random() < 0.6)) return any();

  let best: Play = plays[0]!;
  let bestValue = -Infinity;
  for (const play of plays) {
    const after = applyPlay(game, player, play, random)!;
    let value = score(after, player);
    if (play.kind === 'burnNext' || play.kind === 'pickNext') {
      const victim = after.pending?.kind === 'pick' ? after.pending.victim : after.turn;
      value += sameTeam(victim, player) ? -8 : 8;
    }
    value -= 'card' in play ? keepValue(play.card) : 0;
    // Burning the whole hand gives up the round: only when every card is worth nothing anyway.
    if (play.kind === 'burnAll') value -= 1 + game.hands[player]!.reduce((sum, c) => sum + keepValue(c), 0);
    if (level === 'hard') value -= danger(after, player) * 1.5;
    value += random() * (level === 'hard' ? 0.5 : 12); // ties broken at random; lower levels misjudge
    if (value > bestValue) [best, bestValue] = [play, value];
  }
  return best;
}
