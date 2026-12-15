import { describe, expect, it } from 'vitest';
import { DEFAULT_SESSION_PRICE_PENCE } from '../credits/ledger';
import {
  partitionByStart,
  pastWindow,
  planCancellation,
  planNewSession,
  planReinstatement,
  planSessionEdit,
  sessionStartTimes,
  startFromDayAndTime,
  DEFAULT_SESSION_START_TIME,
  type PricedSession,
  type SessionChange,
  type SessionCreation,
  type SessionGroup,
  byClubDay,
  planSquadChange,
} from './sessions';

const ADMIN = 'admin-principal-id';

const ENDURANCE: SessionGroup = { id: 'group-a', name: 'Endurance', isActive: true };
const RETIRED: SessionGroup = { id: 'group-b', name: 'Juniors', isActive: false };

function newSessionRequest(overrides: Partial<Parameters<typeof planNewSession>[0]> = {}) {
  return {
    groupId: ENDURANCE.id,
    startsAt: '2027-01-11T19:00',
    note: '',
    price: '',
    groups: [ENDURANCE, RETIRED],
    createdBy: ADMIN,
    ...overrides,
  };
}

function session(overrides: Partial<PricedSession> = {}): PricedSession {
  return {
    note: null,
    pricePence: DEFAULT_SESSION_PRICE_PENCE,
    isCancelled: false,
    ...overrides,
  };
}

function insertOf(creation: SessionCreation) {
  if ('problem' in creation) throw new Error(`expected an insert, got: ${creation.problem}`);
  return creation.insert;
}

function updateOf(change: SessionChange) {
  if ('problem' in change) throw new Error(`expected an update, got: ${change.problem}`);
  return change.update;
}

function problemOf(result: SessionCreation | SessionChange): string {
  if (!('problem' in result)) throw new Error('expected a problem');
  return result.problem;
}

describe('planNewSession', () => {
  it('takes the price from the constant when the admin leaves it blank', () => {
    expect(insertOf(planNewSession(newSessionRequest()))).toEqual({
      group_id: 'group-a',
      starts_at: '2027-01-11T19:00:00.000Z',
      note: null,
      price_pence: DEFAULT_SESSION_PRICE_PENCE,
      created_by: ADMIN,
    });
  });

  it('keeps a price the admin did type', () => {
    const insert = insertOf(planNewSession(newSessionRequest({ price: '3.50' })));
    expect(insert.price_pence).toBe(350);
  });

  it('reads the start time as the club\'s own clock, not the Worker\'s', () => {
    const insert = insertOf(planNewSession(newSessionRequest({ startsAt: '2027-07-05T19:00' })));
    expect(insert.starts_at).toBe('2027-07-05T18:00:00.000Z');
  });

  it('treats a blank note as no note, because most nights have nothing to say', () => {
    expect(insertOf(planNewSession(newSessionRequest({ note: '  ' }))).note).toBeNull();
  });

  it('keeps a note that says something', () => {
    const insert = insertOf(planNewSession(newSessionRequest({ note: ' Meet at the top car park ' })));
    expect(insert.note).toBe('Meet at the top car park');
  });

  it('asks for nothing but the group and the time', () => {
    expect(problemOf(planNewSession(newSessionRequest({ groupId: '' })))).toBe(
      'Choose the squad this session is for.',
    );
  });

  it('refuses a group that does not exist', () => {
    expect(problemOf(planNewSession(newSessionRequest({ groupId: 'nonsense' })))).toBe(
      'Choose the squad this session is for.',
    );
  });

  it('refuses a retired group', () => {
    expect(problemOf(planNewSession(newSessionRequest({ groupId: RETIRED.id })))).toContain(
      'Juniors is retired',
    );
  });

  it('refuses a start time it cannot read', () => {
    expect(problemOf(planNewSession(newSessionRequest({ startsAt: '' })))).toBe(
      'Give the date and time the session starts.',
    );
  });

  it('refuses a price that is not an amount', () => {
    expect(problemOf(planNewSession(newSessionRequest({ price: 'free' })))).toBe(
      'Enter the price in pounds, such as £2.00, or 0 for a free session.',
    );
  });

  it('takes 0 as a free session, which records attendance and no charge', () => {
    for (const price of ['0', '£0', '0.00', '£0.00']) {
      expect(insertOf(planNewSession(newSessionRequest({ price }))).price_pence).toBe(0);
    }
  });

  it('refuses a bare pound sign rather than reading it as free', () => {
    for (const price of ['£', '.', '£.']) {
      expect(problemOf(planNewSession(newSessionRequest({ price })))).toContain('Enter the price in pounds');
    }
  });

  it('keeps the usual price when the pre-filled amount is left as it is', () => {
    expect(insertOf(planNewSession(newSessionRequest({ price: '£2.00' }))).price_pence).toBe(DEFAULT_SESSION_PRICE_PENCE);
  });
});

describe('planSessionEdit', () => {
  it('writes the note and the price together', () => {
    const change = planSessionEdit({
      session: session(),
      note: 'Juniors only tonight',
      price: '2.50',
      attendanceCount: 0,
    });

    expect(updateOf(change)).toEqual({
      note: 'Juniors only tonight',
      price_pence: 250,
    });
  });

  it('keeps the session price when the admin leaves the field alone', () => {
    const change = planSessionEdit({
      session: session({ pricePence: 350, note: 'Top car park' }),
      note: '',
      price: '',
      attendanceCount: 4,
    });

    expect(updateOf(change)).toEqual({
      note: null,
      price_pence: 350,
    });
  });

  it('refuses a new price once somebody has signed in at the old one', () => {
    const change = planSessionEdit({
      session: session(),
      note: '',
      price: '3',
      attendanceCount: 12,
    });

    expect(problemOf(change)).toContain('12 runners have already signed in at £2.00');
  });

  it('counts one runner as one runner', () => {
    const change = planSessionEdit({
      session: session(),
      note: '',
      price: '3',
      attendanceCount: 1,
    });

    expect(problemOf(change)).toContain('one runner has already signed in');
  });

  it('still lets the note be written on a session with attendance', () => {
    const change = planSessionEdit({
      session: session(),
      note: 'Finished early, floodlight out',
      price: '2.00',
      attendanceCount: 12,
    });

    expect(updateOf(change).note).toBe('Finished early, floodlight out');
  });

  it('says so when nothing would change', () => {
    const change = planSessionEdit({
      session: session(),
      note: '',
      price: '2',
      attendanceCount: 0,
    });

    expect(problemOf(change)).toBe('Nothing was changed.');
  });

});

describe('planCancellation', () => {
  it('soft-disables rather than dropping the row', () => {
    expect(updateOf(planCancellation(session()))).toEqual({ is_cancelled: true });
  });

  it('refuses a session already cancelled', () => {
    expect(problemOf(planCancellation(session({ isCancelled: true })))).toBe(
      'That session is already cancelled.',
    );
  });
});

describe('planReinstatement', () => {
  it('puts a cancelled session back on', () => {
    expect(updateOf(planReinstatement(session({ isCancelled: true })))).toEqual({
      is_cancelled: false,
    });
  });

  it('refuses a session that was never cancelled', () => {
    expect(problemOf(planReinstatement(session()))).toBe('That session is not cancelled.');
  });
});

describe('partitionByStart', () => {
  const now = new Date('2027-01-11T20:00:00.000Z');

  const sessions = [
    { id: 'last-week', startsAt: '2027-01-04T19:00:00.000Z' },
    { id: 'next-week', startsAt: '2027-01-18T19:00:00.000Z' },
    { id: 'tonight', startsAt: '2027-01-11T19:00:00.000Z' },
    { id: 'tomorrow', startsAt: '2027-01-12T19:00:00.000Z' },
  ];

  it('puts the next session first, counting tonight as coming up', () => {
    expect(partitionByStart(sessions, now).upcoming.map((s) => s.id)).toEqual([
      'tonight',
      'tomorrow',
      'next-week',
    ]);
  });

  it('puts the most recent night first', () => {
    expect(partitionByStart(sessions, now).past.map((s) => s.id)).toEqual(['last-week']);
  });

  it("puts the evening in the past once Omagh's midnight has passed", () => {
    const afterOmaghMidnight = new Date('2027-06-14T23:30:00.000Z');
    const summer = [{ id: 'this-evening', startsAt: '2027-06-14T18:45:00.000Z' }];

    const partition = partitionByStart(summer, afterOmaghMidnight);

    expect(partition.past.map((s) => s.id)).toEqual(['this-evening']);
  });

  it('counts a session late on a summer evening as today', () => {
    const justBeforeMidnight = new Date('2027-06-14T22:30:00.000Z');
    const summer = [{ id: 'this-evening', startsAt: '2027-06-14T18:45:00.000Z' }];

    const partition = partitionByStart(summer, justBeforeMidnight);

    expect(partition.upcoming.map((s) => s.id)).toEqual(['this-evening']);
  });

  it('copes with nothing scheduled at all', () => {
    expect(partitionByStart([], now)).toEqual({ upcoming: [], past: [] });
  });
});

describe('pastWindow', () => {
  const now = new Date('2026-11-20T14:30:00Z');

  it('shows the most recent twelve weeks when no date is asked for', () => {
    const window = pastWindow({ until: null, now });

    expect(window.isRecent).toBe(true);
    expect(window.to.toISOString()).toBe('2026-11-20T14:30:00.000Z');
    expect(window.from.toISOString()).toBe('2026-08-28T00:00:00.000Z');
    expect(window.earlierUntil).toBe('2026-08-28');
  });

  it('shows the twelve weeks before a date when one is asked for', () => {
    const window = pastWindow({ until: '2026-08-28', now });

    expect(window.isRecent).toBe(false);
    expect(window.to.toISOString()).toBe('2026-08-28T00:00:00.000Z');
    expect(window.from.toISOString()).toBe('2026-06-05T00:00:00.000Z');
    expect(window.earlierUntil).toBe('2026-06-05');
  });

  it('pages back with no gap and no overlap, so no session falls between two windows', () => {
    const recent = pastWindow({ until: null, now });
    const before = pastWindow({ until: recent.earlierUntil, now });
    const beforeThat = pastWindow({ until: before.earlierUntil, now });

    expect(before.to.getTime()).toBe(recent.from.getTime());
    expect(beforeThat.to.getTime()).toBe(before.from.getTime());
  });

  it('treats a date that is not a date as asking for the most recent weeks', () => {
    expect(pastWindow({ until: 'yesterday', now }).isRecent).toBe(true);
    expect(pastWindow({ until: '2026-02-30', now }).isRecent).toBe(true);
  });

  it('treats a date in the future as asking for the most recent weeks', () => {
    expect(pastWindow({ until: '2027-01-01', now }).isRecent).toBe(true);
  });
});

describe('sessionStartTimes', () => {
  it('offers every quarter hour from six in the morning to ten at night', () => {
    const times = sessionStartTimes();

    expect(times[0]).toBe('06:00');
    expect(times.at(-1)).toBe('22:00');
    expect(times).toContain('18:30');
    expect(times).toHaveLength(65);
  });

  it('includes the default start', () => {
    expect(sessionStartTimes()).toContain(DEFAULT_SESSION_START_TIME);
  });
});

describe('startFromDayAndTime', () => {
  it('joins a day and a time into the start the plan reads', () => {
    expect(startFromDayAndTime('2026-11-23', '18:00')).toBe('2026-11-23T18:00');
  });

  it('gives nothing to read when either half is missing', () => {
    expect(startFromDayAndTime('', '18:00')).toBe('');
    expect(startFromDayAndTime('2026-11-23', '')).toBe('');
  });

  it('is a start the plan accepts', () => {
    const plan = planNewSession({
      groupId: ENDURANCE.id,
      startsAt: startFromDayAndTime('2026-11-23', '18:00'),
      note: '',
      price: '',
      groups: [ENDURANCE],
      createdBy: ADMIN,
    });

    expect(plan).toMatchObject({ insert: { starts_at: '2026-11-23T18:00:00.000Z' } });
  });
});

describe('byClubDay', () => {
  it('puts sessions on the same Omagh day together, keeping their order', () => {
    const days = byClubDay([
      { id: 'late', startsAt: '2026-11-21T19:00:00Z' },
      { id: 'early', startsAt: '2026-11-21T09:00:00Z' },
      { id: 'friday', startsAt: '2026-11-20T18:00:00Z' },
    ]);

    expect(days.map((day) => [day.day, day.sessions.map((s) => s.id)])).toEqual([
      ['2026-11-21', ['late', 'early']],
      ['2026-11-20', ['friday']],
    ]);
  });

  it('counts a session just after midnight in Omagh as the next day', () => {
    const [day] = byClubDay([{ id: 'small-hours', startsAt: '2026-07-06T23:30:00Z' }]);

    expect(day.day).toBe('2026-07-07');
  });
});

describe('planSquadChange', () => {
  const endurance = { id: 'g-end', name: 'Endurance', isActive: true };
  const sprints = { id: 'g-spr', name: 'Sprints', isActive: true };
  const walkers = { id: 'g-walk', name: 'Walkers', isActive: false };
  const groups = [endurance, sprints, walkers];
  const plan = (groupId: string) => planSquadChange({ currentGroupId: 'g-end', groupId, groups });

  it('moves the session to the squad chosen', () => {
    expect(plan('g-spr')).toEqual({ update: { group_id: 'g-spr' }, confirmation: 'Moved to Sprints.' });
  });

  it('says so when it is already that squad', () => {
    expect(plan('g-end')).toEqual({ problem: "It's already down as Endurance." });
  });

  it('refuses a retired squad, which the registrar app would not offer', () => {
    expect(plan('g-walk')).toEqual({ problem: 'Walkers is retired. Bring it back on Squads first.' });
  });

  it('asks for a squad when none was chosen', () => {
    expect(plan('')).toEqual({ problem: 'Choose a squad.' });
  });
});
