import { describe, expect, it } from 'vitest';
import { cardOf } from '../domain/cards';
import { RULES, cardHelp } from './rules';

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
