// The adaptive bot's read on the people it plays: it watches every human play, using only what
// everyone can see (the board and the card that was played), and keeps a running rating per seat.
//   quality: of all the moves that card allowed, how good was the one they picked (0 worst, 1 best)
//   caution: did they keep their marbles out of reach when that card let them (0 reckless, 1 safe)
// Hands are never looked at: a bot learns your style from the table, like a person would.
import type { Player } from './board';
import { danger, score } from './bot';
import { type Game, type Play, applyPlay, legalPlays } from './game';

export interface Read {
  plays: number; // how many of their plays had a real choice and were judged
  quality: number;
  caution: number;
}

export const freshRead = (): Read => ({ plays: 0, quality: 0.5, caution: 0.5 });
export const freshReads = (): Read[] => [freshRead(), freshRead(), freshRead(), freshRead()];

/** How fast the read moves: early plays count a lot, later ones fine-tune it. */
const weight = (plays: number) => Math.max(0.12, 1 / (plays + 2));

/** Where a value sits between the worst and best choice (null when every choice was the same). */
const rank = (value: number, values: number[]): number | null => {
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  return hi - lo < 1e-9 ? null : (value - lo) / (hi - lo);
};

/**
 * Judge one play against everything the same card could have done. Null when there was nothing
 * to choose (a burn, a card with only one move) or the play isn't among them.
 */
export function judge(
  before: Game,
  player: Player,
  play: Play,
): { quality: number | null; caution: number | null } | null {
  if (!('card' in play) || play.kind === 'burn') return null;
  // The same table, with only the played card in hand: the choices anyone can see they had.
  const hands = before.hands.map((h, p) => (p === player ? [play.card] : h));
  const options = legalPlays({ ...before, hands }, player).filter((p) => 'card' in p && p.kind !== 'burn');
  if (options.length < 2) return null;
  const key = JSON.stringify(play);
  const chosen = options.findIndex((p) => JSON.stringify(p) === key);
  if (chosen < 0) return null;
  const fixed = () => 0.5; // the outcome of a play is the same whatever the coin says
  const after = options.map((p) => applyPlay({ ...before, hands }, player, p, fixed)!);
  const values = after.map((g) => score(g, player));
  const risks = after.map((g) => -danger(g, player));
  return { quality: rank(values[chosen]!, values), caution: rank(risks[chosen]!, risks) };
}

/** Fold one judged play into a seat's read. */
export function observe(read: Read, before: Game, player: Player, play: Play): Read {
  const j = judge(before, player, play);
  if (!j || (j.quality === null && j.caution === null)) return read;
  const w = weight(read.plays);
  return {
    plays: read.plays + 1,
    quality: j.quality === null ? read.quality : read.quality + (j.quality - read.quality) * w,
    caution: j.caution === null ? read.caution : read.caution + (j.caution - read.caution) * w,
  };
}

/** One number for how well a seat plays, 0..1 (quality counts most). */
export const skillOf = (read: Read): number => 0.7 * read.quality + 0.3 * read.caution;
