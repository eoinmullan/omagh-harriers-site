import type { MemberInsert } from './supabase/types';

// The rules for the screens that edit people: adding a household, adding a
// member, editing a member, renaming a household.
//
// Everywhere else the admin area keeps its rules in a tested lib module and
// the page decides nothing (ledger.ts, roles.ts, groups.ts, sessions.ts).
// These four screens were the exception. Their checks lived in the page,
// untested, and only checked that fields were filled in, so a date of birth
// in 2109 was accepted. They're also the screens an admin uses by hand most
// often. Same shape as ledger.ts: a row to write, or one sentence.

export type Plan<Key extends string, Value> = { [K in Key]: Value } | { problem: string };

export interface PersonFields {
  firstName: string;
  surname: string;
  dateOfBirth: string;
  gender: string;
  associationNumber: string;
}

type PersonColumns = Pick<
  MemberInsert,
  'first_name' | 'surname' | 'date_of_birth' | 'gender' | 'athletic_association_number'
>;

export function planMember(
  request: PersonFields & { principalId: string },
  today: string,
): Plan<'row', MemberInsert> {
  if (!request.principalId) return { problem: 'Choose the account this member belongs to.' };

  const person = personColumns(request, today);
  if ('problem' in person) return person;

  return { row: { principal_id: request.principalId, ...person.columns, source: 'manual' } };
}

// Whether they're a member is the seasons they hold (Phase 13), recorded on
// their page, not a field here.
export function planMemberEdit(request: PersonFields, today: string): Plan<'update', PersonColumns> {
  const person = personColumns(request, today);
  if ('problem' in person) return person;

  return { update: person.columns };
}

// A household added by hand, for somebody Klubfunder doesn't list: usually a
// volunteer who isn't a member. Its login is that person's own, an
// associate's (0041), so it can be given access: one already on file with no
// login, such as a coach, whose name the account takes, or somebody new.
export function planHousehold(request: {
  email: string;
  displayName: string;
  /** An associate on file, or empty for somebody new called `displayName`. */
  associateId?: string;
  /** Associates with no login yet. */
  associatesFree?: readonly { id: string; name: string }[];
}): Plan<
  'rows',
  {
    household: { display_name: string; source: 'manual' };
    login: { email: string; source: 'manual' };
    associate: { id: string } | { name: string };
  }
> {
  const email = request.email.trim().toLowerCase();
  if (!email) return { problem: 'Enter the email address they’ll sign in with.' };
  if (!LOOKS_LIKE_EMAIL.test(email)) return { problem: "That doesn't look like an email address." };

  if (request.associateId) {
    const associate = request.associatesFree?.find((candidate) => candidate.id === request.associateId);
    if (!associate) return { problem: 'That associate already has a login of their own.' };
    return {
      rows: {
        household: { display_name: associate.name, source: 'manual' },
        login: { email, source: 'manual' },
        associate: { id: associate.id },
      },
    };
  }

  const name = request.displayName.trim();
  if (!name) {
    return { problem: request.associatesFree?.length ? 'Enter their name, or choose who it’s for.' : 'Enter their name.' };
  }

  return {
    rows: {
      household: { display_name: name, source: 'manual' },
      login: { email, source: 'manual' },
      associate: { name },
    },
  };
}

export const FREE_TRAINING_REASON_MAX = 60;

// Training free is a setting on the member, with a short reason so the next
// committee knows why. Turning it off clears the reason, which the database
// also insists on.
export function planFreeTraining(request: {
  trainsFree: string;
  reason: string;
}): Plan<'update', { trains_free: boolean; trains_free_reason: string | null }> {
  if (request.trainsFree !== 'yes') return { update: { trains_free: false, trains_free_reason: null } };

  const reason = request.reason.trim().replace(/\s+/g, ' ');
  if (!reason) return { problem: 'Say why they train free, such as Coach or Life member.' };
  if (reason.length > FREE_TRAINING_REASON_MAX) {
    return { problem: `Keep the reason to ${FREE_TRAINING_REASON_MAX} characters. It's a label, not a note.` };
  }
  return { update: { trains_free: true, trains_free_reason: reason } };
}

export function planDisplayName(value: string): Plan<'displayName', string> {
  const displayName = value.trim();
  return displayName ? { displayName } : { problem: 'Display name is required.' };
}

/** An associate's name (0041): one line, as they're known at the club. */
export function planAssociateName(value: string): Plan<'name', string> {
  const name = value.trim().replace(/\s+/g, ' ');
  return name ? { name } : { problem: 'Enter their name.' };
}

// Deliberately loose: something, an @, something with a dot in it. A sign-in
// link is the real test of an address. This only catches obvious slips.
const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EARLIEST_BIRTH = '1900-01-01';

function personColumns(
  request: PersonFields,
  today: string,
): { columns: PersonColumns } | { problem: string } {
  const firstName = request.firstName.trim();
  const surname = request.surname.trim();
  const dateOfBirth = request.dateOfBirth.trim();

  if (!firstName || !surname || !dateOfBirth) {
    return { problem: 'First name, surname and date of birth are required.' };
  }

  const problem = dateOfBirthProblem(dateOfBirth, today);
  if (problem) return { problem };

  return {
    columns: {
      first_name: firstName,
      surname,
      date_of_birth: dateOfBirth,
      gender: request.gender.trim() || null,
      athletic_association_number: request.associationNumber.trim() || null,
    },
  };
}

// A form's date input sends YYYY-MM-DD, so plain string comparison is a date
// comparison. The round trip through Date catches a day that doesn't exist,
// such as 30 February, which the regex alone would let through.
function dateOfBirthProblem(dateOfBirth: string, today: string): string | undefined {
  const real =
    /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) &&
    new Date(`${dateOfBirth}T00:00:00Z`).toISOString().slice(0, 10) === dateOfBirth;
  if (!real) return 'Enter the date of birth as a real date.';
  if (dateOfBirth > today) return 'That date of birth is in the future. Check the year.';
  if (dateOfBirth < EARLIEST_BIRTH) return 'That date of birth is before 1900. Check the year.';
  return undefined;
}

// ── Who is a junior ─────────────────────────────────────────────────────────

/** Under this age on the day, a member is a junior. */
export const ADULT_AGE = 18;

/** Whole years old on `today`. Both dates are YYYY-MM-DD. */
export function ageOn(dateOfBirth: string, today: string): number {
  const [birthYear, birthMonthDay] = [Number(dateOfBirth.slice(0, 4)), dateOfBirth.slice(5)];
  const [year, monthDay] = [Number(today.slice(0, 4)), today.slice(5)];
  return year - birthYear - (monthDay < birthMonthDay ? 1 : 0);
}

/** An anonymised member has no date of birth (0046), and isn't a junior. */
export function isJunior(dateOfBirth: string | null, today: string): boolean {
  return dateOfBirth !== null && ageOn(dateOfBirth, today) < ADULT_AGE;
}

/** Every member but an anonymised one (0046). */
export function hasDateOfBirth<T extends { date_of_birth: string | null }>(member: T): member is T & { date_of_birth: string } {
  return member.date_of_birth !== null;
}

/** "4 March 2014", or nothing for an anonymised member. */
export function formatDateOfBirth(dateOfBirth: string | null): string {
  if (dateOfBirth === null) return '';
  return new Date(dateOfBirth).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * The email a household is reached at: its own login's, the Klubfunder one
 * for a household from Klubfunder. A login the superuser added for one person
 * isn't the household's contact.
 */
export function contactEmailOf(
  household: { id: string; source: string },
  logins: readonly { principal_id: string; email: string; source: string }[],
): string {
  const own = logins.filter((login) => login.principal_id === household.id);
  return (own.find((login) => login.source === household.source) ?? own[0])?.email ?? '';
}

const NAMES_SHOWN = 4;

/** A household's members by first name, for one line of a list. */
export function describeMembers(firstNames: readonly string[]): string {
  if (firstNames.length === 0) return 'No members';
  if (firstNames.length === 1) return firstNames[0]!;
  if (firstNames.length > NAMES_SHOWN) {
    return `${firstNames.slice(0, NAMES_SHOWN - 1).join(', ')} and ${firstNames.length - (NAMES_SHOWN - 1)} more`;
  }
  return `${firstNames.slice(0, -1).join(', ')} and ${firstNames[firstNames.length - 1]}`;
}
