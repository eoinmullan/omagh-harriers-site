import type { SupabaseAdminClient } from '../supabase/admin';
import type { MemberRow, PrincipalRow } from '../supabase/types';
import { normaliseForSearch } from '../training/names';
import type { LoginOnFile } from './klubfunder';

// Which Klubfunder logins are one member's own. Klubfunder names a household
// after whoever signed up with its email, so a household named after one of
// its members signed up with that member's own email: Pat Doyle joined with
// their own. A household named after somebody who isn't a member, such as a parent
// signing up their children, has a shared login, and none of its members has
// an email we know.
//
// Linking is never undone here. A login the superuser has said is shared, or
// named for somebody, isn't touched, and nor is a member who already has a
// login of their own.

export interface LoginToLink {
  loginId: string;
  memberId: string;
  label: string;
}

type Household = Pick<PrincipalRow, 'id' | 'display_name'>;
type Member = Pick<MemberRow, 'id' | 'principal_id' | 'first_name' | 'surname' | 'is_active'>;
type Login = Pick<LoginOnFile, 'id' | 'principal_id' | 'member_id' | 'associate_id' | 'source' | 'is_active'>;

export function planOwnLogins(state: { principals: Household[]; members: Member[]; logins: Login[] }): LoginToLink[] {
  const membersWithALogin = new Set(state.logins.map((login) => login.member_id).filter(Boolean));
  const householdName = new Map(state.principals.map((household) => [household.id, household.display_name]));
  const links: LoginToLink[] = [];

  for (const login of state.logins) {
    if (!isAnUnclaimedKlubfunderLogin(login)) continue;

    const named = normaliseForSearch(householdName.get(login.principal_id) ?? '');
    const namedAfter = state.members.filter(
      (member) =>
        member.principal_id === login.principal_id &&
        member.is_active &&
        normaliseForSearch(`${member.first_name} ${member.surname}`) === named,
    );
    const member = namedAfter.length === 1 ? namedAfter[0] : undefined;
    if (!member || membersWithALogin.has(member.id)) continue;

    membersWithALogin.add(member.id);
    links.push({ loginId: login.id, memberId: member.id, label: `${member.first_name} ${member.surname}` });
  }

  return links.sort((a, b) => a.label.localeCompare(b.label, 'en-GB'));
}

function isAnUnclaimedKlubfunderLogin(login: Login): boolean {
  return login.source === 'klubfunder' && login.is_active && !login.member_id && !login.associate_id;
}

export function describeOwnLoginPlan(links: readonly LoginToLink[]): string {
  return [`Own logins: link (${links.length})`, ...links.map((link) => `    ⇄ ${link.label}`)].join('\n');
}

export async function applyOwnLoginPlan(links: readonly LoginToLink[], supabase: SupabaseAdminClient): Promise<string[]> {
  const errors: string[] = [];
  for (const link of links) {
    const { error } = await supabase
      .from('logins')
      .update({ member_id: link.memberId })
      .eq('id', link.loginId)
      .is('member_id', null)
      .is('associate_id', null);
    if (error) errors.push(`${link.label}: ${error.message}`);
  }
  return errors;
}
