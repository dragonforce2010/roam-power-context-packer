/**
 * Token estimate tuned against the o200k_base tokenizer (GPT-4o family; Claude's is
 * similar within a few percent): CJK characters ≈ 0.85 token each, everything else ≈ 1
 * token per 3.6 characters. Reference samples and counts live in test/token-samples.json.
 */
const CJK = /[぀-ヿ㐀-䶿一-鿿가-힯豈-﫿＀-￯]/g;

export function estimateTokens(text: string): number {
  if (!text) return 0;
  const cjk = text.match(CJK)?.length ?? 0;
  const rest = text.length - cjk;
  return Math.ceil(cjk * 0.85 + rest / 3.6);
}

export function formatTokens(n: number): string {
  if (n < 1000) return String(n);
  return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`;
}
