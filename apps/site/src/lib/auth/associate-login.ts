import type { SupabaseAdminClient } from '../supabase/admin';
import { orThrow } from '../supabase/or-throw';
import type { LoginInsert } from '../supabase/types';
import { loginFor } from './logins';
import type { AssociateChoice, WhoseChoice } from './whose';

// Writing logins for associates (0041). A login is an associate's by pointing
// at one: one already on file, or somebody new, added here. The rules are in
// whose.ts; this only reaches the database.

/** Adds an associate and returns their id, or the database's refusal. */
export async function addAssociate(adminClient: SupabaseAdminClient, name: string): Promise<{ id: string } | { error: string }> {
  const { data, error } = await adminClient.from('associates').insert({ name }).select('id').single();
  return error ? { error: error.message } : { id: data.id };
}

/** Active associates with no login yet, by name: who a new login can be for. */
export async function loadAssociatesWithNoLogin(adminClient: SupabaseAdminClient): Promise<{ id: string; name: string }[]> {
  const [associates, taken] = await Promise.all([
    adminClient.from('associates').select('id, name').eq('is_active', true).order('name').then(orThrow),
    adminClient.from('logins').select('associate_id').not('associate_id', 'is', null).then(orThrow),
  ]);
  const withALogin = new Set((taken ?? []).map((row) => row.associate_id));
  return (associates ?? []).filter((associate) => !withALogin.has(associate.id));
}

async function associateIdFor(
  adminClient: SupabaseAdminClient,
  choice: AssociateChoice,
): Promise<{ id: string; added: boolean } | { error: string }> {
  if ('id' in choice) return { id: choice.id, added: false };
  const added = await addAssociate(adminClient, choice.name);
  return 'error' in added ? added : { id: added.id, added: true };
}

/**
 * Makes a login a member's, an associate's, or shared. Taking a login from an
 * associate leaves the associate on file: they may coach without it.
 */
export async function setWhose(
  adminClient: SupabaseAdminClient,
  login: { id: string },
  whose: Exclude<WhoseChoice, { problem: string }>,
): Promise<string | undefined> {
  if (!whose.associate) {
    const { error } = await adminClient
      .from('logins')
      .update({ member_id: whose.member_id, associate_id: null })
      .eq('id', login.id);
    return error?.message;
  }

  const associate = await associateIdFor(adminClient, whose.associate);
  if ('error' in associate) return associate.error;
  const { error } = await adminClient.from('logins').update({ member_id: null, associate_id: associate.id }).eq('id', login.id);
  if (error && associate.added) await adminClient.from('associates').delete().eq('id', associate.id);
  return error?.message;
}

/**
 * Adds a login, with its sign-in, for a member, an associate or somebody new.
 * Undoes only what it made if a later step fails: a sign-in that was found
 * belongs to an earlier attempt (logins.ts).
 */
export async function addLogin(
  adminClient: SupabaseAdminClient,
  request: { id: string; insert: Omit<LoginInsert, 'associate_id'>; associate: AssociateChoice | null },
): Promise<string | undefined> {
  const taken = orThrow(await adminClient.from('logins').select('id').eq('email', request.insert.email).maybeSingle());
  if (taken) return `${request.insert.email} already signs in to an account.`;

  try {
    const authUser = await loginFor(adminClient.auth.admin, request.insert.email);
    const associate = request.associate ? await associateIdFor(adminClient, request.associate) : undefined;
    if (associate && 'error' in associate) {
      if (authUser.created) await adminClient.auth.admin.deleteUser(authUser.id);
      return associate.error;
    }
    const { error } = await adminClient
      .from('logins')
      .insert({ id: request.id, ...request.insert, associate_id: associate?.id ?? null, auth_user_id: authUser.id });
    if (error) {
      if (associate?.added) await adminClient.from('associates').delete().eq('id', associate.id);
      if (authUser.created) await adminClient.auth.admin.deleteUser(authUser.id);
      return error.message;
    }
    return undefined;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/**
 * Adds a login for an associate already on file, from their page: on an
 * account already on file, or on a new account of their own, named after
 * them, under the login's id as a hand-added account is.
 */
export async function addAssociateLogin(
  adminClient: SupabaseAdminClient,
  request: { id: string; associate: { id: string; name: string }; email: string; accountId: string | null },
): Promise<string | undefined> {
  const accountId = request.accountId ?? request.id;
  if (!request.accountId) {
    const { error } = await adminClient
      .from('principals')
      .insert({ id: accountId, display_name: request.associate.name, source: 'manual' });
    if (error) return error.message;
  }

  const failed = await addLogin(adminClient, {
    id: request.id,
    insert: { principal_id: accountId, email: request.email, source: 'manual' },
    associate: { id: request.associate.id },
  });
  if (failed && !request.accountId) await adminClient.from('principals').delete().eq('id', accountId);
  return failed;
}
