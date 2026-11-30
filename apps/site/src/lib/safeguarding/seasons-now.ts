import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../supabase/types';
import { gracePeriodsFrom } from '../membership/standing';
import { seasonOnSale } from '../membership/seasons';
import { clubDayKey } from '../training/club-time';
import type { SeasonsNow } from './forms';

// What a page weighs a safeguarding form's season against: Omagh's today, the
// grace periods the superuser has set, and the season on sale.

export async function seasonsNow(supabase: SupabaseClient<Database>, now: Date = new Date()): Promise<SeasonsNow> {
  const { data, error } = await supabase.from('membership_seasons').select('season, grace_ends_on');
  if (error) throw new Error(error.message);
  return { today: clubDayKey(now), grace: gracePeriodsFrom(data ?? []), onSale: seasonOnSale() };
}
