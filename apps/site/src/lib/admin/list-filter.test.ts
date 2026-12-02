import { describe, expect, it } from 'vitest';
import { choiceCounts, describeShown, isShown, rowsInList } from './list-filter';

const ainePrice = { search: 'aine price aine@example.com', tags: ['overdrawn', 'role:registrar'] };

describe('isShown', () => {
  it('shows every row when nothing is typed and no filter is on', () => {
    expect(isShown(ainePrice, { term: '', tags: [] })).toBe(true);
  });

  it('matches a search on any part of the row, ignoring case', () => {
    expect(isShown(ainePrice, { term: 'EXAMPLE', tags: [] })).toBe(true);
  });

  it('matches the words of a search in either order', () => {
    expect(isShown(ainePrice, { term: 'price aine', tags: [] })).toBe(true);
  });

  it('ignores accents and apostrophes either way round', () => {
    const eabha = { search: "Éabha O'Kane", tags: [] };

    expect(isShown(eabha, { term: 'eabha okane', tags: [] })).toBe(true);
    expect(isShown(ainePrice, { term: 'Áine', tags: [] })).toBe(true);
  });

  it('hides a row the search does not match', () => {
    expect(isShown(ainePrice, { term: 'conway', tags: [] })).toBe(false);
  });

  it('hides a row without the filter that is on', () => {
    expect(isShown(ainePrice, { term: '', tags: ['in-credit'] })).toBe(false);
  });

  it('needs every filter that is on, and the search too', () => {
    expect(isShown(ainePrice, { term: 'aine', tags: ['overdrawn', 'role:registrar'] })).toBe(true);
    expect(isShown(ainePrice, { term: 'conway', tags: ['overdrawn'] })).toBe(false);
  });
});

describe('describeShown', () => {
  it('says nothing when the whole list is showing', () => {
    expect(describeShown(12, 12)).toBe('');
  });

  it('says how much of the list is showing when it is narrowed', () => {
    expect(describeShown(3, 12)).toBe('3 of 12 shown');
  });
});

describe('search-only rows', () => {
  const old = { search: 'sam doyle', tags: ['guest'], searchOnly: true };

  it('hides a search-only row until something is searched for', () => {
    expect(isShown(old, { term: '', tags: [] })).toBe(false);
    expect(isShown(old, { term: 'doyle', tags: [] })).toBe(true);
  });

  it('counts a search-only row in the list only while searching', () => {
    const rows = [old, { search: 'jack kelly', tags: [] }];

    expect(rowsInList(rows, '')).toBe(1);
    expect(rowsInList(rows, 'd')).toBe(2);
  });
});

describe('choiceCounts', () => {
  const rows = [
    { search: 'aoife', tags: ['member', 'junior', 'coach'] },
    { search: 'pat', tags: ['member', 'adult', 'coach'] },
    { search: 'sean', tags: ['member', 'adult'] },
    { search: 'old guest', tags: ['guest', 'adult'], searchOnly: true },
  ];

  it('counts each choice with the other menus on', () => {
    expect(choiceCounts(rows, ['coach'], [null, 'junior', 'adult'])).toEqual([2, 1, 1]);
  });

  it('counts only rows that are listed, leaving out search-only ones', () => {
    expect(choiceCounts(rows, [], [null, 'adult', 'guest'])).toEqual([3, 2, 0]);
  });
});

describe('rows revealed by a filter', () => {
  const rows = [
    { search: 'aoife', tags: ['member', 'junior'] },
    { search: 'gone', tags: ['left'], searchOnly: true, revealedBy: 'left' },
  ];

  it('keeps somebody who has left out of the list', () => {
    expect(rows.map((row) => isShown(row, { term: '', tags: [] }))).toEqual([true, false]);
    expect(rowsInList(rows, '')).toBe(1);
  });

  it('finds them by a search', () => {
    expect(isShown(rows[1]!, { term: 'gone', tags: [] })).toBe(true);
  });

  it('lists them when their filter is chosen', () => {
    expect(isShown(rows[1]!, { term: '', tags: ['left'] })).toBe(true);
    expect(rowsInList(rows, '', ['left'])).toBe(2);
    expect(choiceCounts(rows, [], [null, 'left'])).toEqual([1, 1]);
  });
});
