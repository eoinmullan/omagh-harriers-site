import { describe, expect, it } from 'vitest';
import { peopleWhoAreNotMembers } from './not-members';

const login = (overrides: Partial<Parameters<typeof peopleWhoAreNotMembers>[1][number]>) => ({
  principal_id: 'h-1',
  associate_id: null,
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
  it('lists an associate with what their login holds', () => {
    const people = peopleWhoAreNotMembers(
      [{ id: 'a-pat', name: 'Pat Doyle', is_active: true }],
      [login({ principal_id: 'h-pat', associate_id: 'a-pat', registers_runners: true })],
      households,
    );

    expect(people).toEqual([
      {
        associateId: 'a-pat',
        name: 'Pat Doyle',
        householdName: null,
        holds: { role: 'member', registersRunners: true, opensEmergencyContacts: false },
        isActive: true,
      },
    ]);
  });

  it('lists an associate with no login, holding nothing', () => {
    const people = peopleWhoAreNotMembers([{ id: 'a-sean', name: 'Seán O’Neill', is_active: true }], [], households);

    expect(people).toEqual([{ associateId: 'a-sean', name: 'Seán O’Neill', householdName: null, holds: null, isActive: true }]);
  });

  it("names a parent's household, which has members", () => {
    const people = peopleWhoAreNotMembers(
      [{ id: 'a-jane', name: 'Jane Kelly', is_active: true }],
      [login({ principal_id: 'h-kellys', associate_id: 'a-jane' })],
      households,
    );

    expect(people[0]!.householdName).toBe('Kellys');
  });

  it('orders them by surname, as members are', () => {
    const people = peopleWhoAreNotMembers(
      [
        { id: 'a', name: 'Zoe Adams', is_active: true },
        { id: 'b', name: 'Alan Young', is_active: true },
        { id: 'c', name: 'Mary Brennan', is_active: true },
      ],
      [],
      households,
    );

    expect(people.map((person) => person.name)).toEqual(['Zoe Adams', 'Mary Brennan', 'Alan Young']);
  });

  it('lists those taken off the list after the rest', () => {
    const people = peopleWhoAreNotMembers(
      [
        { id: 'a', name: 'Zoe Adams', is_active: false },
        { id: 'b', name: 'Alan Young', is_active: true },
      ],
      [],
      households,
    );

    expect(people.map((person) => person.name)).toEqual(['Alan Young', 'Zoe Adams']);
  });
});
