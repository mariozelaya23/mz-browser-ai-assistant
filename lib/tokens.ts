// Rough token estimation shared by the page budget and the history threshold
// (story 2.2): no tokenizer dependency, just the standard ≈4 chars/token ratio
// for English text. The same estimate guards both sides so the two budget
// settings stay comparable.

/** Estimated characters per token (standard rough English ratio). */
export const CHARS_PER_TOKEN = 4;

/** Estimated token count of a text, rounded up. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}
