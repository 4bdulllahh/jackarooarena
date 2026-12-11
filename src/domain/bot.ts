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

/**
 * What a bot cares about, as weights on parts of the table (all from its team's side). Tuned by
 * self-play (`npx tsx tools/tune-bots.ts`); personalities (Racer, Helper...) scale them.
 */
export interface Weights {
  progress: number; // how far our marbles have got, minus theirs
  partner: number; // extra for the team member who is behind (a team only wins with all 8 home)
  home: number; // marbles in a home lane
  out: number; // marbles out of base
  danger: number; // our marbles an opponent could land on next turn
  threat: number; // their marbles we could land on next turn
  block: number; // our marbles on our own start with enemies stuck behind them
  keep: number; // saving good cards (A, K, 5, 7, red specials) for later
  burn: number; // making an opponent burn a card (red 10 / Q)
}

/** Tuned by tools/tune-bots.ts: 40 generations of 100 games, then 78% of 200 games against the hand-set weights. */
export const WEIGHTS: Weights = {
  progress: 0.37,
  partner: 0,
  home: 14.21,
  out: 11.47,
  danger: 1.38,
  threat: 0,
  block: 0.98,
  keep: 2.39,
  burn: 16.38,
};

/**
 * Bot personalities, each a twist on the tuned weights. Every bot still attacks and defends at once;
 * a style only leans one way. Racer rushes home, Helper drags the partner along, Blocker sits on
 * its start and plays safe, Hunter goes after exposed marbles.
 */
export const STYLES = ['racer', 'helper', 'blocker', 'hunter'] as const;
export type Style = (typeof STYLES)[number];

export function styled(w: Weights, style?: Style): Weights {
  switch (style) {
    case 'racer':
      return {
        ...w,
        progress: w.progress * 1.2,
        home: w.home + 6,
        danger: w.danger * 0.6,
        threat: w.threat * 0.5,
      };
    case 'helper':
      return { ...w, partner: w.partner + 1.5, burn: w.burn * 0.8 };
    case 'blocker':
      return { ...w, block: w.block + 4, danger: w.danger * 1.3, threat: w.threat * 0.8 };
    case 'hunter':
      return { ...w, threat: w.threat + 1.2, danger: w.danger * 0.8, burn: w.burn * 1.3 };
    default:
      return w;
  }
}

/**
 * Adaptive bots pick the style that counters the people across the table (their read): reckless
 * players get hunted, careful ones get outrun, strong ones get blocked, and otherwise it helps its
 * partner. Before it has a read, it plays balanced.
 */
export function counterStyle(player: Player, reads?: readonly Read[]): Style | undefined {
  const them = [(player + 1) % 4, (player + 3) % 4].map((p) => reads?.[p]).filter((r) => r && r.plays >= 4);
  if (!them.length) return undefined;
  const caution = them.reduce((s, r) => s + r!.caution, 0) / them.length;
  const quality = them.reduce((s, r) => s + r!.quality, 0) / them.length;
  if (caution < 0.4) return 'hunter';
  if (caution > 0.65) return 'racer';
  if (quality > 0.7) return 'blocker';
  return 'helper';
}

const count = (game: Game, p: Player, test: (pos: number) => boolean) =>
  marblesOf(p).filter((m) => test(game.marbles[m]!)).length;

/** Our marbles sitting on our own start with an enemy marble 1 to 12 holes behind (stuck). */
function blocking(game: Game, player: Player): number {
  let n = 0;
  for (const p of PLAYERS.filter((q) => sameTeam(q, player)))
    for (const m of marblesOf(p)) {
      if (game.marbles[m] !== startOf(p)) continue;
      for (const e of PLAYERS.filter((q) => !sameTeam(q, player)))
        for (const em of marblesOf(e)) {
          const pos = game.marbles[em]!;
          const behind = (startOf(p) - pos + TRACK) % TRACK;
          if (isTrack(pos) && behind >= 1 && behind <= 12) n++;
        }
    }
  return n;
}

/** The whole table from `player`'s team's side, weighed by `w`. */
export function evaluate(game: Game, player: Player, w: Weights, odds?: (steps: number) => number): number {
  if (game.winner !== null) return game.winner === player % 2 ? 1e6 : -1e6;
  const each = PLAYERS.map((p) => marblesOf(p).reduce((sum, m) => sum + progress(game.marbles[m]!, p), 0));
  const team = (t: number) => each[t]! + each[t + 2]! + w.partner * Math.min(each[t]!, each[t + 2]!);
  const us = player % 2;
  const diff = (test: (pos: number) => boolean) =>
    count(game, us as Player, test) +
    count(game, (us + 2) as Player, test) -
    count(game, (us + 1) as Player, test) -
    count(game, ((us + 3) % 4) as Player, test);
  let v = w.progress * (team(us) - team(1 - us));
  if (w.home) v += w.home * diff((pos) => pos >= HOME);
  if (w.out) v += w.out * diff((pos) => pos !== BASE);
  if (w.danger) v -= w.danger * danger(game, player, odds);
  if (w.threat) v += w.threat * danger(game, ((player + 1) % 4) as Player);
  if (w.block) v += w.block * blocking(game, player);
  return v;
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
  style?: Style,
  weights: Weights = WEIGHTS,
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
  // Medium doesn't look at danger; adaptive weighs it more the stronger it plays.
  const careful = level === 'hard' ? 1 : level === 'adaptive' ? 1.2 * strength : 0;
  const leaned = styled(weights, level === 'adaptive' ? counterStyle(player, reads) : style);
  const w = { ...leaned, danger: leaned.danger * careful };
  const noise = level === 'hard' ? 0.5 : level === 'adaptive' ? 0.5 + 11.5 * (1 - strength) : 12;

  const scored = plays.map((play) => {
    const after = applyPlay(game, player, play, random)!;
    const base = evaluate(after, player, w, odds);
    let value = base;
    if (play.kind === 'burnNext' || play.kind === 'pickNext') {
      const victim =
        after.pending?.kind === 'pick'
          ? after.pending.victim
          : after.pending?.kind === 'mustBurn'
            ? after.turn
            : null;
      if (victim !== null) value += sameTeam(victim, player) ? -w.burn : w.burn;
    }
    value -= 'card' in play ? w.keep * keepValue(play.card) : 0;
    // Burning the whole hand gives up the round: only when every card is worth nothing anyway.
    if (play.kind === 'burnAll')
      value -= w.keep * (1 + game.hands[player]!.reduce((sum, c) => sum + keepValue(c), 0));
    return { play, after, base, value: value + random() * noise }; // noise: ties at random, lower levels misjudge
  });
  // Hard (and Adaptive at its best) looks one move further for its best few plays: what could the
  // next opponent do back? Their hand is guessed from the cards nobody has seen, never peeked at.
  // Skipped on turns with very many plays (7 splits), which would cost the server too much CPU.
  if ((level === 'hard' || (level === 'adaptive' && strength > 0.7)) && plays.length <= 30) {
    scored.sort((a, b) => b.value - a.value);
    scored.length = Math.min(scored.length, LOOK_PLAYS); // only the plays looked at compete
    for (const s of scored) s.value += reply(s.after, player, w, random) - s.base;
  }
  let best = scored[0]!;
  for (const s of scored) if (s.value > best.value) best = s;
  return best.play;
}

const LOOK_PLAYS = 3; // plays looked at one move further
const LOOK_HANDS = 2; // guessed hands for the opponent per play (kept small: the server's CPU is free-plan)

/** Our team's value after the next opponent's best answer to `after`, averaged over guessed hands. */
function reply(after: Game, player: Player, w: Weights, random: () => number): number {
  const opp = after.turn;
  const size = after.hands[opp]!.length;
  if (after.winner !== null || after.pending || sameTeam(opp, player) || size === 0)
    return evaluate(after, player, w);
  const seen = new Set([...after.discard, ...after.hands[player]!]);
  const unseen = Array.from({ length: 52 }, (_, c) => c).filter((c) => !seen.has(c));
  let total = 0;
  for (let i = 0; i < LOOK_HANDS; i++) {
    for (let j = 0; j < size; j++) {
      const k = j + Math.floor(random() * (unseen.length - j));
      [unseen[j], unseen[k]] = [unseen[k]!, unseen[j]!];
    }
    const guess = { ...after, hands: after.hands.map((h, p) => (p === opp ? unseen.slice(0, size) : h)) };
    let worst = evaluate(guess, player, w);
    let theirBest = -Infinity;
    for (const play of legalPlays(guess, opp)) {
      const next = applyPlay(guess, opp, play, random);
      if (!next) continue;
      const theirs = evaluate(next, opp, WEIGHTS);
      if (theirs > theirBest) [theirBest, worst] = [theirs, evaluate(next, player, w)];
    }
    total += worst;
  }
  return total / LOOK_HANDS;
}
