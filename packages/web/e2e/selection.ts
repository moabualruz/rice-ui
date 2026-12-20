// CATALOG_STORIES is the answer of scripts/changed-stories.mjs for a pull request. An answer that does not fit the catalog
// fails, as does an empty one, because a story that it misses would look checked.
export function selectedStories(ids: readonly string[], answer = process.env.CATALOG_STORIES): Set<string> {
  if (answer === undefined) return new Set(ids);
  const selection = JSON.parse(answer) as { all?: unknown; ids?: unknown };
  if (selection.all === true) return new Set(ids);
  const known = new Set(ids);
  if (
    selection.all !== false ||
    !Array.isArray(selection.ids) ||
    selection.ids.length === 0 ||
    new Set(selection.ids).size !== selection.ids.length ||
    !selection.ids.every((id) => known.has(id))
  ) {
    throw new Error('CATALOG_STORIES does not fit this catalog');
  }
  return new Set(selection.ids);
}

// A group of the whole catalog always holds more focus stops than this, so fewer mean that tabbing broke. A selection can be
// one story without any control.
export function fewestStops(answer = process.env.CATALOG_STORIES): number {
  return answer === undefined || JSON.parse(answer).all === true ? 11 : 0;
}
