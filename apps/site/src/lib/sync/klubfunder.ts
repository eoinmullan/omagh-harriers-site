import { loginFor } from '../auth/logins';
import Papa from 'papaparse';
import type {
  LoginRow,
  MemberRow,
  MemberUpdate,
  PrincipalRow,
} from '../supabase/types';
import type { SupabaseAdminClient } from '../supabase/admin';
import { ANONYMISED_EMAIL_LIKE } from '../membership/retention';

// =============================================================================
// Types
// =============================================================================

export interface KlubfunderRow {
  klubfunderMemberId: string | null;
  firstName: string;
  surname: string;
  dateOfBirth: string; // ISO date YYYY-MM-DD
  gender: string | null;
  athleticAssociationNumber: string | null;
  parentOrGuardianFullName: string | null;
  /** The emergency contact's number (lib/sync/emergency-contacts.ts). */
  parentOrGuardianPhone: string | null;
  email: string; // lowercased + trimmed
  status: KlubfunderStatus;
  rowNumber: number; // 1-based, including header
}

/**
 * Klubfunder's Status column: whether the row has paid for the season it's
 * selling. A paid row records a membership for the season on sale
 * (lib/sync/memberships.ts); it's never stored on the member.
 */
export type KlubfunderStatus = 'paid' | 'lapsed';

export interface ExistingState {
  principals: PrincipalRow[];
  logins: LoginOnFile[];
  members: MemberRow[];
}

/** What the sync needs to know about a login (migration 0028). */
export type LoginOnFile = Pick<
  LoginRow,
  'id' | 'principal_id' | 'email' | 'auth_user_id' | 'member_id' | 'associate_id' | 'source' | 'is_active'
>;

export interface LoginToLapse {
  id: string;
  authUserId: string | null;
}

export interface PrincipalAddAction {
  email: string;
  displayName: string;
}

export interface PrincipalReactivateAction {
  id: string;
  /** The household's Klubfunder login. Logins the superuser added stay lapsed until they say otherwise. */
  loginId: string;
  authUserId: string | null;
  email: string;
  displayName: string;
}

export interface PrincipalUpdateAction {
  id: string;
  email: string;
  displayName: string;
}

export interface PrincipalLapseAction {
  id: string;
  email: string;
  /** Every active login into the household, hand-added ones too. */
  logins: LoginToLapse[];
}

export interface MemberChanges {
  firstName?: string;
  surname?: string;
  dateOfBirth?: string;
  gender?: string | null;
  athleticAssociationNumber?: string | null;
  klubfunderMemberId?: string;
  /** The same person's other Klubfunder ids, linked to them (0048). */
  extraKlubfunderMemberIds?: string[];
}

export interface MemberAddAction {
  label: string;
  klubfunderMemberId: string | null;
  extraKlubfunderMemberIds: string[];
  principalEmail: string;
  firstName: string;
  surname: string;
  dateOfBirth: string;
  gender: string | null;
  athleticAssociationNumber: string | null;
}

export interface MemberMoveAction {
  id: string;
  label: string;
  newPrincipalEmail: string;
  oldPrincipalEmail: string;
  /** The member's own logins, added by the superuser, which move with them. */
  ownLoginIds: string[];
}

export interface MemberReactivateAction {
  id: string;
  label: string;
  changes: MemberChanges;
}

export interface MemberUpdateAction {
  id: string;
  label: string;
  changes: MemberChanges;
}

export interface MemberLapseAction {
  id: string;
  label: string;
  /** The member's own logins, added by the superuser, which lapse with them. */
  ownLogins: LoginToLapse[];
}

export interface SyncPlan {
  /** Every contact email in the export, so the apply can tell which households it still lists. */
  csvEmails: string[];
  principals: {
    add: PrincipalAddAction[];
    reactivate: PrincipalReactivateAction[];
    update: PrincipalUpdateAction[];
    lapse: PrincipalLapseAction[];
  };
  members: {
    add: MemberAddAction[];
    move: MemberMoveAction[];
    reactivate: MemberReactivateAction[];
    update: MemberUpdateAction[];
    lapse: MemberLapseAction[];
  };
  warnings: string[];
}

export interface ApplyError {
  action: string;
  detail: string;
  error: string;
}

export interface ApplyResult {
  principals: {
    added: number;
    reactivated: number;
    updated: number;
    lapsed: number;
  };
  members: {
    added: number;
    moved: number;
    reactivated: number;
    updated: number;
    lapsed: number;
  };
  errors: ApplyError[];
}

export class KlubfunderParseError extends Error {}

// =============================================================================
// Parsing
// =============================================================================

interface RawCsvRow {
  MemberId?: string;
  'First Name'?: string;
  Surname?: string;
  'Date of Birth'?: string;
  'Select gender'?: string;
  'Athletic Association Number'?: string;
  'Parent or Guardian Full Name'?: string;
  'Parent or Guardian Contact number'?: string;
  'Parent or Guardian Email'?: string;
  Status?: string;
}

const KLUBFUNDER_ID_COLUMN = 'MemberId';

const REQUIRED_COLUMNS = [
  'First Name',
  'Surname',
  'Date of Birth',
  'Parent or Guardian Email',
  'Status',
];

export interface ParseResult {
  rows: KlubfunderRow[];
  warnings: string[];
}

export function parseKlubfunderCSV(csv: string): ParseResult {
  const result = Papa.parse<RawCsvRow>(csv, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  if (result.errors.length > 0) {
    throw new KlubfunderParseError(
      `CSV parse failed: ${result.errors.map((e) => e.message).join('; ')}`,
    );
  }

  const headers = result.meta.fields ?? [];
  const missing = REQUIRED_COLUMNS.filter((c) => !headers.includes(c));
  if (missing.length > 0) {
    throw new KlubfunderParseError(
      `CSV is missing required columns: ${missing.join(', ')}`,
    );
  }

  const rows: KlubfunderRow[] = [];
  const warnings: string[] = [];

  if (!headers.includes(KLUBFUNDER_ID_COLUMN)) {
    warnings.push(
      `No ${KLUBFUNDER_ID_COLUMN} column: members will be matched on name and date of birth, ` +
        'so an edited name or a corrected date of birth will read as a departure and a new arrival.',
    );
  }

  result.data.forEach((raw, index) => {
    const rowNumber = index + 2; // +1 for 0-based, +1 for header

    const firstName = (raw['First Name'] ?? '').trim();
    const surname = (raw.Surname ?? '').trim();
    const dateOfBirth = normaliseDate((raw['Date of Birth'] ?? '').trim());
    const email = (raw['Parent or Guardian Email'] ?? '').trim().toLowerCase();
    const statusRaw = (raw.Status ?? '').trim().toLowerCase();
    const label = firstName && surname ? `${firstName} ${surname}` : '<unnamed>';

    if (!firstName || !surname) {
      warnings.push(`Row ${rowNumber}: missing name; skipping`);
      return;
    }
    if (!dateOfBirth) {
      warnings.push(
        `Row ${rowNumber} (${label}): missing or unparseable date of birth; skipping`,
      );
      return;
    }
    if (!email) {
      warnings.push(`Row ${rowNumber} (${label}): missing email; skipping`);
      return;
    }

    let status: KlubfunderStatus;
    if (statusRaw === 'paid') {
      status = 'paid';
    } else if (statusRaw === 'lapsed') {
      status = 'lapsed';
    } else {
      // Paid records a membership, which is never taken back, so a status
      // nobody recognises records nothing.
      warnings.push(
        `Row ${rowNumber} (${label}): unknown status "${raw.Status}", treating as 'lapsed'`,
      );
      status = 'lapsed';
    }

    rows.push({
      klubfunderMemberId: nullIfEmpty((raw[KLUBFUNDER_ID_COLUMN] ?? '').trim()),
      firstName,
      surname,
      dateOfBirth,
      gender: nullIfEmpty((raw['Select gender'] ?? '').trim()),
      athleticAssociationNumber: nullIfEmpty(
        (raw['Athletic Association Number'] ?? '').trim(),
      ),
      parentOrGuardianFullName: nullIfEmpty(
        (raw['Parent or Guardian Full Name'] ?? '').trim(),
      ),
      parentOrGuardianPhone: nullIfEmpty(
        (raw['Parent or Guardian Contact number'] ?? '').trim(),
      ),
      email,
      status,
      rowNumber,
    });
  });

  return { rows, warnings };
}

function nullIfEmpty(s: string): string | null {
  return s === '' ? null : s;
}

function normaliseDate(s: string): string {
  // Klubfunder uses YYYY-MM-DD but sometimes has single-digit month/day,
  // e.g. '2010-3-04' or '1979-7-19'. Normalise to zero-padded ISO.
  const match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return '';
  const [, year, month, day] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

// =============================================================================
// Display name + natural key helpers
// =============================================================================

function memberNaturalKey(
  firstName: string,
  surname: string,
  dob: string,
): string {
  return `${firstName.toLowerCase().trim()}|${surname.toLowerCase().trim()}|${dob}`;
}

// An anonymised member has no date of birth (0046), so no row of an export
// can share their key. loadExistingState leaves them out anyway.
function memberNaturalKeyFromRow(m: {
  first_name: string;
  surname: string;
  date_of_birth: string | null;
}): string {
  return memberNaturalKey(m.first_name, m.surname, m.date_of_birth ?? '');
}

// An id match is definitive, and any of a member's ids will do (0048).
// Falling back to the natural key is only safe for a member who has no id
// yet — one that already carries a different id may be somebody else who
// shares a name and date of birth. onePerPerson decides when it isn't.
function matchExistingMember(
  row: KlubfunderRow,
  naturalKey: string,
  byKlubfunderId: Map<string, MemberRow>,
  byNaturalKey: Map<string, MemberRow>,
): MemberRow | undefined {
  for (const id of klubfunderIdsOf(row)) {
    const matchedById = byKlubfunderId.get(id);
    if (matchedById) return matchedById;
  }

  const matchedByKey = byNaturalKey.get(naturalKey);
  return matchedByKey && !matchedByKey.klubfunder_member_id
    ? matchedByKey
    : undefined;
}

function klubfunderIdsOf(row: KlubfunderRow): string[] {
  const others = 'otherKlubfunderMemberIds' in row ? (row as PersonInExport).otherKlubfunderMemberIds : [];
  return row.klubfunderMemberId ? [row.klubfunderMemberId, ...others] : others;
}

function klubfunderIdsOfMember(member: MemberRow): string[] {
  return [member.klubfunder_member_id, ...member.extra_klubfunder_member_ids].filter((id): id is string => !!id);
}

function byKlubfunderIdNumber(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true });
}

/** The member a row of the export is, by the same rule the plan matches on. */
export function memberFinder(members: MemberRow[]): (row: KlubfunderRow) => MemberRow | undefined {
  const byKlubfunderId = new Map<string, MemberRow>();
  const byNaturalKey = new Map<string, MemberRow>();
  for (const member of members) {
    for (const id of klubfunderIdsOfMember(member)) byKlubfunderId.set(id, member);
    byNaturalKey.set(memberNaturalKeyFromRow(member), member);
  }
  return (row) =>
    matchExistingMember(
      row,
      memberNaturalKey(row.firstName, row.surname, row.dateOfBirth),
      byKlubfunderId,
      byNaturalKey,
    );
}

/** One person's rows of the export, as one: see onePerPerson. */
export interface PersonInExport extends KlubfunderRow {
  /** Their other Klubfunder ids in the export, older than klubfunderMemberId. */
  otherKlubfunderMemberIds: string[];
}

/**
 * Somebody who registers again in Klubfunder instead of renewing gets a new
 * MemberId, and both stay in every export. Rows under the same email, name
 * and date of birth are one person: on one account, twins don't share a
 * first name. They become one row, with the newest id's details, paid if
 * either is. Rows that already belong to two different members aren't
 * merged, since folding members is more than the sync should do, and nor is
 * a row with no id. A repeated id is left for computePlan to call a
 * duplicate.
 */
export function onePerPerson(rows: KlubfunderRow[], members: MemberRow[]): PersonInExport[] {
  const find = memberFinder(members);
  const personKey = (row: KlubfunderRow) =>
    `${row.email}|${memberNaturalKey(row.firstName, row.surname, row.dateOfBirth)}`;

  const membersOnFile = new Map<string, Set<string>>();
  for (const row of rows) {
    const member = find(row);
    if (!member) continue;
    membersOnFile.set(personKey(row), (membersOnFile.get(personKey(row)) ?? new Set()).add(member.id));
  }
  const groupOf = (row: KlubfunderRow) => {
    const onFile = membersOnFile.get(personKey(row));
    const member = find(row)?.id ?? (onFile?.size === 1 ? [...onFile][0] : undefined);
    return member ? `member:${member}` : `person:${personKey(row)}`;
  };

  const groups = new Map<string, KlubfunderRow[]>();
  for (const row of rows) {
    if (!row.klubfunderMemberId) continue;
    groups.set(groupOf(row), [...(groups.get(groupOf(row)) ?? []), row]);
  }

  const people: PersonInExport[] = [];
  const done = new Set<string>();
  for (const row of rows) {
    if (!row.klubfunderMemberId) {
      people.push({ ...row, otherKlubfunderMemberIds: [] });
      continue;
    }
    const group = groupOf(row);
    if (done.has(group)) continue;
    done.add(group);
    people.push(...asOnePerson(groups.get(group)!));
  }
  return people;
}

function asOnePerson(rows: KlubfunderRow[]): PersonInExport[] {
  const firstOfEachId = new Map<string, KlubfunderRow>();
  const repeats: KlubfunderRow[] = [];
  for (const row of rows) {
    if (firstOfEachId.has(row.klubfunderMemberId!)) repeats.push(row);
    else firstOfEachId.set(row.klubfunderMemberId!, row);
  }
  const ids = [...firstOfEachId.keys()].sort(byKlubfunderIdNumber);
  const newest = firstOfEachId.get(ids.at(-1)!)!;
  const status = [...firstOfEachId.values()].some((row) => row.status === 'paid') ? 'paid' : newest.status;
  return [
    { ...newest, status, otherKlubfunderMemberIds: ids.slice(0, -1) },
    ...repeats.map((row) => ({ ...row, otherKlubfunderMemberIds: [] })),
  ];
}

// The same name and date of birth under ids onePerPerson couldn't merge:
// under another email, or already two members. Probably one person, but the
// sync can't be sure, so it says so. A member who is no longer active is left
// out, so the warning stops once one of them has gone from the export.
function oneNameAndBirthdayUnderTwoIds(people: PersonInExport[], members: MemberRow[]): string[] {
  const find = memberFinder(members);
  const byNameAndBirthday = new Map<string, { label: string; dateOfBirth: string; who: Map<string, string[]> }>();
  const note = (firstName: string, surname: string, dateOfBirth: string, who: string, ids: string[]) => {
    const key = memberNaturalKey(firstName, surname, dateOfBirth);
    const entry = byNameAndBirthday.get(key) ?? { label: `${firstName} ${surname}`, dateOfBirth, who: new Map() };
    entry.who.set(who, [...new Set([...(entry.who.get(who) ?? []), ...ids])]);
    byNameAndBirthday.set(key, entry);
  };

  for (const person of people) {
    if (!person.klubfunderMemberId) continue;
    const member = find(person);
    const who = member ? `member:${member.id}` : `new:${person.klubfunderMemberId}`;
    note(person.firstName, person.surname, person.dateOfBirth, who, klubfunderIdsOf(person));
  }
  for (const member of members) {
    if (!member.is_active || !member.date_of_birth || !member.klubfunder_member_id) continue;
    note(member.first_name, member.surname, member.date_of_birth, `member:${member.id}`, klubfunderIdsOfMember(member));
  }

  return [...byNameAndBirthday.values()]
    .filter(({ who }) => who.size > 1)
    .map(({ label, dateOfBirth, who }) => {
      const ids = [...new Set([...who.values()].flat())].sort(byKlubfunderIdNumber);
      return (
        `${label}, born ${dateOfBirth}, is under ${ids.length} Klubfunder ids (${ids.join(', ')}): probably one person entered twice. ` +
        'The sync merges a second id only when it comes under the same email as the first.'
      );
    });
}

// A member being added who shares a birthday with somebody on the same
// account: twins, or one person entered twice with a name typed differently.
// Said only when they're added, so twins are mentioned once.
function sharedBirthdaysOnAnAccount(
  added: readonly MemberAddAction[],
  membersOfAccount: (email: string) => MemberRow[],
): string[] {
  const warnings: string[] = [];
  added.forEach((member, index) => {
    const alongside = [
      ...membersOfAccount(member.principalEmail)
        .filter((other) => other.is_active)
        .map((other) => ({ label: `${other.first_name} ${other.surname}`, dateOfBirth: other.date_of_birth })),
      ...added.slice(0, index).filter((other) => other.principalEmail === member.principalEmail),
    ];
    const twin = alongside.find((other) => other.dateOfBirth === member.dateOfBirth);
    if (twin) {
      warnings.push(
        `${member.label} and ${twin.label} on ${member.principalEmail} share a birthday (${member.dateOfBirth}): ` +
          'twins, or one person entered twice?',
      );
    }
  });
  return warnings;
}

function memberChanges(existing: MemberRow, person: PersonInExport): MemberChanges {
  const changes: MemberChanges = {};
  if (existing.first_name !== person.firstName) changes.firstName = person.firstName;
  if (existing.surname !== person.surname) changes.surname = person.surname;
  if (existing.date_of_birth !== person.dateOfBirth) {
    changes.dateOfBirth = person.dateOfBirth;
  }
  if (existing.gender !== person.gender) changes.gender = person.gender;
  if (existing.athletic_association_number !== person.athleticAssociationNumber) {
    changes.athleticAssociationNumber = person.athleticAssociationNumber;
  }

  const mainId = existing.klubfunder_member_id ?? person.klubfunderMemberId;
  if (mainId && existing.klubfunder_member_id !== mainId) changes.klubfunderMemberId = mainId;
  const extraIds = [...new Set([...existing.extra_klubfunder_member_ids, ...klubfunderIdsOf(person)])]
    .filter((id) => id !== mainId)
    .sort(byKlubfunderIdNumber);
  if (extraIds.join() !== existing.extra_klubfunder_member_ids.join()) changes.extraKlubfunderMemberIds = extraIds;
  return changes;
}

function memberUpdateFromChanges(changes: MemberChanges): MemberUpdate {
  const updates: MemberUpdate = {};
  if ('firstName' in changes) updates.first_name = changes.firstName;
  if ('surname' in changes) updates.surname = changes.surname;
  if ('dateOfBirth' in changes) updates.date_of_birth = changes.dateOfBirth;
  if ('gender' in changes) updates.gender = changes.gender;
  if ('athleticAssociationNumber' in changes) {
    updates.athletic_association_number = changes.athleticAssociationNumber;
  }
  if ('klubfunderMemberId' in changes) {
    updates.klubfunder_member_id = changes.klubfunderMemberId;
  }
  if ('extraKlubfunderMemberIds' in changes) {
    updates.extra_klubfunder_member_ids = changes.extraKlubfunderMemberIds;
  }
  return updates;
}

export function deriveDisplayName(rowsForEmail: KlubfunderRow[]): string {
  const counts = new Map<string, number>();
  for (const r of rowsForEmail) {
    if (r.parentOrGuardianFullName) {
      counts.set(
        r.parentOrGuardianFullName,
        (counts.get(r.parentOrGuardianFullName) ?? 0) + 1,
      );
    }
  }
  if (counts.size > 0) {
    const [first] = [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
    return first[0];
  }
  const oldest = [...rowsForEmail].sort(
    (a, b) => a.dateOfBirth.localeCompare(b.dateOfBirth),
  )[0];
  return `${oldest.firstName} ${oldest.surname}`;
}

// =============================================================================
// Plan computation
// =============================================================================

export function computePlan(
  rows: KlubfunderRow[],
  existing: ExistingState,
): SyncPlan {
  const warnings: string[] = [];
  const plan: SyncPlan = {
    csvEmails: [...new Set(rows.map((r) => r.email))],
    principals: { add: [], reactivate: [], update: [], lapse: [] },
    members: { add: [], move: [], reactivate: [], update: [], lapse: [] },
    warnings,
  };

  // Group rows by email (one principal per unique email).
  const rowsByEmail = new Map<string, KlubfunderRow[]>();
  for (const r of rows) {
    const arr = rowsByEmail.get(r.email);
    if (arr) arr.push(r);
    else rowsByEmail.set(r.email, [r]);
  }

  // A household is known by the email of its own login: the Klubfunder one
  // for a household from Klubfunder, the first for one added by hand.
  // Logins the superuser added to a Klubfunder household don't name it.
  const householdLogin = new Map<string, LoginOnFile>();
  for (const login of existing.logins) {
    const household = existing.principals.find((p) => p.id === login.principal_id);
    if (household && login.source === household.source && !householdLogin.has(household.id)) {
      householdLogin.set(household.id, login);
    }
  }
  const emailOf = (principalId: string) => householdLogin.get(principalId)?.email.toLowerCase();

  const principalsByEmail = new Map<string, PrincipalRow>();
  const principalsById = new Map<string, PrincipalRow>();
  for (const p of existing.principals) {
    const email = emailOf(p.id);
    if (email) principalsByEmail.set(email, p);
    principalsById.set(p.id, p);
  }

  const ownLoginsOf = (memberId: string) =>
    existing.logins.filter((login) => login.member_id === memberId && login.source === 'manual');

  // === Principal actions ===
  for (const [email, rowsForEmail] of rowsByEmail) {
    const displayName = deriveDisplayName(rowsForEmail);
    const existingP = principalsByEmail.get(email);

    if (!existingP) {
      plan.principals.add.push({ email, displayName });
      continue;
    }

    if (existingP.source === 'manual') {
      // Don't touch manually-added principals.
      continue;
    }

    if (!existingP.is_active) {
      const login = householdLogin.get(existingP.id)!;
      plan.principals.reactivate.push({
        id: existingP.id,
        loginId: login.id,
        authUserId: login.auth_user_id,
        email,
        displayName,
      });
      continue;
    }

    if (existingP.display_name !== displayName) {
      plan.principals.update.push({
        id: existingP.id,
        email,
        displayName,
      });
    }
  }

  // The Klubfunder id is the identity. The natural key only has to carry
  // members who were registered before the export included an id.
  const people = onePerPerson(rows, existing.members);
  const findMember = memberFinder(existing.members);

  warnings.push(...oneNameAndBirthdayUnderTwoIds(people, existing.members));

  // === Member actions ===
  const matchedMemberIds = new Set<string>();
  const seenKlubfunderIds = new Set<string>();
  const seenKeys = new Set<string>();

  for (const row of people) {
    const label = `${row.firstName} ${row.surname}`;
    const key = memberNaturalKey(row.firstName, row.surname, row.dateOfBirth);

    const isDuplicate = row.klubfunderMemberId
      ? seenKlubfunderIds.has(row.klubfunderMemberId)
      : seenKeys.has(key);
    if (isDuplicate) {
      warnings.push(
        `Row ${row.rowNumber} (${label}): duplicate of an earlier row; skipping`,
      );
      continue;
    }
    for (const id of klubfunderIdsOf(row)) seenKlubfunderIds.add(id);
    seenKeys.add(key);

    const existingM = findMember(row);

    // An email that belongs to an account added by hand. The sync never
    // touches those, so it can't add a member to one or move one there, and
    // the apply step couldn't find it: it looks accounts up by their
    // Klubfunder login. Said here, so a dry run shows it before an apply fails.
    const toHandAddedAccount = principalsByEmail.get(row.email)?.source === 'manual';
    const handAddedWarning = (what: string) =>
      `Row ${row.rowNumber} (${label}): ${row.email} belongs to an account added by hand, so ${what}. ` +
      'Change the email in Klubfunder, or make that account a Klubfunder one.';

    if (!existingM) {
      if (toHandAddedAccount) {
        warnings.push(handAddedWarning('they are not added'));
        continue;
      }
      plan.members.add.push({
        label,
        klubfunderMemberId: row.klubfunderMemberId,
        extraKlubfunderMemberIds: row.otherKlubfunderMemberIds,
        principalEmail: row.email,
        firstName: row.firstName,
        surname: row.surname,
        dateOfBirth: row.dateOfBirth,
        gender: row.gender,
        athleticAssociationNumber: row.athleticAssociationNumber,
      });
      continue;
    }

    if (existingM.source === 'manual') {
      // Don't touch manually-added members.
      continue;
    }

    matchedMemberIds.add(existingM.id);

    const oldPrincipalEmail = emailOf(existingM.principal_id) ?? '<unknown>';

    if (oldPrincipalEmail !== row.email && toHandAddedAccount) {
      warnings.push(handAddedWarning(`they stay on ${oldPrincipalEmail}`));
    } else if (oldPrincipalEmail !== row.email) {
      plan.members.move.push({
        id: existingM.id,
        label,
        newPrincipalEmail: row.email,
        oldPrincipalEmail,
        ownLoginIds: ownLoginsOf(existingM.id).map((login) => login.id),
      });
    }

    const changes = memberChanges(existingM, row);

    if (!existingM.is_active) {
      plan.members.reactivate.push({ id: existingM.id, label, changes });
      continue;
    }

    if (Object.keys(changes).length > 0) {
      plan.members.update.push({ id: existingM.id, label, changes });
    }
  }

  warnings.push(
    ...sharedBirthdaysOnAnAccount(plan.members.add, (email) => {
      const account = principalsByEmail.get(email);
      return account ? existing.members.filter((m) => m.principal_id === account.id) : [];
    }),
  );

  // Members to lapse: klubfunder-sourced, currently active, unmatched by the CSV.
  for (const m of existing.members) {
    if (m.source !== 'klubfunder') continue;
    if (!m.is_active) continue;
    if (matchedMemberIds.has(m.id)) continue;
    plan.members.lapse.push({
      id: m.id,
      label: `${m.first_name} ${m.surname}`,
      ownLogins: ownLoginsOf(m.id)
        .filter((login) => login.is_active)
        .map((login) => ({ id: login.id, authUserId: login.auth_user_id })),
    });
  }

  // Principals to lapse: klubfunder-sourced, currently active, email not in CSV.
  // ("No remaining active members" is implied — if email isn't in the CSV,
  // none of its members are referenced under that email anymore.)
  for (const p of existing.principals) {
    if (p.source !== 'klubfunder') continue;
    if (!p.is_active) continue;
    const email = emailOf(p.id);
    if (!email || rowsByEmail.has(email)) continue;
    plan.principals.lapse.push({
      id: p.id,
      email,
      logins: existing.logins
        .filter((login) => login.principal_id === p.id && login.is_active)
        .map((login) => ({ id: login.id, authUserId: login.auth_user_id })),
    });
  }

  return plan;
}

// =============================================================================
// Plan description (for CLI output and future UI)
// =============================================================================

function describeChanges(changes: MemberChanges): string {
  const bits = Object.entries(changes).map(([field, value]) =>
    field === 'extraKlubfunderMemberIds'
      ? `the same person as Klubfunder ${(value as string[]).join(', ')}`
      : `${field}=${JSON.stringify(value)}`,
  );
  return bits.length > 0 ? ` (${bits.join(', ')})` : '';
}

export function describePlan(plan: SyncPlan): string {
  const lines: string[] = [];
  lines.push('=== Klubfunder Sync Plan ===');
  lines.push('');

  const { principals, members, warnings } = plan;

  lines.push(`Principals:`);
  lines.push(`  Add        (${principals.add.length})`);
  for (const a of principals.add) {
    lines.push(`    + ${a.email} — ${a.displayName}`);
  }
  lines.push(`  Reactivate (${principals.reactivate.length})`);
  for (const a of principals.reactivate) {
    lines.push(`    ↻ ${a.email} — ${a.displayName}`);
  }
  lines.push(`  Update     (${principals.update.length})`);
  for (const a of principals.update) {
    lines.push(`    ✎ ${a.email} — ${a.displayName}`);
  }
  lines.push(`  Stop       (${principals.lapse.length}) — no longer in the export, so they can't sign in`);
  for (const a of principals.lapse) {
    lines.push(`    - ${a.email}`);
  }

  lines.push('');
  lines.push(`Members:`);
  lines.push(`  Add        (${members.add.length})`);
  for (const a of members.add) {
    const alsoKnownAs = a.extraKlubfunderMemberIds.length > 0
      ? ` (the same person as Klubfunder ${a.extraKlubfunderMemberIds.join(', ')})`
      : '';
    lines.push(
      `    + ${a.firstName} ${a.surname} (DOB ${a.dateOfBirth}) → ${a.principalEmail}${alsoKnownAs}`,
    );
  }
  lines.push(`  Move       (${members.move.length})`);
  for (const a of members.move) {
    lines.push(`    → ${a.label} (${a.oldPrincipalEmail} → ${a.newPrincipalEmail})`);
  }
  lines.push(`  Reactivate (${members.reactivate.length})`);
  for (const a of members.reactivate) {
    lines.push(`    ↻ ${a.label}${describeChanges(a.changes)}`);
  }
  lines.push(`  Update     (${members.update.length})`);
  for (const a of members.update) {
    lines.push(`    ✎ ${a.label}${describeChanges(a.changes)}`);
  }
  lines.push(`  Deactivate (${members.lapse.length}) — no longer in the export; their seasons are kept`);
  for (const a of members.lapse) {
    lines.push(`    - ${a.label}`);
  }

  if (warnings.length > 0) {
    lines.push('');
    lines.push(`Warnings (${warnings.length}):`);
    for (const w of warnings) {
      lines.push(`  ! ${w}`);
    }
  }

  return lines.join('\n');
}

export function planIsEmpty(plan: SyncPlan): boolean {
  return (
    plan.principals.add.length === 0 &&
    plan.principals.reactivate.length === 0 &&
    plan.principals.update.length === 0 &&
    plan.principals.lapse.length === 0 &&
    plan.members.add.length === 0 &&
    plan.members.move.length === 0 &&
    plan.members.reactivate.length === 0 &&
    plan.members.update.length === 0 &&
    plan.members.lapse.length === 0
  );
}

// =============================================================================
// Apply
// =============================================================================

const BAN_DURATION_LAPSED = '876000h'; // ~100 years


export async function loadExistingState(
  supabase: SupabaseAdminClient,
): Promise<ExistingState> {
  const [{ data: principals, error: pErr }, { data: logins, error: lErr }, { data: members, error: mErr }] =
    await Promise.all([
      // Not what's been anonymised (0046): nothing in an export can be them
      // any more, and a rejoining member is added again.
      supabase.from('principals').select('*').is('anonymised_at', null),
      supabase
        .from('logins')
        .select('id, principal_id, email, auth_user_id, member_id, associate_id, source, is_active')
        .not('email', 'like', ANONYMISED_EMAIL_LIKE),
      supabase.from('members').select('*').is('anonymised_at', null),
    ]);
  if (pErr) throw new Error(`Failed to load principals: ${pErr.message}`);
  if (lErr) throw new Error(`Failed to load logins: ${lErr.message}`);
  if (mErr) throw new Error(`Failed to load members: ${mErr.message}`);
  return {
    principals: principals ?? [],
    logins: logins ?? [],
    members: members ?? [],
  };
}

export async function applyPlan(
  plan: SyncPlan,
  supabase: SupabaseAdminClient,
): Promise<ApplyResult> {
  const result: ApplyResult = {
    principals: { added: 0, reactivated: 0, updated: 0, lapsed: 0 },
    members: { added: 0, moved: 0, reactivated: 0, updated: 0, lapsed: 0 },
    errors: [],
  };

  const now = new Date().toISOString();

  // Track principal email → id for resolving member FKs.
  const principalIdByEmail = new Map<string, string>();

  // Seed with all existing principals (in case we need to look them up later).
  // Cheaper to load only the ones we need; but the count is tiny so we just
  // refetch the email→id map after we've applied principal actions.

  // === Principal: add ===
  for (const action of plan.principals.add) {
    try {
      const { id: authUserId } = await loginFor(supabase.auth.admin, action.email);
      // The household and its first login share an id, as every household
      // that existed before logins had a table of their own does.
      const id = crypto.randomUUID();
      const { error: insertErr } = await supabase.from('principals').insert({
        id,
        display_name: action.displayName,
        source: 'klubfunder',
        last_seen_in_klubfunder_at: now,
      });
      if (insertErr) throw new Error(insertErr.message);
      const { error: loginErr } = await supabase.from('logins').insert({
        id,
        principal_id: id,
        email: action.email,
        auth_user_id: authUserId,
        source: 'klubfunder',
      });
      if (loginErr) {
        // A household nobody can sign into would be found by nothing on the
        // next run and added again. Nothing points at it yet.
        await supabase.from('principals').delete().eq('id', id);
        throw new Error(loginErr.message);
      }
      principalIdByEmail.set(action.email, id);
      result.principals.added++;
    } catch (e) {
      result.errors.push({
        action: 'principal.add',
        detail: action.email,
        error: errorMessage(e),
      });
    }
  }

  // === Principal: reactivate ===
  for (const action of plan.principals.reactivate) {
    try {
      if (action.authUserId) {
        const { error: authErr } = await supabase.auth.admin.updateUserById(
          action.authUserId,
          { ban_duration: 'none' },
        );
        if (authErr) throw new Error(authErr.message);
      }
      const { error: updateErr } = await supabase
        .from('principals')
        .update({
          is_active: true,
          display_name: action.displayName,
          last_seen_in_klubfunder_at: now,
        })
        .eq('id', action.id);
      if (updateErr) throw new Error(updateErr.message);
      const { error: loginErr } = await supabase.from('logins').update({ is_active: true }).eq('id', action.loginId);
      if (loginErr) throw new Error(loginErr.message);
      principalIdByEmail.set(action.email, action.id);
      result.principals.reactivated++;
    } catch (e) {
      result.errors.push({
        action: 'principal.reactivate',
        detail: action.email,
        error: errorMessage(e),
      });
    }
  }

  // === Principal: update ===
  for (const action of plan.principals.update) {
    try {
      const { error: updateErr } = await supabase
        .from('principals')
        .update({
          display_name: action.displayName,
          last_seen_in_klubfunder_at: now,
        })
        .eq('id', action.id);
      if (updateErr) throw new Error(updateErr.message);
      principalIdByEmail.set(action.email, action.id);
      result.principals.updated++;
    } catch (e) {
      result.errors.push({
        action: 'principal.update',
        detail: action.email,
        error: errorMessage(e),
      });
    }
  }

  // Refresh principal email → id map for any remaining principals that
  // weren't touched but are referenced by member actions (existing-active,
  // unchanged principal that still has new/moved/reactivated members).
  {
    const { data: klubfunderLogins, error } = await supabase
      .from('logins')
      .select('principal_id, email')
      .eq('source', 'klubfunder');
    if (error) {
      throw new Error(`Failed to refresh principal map: ${error.message}`);
    }
    for (const login of klubfunderLogins ?? []) {
      principalIdByEmail.set(login.email.toLowerCase(), login.principal_id);
    }
  }

  const resolvePrincipalId = (email: string, action: string, detail: string): string | null => {
    const id = principalIdByEmail.get(email.toLowerCase());
    if (!id) {
      result.errors.push({
        action,
        detail,
        error: `Could not resolve principal_id for email ${email}`,
      });
      return null;
    }
    return id;
  };

  // === Refresh last_seen_in_klubfunder_at for principals that were already
  // present and unchanged. Their email is in the CSV but no add/reactivate/
  // update action ran for them. Bulk update by email in one query.
  {
    const touchedEmails = new Set<string>([
      ...plan.principals.add.map((a) => a.email),
      ...plan.principals.reactivate.map((a) => a.email),
      ...plan.principals.update.map((a) => a.email),
    ]);
    const csvEmails = plan.csvEmails.filter((e) => principalIdByEmail.has(e));
    const untouched = csvEmails.filter((e) => !touchedEmails.has(e)).map((e) => principalIdByEmail.get(e)!);
    if (untouched.length > 0) {
      const { error } = await supabase
        .from('principals')
        .update({ last_seen_in_klubfunder_at: now })
        .in('id', untouched);
      if (error) {
        result.errors.push({
          action: 'principal.touch',
          detail: `${untouched.length} rows`,
          error: error.message,
        });
      }
    }
  }

  // === Member: add ===
  for (const action of plan.members.add) {
    const principalId = resolvePrincipalId(
      action.principalEmail,
      'member.add',
      `${action.firstName} ${action.surname}`,
    );
    if (!principalId) continue;
    try {
      const { error: insertErr } = await supabase.from('members').insert({
        principal_id: principalId,
        klubfunder_member_id: action.klubfunderMemberId,
        extra_klubfunder_member_ids: action.extraKlubfunderMemberIds,
        first_name: action.firstName,
        surname: action.surname,
        date_of_birth: action.dateOfBirth,
        gender: action.gender,
        athletic_association_number: action.athleticAssociationNumber,
        source: 'klubfunder',
        last_seen_in_klubfunder_at: now,
      });
      if (insertErr) throw new Error(insertErr.message);
      result.members.added++;
    } catch (e) {
      result.errors.push({
        action: 'member.add',
        detail: `${action.firstName} ${action.surname}`,
        error: errorMessage(e),
      });
    }
  }

  // === Member: move ===
  for (const action of plan.members.move) {
    const principalId = resolvePrincipalId(
      action.newPrincipalEmail,
      'member.move',
      action.label,
    );
    if (!principalId) continue;
    try {
      const { error } = await supabase
        .from('members')
        .update({
          principal_id: principalId,
          last_seen_in_klubfunder_at: now,
        })
        .eq('id', action.id);
      if (error) throw new Error(error.message);
      if (action.ownLoginIds.length > 0) {
        const { error: loginErr } = await supabase
          .from('logins')
          .update({ principal_id: principalId })
          .in('id', action.ownLoginIds);
        if (loginErr) throw new Error(loginErr.message);
      }
      result.members.moved++;
    } catch (e) {
      result.errors.push({
        action: 'member.move',
        detail: action.label,
        error: errorMessage(e),
      });
    }
  }

  // === Member: reactivate ===
  for (const action of plan.members.reactivate) {
    try {
      const { error } = await supabase
        .from('members')
        .update({
          ...memberUpdateFromChanges(action.changes),
          is_active: true,
          last_seen_in_klubfunder_at: now,
        })
        .eq('id', action.id);
      if (error) throw new Error(error.message);
      result.members.reactivated++;
    } catch (e) {
      result.errors.push({
        action: 'member.reactivate',
        detail: action.label,
        error: errorMessage(e),
      });
    }
  }

  // === Member: update ===
  for (const action of plan.members.update) {
    try {
      const { error } = await supabase
        .from('members')
        .update({
          ...memberUpdateFromChanges(action.changes),
          last_seen_in_klubfunder_at: now,
        })
        .eq('id', action.id);
      if (error) throw new Error(error.message);
      result.members.updated++;
    } catch (e) {
      result.errors.push({
        action: 'member.update',
        detail: action.label,
        error: errorMessage(e),
      });
    }
  }

  // === Member: lapse ===
  for (const action of plan.members.lapse) {
    try {
      const { error } = await supabase
        .from('members')
        .update({ is_active: false })
        .eq('id', action.id);
      if (error) throw new Error(error.message);
      await lapseLogins(supabase, action.ownLogins);
      result.members.lapsed++;
    } catch (e) {
      result.errors.push({
        action: 'member.lapse',
        detail: action.label,
        error: errorMessage(e),
      });
    }
  }

  // === Principal: lapse (last, after their members are dealt with) ===
  for (const action of plan.principals.lapse) {
    try {
      await lapseLogins(supabase, action.logins);
      const { error } = await supabase
        .from('principals')
        .update({ is_active: false })
        .eq('id', action.id);
      if (error) throw new Error(error.message);
      result.principals.lapsed++;
    } catch (e) {
      result.errors.push({
        action: 'principal.lapse',
        detail: action.email,
        error: errorMessage(e),
      });
    }
  }

  return result;
}

async function lapseLogins(supabase: SupabaseAdminClient, logins: readonly LoginToLapse[]): Promise<void> {
  for (const login of logins) {
    if (login.authUserId) {
      const { error } = await supabase.auth.admin.updateUserById(login.authUserId, { ban_duration: BAN_DURATION_LAPSED });
      if (error) throw new Error(error.message);
    }
    const { error } = await supabase.from('logins').update({ is_active: false }).eq('id', login.id);
    if (error) throw new Error(error.message);
  }
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

export function describeApplyResult(result: ApplyResult): string {
  const lines: string[] = [];
  lines.push('=== Apply Result ===');
  lines.push('');
  lines.push(
    `Principals: +${result.principals.added} ↻${result.principals.reactivated} ✎${result.principals.updated} -${result.principals.lapsed}`,
  );
  lines.push(
    `Members:    +${result.members.added} →${result.members.moved} ↻${result.members.reactivated} ✎${result.members.updated} -${result.members.lapsed}`,
  );
  if (result.errors.length > 0) {
    lines.push('');
    lines.push(`Errors (${result.errors.length}):`);
    for (const err of result.errors) {
      lines.push(`  ! ${err.action} (${err.detail}): ${err.error}`);
    }
  }
  return lines.join('\n');
}
