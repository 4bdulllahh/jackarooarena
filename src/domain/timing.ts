// How long the table takes to show a move, so nobody (human or bot) plays before the marbles
// stop, and how long a bot "thinks". Shared by the 3D board, the server and offline play.
import { BASE, HOME, TRACK, entranceOf, ownerOf } from './board';

export const HOP_MS = 240; // one hole: slow enough to follow, like a hand stepping the marble
export const JUMP_MS = 700; // leaving base, going back to base, swaps
export const CARD_MS = 760; // a played card swirling to the middle
export const KILL_MS = 720; // the killer's step onto its victim: slow and heavy so a kill reads
export const SWAP_MS = 980; // a red J: two marbles float over each other
export const TURN_MS = 15_000; // a human's turn, then autoplay plays it for them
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
