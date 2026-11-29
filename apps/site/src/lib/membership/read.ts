import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../supabase/types';
import { everyRow } from '../supabase/every-row';
import { clubDayKey } from '../training/club-time';
import { gracePeriodsFrom, seasonsByMember, standingOf, type Standing } from './standing';

// Each member's standing today, read from memberships and the grace periods.
// One read for a handful of members, every row for the whole club.

export async function standingsOf(
  supabase: SupabaseClient<Database>,
  memberIds: readonly string[] | 'everybody',
  now: Date = new Date(),
): Promise<Map<string, Standing>> {
  if (memberIds !== 'everybody' && memberIds.length === 0) return new Map();

  const [rows, grace] = await Promise.all([
    memberIds === 'everybody'
      ? everyRow((from, to) =>
          supabase.from('memberships').select('member_id, season').order('member_id').order('season').range(from, to),
        )
      : supabase
          .from('memberships')
          .select('member_id, season')
          .in('member_id', [...memberIds])
          .then(({ data, error }) => {
            if (error) throw new Error(error.message);
            return data ?? [];
          }),
    supabase
      .from('membership_seasons')
      .select('season, grace_ends_on')
      .then(({ data, error }) => {
        if (error) throw new Error(error.message);
        return data ?? [];
      }),
  ]);

  const held = seasonsByMember(rows);
  const today = clubDayKey(now);
  const periods = gracePeriodsFrom(grace);
  const ids = memberIds === 'everybody' ? [...held.keys()] : memberIds;
  return new Map(ids.map((id) => [id, standingOf(held.get(id) ?? [], today, periods)]));
}

/** For a member nobody has recorded a season for, whom 'everybody' leaves out. */
export const NEVER_A_MEMBER: Standing = { kind: 'lapsed', lastSeason: undefined };
