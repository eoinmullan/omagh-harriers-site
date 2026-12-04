import type { SupabaseAdminClient } from '../supabase/admin';
import { everyRow } from '../supabase/every-row';
import { ANONYMISED_EMAIL_LIKE } from './retention';

// Removing a member's details, on request (the member's admin page) or two
// years after they lapsed (the Klubfunder sync's housekeeping). The rules are
// in retention.ts; the database functions keep anybody who doesn't meet them,
// whatever they're asked (0046).

/**
 * Anonymises the members, then any of their accounts left with no member who
 * isn't, then deletes the sign-ins of every anonymised login. Returns what
 * failed.
 */
export async function removeDetails(
  supabase: SupabaseAdminClient,
  memberIds: readonly string[],
  accountIds: readonly string[],
  onRequest = false,
): Promise<string[]> {
  const errors: string[] = [];
  if (memberIds.length > 0) {
    const { error } = await supabase.rpc('anonymise_members', { p_member_ids: [...memberIds], p_on_request: onRequest });
    if (error) return [`Removing members' details failed: ${error.message}`];
  }
  if (accountIds.length > 0) {
    const { error } = await supabase.rpc('anonymise_accounts', { p_principal_ids: [...accountIds] });
    if (error) errors.push(`Removing accounts' details failed: ${error.message}`);
  }
  return [...errors, ...(await deleteAnonymisedSignIns(supabase))];
}

/**
 * Deletes the Supabase sign-in behind every anonymised login, which holds the
 * email and any Google or Microsoft link. The database can't: it's the Admin
 * API's. The login's auth_user_id clears itself. Safe to repeat, so a
 * failure is picked up next time.
 */
export async function deleteAnonymisedSignIns(supabase: SupabaseAdminClient): Promise<string[]> {
  const logins = await everyRow((from, to) =>
    supabase
      .from('logins')
      .select('id, auth_user_id')
      .like('email', ANONYMISED_EMAIL_LIKE)
      .not('auth_user_id', 'is', null)
      .order('id')
      .range(from, to),
  );
  const errors: string[] = [];
  for (const login of logins) {
    const { error } = await supabase.auth.admin.deleteUser(login.auth_user_id!);
    if (error) errors.push(`Deleting the sign-in for login ${login.id} failed: ${error.message}`);
  }
  return errors;
}

