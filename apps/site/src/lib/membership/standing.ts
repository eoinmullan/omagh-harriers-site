import { seasonOnSale } from './seasons';

// Whether a member is a member today, from the seasons they hold.
//
// A member is in good standing if they hold this calendar year's season, or
// have already paid for a later one, or hold last year's and this year's
// grace period hasn't ended. The same rule is in SQL as
// public.member_in_good_standing (migration 0033), and the two must agree.

export type Standing =
  /** Holds the season on sale, or a later one than this year's. */
  | { kind: 'member'; season: number }
  /**
   * In good standing, but hasn't paid for the season on sale. `inGrace` once
   * the year has turned and only the grace period keeps them a member.
   */
  | { kind: 'due'; season: number; graceEndsOn: string | undefined; inGrace: boolean }
  /** Not in good standing: trains as a guest, can't add credit. */
  | { kind: 'lapsed'; lastSeason: number | undefined };

/** Grace period end dates by season, `YYYY-MM-DD`, on Omagh's calendar. */
export type GracePeriods = ReadonlyMap<number, string>;

export function standingOf(
  held: readonly number[],
  today: string,
  grace: GracePeriods,
  onSale: number = seasonOnSale(),
): Standing {
  const year = Number(today.slice(0, 4));
  const lastSeason = held.length > 0 ? Math.max(...held) : undefined;
  const graceEnds = grace.get(year);
  const inGrace = held.includes(year - 1) && graceEnds !== undefined && today <= graceEnds;
  const inGoodStanding = held.some((season) => season >= year) || inGrace;

  if (!inGoodStanding) return { kind: 'lapsed', lastSeason };
  if (held.includes(onSale) || (lastSeason !== undefined && lastSeason > onSale)) {
    return { kind: 'member', season: lastSeason! };
  }
  return { kind: 'due', season: onSale, graceEndsOn: grace.get(onSale), inGrace: !held.some((season) => season >= year) };
}

export function isInGoodStanding(standing: Standing): boolean {
  return standing.kind !== 'lapsed';
}

/** An account can add credit while anybody on it is in good standing. */
export function accountCanAddCredit(standings: readonly Standing[]): boolean {
  return standings.some(isInGoodStanding);
}

/** For a pill or a line on an admin screen. */
export function standingLabel(standing: Standing): string {
  if (standing.kind === 'member') return String(standing.season);
  if (standing.kind === 'due') return `${standing.season} due`;
  return standing.lastSeason === undefined ? 'Not a member' : `Lapsed · ${standing.lastSeason}`;
}

/** Each member's seasons, from `memberships` rows. */
export function seasonsByMember(rows: readonly { member_id: string; season: number }[]): Map<string, number[]> {
  const byMember = new Map<string, number[]>();
  for (const row of rows) {
    const seasons = byMember.get(row.member_id);
    if (seasons) seasons.push(row.season);
    else byMember.set(row.member_id, [row.season]);
  }
  return byMember;
}

/** From `membership_seasons` rows. */
export function gracePeriodsFrom(rows: readonly { season: number; grace_ends_on: string }[]): GracePeriods {
  return new Map(rows.map((row) => [row.season, row.grace_ends_on]));
}
