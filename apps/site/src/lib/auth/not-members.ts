import { holdsOf, type Holds } from './roles';
import type { LoginRole } from '../supabase/types';

// People who sign in and aren't members (Phase 12): a login that carries a
// person's name rather than naming a member. A volunteer the superuser added,
// whose household has no members, or a parent who isn't a member but whose
// Klubfunder email is theirs alone. They're listed after the members, never
// counted as members, so "member" keeps meaning somebody who has paid.

export interface NotAMember {
  loginId: string;
  name: string;
  /** The household they sign into, when it has members: a parent's. */
  householdName: string | null;
  holds: Holds;
}

export function peopleWhoAreNotMembers(
  logins: readonly {
    id: string;
    principal_id: string;
    member_id: string | null;
    person_name: string | null;
    role: LoginRole;
    registers_runners: boolean;
    opens_emergency_contacts: boolean;
  }[],
  households: { namesById: ReadonlyMap<string, string>; withMembers: ReadonlySet<string> },
): NotAMember[] {
  return logins
    .flatMap((login) =>
      !login.member_id && login.person_name
        ? [
            {
              loginId: login.id,
              name: login.person_name,
              householdName: households.withMembers.has(login.principal_id)
                ? (households.namesById.get(login.principal_id) ?? null)
                : null,
              holds: holdsOf(login),
            },
          ]
        : [],
    )
    .sort((a, b) => surnameFirst(a.name).localeCompare(surnameFirst(b.name), 'en-GB'));
}

// Members are listed by surname, so the people after them are too.
function surnameFirst(name: string): string {
  const parts = name.trim().split(/\s+/);
  return [parts.at(-1), ...parts.slice(0, -1)].join(' ');
}
