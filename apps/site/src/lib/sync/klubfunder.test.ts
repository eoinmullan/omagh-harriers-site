import { describe, expect, it } from 'vitest';
import type { MemberRow, PrincipalRow } from '../supabase/types';
import {
  computePlan,
  deriveDisplayName,
  KlubfunderParseError,
  parseKlubfunderCSV,
  planIsEmpty,
  type ExistingState,
  type LoginOnFile,
  type KlubfunderRow,
} from './klubfunder';

const HEADER =
  'First Name,Surname,Date of Birth,Select gender,First line of address,Town,Postcode,Athletic Association Number,Personal Best,Select Team,Parent or Guardian Full Name,Parent or Guardian Contact number,Parent or Guardian Email,List any Medical Conditions/Allergies that the club should be aware of.,"Photos consent","By ticking this box you are agreeing that you have read and agree to adhere to your clubs policies",Status';

const LEGACY_HEADER = HEADER;
const HEADER_WITH_ID = `MemberId,${HEADER}`;

// Rows are written without an id so each test reads as its own case; the real
// export carries one on every row, so csv() supplies a distinct one.
function csv(...lines: string[]): string {
  return [
    HEADER_WITH_ID,
    ...lines.map((line, index) => `${90000 + index},${line}`),
  ].join('\n');
}

function legacyCsv(...lines: string[]): string {
  return [LEGACY_HEADER, ...lines].join('\n');
}

function row(overrides: Partial<KlubfunderRow> = {}): KlubfunderRow {
  return {
    klubfunderMemberId: null,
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

// A household with the email and sign-in of its own login, which state()
// turns into that login.
type HouseholdOnFile = PrincipalRow & { email: string; auth_user_id: string | null };

function principal(overrides: Partial<HouseholdOnFile> = {}): HouseholdOnFile {
  return {
    id: 'p-1',
    email: 'rmccullagh@hotmail.com',
    auth_user_id: 'auth-1',
    display_name: 'Roisin McCullagh',
    is_active: true,
    source: 'klubfunder',
    last_seen_in_klubfunder_at: null,
    anonymised_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function loginOf(household: HouseholdOnFile, overrides: Partial<LoginOnFile> = {}): LoginOnFile {
  return {
    id: household.id,
    principal_id: household.id,
    email: household.email,
    auth_user_id: household.auth_user_id,
    member_id: null,
    associate_id: null,
    source: household.source,
    is_active: household.is_active,
    ...overrides,
  };
}

function state(existing: { principals: HouseholdOnFile[]; members: MemberRow[]; logins?: LoginOnFile[] }): ExistingState {
  return { ...existing, logins: [...existing.principals.map((p) => loginOf(p)), ...(existing.logins ?? [])] };
}

function member(overrides: Partial<MemberRow> = {}): MemberRow {
  return {
    id: 'm-1',
    principal_id: 'p-1',
    klubfunder_member_id: null,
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

describe('parseKlubfunderCSV', () => {
  it('parses a minimal valid row', () => {
    const result = parseKlubfunderCSV(
      csv(
        'Hannah,McCullagh,2013-12-07,Female,,,,ANI123,,,Roisin McCullagh,,rmccullagh@hotmail.com,,,,Paid',
      ),
    );
    expect(result.warnings).toEqual([]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      firstName: 'Hannah',
      surname: 'McCullagh',
      dateOfBirth: '2013-12-07',
      gender: 'Female',
      athleticAssociationNumber: 'ANI123',
      parentOrGuardianFullName: 'Roisin McCullagh',
      email: 'rmccullagh@hotmail.com',
      status: 'paid',
    });
  });

  it("reads the parent or guardian's contact number", () => {
    const result = parseKlubfunderCSV(
      csv('Hannah,McCullagh,2013-12-07,Female,,,,,,,Roisin McCullagh, 07700 900123 ,rmccullagh@hotmail.com,,,,Paid'),
    );

    expect(result.rows[0]).toMatchObject({ parentOrGuardianPhone: '07700 900123' });
  });

  it('lowercases emails and normalises single-digit dates', () => {
    const result = parseKlubfunderCSV(
      csv('Martin,McCullagh,1972-4-3,Male,,,,,,,,,RMcCullagh@HOTMAIL.com,,,,Paid'),
    );
    expect(result.rows[0]).toMatchObject({
      dateOfBirth: '1972-04-03',
      email: 'rmccullagh@hotmail.com',
    });
  });

  it('treats empty optional fields as null', () => {
    const result = parseKlubfunderCSV(
      csv('Lee,Price,1982-10-29,Male,,,,,,,,,lp2382@gmail.com,,,,Paid'),
    );
    expect(result.rows[0]).toMatchObject({
      gender: 'Male',
      athleticAssociationNumber: null,
      parentOrGuardianFullName: null,
      parentOrGuardianPhone: null,
    });
  });

  it('warns on rows with missing email and skips them', () => {
    const result = parseKlubfunderCSV(
      csv('Anon,Mouse,2010-01-01,Male,,,,,,,,,,,,,Paid'),
    );
    expect(result.rows).toHaveLength(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatch(/missing email/);
  });

  it('warns on rows with missing DOB and skips them', () => {
    const result = parseKlubfunderCSV(
      csv('Anon,Mouse,,Male,,,,,,,,,a@b.com,,,,Paid'),
    );
    expect(result.rows).toHaveLength(0);
    expect(result.warnings[0]).toMatch(/date of birth/);
  });

  it('handles unknown status values by warning and recording no membership', () => {
    const result = parseKlubfunderCSV(
      csv('A,B,2010-01-01,Male,,,,,,,,,a@b.com,,,,Pending'),
    );
    expect(result.rows[0].status).toBe('lapsed');
    expect(result.warnings[0]).toMatch(/unknown status/);
  });

  it('parses Lapsed status', () => {
    const result = parseKlubfunderCSV(
      csv('A,B,2010-01-01,Male,,,,,,,,,a@b.com,,,,Lapsed'),
    );
    expect(result.rows[0].status).toBe('lapsed');
  });

  it('warns that matching will fall back when the CSV has no MemberId column', () => {
    const result = parseKlubfunderCSV(
      legacyCsv('Hannah,McCullagh,2013-12-07,Female,,,,,,,,,rmccullagh@hotmail.com,,,,Paid'),
    );

    expect(result.rows[0].klubfunderMemberId).toBeNull();
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatch(/matched on name and date of birth/);
  });

  it('reads the Klubfunder id from the MemberId column', () => {
    const result = parseKlubfunderCSV(
      csv('Hannah,McCullagh,2013-12-07,Female,,,,,,,,,rmccullagh@hotmail.com,,,,Paid'),
    );

    expect(result.warnings).toEqual([]);
    expect(result.rows[0].klubfunderMemberId).toBe('90000');
  });

  it('throws on missing required columns', () => {
    expect(() =>
      parseKlubfunderCSV('First Name,Surname\nA,B'),
    ).toThrow(KlubfunderParseError);
  });
});

describe('deriveDisplayName', () => {
  it('uses the most common parent name when present', () => {
    const result = deriveDisplayName([
      row({ firstName: 'Peter', parentOrGuardianFullName: 'Roisin McCullagh' }),
      row({ firstName: 'Hannah', parentOrGuardianFullName: 'Roisin McCullagh' }),
      row({ firstName: 'Roisin', parentOrGuardianFullName: null }),
    ]);
    expect(result).toBe('Roisin McCullagh');
  });

  it('breaks ties on parent name alphabetically', () => {
    expect(
      deriveDisplayName([
        row({ parentOrGuardianFullName: 'Bob' }),
        row({ parentOrGuardianFullName: 'Alice' }),
      ]),
    ).toBe('Alice');
  });

  it('falls back to oldest member when no parent name is set', () => {
    const result = deriveDisplayName([
      row({ firstName: 'Eoin', surname: 'Mullan', parentOrGuardianFullName: null, dateOfBirth: '1990-06-01' }),
      row({ firstName: 'Aileen', surname: 'Mullan', parentOrGuardianFullName: null, dateOfBirth: '1985-03-15' }),
    ]);
    expect(result).toBe('Aileen Mullan');
  });

  it('handles a single member with no parent name', () => {
    expect(
      deriveDisplayName([row({ firstName: 'Lee', surname: 'Price', parentOrGuardianFullName: null })]),
    ).toBe('Lee Price');
  });
});

describe('computePlan', () => {
  it('adds new principals + members when DB is empty', () => {
    const plan = computePlan(
      [
        row({ firstName: 'Hannah', surname: 'McCullagh' }),
        row({
          firstName: 'Peter',
          surname: 'McCullagh',
          dateOfBirth: '2011-09-14',
        }),
      ],
      state({ principals: [], members: [] }),
    );
    expect(plan.principals.add).toHaveLength(1);
    expect(plan.principals.add[0]).toMatchObject({
      email: 'rmccullagh@hotmail.com',
      displayName: 'Roisin McCullagh',
    });
    expect(plan.members.add).toHaveLength(2);
    expect(plan.principals.lapse).toEqual([]);
    expect(plan.members.lapse).toEqual([]);
  });

  it('produces an empty plan when state matches the CSV', () => {
    const existing = state({
      principals: [principal()],
      members: [member()],
    });
    const plan = computePlan([row()], existing);
    expect(planIsEmpty(plan)).toBe(true);
  });

  it('detects display_name update on a principal', () => {
    const existing = state({
      principals: [principal({ display_name: 'Old Name' })],
      members: [member()],
    });
    const plan = computePlan([row()], existing);
    expect(plan.principals.update).toHaveLength(1);
    expect(plan.principals.update[0].displayName).toBe('Roisin McCullagh');
  });

  it('reactivates an inactive principal that reappears', () => {
    const existing = state({
      principals: [principal({ is_active: false })],
      members: [member({ is_active: false })],
    });
    const plan = computePlan([row()], existing);
    expect(plan.principals.reactivate).toHaveLength(1);
    expect(plan.members.reactivate).toHaveLength(1);
    expect(plan.principals.lapse).toEqual([]);
  });

  it('lapses a klubfunder principal whose email is no longer in the CSV', () => {
    const existing = state({
      principals: [principal()],
      members: [member()],
    });
    const plan = computePlan([], existing);
    expect(plan.principals.lapse).toHaveLength(1);
    expect(plan.members.lapse).toHaveLength(1);
  });

  it('lapses a member who leaves a household that is still in the CSV', () => {
    const existing = state({
      principals: [principal()],
      members: [
        member({ id: 'm-stays', first_name: 'Hannah' }),
        member({ id: 'm-leaves', first_name: 'Niamh' }),
      ],
    });

    const plan = computePlan([row({ firstName: 'Hannah' })], existing);

    expect(plan.members.lapse.map((a) => a.id)).toEqual(['m-leaves']);
    expect(plan.principals.lapse).toEqual([]);
  });

  it('keeps a lapsed member on the household rather than removing them', () => {
    const existing = state({
      principals: [principal()],
      members: [member({ id: 'm-leaves' })],
    });

    const plan = computePlan([], existing);

    expect(plan.members.lapse).toEqual([{ id: 'm-leaves', label: 'Hannah McCullagh', ownLogins: [] }]);
  });

  it('does NOT lapse a manual-source member absent from the CSV', () => {
    const existing = state({
      principals: [principal()],
      members: [member({ id: 'm-manual', source: 'manual' })],
    });

    const plan = computePlan([row({ firstName: 'Someone', surname: 'Else' })], existing);

    expect(plan.members.lapse).toEqual([]);
  });

  it('does NOT lapse a manual-source principal', () => {
    const existing = state({
      principals: [principal({ source: 'manual' })],
      members: [member({ source: 'manual' })],
    });
    const plan = computePlan([], existing);
    expect(plan.principals.lapse).toEqual([]);
    expect(plan.members.lapse).toEqual([]);
  });

  it('warns rather than moving a member to an account added by hand', () => {
    const existing = state({
      principals: [
        principal({ id: 'p-old', email: 'old@example.com' }),
        principal({ id: 'p-hand', email: 'new@example.com', auth_user_id: 'auth-2', source: 'manual' }),
      ],
      members: [member({ id: 'm-1', principal_id: 'p-old' })],
    });

    const plan = computePlan([row({ email: 'new@example.com' })], existing);

    expect(plan.members.move).toEqual([]);
    expect(plan.warnings).toEqual([
      'Row 2 (Hannah McCullagh): new@example.com belongs to an account added by hand, so they stay on old@example.com. ' +
        'Change the email in Klubfunder, or make that account a Klubfunder one.',
    ]);
  });

  it('warns rather than adding a member to an account added by hand', () => {
    const existing = state({
      principals: [principal({ id: 'p-hand', email: 'new@example.com', source: 'manual' })],
      members: [],
    });

    const plan = computePlan([row({ email: 'new@example.com' })], existing);

    expect(plan.members.add).toEqual([]);
    expect(plan.warnings[0]).toContain('belongs to an account added by hand, so they are not added');
  });

  it('moves a member when their contact email changes', () => {
    const existing = state({
      principals: [
        principal({ id: 'p-old', email: 'old@example.com' }),
        principal({ id: 'p-new', email: 'new@example.com', auth_user_id: 'auth-2' }),
      ],
      members: [
        member({
          id: 'm-1',
          principal_id: 'p-old',
        }),
      ],
    });
    const plan = computePlan(
      [row({ email: 'new@example.com' })],
      existing,
    );
    expect(plan.members.move).toHaveLength(1);
    expect(plan.members.move[0]).toMatchObject({
      id: 'm-1',
      newPrincipalEmail: 'new@example.com',
      oldPrincipalEmail: 'old@example.com',
    });
    // Old principal should be lapsed (email gone from CSV)
    expect(plan.principals.lapse.map((a) => a.id)).toContain('p-old');
  });

  it('treats a surname change as an edit when the Klubfunder id matches', () => {
    const existing = state({
      principals: [principal()],
      members: [member({ id: 'm-1', klubfunder_member_id: '14188', surname: 'Armstrong' })],
    });

    const plan = computePlan(
      [row({ klubfunderMemberId: '14188', surname: 'Armstrong left' })],
      existing,
    );

    expect(plan.members.add).toEqual([]);
    expect(plan.members.lapse).toEqual([]);
    expect(plan.members.update).toHaveLength(1);
    expect(plan.members.update[0].changes).toEqual({ surname: 'Armstrong left' });
  });

  it('treats a corrected date of birth as an edit when the Klubfunder id matches', () => {
    const existing = state({
      principals: [principal()],
      members: [member({ klubfunder_member_id: '25085', date_of_birth: '2015-12-02' })],
    });

    const plan = computePlan(
      [row({ klubfunderMemberId: '25085', dateOfBirth: '2016-12-02' })],
      existing,
    );

    expect(plan.members.lapse).toEqual([]);
    expect(plan.members.update[0].changes).toEqual({ dateOfBirth: '2016-12-02' });
  });

  it('backfills the Klubfunder id onto a member matched by name and date of birth', () => {
    const existing = state({
      principals: [principal()],
      members: [member({ klubfunder_member_id: null })],
    });

    const plan = computePlan([row({ klubfunderMemberId: '14188' })], existing);

    expect(plan.members.update[0].changes).toEqual({ klubfunderMemberId: '14188' });
  });

  it('does not match on name and date of birth when the member already has a different id', () => {
    const existing = state({
      principals: [principal()],
      members: [member({ id: 'm-other', klubfunder_member_id: '11111' })],
    });

    const plan = computePlan([row({ klubfunderMemberId: '22222' })], existing);

    expect(plan.members.add).toHaveLength(1);
    expect(plan.members.lapse.map((a) => a.id)).toEqual(['m-other']);
  });

  describe('one person under two Klubfunder ids', () => {
    const imelda = { firstName: 'Imelda', surname: 'Hackett', dateOfBirth: '1982-08-25', parentOrGuardianFullName: null };
    const imeldaOnFile = { first_name: 'Imelda', surname: 'Hackett', date_of_birth: '1982-08-25' };
    const hacketts = principal({ display_name: 'Imelda Hackett' });

    it('links a new id under the same email, name and date of birth to the member on file', () => {
      const existing = state({
        principals: [hacketts],
        members: [member({ ...imeldaOnFile, klubfunder_member_id: '55036' })],
      });

      const plan = computePlan(
        [
          row({ ...imelda, klubfunderMemberId: '55036', status: 'lapsed' }),
          row({ ...imelda, klubfunderMemberId: '56306', rowNumber: 3 }),
        ],
        existing,
      );

      expect(plan.members.add).toEqual([]);
      expect(plan.members.update).toEqual([
        { id: 'm-1', label: 'Imelda Hackett', changes: { extraKlubfunderMemberIds: ['56306'] } },
      ]);
      expect(plan.warnings).toEqual([]);
    });

    it('adds one member for two new ids under the same email, name and date of birth, known by the newer', () => {
      const plan = computePlan(
        [
          row({ ...imelda, klubfunderMemberId: '56306' }),
          row({ ...imelda, klubfunderMemberId: '55036', rowNumber: 3 }),
        ],
        state({ principals: [], members: [] }),
      );

      expect(plan.members.add).toHaveLength(1);
      expect(plan.members.add[0]).toMatchObject({ klubfunderMemberId: '56306', extraKlubfunderMemberIds: ['55036'] });
      expect(plan.warnings).toEqual([]);
    });

    it("takes the newer id's details when the two rows disagree", () => {
      const existing = state({
        principals: [hacketts],
        members: [member({ ...imeldaOnFile, klubfunder_member_id: '55036', extra_klubfunder_member_ids: ['56306'] })],
      });

      const plan = computePlan(
        [
          row({ ...imelda, klubfunderMemberId: '56306', athleticAssociationNumber: 'ANI-1', rowNumber: 3 }),
          row({ ...imelda, klubfunderMemberId: '55036' }),
        ],
        existing,
      );

      expect(plan.members.update).toEqual([
        { id: 'm-1', label: 'Imelda Hackett', changes: { athleticAssociationNumber: 'ANI-1' } },
      ]);
    });

    it('finds the member by either id once they are linked', () => {
      const existing = state({
        principals: [hacketts],
        members: [member({ ...imeldaOnFile, klubfunder_member_id: '55036', extra_klubfunder_member_ids: ['56306'] })],
      });

      const plan = computePlan([row({ ...imelda, klubfunderMemberId: '56306' })], existing);

      expect(planIsEmpty(plan)).toBe(true);
    });

    it('warns, and adds, when the same name and date of birth arrive under another email', () => {
      const existing = state({
        principals: [hacketts],
        members: [member({ ...imeldaOnFile, klubfunder_member_id: '55036' })],
      });

      const plan = computePlan(
        [
          row({ ...imelda, klubfunderMemberId: '55036' }),
          row({ ...imelda, klubfunderMemberId: '56306', email: 'imelda@example.com', rowNumber: 3 }),
        ],
        existing,
      );

      expect(plan.members.add).toHaveLength(1);
      expect(plan.warnings).toEqual([
        'Imelda Hackett, born 1982-08-25, is under 2 Klubfunder ids (55036, 56306): probably one person entered twice. ' +
          'The sync merges a second id only when it comes under the same email as the first.',
      ]);
    });

    it('warns about one person already on file twice', () => {
      const existing = state({
        principals: [hacketts],
        members: [
          member({ ...imeldaOnFile, id: 'm-1', klubfunder_member_id: '55036' }),
          member({ ...imeldaOnFile, id: 'm-2', klubfunder_member_id: '56306' }),
        ],
      });

      const plan = computePlan(
        [row({ ...imelda, klubfunderMemberId: '55036' }), row({ ...imelda, klubfunderMemberId: '56306', rowNumber: 3 })],
        existing,
      );

      expect(plan.warnings).toEqual([expect.stringContaining('Imelda Hackett, born 1982-08-25, is under 2 Klubfunder ids')]);
    });
  });

  describe('a new member sharing a birthday with somebody on their account', () => {
    it('warns when the account already has somebody born that day', () => {
      const existing = state({
        principals: [principal()],
        members: [member({ first_name: 'Imelda', surname: 'Hackett', date_of_birth: '1982-08-25', klubfunder_member_id: '55036' })],
      });

      const plan = computePlan(
        [
          row({ firstName: 'Imelda', surname: 'Hackett', dateOfBirth: '1982-08-25', klubfunderMemberId: '55036' }),
          row({ firstName: 'Imleda', surname: 'Hackett', dateOfBirth: '1982-08-25', klubfunderMemberId: '56306', rowNumber: 3 }),
        ],
        existing,
      );

      expect(plan.members.add).toHaveLength(1);
      expect(plan.warnings).toEqual([
        'Imleda Hackett and Imelda Hackett on rmccullagh@hotmail.com share a birthday (1982-08-25): twins, or one person entered twice?',
      ]);
    });

    it('warns once about two new members on one account born the same day', () => {
      const plan = computePlan(
        [
          row({ firstName: 'Seán', surname: 'Kelly', dateOfBirth: '2015-03-01', klubfunderMemberId: '1' }),
          row({ firstName: 'Sían', surname: 'Kelly', dateOfBirth: '2015-03-01', klubfunderMemberId: '2', rowNumber: 3 }),
        ],
        state({ principals: [], members: [] }),
      );

      expect(plan.warnings).toEqual([
        'Sían Kelly and Seán Kelly on rmccullagh@hotmail.com share a birthday (2015-03-01): twins, or one person entered twice?',
      ]);
    });

    it('says nothing once they are on file', () => {
      const existing = state({
        principals: [principal()],
        members: [
          member({ id: 'm-1', first_name: 'Seán', surname: 'Kelly', date_of_birth: '2015-03-01', klubfunder_member_id: '1' }),
          member({ id: 'm-2', first_name: 'Sían', surname: 'Kelly', date_of_birth: '2015-03-01', klubfunder_member_id: '2' }),
        ],
      });

      const plan = computePlan(
        [
          row({ firstName: 'Seán', surname: 'Kelly', dateOfBirth: '2015-03-01', klubfunderMemberId: '1' }),
          row({ firstName: 'Sían', surname: 'Kelly', dateOfBirth: '2015-03-01', klubfunderMemberId: '2', rowNumber: 3 }),
        ],
        existing,
      );

      expect(plan.warnings).toEqual([]);
    });
  });

  it('lapses a member whose Klubfunder id is absent from the CSV', () => {
    const existing = state({
      principals: [principal()],
      members: [
        member({ id: 'm-stays', klubfunder_member_id: '111', first_name: 'Hannah' }),
        member({ id: 'm-leaves', klubfunder_member_id: '222', first_name: 'Niamh' }),
      ],
    });

    const plan = computePlan(
      [row({ klubfunderMemberId: '111', firstName: 'Hannah' })],
      existing,
    );

    expect(plan.members.lapse.map((a) => a.id)).toEqual(['m-leaves']);
  });

  it('treats a name spelling change as a new member when no Klubfunder id is present', () => {
    const existing = state({
      principals: [principal()],
      members: [member({ first_name: 'Hannah' })],
    });
    const plan = computePlan(
      [row({ firstName: 'Hanah' })], // different spelling
      existing,
    );
    // Original Hannah is lapsed, new Hanah is added.
    expect(plan.members.add).toHaveLength(1);
    expect(plan.members.lapse).toHaveLength(1);
  });

  it('updates a member when gender or AAN changes', () => {
    const existing = state({
      principals: [principal()],
      members: [
        member({
          gender: 'Female',
          athletic_association_number: 'OLD123',
        }),
      ],
    });
    const plan = computePlan(
      [
        row({
          gender: 'Female',
          athleticAssociationNumber: 'NEW456',
        }),
      ],
      existing,
    );
    expect(plan.members.update).toHaveLength(1);
    expect(plan.members.update[0].changes).toEqual({
      athleticAssociationNumber: 'NEW456',
    });
  });

  it("leaves a member alone when Klubfunder says lapsed: membership is by season", () => {
    const existing = state({ principals: [principal()], members: [member()] });

    const plan = computePlan([row({ status: 'lapsed' })], existing);

    expect(plan.members.update).toEqual([]);
    expect(plan.members.lapse).toEqual([]);
  });

  it('warns on duplicate (firstName+surname+DOB) within a single CSV', () => {
    const plan = computePlan(
      [
        row({ rowNumber: 2 }),
        row({ rowNumber: 99 }),
      ],
      state({ principals: [], members: [] }),
    );
    expect(plan.members.add).toHaveLength(1);
    expect(plan.warnings).toHaveLength(1);
    expect(plan.warnings[0]).toMatch(/duplicate/);
  });

  describe('logins', () => {
    const aoifesOwn = { id: 'l-aoife', email: 'aoife@work.com', auth_user_id: 'auth-aoife', member_id: 'm-1', source: 'manual' as const };

    it('lapses every login into a household that leaves, the hand-added ones too', () => {
      const household = principal();
      const existing = state({ principals: [household], members: [member()], logins: [loginOf(household, aoifesOwn)] });

      const plan = computePlan([], existing);

      expect(plan.principals.lapse[0]!.logins).toEqual([
        { id: 'p-1', authUserId: 'auth-1' },
        { id: 'l-aoife', authUserId: 'auth-aoife' },
      ]);
    });

    it("moves a member's own login with them", () => {
      const old = principal({ id: 'p-old', email: 'old@example.com' });
      const fresh = principal({ id: 'p-new', email: 'new@example.com', auth_user_id: 'auth-2' });
      const existing = state({
        principals: [old, fresh],
        members: [member({ id: 'm-1', principal_id: 'p-old' })],
        logins: [loginOf(old, aoifesOwn)],
      });

      const plan = computePlan([row({ email: 'new@example.com' })], existing);

      expect(plan.members.move[0]!.ownLoginIds).toEqual(['l-aoife']);
    });

    it("lapses a member's own login when they leave", () => {
      const household = principal();
      const existing = state({
        principals: [household],
        members: [member({ id: 'm-1', first_name: 'Aoife' }), member({ id: 'm-stays', klubfunder_member_id: 'KF-2' })],
        logins: [loginOf(household, aoifesOwn)],
      });

      const plan = computePlan([row({ klubfunderMemberId: 'KF-2' })], existing);

      expect(plan.members.lapse).toEqual([
        { id: 'm-1', label: 'Aoife McCullagh', ownLogins: [{ id: 'l-aoife', authUserId: 'auth-aoife' }] },
      ]);
    });

    it('reactivates a household through its Klubfunder login only', () => {
      const household = principal({ is_active: false });
      const existing = state({
        principals: [household],
        members: [member({ is_active: false })],
        logins: [loginOf(household, { ...aoifesOwn, is_active: false })],
      });

      const plan = computePlan([row()], existing);

      expect(plan.principals.reactivate).toEqual([
        expect.objectContaining({ id: 'p-1', loginId: 'p-1', authUserId: 'auth-1' }),
      ]);
    });

    it("doesn't take a hand-added login's email for the household's", () => {
      const household = principal();
      const existing = state({ principals: [household], members: [member()], logins: [loginOf(household, aoifesOwn)] });

      const plan = computePlan([row({ email: 'aoife@work.com' })], existing);

      expect(plan.principals.add).toEqual([expect.objectContaining({ email: 'aoife@work.com' })]);
    });
  });
});
