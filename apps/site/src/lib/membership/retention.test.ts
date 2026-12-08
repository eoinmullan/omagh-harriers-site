import { describe, expect, it } from 'vitest';
import {
  accountsDueForRemoval,
  lastInvolvedOn,
  membersDueForRemoval,
  membersStillListedInKlubfunder,
  whyNotRemoveDetails,
  type AccountToWeigh,
  type MemberToWeigh,
} from './retention';
import type { GracePeriods } from './standing';

const noGrace: GracePeriods = new Map();

function member(overrides: Partial<MemberToWeigh> = {}): MemberToWeigh {
  return {
    id: 'm-1',
    name: 'Jack Kelly',
    source: 'klubfunder',
    listedInKlubfunder: false,
    seasons: [2026],
    addedOn: '2026-11-01',
    lastTrainedOn: undefined,
    coaches: false,
    trainsFree: false,
    holdsAccess: false,
    ...overrides,
  };
}

function account(overrides: Partial<AccountToWeigh> = {}): AccountToWeigh {
  return { id: 'p-1', name: 'The Kellys', memberIds: ['m-1'], balancePence: 0, hasAssociateLogin: false, ...overrides };
}

describe('lastInvolvedOn', () => {
  it('is 1 January after the last season when the next has no grace period', () => {
    const involved = lastInvolvedOn(member({ seasons: [2025, 2026] }), noGrace);

    expect(involved).toBe('2027-01-01');
  });

  it('is the day after the next season’s grace period', () => {
    const involved = lastInvolvedOn(member({ seasons: [2026] }), new Map([[2027, '2027-03-31']]));

    expect(involved).toBe('2027-04-01');
  });

  it('is the last night trained, when that is later', () => {
    const involved = lastInvolvedOn(member({ seasons: [2026], lastTrainedOn: '2027-06-10' }), noGrace);

    expect(involved).toBe('2027-06-10');
  });

  it('is when they were added, for a member who never held a season', () => {
    const involved = lastInvolvedOn(member({ seasons: [], addedOn: '2026-11-01' }), noGrace);

    expect(involved).toBe('2026-11-01');
  });
});

describe('membersDueForRemoval', () => {
  it('removes a member two years after their membership lapsed', () => {
    const due = membersDueForRemoval([member({ seasons: [2026] })], '2029-01-01', noGrace);

    expect(due).toEqual(['m-1']);
  });

  it('keeps a member until two whole years have passed', () => {
    const due = membersDueForRemoval([member({ seasons: [2026] })], '2028-12-31', noGrace);

    expect(due).toEqual([]);
  });

  it('counts the two years from the end of the grace period', () => {
    const grace = new Map([[2027, '2027-03-31']]);

    const due = membersDueForRemoval([member({ seasons: [2026] })], '2029-03-31', grace);

    expect(due).toEqual([]);
  });

  it('keeps a lapsed member who has trained in the last two years', () => {
    const due = membersDueForRemoval([member({ seasons: [2026], lastTrainedOn: '2027-05-01' })], '2029-01-01', noGrace);

    expect(due).toEqual([]);
  });

  it('keeps a member Klubfunder still lists, since the next sync would add them back', () => {
    const due = membersDueForRemoval([member({ seasons: [2026], listedInKlubfunder: true })], '2029-01-01', noGrace);

    expect(due).toEqual([]);
  });

  it('never removes a member in good standing', () => {
    const due = membersDueForRemoval([member({ seasons: [2026, 2029] })], '2029-06-01', noGrace);

    expect(due).toEqual([]);
  });

  it.each([
    ['still coaches', { coaches: true }],
    ['trains free', { trainsFree: true }],
    ['holds access', { holdsAccess: true }],
  ])('keeps a member who %s', (_, overrides) => {
    const due = membersDueForRemoval([member({ seasons: [2026], ...overrides })], '2030-01-01', noGrace);

    expect(due).toEqual([]);
  });

  it('never measures a member added by hand with no season', () => {
    const due = membersDueForRemoval([member({ source: 'manual', seasons: [], addedOn: '2026-11-01' })], '2030-01-01', noGrace);

    expect(due).toEqual([]);
  });

  it('measures a member from Klubfunder with no season from when they were added', () => {
    const due = membersDueForRemoval([member({ seasons: [], addedOn: '2026-11-01' })], '2028-11-01', noGrace);

    expect(due).toEqual(['m-1']);
  });
});

describe('accountsDueForRemoval', () => {
  it('removes an account once every member on it is anonymised', () => {
    const accounts = accountsDueForRemoval([account({ memberIds: ['m-1', 'm-2'] })], new Set(['m-1', 'm-2']));

    expect(accounts).toEqual({ due: ['p-1'], owed: [] });
  });

  it('keeps an account while one of its members isn’t anonymised', () => {
    const accounts = accountsDueForRemoval([account({ memberIds: ['m-1', 'm-2'] })], new Set(['m-1']));

    expect(accounts).toEqual({ due: [], owed: [] });
  });

  it('lists an account with money on it as owed instead', () => {
    const accounts = accountsDueForRemoval([account({ balancePence: -400 })], new Set(['m-1']));

    expect(accounts).toEqual({ due: [], owed: [{ id: 'p-1', name: 'The Kellys', balancePence: -400 }] });
  });

  it('leaves an account with no members, or an associate’s login, alone', () => {
    const accounts = accountsDueForRemoval(
      [account({ id: 'p-1', memberIds: [] }), account({ id: 'p-2', hasAssociateLogin: true })],
      new Set(['m-1']),
    );

    expect(accounts).toEqual({ due: [], owed: [] });
  });
});

describe('whyNotRemoveDetails', () => {
  it('refuses a member in good standing', () => {
    const why = whyNotRemoveDetails('Jack', { kind: 'member', season: 2027 });

    expect(why).toMatch(/Jack is still a member/);
  });

  it('allows a lapsed member', () => {
    const why = whyNotRemoveDetails('Jack', { kind: 'lapsed', lastSeason: 2026 });

    expect(why).toBeNull();
  });
});

describe('membersStillListedInKlubfunder', () => {
  it('names a member who would be removed but for Klubfunder listing them', () => {
    const listed = membersStillListedInKlubfunder(
      [member({ seasons: [2026], listedInKlubfunder: true }), member({ id: 'm-2', seasons: [2026] })],
      '2029-01-01',
      noGrace,
    );

    expect(listed).toEqual([{ id: 'm-1', name: 'Jack Kelly' }]);
  });

  it('says nothing of a listed member who isn’t due', () => {
    const listed = membersStillListedInKlubfunder([member({ seasons: [2026], listedInKlubfunder: true })], '2028-12-31', noGrace);

    expect(listed).toEqual([]);
  });
});
