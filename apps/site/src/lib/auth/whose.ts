import type { LoginInsert } from '../supabase/types';
import { normaliseForSearch } from '../training/names';

// Whose a login is (Phase 12, migration 0028). A household has one login from
// Klubfunder, and more if the superuser adds them. A login is one person's
// when it names a member, or carries a person's name for somebody who isn't
// one. Otherwise it's shared, and the database refuses access on it.

export type Whose =
  | { kind: 'shared' }
  | { kind: 'member'; memberId: string }
  | { kind: 'person'; name: string };

export function whoseLogin(login: { member_id: string | null; person_name: string | null }): Whose {
  if (login.member_id) return { kind: 'member', memberId: login.member_id };
  if (login.person_name) return { kind: 'person', name: login.person_name };
  return { kind: 'shared' };
}

export function isOnePersons(login: { member_id: string | null; person_name: string | null }): boolean {
  return whoseLogin(login).kind !== 'shared';
}

/** A login embedded as whoever did something, with what it takes to name them. */
export interface RecorderLogin {
  person_name: string | null;
  member: { first_name: string; surname: string } | null;
  household: { display_name: string } | null;
}

/**
 * The name to show for whoever did something: the person, when the login is
 * one person's, otherwise the household whose shared login it was.
 */
export function loginName(login: RecorderLogin | null): string {
  if (!login) return 'Somebody';
  if (login.person_name) return login.person_name;
  if (login.member) return `${login.member.first_name} ${login.member.surname}`;
  return login.household?.display_name ?? 'Somebody';
}

/**
 * Who a club admin is told to ask for a login: the superusers, by name, so
 * the word superuser never reaches the committee.
 */
export function askTheSuperusers(names: readonly string[]): string {
  if (names.length === 0) return 'Ask whoever looks after the site';
  if (names.length === 1) return `Ask ${names[0]}`;
  return `Ask ${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}

/** Why a member can't be given access yet, and who can change that. */
export function needsALoginOfTheirOwn(member: { first_name: string; surname: string }, superusers: readonly string[]): string {
  const name = `${member.first_name} ${member.surname}`;
  return `${name} signs in with the account's shared email, so can't be given access yet. ${askTheSuperusers(superusers)} to add a login just for ${member.first_name}.`;
}

/** Why a member's access can't be changed while their own login is stopped. */
export function theirLoginIsStopped(member: { first_name: string; surname: string }, superusers: readonly string[]): string {
  return `${member.first_name} ${member.surname}'s own login can't sign in at the moment, so their access can't be changed. ${askTheSuperusers(superusers)} if it should sign in again.`;
}

export type WhoseChoice = { member_id: string | null; person_name: string | null } | { problem: string };

/**
 * Turns the superuser's answer to "whose is this login?" into the two
 * columns. `choice` is `shared`, `person`, or a member's id.
 */
export function planWhose(request: {
  choice: string;
  personName: string;
  householdMemberIds: readonly string[];
  /** Members of this household whose own login is a different one. */
  membersWithAnotherLogin: readonly string[];
  holdsAccess: boolean;
}): WhoseChoice {
  if (request.choice === 'shared') {
    if (request.holdsAccess) {
      return { problem: 'Take away its access first. A shared login holds none.' };
    }
    return { member_id: null, person_name: null };
  }

  if (request.choice === 'person') {
    const name = request.personName.trim().replace(/\s+/g, ' ');
    if (!name) return { problem: 'Say whose login it is.' };
    return { member_id: null, person_name: name };
  }

  if (!request.householdMemberIds.includes(request.choice)) {
    return { problem: 'Choose a member on this account, somebody who isn’t a member, or shared.' };
  }
  if (request.membersWithAnotherLogin.includes(request.choice)) {
    return { problem: 'That member already has a login of their own.' };
  }
  return { member_id: request.choice, person_name: null };
}

export type NewLogin = { insert: LoginInsert } | { problem: string };

const LOOKS_LIKE_AN_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A login the superuser adds to a household, for one person. */
export function planNewLogin(request: {
  householdId: string;
  email: string;
  choice: string;
  personName: string;
  householdMemberIds: readonly string[];
  membersWithALogin: readonly string[];
}): NewLogin {
  const email = request.email.trim().toLowerCase();
  if (!LOOKS_LIKE_AN_EMAIL.test(email)) return { problem: 'Enter the email address they’ll sign in with.' };

  if (request.choice === 'shared') return { problem: 'An added login is for one person. Say whose it is.' };

  const whose = planWhose({
    choice: request.choice,
    personName: request.personName,
    householdMemberIds: request.householdMemberIds,
    membersWithAnotherLogin: request.membersWithALogin,
    holdsAccess: false,
  });
  if ('problem' in whose) return whose;

  return { insert: { principal_id: request.householdId, email, source: 'manual', ...whose } };
}

/**
 * The account holder to offer as an associate (Phase 13): an account whose
 * Klubfunder login is shared and whose name isn't one of its members, which
 * is a parent's. Naming the login after them is what makes them an
 * associate, who can then be given access. Undefined when there's nothing to
 * offer.
 */
export function associateToOffer(
  accountName: string,
  logins: readonly { id: string; source: string; is_active: boolean; member_id: string | null; person_name: string | null }[],
  members: readonly { first_name: string; surname: string; is_active: boolean }[],
): { loginId: string; name: string } | undefined {
  const login = logins.find((candidate) => candidate.source === 'klubfunder' && candidate.is_active && !isOnePersons(candidate));
  if (!login) return undefined;
  const named = normaliseForSearch(accountName);
  if (members.some((member) => member.is_active && normaliseForSearch(`${member.first_name} ${member.surname}`) === named)) {
    return undefined;
  }
  return { loginId: login.id, name: accountName.trim() };
}
