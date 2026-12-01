import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../supabase/types';
import { everyRow } from '../supabase/every-row';
import { clubDayWindow } from '../training/tonight';
import { assembleCopy, type EmergencyCopy } from './copy';

// Reading a fresh copy, through RLS: every read here is allowed only to a login
// holding the flag (migration 0026). Throws on any failure, so the caller keeps
// the copy it had rather than replacing it with part of one.

export async function fetchCopy(supabase: SupabaseClient<Database>, authUserId: string): Promise<EmergencyCopy> {
  const today = clubDayWindow();

  const [login, members, contacts, details, sessions] = await Promise.all([
    supabase.from('logins').select('id').eq('auth_user_id', authUserId).single(),
    everyRow((from, to) => supabase.from('members').select('id, first_name, surname, is_active').order('id').range(from, to)),
    everyRow((from, to) =>
      supabase
        .from('emergency_contacts')
        .select('member_id, source, position, contact_name, contact_relationship, contact_phone, questions_version')
        .order('member_id')
        .order('source')
        .order('position')
        .range(from, to),
    ),
    everyRow((from, to) =>
      supabase
        .from('emergency_details')
        .select('member_id, medical, medication, support, first_aid_refused, questions_version')
        .order('member_id')
        .range(from, to),
    ),
    supabase
      .from('training_sessions')
      .select('id, starts_at, is_cancelled, group:group_id(name)')
      .gte('starts_at', today.from)
      .lt('starts_at', today.until),
  ]);
  if (login.error) throw new Error(login.error.message);
  if (sessions.error) throw new Error(sessions.error.message);

  const sessionIds = (sessions.data ?? []).map((session) => session.id);
  const attendance =
    sessionIds.length === 0
      ? { data: [], error: null }
      : await supabase
          .from('attendance')
          .select('session_id, member_id, guest:guest_id(id, first_name, surname)')
          .in('session_id', sessionIds);
  if (attendance.error) throw new Error(attendance.error.message);

  const sessionCoaches =
    sessionIds.length === 0
      ? { data: [], error: null }
      : await supabase
          .from('session_coaches')
          .select('session_id, coach:coach_id(id, member:member_id(first_name, surname), associate:associate_id(name))')
          .in('session_id', sessionIds);
  if (sessionCoaches.error) throw new Error(sessionCoaches.error.message);

  // Only tonight's guests' contacts reach the phone, never every guest's.
  const guestIds = (attendance.data ?? []).flatMap((row) => (row.guest ? [row.guest.id] : []));
  const guestContacts =
    guestIds.length === 0
      ? { data: [], error: null }
      : await supabase.from('guest_contacts').select('guest_id, contact_name, contact_phone').in('guest_id', guestIds);
  if (guestContacts.error) throw new Error(guestContacts.error.message);

  return assembleCopy({
    loginId: login.data.id,
    members,
    contacts,
    details,
    sessions: sessions.data ?? [],
    attendance: attendance.data ?? [],
    guestContacts: guestContacts.data ?? [],
    sessionCoaches: sessionCoaches.data ?? [],
  });
}
