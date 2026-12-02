// Which rows of an admin list stay visible: the search box and the filters
// narrow the list together. Kept out of the page script so the rule is tested.

export interface ListRow {
  /** Everything a search may match. */
  search: string;
  /** What the row is, for the filters: `overdrawn`, `junior`, `role:registrar`. */
  tags: string[];
  /** Shown only once something is searched for, like a guest not seen for a year. */
  searchOnly?: boolean;
}

export interface ListFilters {
  term: string;
  /** Every filter that is on. A row has to carry all of them. */
  tags: string[];
}

export function isShown(row: ListRow, filters: ListFilters): boolean {
  const words = foldForSearch(filters.term).split(/\s+/).filter(Boolean);
  const searched = foldForSearch(row.search);
  const matchesTerm = words.every((word) => searched.includes(word));
  if (row.searchOnly && words.length === 0) return false;
  return matchesTerm && filters.tags.every((tag) => row.tags.includes(tag));
}

/** Lenient, as the registrar's search is: "eabha" finds Éabha, "okane" finds O'Kane. */
export function foldForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '');
}

/** How many rows the list holds before anything narrows it: search-only rows count once searched for. */
export function rowsInList(rows: readonly ListRow[], term: string): number {
  const searching = foldForSearch(term).trim() !== '';
  return rows.filter((row) => searching || !row.searchOnly).length;
}

export function describeShown(shown: number, total: number): string {
  return shown === total ? '' : `${shown} of ${total} shown`;
}

/**
 * How many rows each choice in one filter menu would show, with the other
 * menus' choices on and nothing searched: the counts beside the options. A
 * null choice is the menu's "Everyone" or "Any". Counting as the list shows
 * means a search-only row isn't counted, as it isn't listed.
 */
export function choiceCounts(rows: readonly ListRow[], otherTags: readonly string[], choices: readonly (string | null)[]): number[] {
  return choices.map(
    (choice) => rows.filter((row) => isShown(row, { term: '', tags: choice ? [...otherTags, choice] : [...otherTags] })).length,
  );
}
