import type { SupabaseAdminClient } from '../supabase/admin';
import { orThrow } from '../supabase/or-throw';
import type { LoginRole } from '../supabase/types';
import { isAccessAction, planAccessChange } from './access-change';
import { loginName } from './whose';

// The reads and the write behind the Access section, shared by a member's
// page and a non-member's. Every rule is in access-change.ts; this only
// reaches the database.

export const ACCESS_LOGIN_COLUMNS =
  'id, role, member_id, associate_id, registers_runners, opens_emergency_contacts, emergency_contacts_reason, is_active' as const;

export interface AccessLogin {
  id: string;
  role: LoginRole;
  member_id: string | null;
  associate_id: string | null;
  registers_runners: boolean;
  opens_emergency_contacts: boolean;
  emergency_contacts_reason: string | null;
  is_active: boolean;
}

/** The superusers by name, for "Ask … to add a login". */
export async function loadSuperuserNames(adminClient: SupabaseAdminClient): Promise<string[]> {
  const superusers = orThrow(
    await adminClient
      .from('logins')
      .select('associate:associate_id(name), member:member_id(first_name, surname), household:principal_id(display_name)')
      .eq('role', 'superuser')
      .eq('is_active', true),
  );
  return [...new Set((superusers ?? []).map(loginName))].sort((a, b) => a.localeCompare(b, 'en-GB'));
}

export type AccessOutcome = { success: string } | { error: string };

export async function changeAccess(request: {
  adminClient: SupabaseAdminClient;
  action: string;
  field: (name: string) => string;
  login: AccessLogin | undefined;
  acting: { id: string; role: LoginRole };
}): Promise<AccessOutcome | undefined> {
  if (!isAccessAction(request.action)) return undefined;

  const change = planAccessChange({ ...request, action: request.action });
  if ('problem' in change) return { error: change.problem };

  const { error } = await request.adminClient.from('logins').update(change.update).eq('id', request.login!.id);
  return error ? { error: error.message } : { success: change.success };
}
