import type { EmergencyContactInsert, MemberRow } from '../supabase/types';
import type { SupabaseAdminClient } from '../supabase/admin';
import { memberFinder, onePerPerson, type KlubfunderRow } from './klubfunder';

// Each member's emergency contact from Klubfunder: the export's parent or
// guardian name and number (Phase 8). A contact from the safeguarding form
// sits beside it (0031) and is never the sync's to change: every read and
// write here is of Klubfunder's own. Run after the main plan has been applied, so a member added by it
// has an id to hang a contact on.
//
// A member missing from the export keeps the contact they had: how long a
// lapsed member's details are kept is Phase 8's retention question, not the
// sync's to answer by deleting them.
//
// A member who was a guest may have the contact they gave then (0040). It's
// kept only until Klubfunder gives one, so writing Klubfunder's removes it.

export interface StoredContact {
  member_id: string;
  contact_name: string | null;
  contact_phone: string;
}

export interface EmergencyContactPlan {
  set: EmergencyContactInsert[];
  /** Members whose export row no longer gives a number. */
  clear: string[];
}

export function planEmergencyContacts(
  rows: KlubfunderRow[],
  members: MemberRow[],
  stored: StoredContact[],
): EmergencyContactPlan {
  const find = memberFinder(members);
  const storedByMember = new Map(stored.map((contact) => [contact.member_id, contact]));
  const plan: EmergencyContactPlan = { set: [], clear: [] };

  // One person under two Klubfunder ids is one member, paid if either row
  // is, with the newer id's contact.
  for (const row of onePerPerson(rows, members)) {
    const member = find(row);
    if (!member) continue;
    const current = storedByMember.get(member.id);

    if (!row.parentOrGuardianPhone) {
      if (current) plan.clear.push(member.id);
      continue;
    }

    const wanted = { contact_name: row.parentOrGuardianFullName, contact_phone: row.parentOrGuardianPhone };
    if (current?.contact_name === wanted.contact_name && current.contact_phone === wanted.contact_phone) continue;
    plan.set.push({ member_id: member.id, ...wanted });
  }

  return plan;
}

export function describeEmergencyContactPlan(plan: EmergencyContactPlan): string {
  if (plan.set.length === 0 && plan.clear.length === 0) return 'Emergency contacts: no changes.';
  return `Emergency contacts: ${plan.set.length} to add or update, ${plan.clear.length} to remove.`;
}

export function describeAppliedEmergencyContacts(plan: EmergencyContactPlan): string {
  if (plan.set.length === 0 && plan.clear.length === 0) return 'Emergency contacts: no changes.';
  return `Emergency contacts: ${plan.set.length} added or updated, ${plan.clear.length} removed.`;
}

export async function loadStoredContacts(supabase: SupabaseAdminClient): Promise<StoredContact[]> {
  const { data, error } = await supabase
    .from('emergency_contacts')
    .select('member_id, contact_name, contact_phone')
    .eq('source', 'klubfunder');
  if (error) throw new Error(`Failed to load emergency contacts: ${error.message}`);
  return data ?? [];
}

export async function applyEmergencyContactPlan(
  plan: EmergencyContactPlan,
  supabase: SupabaseAdminClient,
): Promise<string[]> {
  const errors: string[] = [];
  if (plan.set.length > 0) {
    const { error } = await supabase
      .from('emergency_contacts')
      .upsert(plan.set.map((contact) => ({ ...contact, source: 'klubfunder' as const, position: 1 })), { onConflict: 'member_id,source,position' });
    if (error) errors.push(`Setting emergency contacts failed: ${error.message}`);
    else {
      const { error: guestError } = await supabase
        .from('emergency_contacts')
        .delete()
        .eq('source', 'guest')
        .in('member_id', plan.set.map((contact) => contact.member_id));
      if (guestError) errors.push(`Removing contacts given as a guest failed: ${guestError.message}`);
    }
  }
  if (plan.clear.length > 0) {
    const { error } = await supabase.from('emergency_contacts').delete().eq('source', 'klubfunder').in('member_id', plan.clear);
    if (error) errors.push(`Removing emergency contacts failed: ${error.message}`);
  }
  return errors;
}
