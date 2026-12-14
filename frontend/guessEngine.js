export function normalizeGuess(input) {
  if (typeof input !== 'string') return '';
  return input
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateGuess(submittedGuess, secretObject) {
  if (!submittedGuess || typeof submittedGuess !== 'string') {
    return { isCorrect: false, normalizedGuess: '', reason: 'EMPTY_INPUT' };
  }

  const normalized = normalizeGuess(submittedGuess);
  if (!normalized) {
    return { isCorrect: false, normalizedGuess: '', reason: 'EMPTY_INPUT' };
  }

  if (!secretObject || !secretObject.name) {
    return { isCorrect: false, normalizedGuess: normalized, reason: 'INVALID_TARGET' };
  }

  const canonicalNorm = normalizeGuess(secretObject.name);
  if (normalized === canonicalNorm) {
    return { isCorrect: true, normalizedGuess: normalized, matchedAs: 'canonical' };
  }

  const aliases = Array.isArray(secretObject.aliases) ? secretObject.aliases : [];
  for (const alias of aliases) {
    if (normalized === normalizeGuess(alias)) {
      return { isCorrect: true, normalizedGuess: normalized, matchedAs: 'alias' };
    }
  }

  return { isCorrect: false, normalizedGuess: normalized, reason: 'MISMATCH' };
}
