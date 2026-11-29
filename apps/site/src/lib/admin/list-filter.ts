// Which rows of an admin list stay visible: the search box and the filters
// narrow the list together. Kept out of the page script so the rule is tested.

export interface ListRow {
  /** Everything a search may match. */
  search: string;
  /** What the row is, for the filters: `overdrawn`, `junior`, `role:registrar`. */
  tags: string[];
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

export function describeShown(shown: number, total: number): string {
  return shown === total ? '' : `${shown} of ${total} shown`;
}
