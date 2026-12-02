import { holdsOf, type Holds } from './roles';
import { splitName } from '../training/names';
import type { LoginRole } from '../supabase/types';

// People who aren't members (Phase 12): associates (0041), such as a parent
// who coaches or registers or a paid coach. Some sign in, with a login of
// their own; a coach may never. They're listed after the members, never
// counted as members, so "member" keeps meaning somebody who has paid.

export interface NotAMember {
  associateId: string;
  name: string;
  /** The household their login signs into, when it has members: a parent's. */
  householdName: string | null;
  /** What their login holds, or null when they have none. */
  holds: Holds | null;
  /** False once they're taken off the list: listed last, muted, as a member who has left is. */
  isActive: boolean;
}

export function peopleWhoAreNotMembers(
  associates: readonly { id: string; name: string; is_active: boolean }[],
  logins: readonly {
    principal_id: string;
    associate_id: string | null;
    role: LoginRole;
    registers_runners: boolean;
    opens_emergency_contacts: boolean;
  }[],
  households: { namesById: ReadonlyMap<string, string>; withMembers: ReadonlySet<string> },
): NotAMember[] {
  const loginOf = new Map(logins.flatMap((login) => (login.associate_id ? [[login.associate_id, login] as const] : [])));

  return associates
    .map((associate) => {
      const login = loginOf.get(associate.id);
      return {
        associateId: associate.id,
        name: associate.name,
        householdName:
          login && households.withMembers.has(login.principal_id)
            ? (households.namesById.get(login.principal_id) ?? null)
            : null,
        holds: login ? holdsOf(login) : null,
        isActive: associate.is_active,
      };
    })
    .sort(
      (a, b) =>
        Number(b.isActive) - Number(a.isActive) || surnameFirst(a.name).localeCompare(surnameFirst(b.name), 'en-GB'),
    );
}

// Members are listed by surname, so the people after them are too, by the
// same split a coach's name gets.
function surnameFirst(name: string): string {
  const { firstName, surname } = splitName(name);
  return [surname, firstName].filter(Boolean).join(' ');
}
