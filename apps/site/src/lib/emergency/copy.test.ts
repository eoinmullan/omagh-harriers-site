import { describe, expect, it } from 'vitest';
import {
  assembleCopy,
  decideAboutCopy,
  describeContactSources,
  describeCopyAge,
  findPeople,
  hasOwnMobile,
  ownMobile,
  sessionsToday,
  telHref,
  upgradeCopy,
  whoToCall,
  type ContactPerson,
  type EmergencyCopy,
  type StoredContact,
} from './copy';
import { QUESTIONS_VERSION } from '../safeguarding/questions';

const now = new Date('2026-11-28T19:00:00Z');

function klubfunder(overrides: Partial<StoredContact> = {}): StoredContact {
  return { member_id: 'm-1', source: 'klubfunder', position: 1, contact_name: 'Roisin McCullagh', contact_relationship: null, contact_phone: '07700 900123', questions_version: null, ...overrides };
}

function fromTheForm(overrides: Partial<StoredContact> = {}): StoredContact {
  return { member_id: 'm-1', source: 'form', position: 1, contact_name: 'Ciaran McCullagh', contact_relationship: null, contact_phone: '07700 900456', questions_version: QUESTIONS_VERSION, ...overrides };
}
function fromTheGuest(overrides: Partial<StoredContact> = {}): StoredContact {
  return { member_id: 'm-1', source: 'guest', position: 1, contact_name: 'Mary McCullagh', contact_relationship: null, contact_phone: '07700 900789', questions_version: null, ...overrides };
}
const DAY = 24 * 60 * 60 * 1000;

function person(overrides: Partial<ContactPerson> = {}): ContactPerson {
  return {
    memberId: 'm-1',
    firstName: 'Hannah',
    surname: 'McCullagh',
    contacts: [{ name: 'Roisin McCullagh', phone: '07700 900123' }],
    ...overrides,
  };
}

describe('decideAboutCopy', () => {
  it('keeps a copy refreshed recently', () => {
    expect(decideAboutCopy({ holdsFlag: true, savedAt: now.getTime() - 3 * DAY, now })).toBe('keep');
  });

  it('keeps a copy a day short of a year old', () => {
    expect(decideAboutCopy({ holdsFlag: true, savedAt: now.getTime() - 364 * DAY, now })).toBe('keep');
  });

  it('deletes a copy not refreshed for over a year', () => {
    expect(decideAboutCopy({ holdsFlag: true, savedAt: now.getTime() - 366 * DAY, now })).toBe('delete');
  });

  it('deletes any copy once the login no longer holds the flag', () => {
    expect(decideAboutCopy({ holdsFlag: false, savedAt: now.getTime(), now })).toBe('delete');
  });
});

describe('sessionsToday', () => {
  const copy = (sessions: EmergencyCopy['sessions']): EmergencyCopy => ({ loginId: 'p-1', people: [], sessions });

  it("keeps today's sessions, soonest first, and drops cancelled ones and other days", () => {
    const sessions = sessionsToday(
      copy([
        { id: 's-2', startsAt: '2026-11-28T19:30:00Z', groupName: 'Endurance', isCancelled: false, signedIn: [] },
        { id: 's-1', startsAt: '2026-11-28T18:45:00Z', groupName: 'Juniors', isCancelled: false, signedIn: [] },
        { id: 's-3', startsAt: '2026-11-28T18:00:00Z', groupName: 'Sprints', isCancelled: true, signedIn: [] },
        { id: 's-4', startsAt: '2026-11-21T18:00:00Z', groupName: 'Juniors', isCancelled: false, signedIn: [] },
      ]),
      now,
    );

    expect(sessions.map((session) => session.id)).toEqual(['s-1', 's-2']);
  });
});

describe('findPeople', () => {
  const people = [
    person({ memberId: 'm-1', firstName: 'Hannah', surname: 'McCullagh' }),
    person({ memberId: 'm-2', firstName: 'Jack', surname: "O'Kane" }),
    person({ memberId: 'm-3', firstName: 'Aoife', surname: 'Kelly' }),
  ];

  it('finds by part of a name, ignoring apostrophes', () => {
    expect(findPeople(people, 'okane').map((found) => found.memberId)).toEqual(['m-2']);
  });

  it('lists everybody in surname order when nothing is typed', () => {
    expect(findPeople(people, '').map((found) => found.memberId)).toEqual(['m-3', 'm-1', 'm-2']);
  });
});

describe('telHref', () => {
  it('keeps only the digits of a local number', () => {
    expect(telHref('07700 900-123')).toBe('tel:07700900123');
  });

  it('keeps the plus of an international number', () => {
    expect(telHref('+44 7700 900123')).toBe('tel:+447700900123');
  });

  it('gives no link for something too short to be a number', () => {
    expect(telHref('n/a')).toBeUndefined();
  });
});

describe('assembleCopy', () => {
  const rows = {
    loginId: 'p-1',
    members: [
      { id: 'm-1', first_name: 'Hannah', surname: 'McCullagh', is_active: true },
      { id: 'm-2', first_name: 'Jack', surname: 'Kelly', is_active: true },
      { id: 'm-3', first_name: 'Old', surname: 'Timer', is_active: false },
    ],
    contacts: [klubfunder({ member_id: 'm-1', contact_name: 'Roisin McCullagh', contact_phone: '07700 900123' })],
    details: [],
    sessions: [{ id: 's-1', starts_at: '2026-11-28T18:45:00Z', is_cancelled: false, group: { name: 'Juniors' } }],
    attendance: [
      { session_id: 's-1', member_id: 'm-1', guest: null },
      { session_id: 's-1', member_id: 'm-3', guest: null },
      { session_id: 's-1', member_id: null, guest: { id: 'g-1', first_name: 'Sam', surname: 'Doyle' } },
      { session_id: 's-1', member_id: null, guest: { id: 'g-2', first_name: 'Orla', surname: 'Burns' } },
    ],
    guestContacts: [{ guest_id: 'g-1', contact_name: 'Mary Doyle', contact_phone: '07700 900789' }],
    sessionCoaches: [
      { session_id: 's-1', coach: { id: 'c-2', member: null, associate: { name: 'Seán O’Neill', is_active: true } } },
      { session_id: 's-1', coach: { id: 'c-1', member: { first_name: 'Mary', surname: 'Kelly', is_active: true }, associate: null } },
    ],
  };

  it('lists active members with their contact, or none on file', () => {
    const copy = assembleCopy(rows);

    expect(copy.people).toEqual([
      { memberId: 'm-1', firstName: 'Hannah', surname: 'McCullagh', contacts: [{ name: 'Roisin McCullagh', phone: '07700 900123' }] },
      { memberId: 'm-2', firstName: 'Jack', surname: 'Kelly', contacts: [] },
    ]);
  });

  it("adds what the safeguarding form says to know at an incident, for those it says anything about", () => {
    const details = [
      { member_id: 'm-1', medical: 'Asthma, inhaler in her bag', medication: null, support: null, first_aid_refused: true, questions_version: QUESTIONS_VERSION },
    ];

    const copy = assembleCopy({ ...rows, details });

    expect(copy.people[0]).toMatchObject({
      memberId: 'm-1',
      details: { medical: 'Asthma, inhaler in her bag', medication: null, support: null, firstAidRefused: true },
    });
    expect(copy.people[1]).not.toHaveProperty('details');
  });

  it('leaves out details from a form that answered older questions', () => {
    const details = [{ member_id: 'm-1', medical: 'Asthma', medication: null, support: null, first_aid_refused: false, questions_version: QUESTIONS_VERSION - 1 }];

    expect(assembleCopy({ ...rows, details }).people[0]).not.toHaveProperty('details');
  });

  it("lists everyone signed in to a session, guests and lapsed members included, by surname", () => {
    const copy = assembleCopy(rows);

    expect(copy.sessions[0]!.signedIn.map((runner) => runner.surname)).toEqual(['Burns', 'Doyle', 'McCullagh', 'Timer']);
  });

  it("gives each guest signed in the contact they gave, or none", () => {
    const copy = assembleCopy(rows);

    expect(copy.sessions[0]!.signedIn.filter((runner) => runner.memberId === null)).toEqual([
      { memberId: null, guestId: 'g-2', firstName: 'Orla', surname: 'Burns', contacts: [] },
      { memberId: null, guestId: 'g-1', firstName: 'Sam', surname: 'Doyle', contacts: [{ name: 'Mary Doyle', phone: '07700 900789' }] },
    ]);
  });

  it("names each session's coaches, by surname", () => {
    const copy = assembleCopy(rows);

    expect(copy.sessions[0]!.coaches).toEqual(['Mary Kelly', 'Seán O’Neill']);
  });

  it('keeps guests out of the search', () => {
    const copy = assembleCopy(rows);

    expect(copy.people.map((found) => found.surname)).toEqual(['McCullagh', 'Kelly']);
  });
});

describe('describeCopyAge', () => {
  it('names the time for a copy saved today', () => {
    expect(describeCopyAge(Date.parse('2026-11-28T18:42:00Z'), now)).toBe('Saved on this phone at 18:42.');
  });

  it('names the day as well for an older copy', () => {
    expect(describeCopyAge(Date.parse('2026-11-24T18:42:00Z'), now)).toBe('Saved on this phone on Tue 24 Nov at 18:42.');
  });
});

describe('whoToCall', () => {
  it("puts the safeguarding form's contact before Klubfunder's", () => {
    expect(whoToCall([klubfunder(), fromTheForm()])).toEqual([
      { name: 'Ciaran McCullagh', phone: '07700 900456' },
      { name: 'Roisin McCullagh', phone: '07700 900123' },
    ]);
  });

  it("puts the contact from when they were a guest after the form's and Klubfunder's", () => {
    expect(whoToCall([fromTheGuest(), klubfunder(), fromTheForm()])).toEqual([
      { name: 'Ciaran McCullagh', phone: '07700 900456' },
      { name: 'Roisin McCullagh', phone: '07700 900123' },
      { name: 'Mary McCullagh', phone: '07700 900789' },
    ]);
  });

  it("leaves out Klubfunder's when it's the same number written differently", () => {
    const contacts = whoToCall([klubfunder({ contact_phone: '07700900456' }), fromTheForm({ contact_phone: '07700 900 456' })]);

    expect(contacts).toEqual([{ name: 'Ciaran McCullagh', phone: '07700 900 456' }]);
  });

  it("lists the form's adults in the order the form gives them, then Klubfunder's", () => {
    const second = fromTheForm({ position: 2, contact_name: 'Aine McCullagh', contact_phone: '07700 900789' });

    expect(whoToCall([klubfunder(), second, fromTheForm()])).toEqual([
      { name: 'Ciaran McCullagh', phone: '07700 900456' },
      { name: 'Aine McCullagh', phone: '07700 900789' },
      { name: 'Roisin McCullagh', phone: '07700 900123' },
    ]);
  });

  it('says how a contact is related to the child when the form says', () => {
    expect(whoToCall([fromTheForm({ contact_relationship: 'Father' })])).toEqual([
      { name: 'Ciaran McCullagh', relationship: 'Father', phone: '07700 900456' },
    ]);
  });

  it('leaves out a contact from a form that answered older questions', () => {
    expect(whoToCall([klubfunder(), fromTheForm({ questions_version: QUESTIONS_VERSION - 1 })])).toEqual([
      { name: 'Roisin McCullagh', phone: '07700 900123' },
    ]);
  });
});

describe("an adult's own mobile", () => {
  const own = klubfunder({ source: 'own', contact_name: null, contact_phone: '07700 900321' });

  it('is not somebody to call for them', () => {
    expect(whoToCall([own])).toEqual([]);
  });

  it('is not counted as a contact on file', () => {
    expect(describeContactSources([own])).toBeNull();
    expect(hasOwnMobile([own])).toBe(true);
    expect(hasOwnMobile([klubfunder()])).toBe(false);
  });

  it('is found apart from their contacts', () => {
    expect(ownMobile([fromTheForm(), own])).toBe('07700 900321');
    expect(ownMobile([fromTheForm()])).toBeUndefined();
  });

  it('is in the copy beside their contacts', () => {
    const copy = assembleCopy({
      loginId: 'p-1',
      members: [{ id: 'm-1', first_name: 'Pat', surname: 'Doyle', is_active: true }],
      contacts: [{ ...own, member_id: 'm-1' }],
      details: [],
      sessions: [],
      attendance: [],
      guestContacts: [],
      sessionCoaches: [],
    });

    expect(copy.people).toEqual([{ memberId: 'm-1', firstName: 'Pat', surname: 'Doyle', contacts: [], ownMobile: '07700 900321' }]);
  });
});

describe('describeContactSources', () => {
  it('says where the contacts came from', () => {
    expect(describeContactSources([klubfunder(), fromTheForm()])).toBe('On file, from the safeguarding form and Klubfunder');
    expect(describeContactSources([fromTheForm()])).toBe('On file, from the safeguarding form');
    expect(describeContactSources([klubfunder()])).toBe('On file, from Klubfunder');
    expect(describeContactSources([fromTheGuest()])).toBe('On file, from when they were a guest');
    expect(describeContactSources([fromTheGuest(), fromTheForm()])).toBe('On file, from the safeguarding form and when they were a guest');
  });

  it('says nothing is on file when the only contact is from older questions', () => {
    expect(describeContactSources([fromTheForm({ questions_version: QUESTIONS_VERSION - 1 })])).toBeNull();
  });
});

describe('upgradeCopy', () => {
  it('reads a copy saved with one contact per person', () => {
    const saved = {
      loginId: 'p-1',
      sessions: [],
      people: [
        { memberId: 'm-1', firstName: 'Hannah', surname: 'McCullagh', contactName: 'Roisin McCullagh', contactPhone: '07700 900123' },
        { memberId: 'm-2', firstName: 'Jack', surname: 'Kelly', contactName: null, contactPhone: null },
      ],
    } as unknown as EmergencyCopy;

    expect(upgradeCopy(saved).people).toEqual([
      { memberId: 'm-1', firstName: 'Hannah', surname: 'McCullagh', contacts: [{ name: 'Roisin McCullagh', phone: '07700 900123' }] },
      { memberId: 'm-2', firstName: 'Jack', surname: 'Kelly', contacts: [] },
    ]);
  });

  it('leaves a current copy as it is', () => {
    const copy: EmergencyCopy = { loginId: 'p-1', sessions: [], people: [person()] };

    expect(upgradeCopy(copy)).toEqual(copy);
  });
});
