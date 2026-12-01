import { describe, expect, it } from 'vitest';
import {
  describeLink,
  isListedWithoutSearch,
  likelyMembers,
  planGuestAge,
  planGuestContact,
  planGuestName,
  seenByGuest,
} from './guest-records';

const now = new Date('2026-12-01T12:00:00Z');

describe('seenByGuest', () => {
  it('counts each guest’s sessions and keeps the latest', () => {
    const seen = seenByGuest([
      { guestId: 'g1', startsAt: '2026-11-03T18:45:00Z' },
      { guestId: 'g1', startsAt: '2026-11-24T18:45:00Z' },
      { guestId: 'g1', startsAt: '2026-11-10T18:45:00Z' },
      { guestId: 'g2', startsAt: '2026-10-01T18:45:00Z' },
    ]);

    expect(seen.get('g1')).toEqual({ sessions: 3, lastSeen: '2026-11-24T18:45:00Z' });
    expect(seen.get('g2')).toEqual({ sessions: 1, lastSeen: '2026-10-01T18:45:00Z' });
  });
});

describe('isListedWithoutSearch', () => {
  it('lists a guest seen within the last twelve months', () => {
    expect(isListedWithoutSearch({ createdAt: '2024-01-01T00:00:00Z', lastSeen: '2026-01-10T18:45:00Z' }, now)).toBe(true);
  });

  it('lists a guest added lately who has not trained yet', () => {
    expect(isListedWithoutSearch({ createdAt: '2026-11-30T18:45:00Z', lastSeen: null }, now)).toBe(true);
  });

  it('leaves out a guest not seen for over a year', () => {
    expect(isListedWithoutSearch({ createdAt: '2024-01-01T00:00:00Z', lastSeen: '2025-11-30T18:45:00Z' }, now)).toBe(false);
  });
});

describe('planGuestName', () => {
  it('takes a trimmed name', () => {
    expect(planGuestName({ firstName: ' Sam ', surname: ' Doyle ' })).toEqual({ update: { first_name: 'Sam', surname: 'Doyle' } });
  });

  it('asks for both halves', () => {
    expect(planGuestName({ firstName: 'Sam', surname: ' ' })).toEqual({ problem: 'A guest needs a first name and a surname.' });
  });
});

describe('planGuestAge', () => {
  it('marks a guest under 18 who has a contact', () => {
    expect(planGuestAge({ under18: 'yes', hasContact: true })).toEqual({ update: { under_18: true } });
  });

  it('refuses to mark a guest under 18 with no contact', () => {
    expect(planGuestAge({ under18: 'yes', hasContact: false })).toEqual({
      problem: "Add a parent or guardian's contact first: a guest under 18 must have one.",
    });
  });

  it('marks anybody 18 or over', () => {
    expect(planGuestAge({ under18: 'no', hasContact: false })).toEqual({ update: { under_18: false } });
  });

  it('asks for an answer', () => {
    expect(planGuestAge({ under18: '', hasContact: true })).toEqual({ problem: 'Choose whether they are under 18.' });
  });
});

describe('planGuestContact', () => {
  it('sets a name and number', () => {
    expect(planGuestContact({ contactName: ' Mary Doyle ', contactPhone: ' 07700 900789 ', under18: true })).toEqual({
      set: { contact_name: 'Mary Doyle', contact_phone: '07700 900789' },
    });
  });

  it("removes an adult's contact when both are left empty", () => {
    expect(planGuestContact({ contactName: '', contactPhone: '', under18: false })).toEqual({ remove: true });
  });

  it("keeps a child's contact", () => {
    expect(planGuestContact({ contactName: '', contactPhone: '', under18: true })).toEqual({
      problem: "A guest under 18 must keep a parent or guardian's contact.",
    });
  });

  it('asks for both halves', () => {
    expect(planGuestContact({ contactName: 'Mary Doyle', contactPhone: '', under18: false })).toEqual({
      problem: 'An emergency contact needs a name and a number.',
    });
  });

  it('refuses a number too short to dial', () => {
    expect(planGuestContact({ contactName: 'Mary Doyle', contactPhone: '0770', under18: false })).toEqual({
      problem: 'That number looks too short.',
    });
  });
});

describe('likelyMembers', () => {
  const members = [
    { id: 'm1', firstName: 'Jack', surname: 'Kelly' },
    { id: 'm2', firstName: 'Jackson', surname: 'Kelly' },
    { id: 'm3', firstName: 'Orla', surname: 'Kelly' },
    { id: 'm4', firstName: 'Jack', surname: "O'Kane" },
  ];

  it('offers the same surname with a first name that matches or begins the other', () => {
    expect(likelyMembers({ firstName: 'Jack', surname: 'Kelly' }, members).map((member) => member.id)).toEqual(['m1', 'm2']);
  });

  it('forgives case and apostrophes', () => {
    expect(likelyMembers({ firstName: 'jack', surname: 'okane' }, members).map((member) => member.id)).toEqual(['m4']);
  });

  it('offers nobody when no name is close', () => {
    expect(likelyMembers({ firstName: 'Sam', surname: 'Doyle' }, members)).toEqual([]);
  });
});

describe('describeLink', () => {
  it('says how many sessions came with them', () => {
    expect(describeLink('Sam Doyle', 3)).toBe("Sam Doyle's guest record is linked here, with their 3 sessions.");
    expect(describeLink('Sam Doyle', 1)).toBe("Sam Doyle's guest record is linked here, with their session.");
  });

  it('says nothing about sessions when there were none', () => {
    expect(describeLink('Sam Doyle', 0)).toBe("Sam Doyle's guest record is linked here.");
  });
});
