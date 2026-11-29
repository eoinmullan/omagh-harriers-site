import { describe, expect, it } from 'vitest';
import { accountCanAddCredit, seasonsByMember, standingLabel, standingOf } from './standing';

const GRACE = new Map([[2027, '2027-01-31']]);

describe('standingOf', () => {
  it('says the next season is due when it goes on sale, before the year is out', () => {
    expect(standingOf([2026], '2026-11-29', GRACE, 2027)).toEqual({
      kind: 'due',
      season: 2027,
      graceEndsOn: '2027-01-31',
      inGrace: false,
    });
  });

  it('counts somebody who has paid ahead as a member already', () => {
    expect(standingOf([2027], '2026-11-29', GRACE, 2027)).toEqual({ kind: 'member', season: 2027 });
  });

  it('keeps last season in good standing up to the last day of grace', () => {
    expect(standingOf([2026], '2027-01-31', GRACE, 2027)).toEqual({
      kind: 'due',
      season: 2027,
      graceEndsOn: '2027-01-31',
      inGrace: true,
    });
  });

  it('lapses the day after grace ends', () => {
    expect(standingOf([2026], '2027-02-01', GRACE, 2027)).toEqual({ kind: 'lapsed', lastSeason: 2026 });
  });

  it('lapses on New Year with no grace period set', () => {
    expect(standingOf([2026], '2027-01-01', new Map(), 2027).kind).toBe('lapsed');
  });

  it('gives no grace to somebody whose last season was older than last year', () => {
    expect(standingOf([2025], '2027-01-10', GRACE, 2027)).toEqual({ kind: 'lapsed', lastSeason: 2025 });
  });

  it("says when somebody has never held a season", () => {
    expect(standingOf([], '2026-11-29', GRACE, 2027)).toEqual({ kind: 'lapsed', lastSeason: undefined });
  });

  it('is a member for the season on sale once the year it covers begins', () => {
    expect(standingOf([2026, 2027], '2027-03-01', GRACE, 2027)).toEqual({ kind: 'member', season: 2027 });
  });

  it('asks for this year once the year has started, if the next season is not on sale yet', () => {
    expect(standingOf([2026], '2026-06-01', GRACE, 2026)).toEqual({ kind: 'member', season: 2026 });
  });
});

describe('accountCanAddCredit', () => {
  it('lets an account add credit while anybody on it is in good standing', () => {
    expect(accountCanAddCredit([{ kind: 'lapsed', lastSeason: 2026 }, { kind: 'member', season: 2027 }])).toBe(true);
  });

  it('refuses an account where everybody has lapsed, or nobody is a member', () => {
    expect(accountCanAddCredit([{ kind: 'lapsed', lastSeason: 2026 }])).toBe(false);
    expect(accountCanAddCredit([])).toBe(false);
  });
});

describe('standingLabel', () => {
  it('names the season, what is due, or when they lapsed', () => {
    expect(standingLabel({ kind: 'member', season: 2027 })).toBe('2027');
    expect(standingLabel({ kind: 'due', season: 2027, graceEndsOn: undefined, inGrace: false })).toBe('2027 due');
    expect(standingLabel({ kind: 'lapsed', lastSeason: 2026 })).toBe('Lapsed · 2026');
    expect(standingLabel({ kind: 'lapsed', lastSeason: undefined })).toBe('Not a member');
  });
});

describe('seasonsByMember', () => {
  it('gathers each member’s seasons', () => {
    const rows = [
      { member_id: 'm-aoife', season: 2026 },
      { member_id: 'm-cian', season: 2026 },
      { member_id: 'm-aoife', season: 2027 },
    ];

    expect(seasonsByMember(rows)).toEqual(new Map([['m-aoife', [2026, 2027]], ['m-cian', [2026]]]));
  });
});
