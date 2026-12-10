// Vitest coverage for the shared token estimator (story 2.2): the ≈4
// chars/token ratio with ceil rounding, used by both the page budget and the
// history threshold.

import { describe, expect, it } from 'vitest';
import { CHARS_PER_TOKEN, estimateTokens } from './tokens';

describe('estimateTokens', () => {
  it('uses the 4 chars-per-token ratio', () => {
    expect(CHARS_PER_TOKEN).toBe(4);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('a'.repeat(40))).toBe(10);
  });

  it('rounds up partial tokens', () => {
    expect(estimateTokens('abc')).toBe(1);
    expect(estimateTokens('a'.repeat(5))).toBe(2);
    expect(estimateTokens('a'.repeat(7))).toBe(2);
  });

  it('estimates an empty string as zero tokens', () => {
    expect(estimateTokens('')).toBe(0);
  });
});
