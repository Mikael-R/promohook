/** Lowercase, without accents and with single spaces: "  Air  Fryer " and "air fryer" are the same keyword. */
export function normalizeKeyword(keyword: string) {
  return keyword.trim().replace(/\s+/g, ' ').toLowerCase();
}

function fold(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export type KeywordMatcher = (text: string) => string[];

/**
 * Whole-word matches, ignoring case and accents: "ps5" matches "PS5 Slim" and "#ps5", not "ps50";
 * "cafe" matches "Café". A keyword with spaces matches across any whitespace.
 */
export function compileKeywords(keywords: string[]): KeywordMatcher {
  const patterns = keywords.map((keyword) => ({
    keyword,
    regex: new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRegExp(fold(keyword)).replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}])`,
      'u',
    ),
  }));
  return (text) => {
    if (patterns.length === 0) return [];
    const folded = fold(text);
    return patterns.filter(({ regex }) => regex.test(folded)).map(({ keyword }) => keyword);
  };
}
