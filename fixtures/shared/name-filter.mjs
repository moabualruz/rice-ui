const clausePattern = /\s*name\s*(=|!=)\s*("(?:\\.|[^"\\])*")\s*/y;

export function parseNameFilter(text) {
  if (!text.trim()) return [];
  const clauses = [];
  let offset = 0;
  while (offset < text.length) {
    clausePattern.lastIndex = offset;
    const match = clausePattern.exec(text);
    if (!match) return undefined;
    let value;
    try {
      value = JSON.parse(match[2]);
    } catch {
      return undefined;
    }
    if (typeof value !== 'string') return undefined;
    clauses.push({ operator: match[1], value });
    offset = clausePattern.lastIndex;
    if (offset === text.length) break;
    if (!/\s/.test(text[offset - 1] ?? '')) return undefined;
    const conjunction = /^AND\s+/.exec(text.slice(offset));
    if (!conjunction) return undefined;
    offset += conjunction[0].length;
    if (offset === text.length) return undefined;
  }
  return clauses;
}
