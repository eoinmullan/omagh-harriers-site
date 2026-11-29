import type { MembershipInsert, MembershipSource } from '../supabase/types';
import { SEASONS } from './seasons';

// A season recorded by hand, by the superuser: for a member added by hand,
// whom Klubfunder doesn't know, or one who paid some other way. Same shape as
// ledger.ts: a row to write, or one sentence.

export type SeasonRecord = { row: MembershipInsert } | { problem: string };

export function planSeasonRecord(request: {
  memberId: string;
  season: string;
  held: readonly number[];
  recordedBy: string;
}): SeasonRecord {
  const season = Number(request.season);
  if (!SEASONS.includes(season)) {
    return { problem: `Choose one of the seasons the club has sold: ${SEASONS.join(', ')}.` };
  }
  if (request.held.includes(season)) return { problem: `${season} is already recorded.` };
  return { row: { member_id: request.memberId, season, source: 'manual', recorded_by: request.recordedBy } };
}

/** The seasons a superuser could still record for a member. */
export function seasonsToOffer(held: readonly number[]): number[] {
  return SEASONS.filter((season) => !held.includes(season));
}

/**
 * Only a season recorded by hand can be taken away, to undo a mistake. One
 * from Klubfunder is the export's record of a payment.
 */
export function whyNotRemoveSeason(membership: { source: MembershipSource } | undefined): string | null {
  if (!membership) return 'That season isn’t recorded.';
  if (membership.source !== 'manual') return 'That season came from Klubfunder, so it stays.';
  return null;
}

export type GracePeriodPlan = { row: { season: number; grace_ends_on: string; updated_by: string; updated_at: string } } | { problem: string };

/**
 * When last season's members stop being members in this one. A day inside
 * the season's own year, which the database checks too.
 */
export function planGracePeriod(request: { season: string; endsOn: string; updatedBy: string; now: Date }): GracePeriodPlan {
  const season = Number(request.season);
  if (!SEASONS.slice(1).includes(season)) return { problem: 'Choose a season that follows another.' };
  const endsOn = request.endsOn.trim();
  if (!isRealDate(endsOn)) return { problem: 'Enter the last day of the grace period as a real date.' };
  if (Number(endsOn.slice(0, 4)) !== season) {
    return { problem: `The grace period for ${season} has to end during ${season}.` };
  }
  return { row: { season, grace_ends_on: endsOn, updated_by: request.updatedBy, updated_at: request.now.toISOString() } };
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}
