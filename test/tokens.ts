import { encode } from "gpt-tokenizer";

/**
 * Token count using the cl100k_base BPE tokenizer (GPT-3.5/4 family), a widely used reference.
 * Other tokenizers differ slightly; compact payloads are kept well below the 200-token target.
 */
export function countTokens(s: string): number {
  return encode(s).length;
}
