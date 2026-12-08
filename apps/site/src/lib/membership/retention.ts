import { isInGoodStanding, standingOf, type GracePeriods, type Standing } from './standing';

// How long the club keeps a member's details once they've gone (4 December
// 2026, round 1 privacy review, P4). The privacy notice promises two years
// after a membership lapses, then the name, date of birth, gender, Athletics
// NI number, email and emergency contact are removed, and the same sooner on
// request. Nothing is deleted: the member and account are anonymised
// (anonymise_members and anonymise_accounts, migration 0046), so the ledger,
// attendance and old nights' takings still add up.

export const KEPT_YEARS_AFTER_LAPSING = 2;

/** How an anonymised login's email reads (0046): no address, and unique. */
export const ANONYMISED_EMAIL_LIKE = 'anonymised-%@invalid';

export interface Involvement {
  seasons: readonly number[];
  /** When the member was added, YYYY-MM-DD on Omagh's calendar. */
  addedOn: string;
  /** The last night they trained, YYYY-MM-DD, if they ever did. */
  lastTrainedOn: string | undefined;
}

/**
 * The day a member was last involved with the club: the day their last
 * season stopped counting, or the last night they trained, whichever is
 * later. A lapsed member who still trains is still involved. One who never
 * held a season counts from when they were added. The same rule as
 * member_last_involved_on in SQL (0046), and the two must agree.
 */
export function lastInvolvedOn(member: Involvement, grace: GracePeriods): string {
  const start = member.seasons.length > 0 ? lapsedOn(Math.max(...member.seasons), grace) : member.addedOn;
  return member.lastTrainedOn !== undefined && member.lastTrainedOn > start ? member.lastTrainedOn : start;
}

/** The day after the next season's grace period, or 1 January with none. */
function lapsedOn(lastSeason: number, grace: GracePeriods): string {
  const graceEnds = grace.get(lastSeason + 1);
  return graceEnds === undefined ? `${lastSeason + 1}-01-01` : dayAfter(graceEnds);
}

function dayAfter(day: string): string {
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** The same calendar day some years earlier, as Postgres's `- interval` would compare it. */
function yearsBefore(day: string, years: number): string {
  return `${Number(day.slice(0, 4)) - years}${day.slice(4)}`;
}

export interface MemberToWeigh extends Involvement {
  id: string;
  name: string;
  source: 'klubfunder' | 'manual';
  /** In the last export the sync applied: from Klubfunder and still active. */
  listedInKlubfunder: boolean;
  /** Still marked as a coach. */
  coaches: boolean;
  trainsFree: boolean;
  /** Their own login holds a role or a flag. */
  holdsAccess: boolean;
}

/**
 * Whose details are due to be removed: two years after they were last
 * involved, unless they're still part of the club in some other way, as a
 * coach, a volunteer with access, or somebody the committee lets train free.
 * A member added by hand who never held a season isn't measured at all: they
 * were added for a reason the club knows and the seasons don't. Nor is
 * anybody Klubfunder still lists, since the next sync would add them back as
 * somebody new (membersStillListedInKlubfunder). The same rule as
 * anonymise_members in SQL (0049), and the two must agree.
 */
export function membersDueForRemoval(members: readonly MemberToWeigh[], today: string, grace: GracePeriods): string[] {
  return members
    .filter((member) => wouldBeRemoved(member, today, grace) && !member.listedInKlubfunder)
    .map((member) => member.id);
}

/** Members who'd be removed by now but for Klubfunder still listing them. */
export function membersStillListedInKlubfunder(
  members: readonly MemberToWeigh[],
  today: string,
  grace: GracePeriods,
): { id: string; name: string }[] {
  return members
    .filter((member) => wouldBeRemoved(member, today, grace) && member.listedInKlubfunder)
    .map(({ id, name }) => ({ id, name }));
}

function wouldBeRemoved(member: MemberToWeigh, today: string, grace: GracePeriods): boolean {
  return (
    !isInGoodStanding(standingOf(member.seasons, today, grace)) &&
    !member.coaches &&
    !member.trainsFree &&
    !member.holdsAccess &&
    (member.source === 'klubfunder' || member.seasons.length > 0) &&
    lastInvolvedOn(member, grace) <= yearsBefore(today, KEPT_YEARS_AFTER_LAPSING)
  );
}

export interface AccountToWeigh {
  id: string;
  name: string;
  memberIds: readonly string[];
  balancePence: number;
  /** A login to it is an associate's, who isn't a member and isn't measured. */
  hasAssociateLogin: boolean;
}

export interface AccountsToRemove {
  due: string[];
  /** Every member's details are gone, but there's money on the account. */
  owed: { id: string; name: string; balancePence: number }[];
}

/**
 * An account's details go once all its members' have, and only with nothing
 * on it: credit is the account holder's to have back, and an overdrawn
 * account is the club's to settle first. The same rule as anonymise_accounts
 * in SQL (0046).
 */
export function accountsDueForRemoval(accounts: readonly AccountToWeigh[], anonymised: ReadonlySet<string>): AccountsToRemove {
  const whollyAnonymised = accounts.filter(
    (account) =>
      account.memberIds.length > 0 && !account.hasAssociateLogin && account.memberIds.every((id) => anonymised.has(id)),
  );
  return {
    due: whollyAnonymised.filter((account) => account.balancePence === 0).map((account) => account.id),
    owed: whollyAnonymised
      .filter((account) => account.balancePence !== 0)
      .map(({ id, name, balancePence }) => ({ id, name, balancePence })),
  };
}

/** Why a member's details can't be removed on request yet, or nothing if they can. */
export function whyNotRemoveDetails(firstName: string, standing: Standing): string | null {
  if (!isInGoodStanding(standing)) return null;
  return `${firstName} is still a member, so their details can't be removed until their membership lapses. A season recorded here by hand can be taken away above.`;
}
