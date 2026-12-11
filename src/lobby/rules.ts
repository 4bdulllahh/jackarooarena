// How to play: one scrolling list in the menu window, and the short help shown when you hover a card.
// The house rules in full are in docs/braindump.md.
import { type Card, cardName, isRed, rankOf } from '../domain/cards';
import { ownerOf } from '../domain/board';
import type { LogEntry } from '../domain/game';

export const RULES: [title: string, text: string][] = [
  [
    'The goal',
    "2 against 2, partners sit opposite. Get all 8 of your team's marbles home to win. All yours home? Your cards move your partner's.",
  ],
  [
    'Cards and turns',
    'Everyone gets 4 cards, then 4, then 5. Play one card a turn; turns pass to your right. No card fits? You burn (throw away) one.',
  ],
  ['Burn all', 'Nothing playable in a fresh hand? Burn the whole hand at once and sit out the round.'],
  [
    'Leaving base and killing',
    'Leave base with an A or a K. A move can jump over 1 marble, never your own. Land on a marble to kill it: it goes back to base.',
  ],
  [
    'Safe tiles',
    'On its own start a marble is safe from others (you may red-J swap it away). Tile 17 is your home entrance; a marble there blocks it.',
  ],
  [
    'Number cards',
    'A: out, 1 or 11. 2, 3, 6, 8, 9: move that many. 4: back 4, a shortcut home. Black 10, J, Q: move 10, 11, 12.',
  ],
  [
    '5, 7 and K',
    "5: move any marble 5, even an opponent's. 7: move 7 or split it, like 4 + 3. K: out, or move 13 killing every marble in its path.",
  ],
  [
    'Red cards',
    "Red 10: move 10, or make the next player burn a card. Red J: swap with any marble. Red Q: pick one of the next player's cards to burn.",
  ],
  [
    'Going home',
    'Reaching tile 17 means you go in. Moves inside home need the exact count. Sabotage wins games. Press T to taunt!',
  ],
  [
    'Partner ping',
    'Alt + click (or middle-click) anywhere on the board: a ring pulses there for you and your partner only. Use it to say "go here" or "watch out".',
  ],
];

/** What a card does, in one short line (shown when you hover it in your hand). */
export function cardHelp(card: Card): string {
  const rank = rankOf(card);
  const red = isRed(card);
  if (rank === 1) return 'Bring a marble out, or move 1 or 11';
  if (rank === 13) return 'Bring a marble out, or move 13 killing every marble in its path';
  if (rank === 4) return 'Move back 4';
  if (rank === 5) return "Move any marble 5, even an opponent's";
  if (rank === 7) return 'Move 7, or split it between two marbles';
  if (rank === 10) return red ? 'Move 10, or make the next player burn a card' : 'Move 10';
  if (rank === 11) return red ? 'Swap one of your marbles with any other marble' : 'Move 11';
  if (rank === 12) return red ? "Pick one of the next player's cards to burn" : 'Move 12';
  return `Move ${rank}`;
}

const COLORS = ['red', 'blue', 'yellow', 'green'];

/**
 * One line of the move log, e.g. "Sara played 7: split 3 + 4, killed blue". `name` is the player's
 * name; `colorOf` names a seat's marble colour (players pick their own).
 */
export function logLine(
  { play, killed }: LogEntry,
  name: string,
  colorOf: (seat: number) => string = (seat) => COLORS[seat]!,
): string {
  const card = 'card' in play ? cardName(play.card) : '';
  const did = (() => {
    switch (play.kind) {
      case 'exit':
        return `played ${card}: brought a marble out`;
      case 'move':
        return play.steps < 0
          ? `played ${card}: moved back ${-play.steps}`
          : `played ${card}: moved ${play.steps}`;
      case 'king':
        return `played ${card}: moved 13`;
      case 'split':
        return `played ${card}: split ${play.a.steps} + ${play.b.steps}`;
      case 'swap':
        return `played ${card}: swapped with ${colorOf(ownerOf(play.target))}`;
      case 'burnNext':
        return `played ${card}: the next player burns a card`;
      case 'pickNext':
        return `played ${card}: picks a card to burn`;
      case 'burn':
        return `burned ${card}`;
      case 'burnAll':
        return 'burned their whole hand';
      case 'pickBurn':
        return "burned one of the next player's cards";
    }
  })();
  const kills = killed.length ? `, killed ${killed.map((m) => colorOf(ownerOf(m))).join(' and ')}` : '';
  return `${name} ${did}${kills}`;
}
