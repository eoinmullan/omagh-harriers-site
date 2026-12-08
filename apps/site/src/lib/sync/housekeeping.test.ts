import { describe, expect, it } from 'vitest';
import { describeHousekeeping, housekeepingIsEmpty, planHousekeeping, type HousekeepingFacts } from './housekeeping';

const now = new Date('2026-12-02T12:00:00Z');

function facts(overrides: Partial<HousekeepingFacts> = {}): HousekeepingFacts {
  return {
    guests: [],
    memberContacts: [],
    lapsedForms: [],
    members: [],
    anonymisedMembers: [],
    accounts: [],
    grace: new Map(),
    scheduleEnds: '2027-06-30',
    today: '2026-12-02',
    now,
    ...overrides,
  };
}

describe('planHousekeeping', () => {
  it('anonymises a guest not seen or added for a year', () => {
    const plan = planHousekeeping(
      facts({
        guests: [
          { id: 'g-gone', createdAt: '2024-05-01T18:00:00Z', lastSeen: '2025-11-20T18:45:00Z' },
          { id: 'g-seen', createdAt: '2024-05-01T18:00:00Z', lastSeen: '2026-01-10T18:45:00Z' },
          { id: 'g-new', createdAt: '2026-11-30T18:00:00Z', lastSeen: null },
        ],
      }),
    );

    expect(plan.guestsToAnonymise).toEqual(['g-gone']);
  });

  it('removes a contact given at the gate once a form or Klubfunder gives one', () => {
    const plan = planHousekeeping(
      facts({
        memberContacts: [
          { member_id: 'm-form', source: 'guest' },
          { member_id: 'm-form', source: 'form' },
          { member_id: 'm-kf', source: 'klubfunder' },
          { member_id: 'm-kf', source: 'guest' },
          { member_id: 'm-only', source: 'guest' },
        ],
      }),
    );

    expect(plan.gateContacts).toEqual(['m-form', 'm-kf']);
  });

  it('passes the lapsed forms through', () => {
    expect(planHousekeeping(facts({ lapsedForms: ['m-1'] })).lapsedForms).toEqual(['m-1']);
  });

  it('reminds that the training times run out within two weeks', () => {
    const plan = planHousekeeping(facts({ scheduleEnds: '2026-12-10' }));

    expect(plan.reminders).toEqual([
      'The training times on the website run out on 10 December 2026. Extend apps/site/src/data/training-schedule.ts before then.',
    ]);
  });

  it('says when the training times have already run out', () => {
    const plan = planHousekeeping(facts({ scheduleEnds: '2026-11-30' }));

    expect(plan.reminders[0]).toMatch(/^The training times on the website ran out on 30 November 2026/);
  });

  it('reminds about nothing while the times run for longer', () => {
    expect(planHousekeeping(facts()).reminders).toEqual([]);
  });
});

describe('planHousekeeping, members and accounts', () => {
  const lapsed = {
    id: 'm-gone',
    name: 'Pat Doyle',
    source: 'klubfunder' as const,
    listedInKlubfunder: false,
    seasons: [2023],
    addedOn: '2023-01-10',
    lastTrainedOn: '2023-09-01',
    coaches: false,
    trainsFree: false,
    holdsAccess: false,
  };

  it('anonymises a member two years after they lapsed, and an account left with nobody else', () => {
    const plan = planHousekeeping(
      facts({
        members: [lapsed],
        anonymisedMembers: ['m-before'],
        accounts: [
          { id: 'p-gone', name: 'The Kellys', memberIds: ['m-gone', 'm-before'], balancePence: 0, hasAssociateLogin: false },
          { id: 'p-owed', name: 'The Doyles', memberIds: ['m-before'], balancePence: 600, hasAssociateLogin: false },
        ],
      }),
    );

    expect(plan.membersToAnonymise).toEqual(['m-gone']);
    expect(plan.accountsToAnonymise).toEqual(['p-gone']);
    expect(plan.accountsOwed).toEqual([{ id: 'p-owed', name: 'The Doyles', balancePence: 600 }]);
  });

  it('keeps a member Klubfunder still lists, and names them', () => {
    const plan = planHousekeeping(facts({ members: [{ ...lapsed, listedInKlubfunder: true }] }));

    expect(plan.membersToAnonymise).toEqual([]);
    expect(plan.membersStillListed).toEqual([{ id: 'm-gone', name: 'Pat Doyle' }]);
  });

  it('isn’t empty while somebody is due', () => {
    const plan = planHousekeeping(facts({ members: [lapsed] }));

    expect(housekeepingIsEmpty(plan)).toBe(false);
  });
});

describe('describeHousekeeping', () => {
  it('says there is nothing to do', () => {
    const plan = planHousekeeping(facts());

    expect(housekeepingIsEmpty(plan)).toBe(true);
    expect(describeHousekeeping(plan)).toBe('Housekeeping: nothing to do.');
  });

  it('lists each step and the reminders', () => {
    const plan = {
      guestsToAnonymise: ['g'],
      gateContacts: [],
      lapsedForms: ['a', 'b'],
      membersToAnonymise: ['m'],
      accountsToAnonymise: ['p'],
      accountsOwed: [{ id: 'p-2', name: 'The Kellys', balancePence: -400 }],
      membersStillListed: [{ id: 'm-2', name: 'Pat Doyle' }],
      reminders: ['Do the thing.'],
    };

    expect(describeHousekeeping(plan)).toBe(
      [
        'Housekeeping:',
        '  - 1 guest to anonymise, with their contacts: not seen or added for 12 months',
        '  - 2 safeguarding forms from lapsed seasons to delete, with the contacts they gave',
        '  - 1 member to anonymise: not involved with the club for 2 years since their membership lapsed',
        '  - 1 account to anonymise, with their sign-ins: every member on them is',
        '',
        'Kept for the money on them (hand it back or write it off, and the next sync removes them):',
        '  ! The Kellys: −£4.00',
        '',
        'Kept because Klubfunder still lists them (once it doesn’t, the next sync removes their details):',
        '  ! Pat Doyle',
        '',
        'Reminders:',
        '  ! Do the thing.',
      ].join('\n'),
    );
  });
});
