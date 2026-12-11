// How long the table takes to show a move, so nobody (human or bot) plays before the marbles
// stop, and how long a bot "thinks". Shared by the 3D board, the server and offline play.
import { BASE, HOME, TRACK, entranceOf, ownerOf } from './board';

export const HOP_MS = 240; // one hole: slow enough to follow, like a hand stepping the marble
export const JUMP_MS = 700; // leaving base, going back to base, swaps
export const CARD_MS = 760; // a played card swirling to the middle
export const KILL_MS = 720; // the killer's step onto its victim: slow and heavy so a kill reads
export const SWAP_MS = 980; // a red J: two marbles float over each other
export const DEAL_MS = 520; // one dealt card's flight from the deck into a hand
export const DEAL_GAP_MS = 110; // between one player's cards
export const DEAL_SEAT_MS = 260; // a pause before the next player's cards
export const COUNTDOWN_MS = 3000; // 3, 2, 1 on every screen before a match deals
export const TURN_MS = 19_000; // a human's turn, then autoplay plays it for them
export const MISSES_FOR_AUTO = 3; // missed turns in a row before autoplay stays on

/** A human ran out of time: autoplay plays this turn, and the third miss in a row keeps it on. */
export const missTurn = (missed: number): { missed: number; auto: boolean } => ({
  missed: missed + 1,
  auto: missed + 1 >= MISSES_FOR_AUTO,
});

/** True when marble m traded holes with another marble (a red J swap). */
export const isSwap = (before: readonly number[], after: readonly number[], m: number): boolean =>
  after.some((to, n) => n !== m && to === before[m] && after[m] === before[n] && to !== after[m]);

/** Time until every marble that changed between `before` and `after` has settled. */
export function animationMs(before: readonly number[], after: readonly number[]): number {
  let longest = 0;
  let kills = 0;
  before.forEach((from, m) => {
    const to = after[m]!;
    if (from === to) return;
    if (to === BASE) kills += 1;
    else if (isSwap(before, after, m)) longest = Math.max(longest, SWAP_MS);
    else if (from === BASE) longest = Math.max(longest, JUMP_MS);
    else if (from >= HOME) longest = Math.max(longest, (to - from) * HOP_MS);
    else if (to >= HOME) {
      const steps = ((entranceOf(ownerOf(m)) - from + TRACK) % TRACK) + 1 + (to - HOME);
      longest = Math.max(longest, steps * HOP_MS);
    } else {
      const steps = Math.min((to - from + TRACK) % TRACK, (from - to + TRACK) % TRACK);
      longest = Math.max(longest, steps <= 13 ? steps * HOP_MS : JUMP_MS);
    }
  });
  // Each kill slows one step of the killer, then the victim flies home.
  return Math.max(CARD_MS, longest + kills * (KILL_MS - HOP_MS) + (kills ? JUMP_MS : 0));
}

/** A human-looking pause before a bot plays: about one and a half to four seconds, mostly two or three. */
export const thinkMs = (random: () => number): number => 1500 + random() * 1000 + random() * random() * 1500;

/** When the `card`th dealt card of the `order`th player (0 = the one who starts) leaves the deck, in ms. */
export const dealAt = (order: number, card: number, perHand: number): number =>
  order * (perHand * DEAL_GAP_MS + DEAL_SEAT_MS) + card * DEAL_GAP_MS;

/** A whole deal: everyone's hand, one player at a time. */
export const dealMs = (perHand: number): number => dealAt(3, perHand - 1, perHand) + DEAL_MS;

/** Time the table needs to show one update: the card flies to the middle, then the marbles move, then any deal. */
export const tableMs = (
  before: readonly number[],
  after: readonly number[],
  thrown: boolean,
  dealtPerHand: number,
): number => (thrown ? CARD_MS : 0) + animationMs(before, after) + (dealtPerHand ? dealMs(dealtPerHand) : 0);
