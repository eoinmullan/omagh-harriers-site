import { describe, expect, it } from 'vitest';
import type { MemberRow } from '../supabase/types';
import type { KlubfunderRow } from './klubfunder';
import { describeMembershipPlan, looksLikeAnOldExport, planMemberships } from './memberships';

function row(overrides: Partial<KlubfunderRow> = {}): KlubfunderRow {
  return {
    klubfunderMemberId: '90001',
    firstName: 'Hannah',
    surname: 'McCullagh',
    dateOfBirth: '2013-12-07',
    gender: 'Female',
    athleticAssociationNumber: null,
    parentOrGuardianFullName: 'Roisin McCullagh',
    parentOrGuardianPhone: null,
    email: 'rmccullagh@hotmail.com',
    status: 'paid',
    rowNumber: 2,
    ...overrides,
  };
}

function member(overrides: Partial<MemberRow> = {}): MemberRow {
  return {
    id: 'm-hannah',
    principal_id: 'p-1',
    klubfunder_member_id: '90001',
    extra_klubfunder_member_ids: [],
    first_name: 'Hannah',
    surname: 'McCullagh',
    date_of_birth: '2013-12-07',
    gender: 'Female',
    athletic_association_number: null,
    is_active: true,
    source: 'klubfunder',
    last_seen_in_klubfunder_at: null,
    trains_free: false,
    trains_free_reason: null,
    was_a_guest_until: null,
    anonymised_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('planMemberships', () => {
  it('records the season on sale for a member Klubfunder says has paid', () => {
    const plan = planMemberships([row()], [member()], new Map([['m-hannah', [2026]]]), 2027);

    expect(plan).toEqual({
      season: 2027,
      record: [{ memberId: 'm-hannah', label: 'Hannah McCullagh', firstSeason: false }],
      lastSeasonsMembers: 1,
      notYetPaid: 0,
    });
  });

  it('records nothing for a lapsed row, and takes nothing away, but counts it', () => {
    const plan = planMemberships([row({ status: 'lapsed' })], [member()], new Map([['m-hannah', [2026]]]), 2027);

    expect(plan.record).toEqual([]);
    expect(plan.notYetPaid).toBe(1);
  });

  it('skips a season already recorded', () => {
    const plan = planMemberships([row()], [member()], new Map([['m-hannah', [2026, 2027]]]), 2027);

    expect(plan.record).toEqual([]);
  });

  it('marks somebody with no membership the season before', () => {
    const plan = planMemberships([row()], [member()], new Map(), 2027);

    expect(plan.record[0].firstSeason).toBe(true);
  });

  it('leaves a member added by hand to the superuser', () => {
    const plan = planMemberships([row()], [member({ source: 'manual' })], new Map(), 2027);

    expect(plan.record).toEqual([]);
  });

  it('records the season once for one person under two ids, from whichever row is paid', () => {
    const plan = planMemberships(
      [row({ status: 'lapsed' }), row({ klubfunderMemberId: '90002', rowNumber: 3 })],
      [member()],
      new Map(),
      2027,
    );

    expect(plan.record).toEqual([{ memberId: 'm-hannah', label: 'Hannah McCullagh', firstSeason: true }]);
    expect(plan.notYetPaid).toBe(0);
  });

  it('waits for a member the main plan has yet to add', () => {
    const plan = planMemberships([row({ klubfunderMemberId: '90002', firstName: 'Cian' })], [member()], new Map(), 2027);

    expect(plan.record).toEqual([]);
  });
});

describe('looksLikeAnOldExport', () => {
  const renewal = { memberId: 'm-1', label: 'Hannah McCullagh', firstSeason: false };

  it('suspects an export where most of last season renews at once', () => {
    expect(looksLikeAnOldExport({ season: 2027, record: [renewal, renewal], lastSeasonsMembers: 3, notYetPaid: 0 })).toBe(true);
  });

  it('takes a few renewals at face value', () => {
    expect(looksLikeAnOldExport({ season: 2027, record: [renewal], lastSeasonsMembers: 300, notYetPaid: 0 })).toBe(false);
  });
});

describe('describeMembershipPlan', () => {
  it('lists who it would record, noting anybody without last season', () => {
    const text = describeMembershipPlan({
      season: 2027,
      record: [
        { memberId: 'm-1', label: 'Hannah McCullagh', firstSeason: false },
        { memberId: 'm-2', label: 'Cian Kelly', firstSeason: true },
      ],
      lastSeasonsMembers: 300,
      notYetPaid: 0,
    });

    expect(text).toBe(
      'Memberships for 2027: 2 to record\n    + Hannah McCullagh\n    + Cian Kelly (no 2026 membership)',
    );
  });

  it('says when there is nothing to record', () => {
    expect(describeMembershipPlan({ season: 2027, record: [], lastSeasonsMembers: 300, notYetPaid: 0 })).toBe('Memberships for 2027: none to record.');
  });

  it('says what happens to members Klubfunder lists as lapsed: nothing', () => {
    expect(describeMembershipPlan({ season: 2027, record: [], lastSeasonsMembers: 300, notYetPaid: 295 })).toBe(
      'Memberships for 2027: none to record.\n' +
        '  295 lapsed in Klubfunder, not yet paid for 2027: nothing changes for them. ' +
        'They keep the seasons they hold, and show as 2027 due until its grace period ends.',
    );
  });
});
