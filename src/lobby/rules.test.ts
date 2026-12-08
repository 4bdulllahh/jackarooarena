import { describe, expect, it } from 'vitest';
import { cardName, cardOf } from '../domain/cards';
import { RULES, cardHelp, logLine } from './rules';

describe('How to play', () => {
  it('each rule stays short', () => {
    for (const [, text] of RULES) expect(text.length).toBeLessThanOrEqual(150);
  });

  it('uses plain punctuation (no long dashes or ellipsis characters)', () => {
    for (const rule of RULES) expect(rule.join(' ')).not.toMatch(/[\u2013\u2014\u2026]/);
  });

  it('describes red and black cards differently', () => {
    expect(cardHelp(cardOf(12, 'hearts'))).toMatch(/burn/);
    expect(cardHelp(cardOf(12, 'spades'))).toBe('Move 12');
    expect(cardHelp(cardOf(8, 'clubs'))).toBe('Move 8');
  });
});

describe('Move log', () => {
  it('says who played what and who got killed, in plain words', () => {
    const seven = cardOf(7, 'spades');
    const split = {
      kind: 'split',
      card: seven,
      a: { marble: 0, steps: 3 },
      b: { marble: 1, steps: 4 },
    } as const;
    expect(logLine({ by: 0, play: split, killed: [5] }, 'Sara')).toBe(
      `Sara played ${cardName(seven)}: split 3 + 4, killed blue`,
    );
    expect(logLine({ by: 1, play: { kind: 'burnAll' }, killed: [] }, 'Bot (blue)')).toBe(
      'Bot (blue) burned their whole hand',
    );
    const back = { kind: 'move', card: cardOf(4, 'hearts'), marble: 0, steps: -4 } as const;
    expect(logLine({ by: 0, play: back, killed: [] }, 'Sara')).toMatch(/moved back 4$/);
  });
});
