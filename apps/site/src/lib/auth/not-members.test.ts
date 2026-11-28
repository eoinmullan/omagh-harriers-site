import { describe, expect, it } from 'vitest';
import { peopleWhoAreNotMembers } from './not-members';

const login = (overrides: Partial<Parameters<typeof peopleWhoAreNotMembers>[0][number]>) => ({
  id: 'l-1',
  principal_id: 'h-1',
  member_id: null,
  person_name: null,
  role: 'member' as const,
  registers_runners: false,
  opens_emergency_contacts: false,
  ...overrides,
});

const households = {
  namesById: new Map([
    ['h-kellys', 'Kellys'],
    ['h-pat', 'Pat Doyle'],
  ]),
  withMembers: new Set(['h-kellys']),
};

describe('peopleWhoAreNotMembers', () => {
  it('lists a named login, leaving out members and shared logins', () => {
    const people = peopleWhoAreNotMembers(
      [
        login({ id: 'l-pat', principal_id: 'h-pat', person_name: 'Pat Doyle', registers_runners: true }),
        login({ id: 'l-aoife', principal_id: 'h-kellys', member_id: 'm-aoife' }),
        login({ id: 'l-kellys', principal_id: 'h-kellys' }),
      ],
      households,
    );

    expect(people).toEqual([
      {
        loginId: 'l-pat',
        name: 'Pat Doyle',
        householdName: null,
        holds: { role: 'member', registersRunners: true, opensEmergencyContacts: false },
      },
    ]);
  });

  it("names a parent's household, which has members", () => {
    const people = peopleWhoAreNotMembers([login({ principal_id: 'h-kellys', person_name: 'Jane Kelly' })], households);

    expect(people[0]!.householdName).toBe('Kellys');
  });

  it('orders them by surname, as members are', () => {
    const people = peopleWhoAreNotMembers(
      [
        login({ id: 'a', person_name: 'Zoe Adams' }),
        login({ id: 'b', person_name: 'Alan Young' }),
        login({ id: 'c', person_name: 'Mary Brennan' }),
      ],
      households,
    );

    expect(people.map((person) => person.name)).toEqual(['Zoe Adams', 'Mary Brennan', 'Alan Young']);
  });
});
