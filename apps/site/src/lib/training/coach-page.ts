import type { SupabaseAdminClient } from '../supabase/admin';
import { everyRow } from '../supabase/every-row';
import { orThrow } from '../supabase/or-throw';
import { bySurname, coachFrom, type Coach, type CoachChanges } from './coaches';

// The reads and the write behind coaching on a member's page and an
// associate's (0041). The rules are in coaches.ts; this only reaches the
// database.

export type CoachOf = { member_id: string } | { associate_id: string };

const SESSIONS_SHOWN = 20;

function whose(of: CoachOf): ['member_id' | 'associate_id', string] {
  return 'member_id' in of ? ['member_id', of.member_id] : ['associate_id', of.associate_id];
}

export async function loadCoach(adminClient: SupabaseAdminClient, of: CoachOf) {
  const [column, id] = whose(of);
  return orThrow(await adminClient.from('coaches').select('id, is_active').eq(column, id).maybeSingle()) ?? undefined;
}

/**
 * Marks them as coaching or not. Taking it away keeps the row, inactive, so
 * the sessions they coached keep their name.
 */
export async function setCoach(adminClient: SupabaseAdminClient, of: CoachOf, isCoach: boolean): Promise<string | undefined> {
  const existing = await loadCoach(adminClient, of);
  if (existing) {
    const { error } = await adminClient.from('coaches').update({ is_active: isCoach }).eq('id', existing.id);
    return error?.message;
  }
  if (!isCoach) return undefined;
  const [column, id] = whose(of);
  const { error } = await adminClient.from('coaches').insert({ [column]: id });
  return error?.message;
}

export interface SessionCoached {
  sessionId: string;
  startsAt: string;
  squad: string;
}

/** The sessions they've coached, most recent first, and how many in all. */
export async function loadSessionsCoached(
  adminClient: SupabaseAdminClient,
  coachId: string | undefined,
): Promise<{ shown: SessionCoached[]; total: number }> {
  if (!coachId) return { shown: [], total: 0 };
  // A coach takes a few nights a week, so this outgrows a page only after
  // years; everyRow keeps it right then too.
  const rows = await everyRow((from, to) =>
    adminClient
      .from('session_coaches')
      .select('session_id, session:session_id!inner(id, starts_at, is_cancelled, group:group_id(name))')
      .eq('coach_id', coachId)
      .eq('session.is_cancelled', false)
      .order('session_id')
      .range(from, to),
  );
  const sessions = rows
    .flatMap((row) =>
      row.session ? [{ sessionId: row.session.id, startsAt: row.session.starts_at, squad: row.session.group?.name ?? 'Session' }] : [],
    )
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  return { shown: sessions.slice(0, SESSIONS_SHOWN), total: sessions.length };
}

const COACH_NAMES = 'id, member:member_id(first_name, surname), associate:associate_id(name)' as const;

/** Every coach an admin can choose for a session, by surname. */
export async function loadCoachChoices(adminClient: SupabaseAdminClient): Promise<Coach[]> {
  const rows = orThrow(await adminClient.from('coaches').select(COACH_NAMES).eq('is_active', true)) ?? [];
  return rows.map(coachFrom).sort(bySurname);
}

/** Who coached each of these sessions, by session id, each list by surname. */
export async function loadSessionCoaches(
  adminClient: SupabaseAdminClient,
  sessionIds: readonly string[],
): Promise<Map<string, Coach[]>> {
  const bySession = new Map<string, Coach[]>();
  if (sessionIds.length === 0) return bySession;
  const rows = await everyRow((from, to) =>
    adminClient
      .from('session_coaches')
      .select(`session_id, coach_id, coach:coach_id(${COACH_NAMES})`)
      .in('session_id', [...sessionIds])
      .order('session_id')
      .order('coach_id')
      .range(from, to),
  );
  for (const row of rows) {
    if (!row.coach) continue;
    bySession.set(row.session_id, [...(bySession.get(row.session_id) ?? []), coachFrom(row.coach)].sort(bySurname));
  }
  return bySession;
}

/** Writes an admin's choice of a session's coaches, in the admin's name. */
export async function saveSessionCoaches(
  adminClient: SupabaseAdminClient,
  sessionId: string,
  changes: CoachChanges,
  recordedBy: string,
): Promise<string | undefined> {
  if (changes.add.length > 0) {
    const { error } = await adminClient
      .from('session_coaches')
      .upsert(
        changes.add.map((coachId) => ({ session_id: sessionId, coach_id: coachId, recorded_by: recordedBy })),
        { onConflict: 'session_id,coach_id', ignoreDuplicates: true },
      );
    if (error) return error.message;
  }
  if (changes.remove.length > 0) {
    const { error } = await adminClient.from('session_coaches').delete().eq('session_id', sessionId).in('coach_id', changes.remove);
    if (error) return error.message;
  }
  return undefined;
}
