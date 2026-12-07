import type { MemberRow } from '../supabase/types';
import type { SupabaseAdminClient } from '../supabase/admin';
import { everyRow } from '../supabase/every-row';
import { memberFinder, onePerPerson, type KlubfunderRow } from './klubfunder';

// Klubfunder's Status says whether somebody has paid for the season it's
// selling now, which is the season on sale in lib/membership/seasons.ts.
// A paid row records a membership for that season. Nothing here removes one:
// a lapsed row means only that this season isn't paid yet (Phase 13). Run
// after the main plan has been applied, so a member added by it has an id.
// Members added by hand are the superuser's, as everywhere in the sync.

export interface MembershipToRecord {
  memberId: string;
  label: string;
  /** Holds no earlier season: new to the club, or back after a gap. */
  firstSeason: boolean;
}

export interface MembershipPlan {
  season: number;
  record: MembershipToRecord[];
  /** How many members hold the season before, to judge whether the export is stale. */
  lastSeasonsMembers: number;
  /**
   * Members Klubfunder lists as lapsed who haven't paid for this season. The
   * sync changes nothing for them, which is the point, but a dry run that
   * didn't mention them looked as if it had missed them.
   */
  notYetPaid: number;
}

export function planMemberships(
  rows: KlubfunderRow[],
  members: MemberRow[],
  held: ReadonlyMap<string, readonly number[]>,
  season: number,
): MembershipPlan {
  const find = memberFinder(members);
  const record: MembershipToRecord[] = [];
  const planned = new Set<string>();
  const notYetPaid = new Set<string>();

  // One person under two Klubfunder ids is one member, paid if either row
  // is, with the newer id's contact.
  for (const row of onePerPerson(rows, members)) {
    const member = find(row);
    if (!member || member.source !== 'klubfunder' || planned.has(member.id)) continue;
    const seasons = held.get(member.id) ?? [];
    if (seasons.includes(season)) continue;
    if (row.status !== 'paid') {
      notYetPaid.add(member.id);
      continue;
    }
    planned.add(member.id);
    record.push({
      memberId: member.id,
      label: `${member.first_name} ${member.surname}`,
      firstSeason: !seasons.includes(season - 1),
    });
  }

  const lastSeasonsMembers = [...held.values()].filter((seasons) => seasons.includes(season - 1)).length;
  return { season, record, lastSeasonsMembers, notYetPaid: notYetPaid.size };
}

/**
 * Renewals arrive a few at a time. Most of last season's members paying at
 * once more likely means an export taken before this season went on sale,
 * whose "paid" meant last season.
 */
export function looksLikeAnOldExport(plan: MembershipPlan): boolean {
  const renewals = plan.record.filter((membership) => !membership.firstSeason).length;
  return plan.lastSeasonsMembers > 0 && renewals > plan.lastSeasonsMembers / 2;
}

export function describeMembershipPlan(plan: MembershipPlan): string {
  const lines = [
    plan.record.length === 0
      ? `Memberships for ${plan.season}: none to record.`
      : `Memberships for ${plan.season}: ${plan.record.length} to record`,
  ];
  if (plan.notYetPaid > 0) {
    lines.push(
      `  ${plan.notYetPaid} lapsed in Klubfunder, not yet paid for ${plan.season}: nothing changes for them. ` +
        `They keep the seasons they hold, and show as ${plan.season} due until its grace period ends.`,
    );
  }
  if (looksLikeAnOldExport(plan)) {
    lines.push(
      `  ! That's most of ${plan.season - 1}'s members renewing at once. If this export was taken before ` +
        `${plan.season} registration opened, its "paid" means ${plan.season - 1}: don't apply it.`,
    );
  }
  for (const membership of plan.record) {
    lines.push(`    + ${membership.label}${membership.firstSeason ? ` (no ${plan.season - 1} membership)` : ''}`);
  }
  return lines.join('\n');
}

export async function loadHeldSeasons(supabase: SupabaseAdminClient): Promise<Map<string, number[]>> {
  const rows = await everyRow((from, to) =>
    supabase.from('memberships').select('member_id, season').order('member_id').order('season').range(from, to),
  );
  const held = new Map<string, number[]>();
  for (const row of rows) held.set(row.member_id, [...(held.get(row.member_id) ?? []), row.season]);
  return held;
}

export async function applyMembershipPlan(plan: MembershipPlan, supabase: SupabaseAdminClient): Promise<string[]> {
  if (plan.record.length === 0) return [];
  const { error } = await supabase.from('memberships').upsert(
    plan.record.map((membership) => ({ member_id: membership.memberId, season: plan.season, source: 'klubfunder' as const })),
    { onConflict: 'member_id,season', ignoreDuplicates: true },
  );
  return error ? [`Recording memberships failed: ${error.message}`] : [];
}
