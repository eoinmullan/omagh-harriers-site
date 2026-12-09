import type { MemberRow } from '../supabase/types';
import type { SupabaseAdminClient } from '../supabase/admin';
import { isJunior } from '../people';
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
//
// Klubfunder asks for a mobile number, not an emergency contact. An adult
// who names no parent or guardian has given their own (0050), which is
// stored apart, as `own`, so nobody mistakes it for somebody to call for
// them. Anything else is a contact, as before. An own mobile doesn't replace
// a contact given at the gate, which is somebody else's number.

export type KlubfunderNumberSource = 'klubfunder' | 'own';

export interface StoredContact {
  member_id: string;
  source: KlubfunderNumberSource;
  contact_name: string | null;
  contact_phone: string;
}

export interface ContactToSet {
  member_id: string;
  source: KlubfunderNumberSource;
  contact_name: string | null;
  contact_phone: string;
}

export interface EmergencyContactPlan {
  set: ContactToSet[];
  /** Members whose export row no longer gives a number. */
  clear: string[];
}

/** Whose number the export's is: the member's own, or somebody to call for them. */
export function sourceOfKlubfunderNumber(row: Pick<KlubfunderRow, 'dateOfBirth' | 'parentOrGuardianFullName'>, today: string): KlubfunderNumberSource {
  return !isJunior(row.dateOfBirth, today) && !row.parentOrGuardianFullName ? 'own' : 'klubfunder';
}

export function planEmergencyContacts(
  rows: KlubfunderRow[],
  members: MemberRow[],
  stored: StoredContact[],
  today: string,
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

    const wanted = {
      source: sourceOfKlubfunderNumber(row, today),
      contact_name: row.parentOrGuardianFullName,
      contact_phone: row.parentOrGuardianPhone,
    };
    if (
      current?.source === wanted.source &&
      current.contact_name === wanted.contact_name &&
      current.contact_phone === wanted.contact_phone
    ) continue;
    plan.set.push({ member_id: member.id, ...wanted });
  }

  return plan;
}

export function describeEmergencyContactPlan(plan: EmergencyContactPlan): string {
  return describeNumbers(plan, 'to add or update', 'to remove');
}

export function describeAppliedEmergencyContacts(plan: EmergencyContactPlan): string {
  return describeNumbers(plan, 'added or updated', 'removed');
}

function describeNumbers(plan: EmergencyContactPlan, setWord: string, clearWord: string): string {
  if (plan.set.length === 0 && plan.clear.length === 0) return 'Emergency contacts: no changes.';
  const own = membersSetAs(plan, 'own').length;
  const ownLine = own > 0 ? ` (${own} of them an adult's own mobile)` : '';
  return `Emergency contacts: ${plan.set.length} ${setWord}${ownLine}, ${plan.clear.length} ${clearWord}.`;
}

export async function loadStoredContacts(supabase: SupabaseAdminClient): Promise<StoredContact[]> {
  const { data, error } = await supabase
    .from('emergency_contacts')
    .select('member_id, source, contact_name, contact_phone')
    .in('source', KLUBFUNDER_SOURCES);
  if (error) throw new Error(`Failed to load emergency contacts: ${error.message}`);
  return (data ?? []).map((contact) => ({ ...contact, source: contact.source as KlubfunderNumberSource }));
}

const KLUBFUNDER_SOURCES: KlubfunderNumberSource[] = ['klubfunder', 'own'];

function membersSetAs(plan: EmergencyContactPlan, source: KlubfunderNumberSource): string[] {
  return plan.set.filter((contact) => contact.source === source).map((contact) => contact.member_id);
}

export async function applyEmergencyContactPlan(
  plan: EmergencyContactPlan,
  supabase: SupabaseAdminClient,
): Promise<string[]> {
  const errors: string[] = [];
  if (plan.set.length > 0) {
    const { error } = await supabase
      .from('emergency_contacts')
      .upsert(plan.set.map((contact) => ({ ...contact, position: 1 })), { onConflict: 'member_id,source,position' });
    if (error) errors.push(`Setting emergency contacts failed: ${error.message}`);
    else {
      // A number that changed whose it is leaves its old row behind.
      for (const source of KLUBFUNDER_SOURCES) {
        const other = source === 'own' ? 'klubfunder' : 'own';
        const members = membersSetAs(plan, source);
        if (members.length === 0) continue;
        const { error: otherError } = await supabase.from('emergency_contacts').delete().eq('source', other).in('member_id', members);
        if (otherError) errors.push(`Removing replaced numbers failed: ${otherError.message}`);
      }
      const contacts = membersSetAs(plan, 'klubfunder');
      if (contacts.length > 0) {
        const { error: guestError } = await supabase.from('emergency_contacts').delete().eq('source', 'guest').in('member_id', contacts);
        if (guestError) errors.push(`Removing contacts given as a guest failed: ${guestError.message}`);
      }
    }
  }
  if (plan.clear.length > 0) {
    const { error } = await supabase.from('emergency_contacts').delete().in('source', KLUBFUNDER_SOURCES).in('member_id', plan.clear);
    if (error) errors.push(`Removing emergency contacts failed: ${error.message}`);
  }
  return errors;
}
