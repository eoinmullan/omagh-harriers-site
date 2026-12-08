import type { SupabaseAdminClient } from '../supabase/admin';
import { everyRow } from '../supabase/every-row';
import { seenOrAddedWithin } from '../training/guest-records';
import { daysUntilMicrosoftSecretExpires, MICROSOFT_SECRET_WARNING_DAYS } from '../auth/microsoft-oauth';
import { formatDate } from '../training/schedule';
import { clubDayKey } from '../training/club-time';
import { formatBalance } from '../credits/money';
import type { GracePeriods } from '../membership/standing';
import { seasonsByMember } from '../membership/standing';
import {
  accountsDueForRemoval,
  KEPT_YEARS_AFTER_LAPSING,
  membersDueForRemoval,
  membersStillListedInKlubfunder,
  type AccountToWeigh,
  type MemberToWeigh,
} from '../membership/retention';
import { removeDetails } from '../membership/remove-details';

// What the club keeps only for a while, and what somebody has to remember to
// do (2 December 2026, review round 7, G7). Nothing on the site runs on a
// schedule, and the Klubfunder sync is the one job somebody runs every so
// often, so it does the housekeeping too: the dry run lists it with the rest
// of the plan, and --apply carries it out. Each step is safe to repeat and
// safe to miss for a while.

/**
 * A guest is anonymised a year after they last came, or were added: their
 * contact deleted and their name replaced (0044). Their nights and cash stay.
 */
export const GUEST_KEPT_MONTHS = 12;

/** How far ahead the sync warns that the published training times run out. */
export const SCHEDULE_WARNING_DAYS = 14;

export interface HousekeepingFacts {
  /** Every guest not yet anonymised, with when they last came. */
  guests: { id: string; createdAt: string; lastSeen: string | null }[];
  /** Every member's emergency contact, by where it came from. */
  memberContacts: { member_id: string; source: string }[];
  /** Members whose safeguarding form is from a season that no longer counts (formsToDelete). */
  lapsedForms: string[];
  /** Every member not yet anonymised, with what decides whether they're kept (retention.ts). */
  members: MemberToWeigh[];
  /** Members already anonymised. */
  anonymisedMembers: string[];
  /** Every account not yet anonymised, with its members, anonymised or not. */
  accounts: AccountToWeigh[];
  grace: GracePeriods;
  /** The last day of the last period in training-schedule.ts. */
  scheduleEnds: string;
  /** Omagh's today, YYYY-MM-DD. */
  today: string;
  now: Date;
}

export interface HousekeepingPlan {
  /** Guests anonymised: not seen or added for a year. */
  guestsToAnonymise: string[];
  /** Members whose contact given at the gate as a guest goes, because a form or Klubfunder gives one. */
  gateContacts: string[];
  /** Members whose lapsed safeguarding form is deleted, with what it gave Emergency contacts. */
  lapsedForms: string[];
  /** Members whose details are removed: lapsed for two years (0046). */
  membersToAnonymise: string[];
  /** Accounts whose details are removed: all their members' are, and nothing's on them. */
  accountsToAnonymise: string[];
  /** Accounts whose members' details are all removed, kept for the money on them. */
  accountsOwed: { id: string; name: string; balancePence: number }[];
  /** Members who'd be removed but for Klubfunder still listing them. */
  membersStillListed: { id: string; name: string }[];
  /** What somebody has to do by hand. */
  reminders: string[];
}

export function planHousekeeping(facts: HousekeepingFacts): HousekeepingPlan {
  const sources = new Map<string, Set<string>>();
  for (const contact of facts.memberContacts) {
    sources.set(contact.member_id, (sources.get(contact.member_id) ?? new Set()).add(contact.source));
  }

  const membersToAnonymise = membersDueForRemoval(facts.members, facts.today, facts.grace);
  const accounts = accountsDueForRemoval(facts.accounts, new Set([...facts.anonymisedMembers, ...membersToAnonymise]));

  return {
    guestsToAnonymise: facts.guests
      .filter((guest) => !seenOrAddedWithin(guest, GUEST_KEPT_MONTHS, facts.now))
      .map((guest) => guest.id),
    gateContacts: [...sources]
      .filter(([, from]) => from.has('guest') && (from.has('form') || from.has('klubfunder')))
      .map(([memberId]) => memberId),
    lapsedForms: facts.lapsedForms,
    membersToAnonymise,
    accountsToAnonymise: accounts.due,
    accountsOwed: accounts.owed,
    membersStillListed: membersStillListedInKlubfunder(facts.members, facts.today, facts.grace),
    reminders: [...scheduleReminder(facts.scheduleEnds, facts.today), ...microsoftReminder(facts.now)],
  };
}

function scheduleReminder(ends: string, today: string): string[] {
  const daysLeft = Math.round((Date.parse(ends) - Date.parse(today)) / 86_400_000);
  if (daysLeft < 0) {
    return [
      `The training times on the website ran out on ${formatDate(ends)}, so they show a note saying they may have changed. Extend apps/site/src/data/training-schedule.ts.`,
    ];
  }
  if (daysLeft <= SCHEDULE_WARNING_DAYS) {
    return [`The training times on the website run out on ${formatDate(ends)}. Extend apps/site/src/data/training-schedule.ts before then.`];
  }
  return [];
}

function microsoftReminder(now: Date): string[] {
  const daysLeft = daysUntilMicrosoftSecretExpires(now);
  if (daysLeft > MICROSOFT_SECRET_WARNING_DAYS) return [];
  if (daysLeft <= 0) return ['Microsoft sign-in’s secret has expired, so the button is hidden. Renew it: see Microsoft sign-in in OPERATIONS.md.'];
  return [`Microsoft sign-in’s secret expires in ${daysLeft} days. Renew it: see Microsoft sign-in in OPERATIONS.md.`];
}

export function housekeepingIsEmpty(plan: HousekeepingPlan): boolean {
  return (
    plan.guestsToAnonymise.length === 0 &&
    plan.gateContacts.length === 0 &&
    plan.lapsedForms.length === 0 &&
    plan.membersToAnonymise.length === 0 &&
    plan.accountsToAnonymise.length === 0
  );
}

export function describeHousekeeping(plan: HousekeepingPlan, done = false): string {
  const lines = [
    `Housekeeping: ${housekeepingIsEmpty(plan) ? 'nothing to do.' : ''}`.trimEnd(),
    ...(plan.guestsToAnonymise.length > 0
      ? [
          `  - ${count(plan.guestsToAnonymise, 'guest')} ${done ? 'anonymised' : 'to anonymise'}, with their contacts: not seen or added for ${GUEST_KEPT_MONTHS} months`,
        ]
      : []),
    ...(plan.gateContacts.length > 0
      ? [`  - ${count(plan.gateContacts, 'contact')} given at the gate ${done ? 'removed' : 'to remove'}: a form or Klubfunder gives one now`]
      : []),
    ...(plan.lapsedForms.length > 0
      ? [`  - ${count(plan.lapsedForms, 'safeguarding form')} from lapsed seasons ${done ? 'deleted' : 'to delete'}, with the contacts they gave`]
      : []),
    ...(plan.membersToAnonymise.length > 0
      ? [
          `  - ${count(plan.membersToAnonymise, 'member')} ${done ? 'anonymised' : 'to anonymise'}: not involved with the club for ${KEPT_YEARS_AFTER_LAPSING} years since their membership lapsed`,
        ]
      : []),
    ...(plan.accountsToAnonymise.length > 0
      ? [`  - ${count(plan.accountsToAnonymise, 'account')} ${done ? 'anonymised' : 'to anonymise'}, with their sign-ins: every member on them is`]
      : []),
  ];
  if (plan.accountsOwed.length > 0) {
    lines.push(
      '',
      'Kept for the money on them (hand it back or write it off, and the next sync removes them):',
      ...plan.accountsOwed.map((account) => `  ! ${account.name}: ${formatBalance(account.balancePence)}`),
    );
  }
  if (plan.membersStillListed.length > 0) {
    lines.push(
      '',
      'Kept because Klubfunder still lists them (once it doesn’t, the next sync removes their details):',
      ...plan.membersStillListed.map((member) => `  ! ${member.name}`),
    );
  }
  if (plan.reminders.length > 0) lines.push('', 'Reminders:', ...plan.reminders.map((reminder) => `  ! ${reminder}`));
  return lines.join('\n');
}

function count(items: readonly unknown[], noun: string): string {
  return `${items.length} ${noun}${items.length === 1 ? '' : 's'}`;
}

export async function loadHousekeepingFacts(
  supabase: SupabaseAdminClient,
): Promise<Pick<HousekeepingFacts, 'guests' | 'memberContacts' | 'members' | 'anonymisedMembers' | 'accounts'>> {
  const [guests, seen, memberContacts, people] = await Promise.all([
    everyRow((from, to) =>
      supabase.from('guests').select('id, created_at').is('anonymised_at', null).order('id').range(from, to),
    ),
    everyRow((from, to) => supabase.from('guests_seen').select('guest_id, last_seen').order('guest_id').range(from, to)),
    everyRow((from, to) =>
      supabase.from('emergency_contacts').select('member_id, source').order('member_id').order('source').order('position').range(from, to),
    ),
    loadPeopleToWeigh(supabase),
  ]);
  const lastSeen = new Map(seen.map((row) => [row.guest_id, row.last_seen]));
  return {
    guests: guests.map((guest) => ({ id: guest.id, createdAt: guest.created_at, lastSeen: lastSeen.get(guest.id) ?? null })),
    memberContacts,
    ...people,
  };
}

/** What retention.ts weighs: every member and account, and what keeps them. */
async function loadPeopleToWeigh(
  supabase: SupabaseAdminClient,
): Promise<Pick<HousekeepingFacts, 'members' | 'anonymisedMembers' | 'accounts'>> {
  const [members, memberships, lastTrained, coaches, logins, principals, balances] = await Promise.all([
    everyRow((from, to) =>
      supabase
        .from('members')
        .select('id, principal_id, first_name, surname, source, is_active, created_at, trains_free, anonymised_at')
        .order('id')
        .range(from, to),
    ),
    everyRow((from, to) => supabase.from('memberships').select('member_id, season').order('member_id').order('season').range(from, to)),
    everyRow((from, to) => supabase.from('members_last_trained').select('member_id, last_trained').order('member_id').range(from, to)),
    everyRow((from, to) =>
      supabase.from('coaches').select('member_id').eq('is_active', true).not('member_id', 'is', null).order('member_id').range(from, to),
    ),
    everyRow((from, to) =>
      supabase
        .from('logins')
        .select('id, principal_id, member_id, associate_id, role, registers_runners, opens_emergency_contacts, is_active')
        .order('id')
        .range(from, to),
    ),
    everyRow((from, to) =>
      supabase.from('principals').select('id, display_name').is('anonymised_at', null).order('id').range(from, to),
    ),
    everyRow((from, to) => supabase.from('principal_balances').select('principal_id, balance_pence').order('principal_id').range(from, to)),
  ]);

  const seasons = seasonsByMember(memberships);
  const trainedOn = new Map(lastTrained.map((row) => [row.member_id, clubDayKey(row.last_trained)]));
  const coaching = new Set(coaches.map((row) => row.member_id));
  const withAccess = new Set(
    logins
      .filter((login) => login.is_active && (login.role !== 'member' || login.registers_runners || login.opens_emergency_contacts))
      .map((login) => login.member_id),
  );
  const withAssociateLogin = new Set(logins.filter((login) => login.associate_id !== null).map((login) => login.principal_id));
  const balanceOf = new Map(balances.map((row) => [row.principal_id, row.balance_pence]));
  const membersOf = new Map<string, string[]>();
  for (const member of members) membersOf.set(member.principal_id, [...(membersOf.get(member.principal_id) ?? []), member.id]);

  return {
    members: members
      .filter((member) => member.anonymised_at === null)
      .map((member) => ({
        id: member.id,
        name: `${member.first_name} ${member.surname}`,
        source: member.source,
        listedInKlubfunder: member.source === 'klubfunder' && member.is_active,
        seasons: seasons.get(member.id) ?? [],
        addedOn: clubDayKey(member.created_at),
        lastTrainedOn: trainedOn.get(member.id),
        coaches: coaching.has(member.id),
        trainsFree: member.trains_free,
        holdsAccess: withAccess.has(member.id),
      })),
    anonymisedMembers: members.filter((member) => member.anonymised_at !== null).map((member) => member.id),
    accounts: principals.map((principal) => ({
      id: principal.id,
      name: principal.display_name,
      memberIds: membersOf.get(principal.id) ?? [],
      balancePence: balanceOf.get(principal.id) ?? 0,
      hasAssociateLogin: withAssociateLogin.has(principal.id),
    })),
  };
}

const IDS_PER_REQUEST = 100;

function inBatches(ids: readonly string[]): string[][] {
  const batches: string[][] = [];
  for (let start = 0; start < ids.length; start += IDS_PER_REQUEST) batches.push(ids.slice(start, start + IDS_PER_REQUEST));
  return batches;
}

/** Carries the plan out, returning what failed. Reminders are only printed. */
export async function applyHousekeeping(plan: HousekeepingPlan, supabase: SupabaseAdminClient): Promise<string[]> {
  const errors: string[] = [];
  if (plan.guestsToAnonymise.length > 0) {
    // The function itself keeps any guest seen or added within the year (0044).
    const { error } = await supabase.rpc('anonymise_guests', { p_guest_ids: plan.guestsToAnonymise });
    if (error) errors.push(`Anonymising guests failed: ${error.message}`);
  }
  for (const batch of inBatches(plan.gateContacts)) {
    const { error } = await supabase.from('emergency_contacts').delete().eq('source', 'guest').in('member_id', batch);
    if (error) errors.push(`Removing contacts given at the gate failed: ${error.message}`);
  }
  if (plan.lapsedForms.length > 0) {
    // The function itself refuses a form whose season still counts (0039).
    const { error } = await supabase.rpc('delete_safeguarding_forms', { p_member_ids: plan.lapsedForms });
    if (error) errors.push(`Deleting lapsed safeguarding forms failed: ${error.message}`);
  }
  // Always, so a sign-in a run failed to delete is deleted by the next one.
  // The functions keep anybody the rules don't allow, whatever they're asked (0046).
  errors.push(...(await removeDetails(supabase, plan.membersToAnonymise, plan.accountsToAnonymise)));
  return errors;
}

/** Lapsed forms, read as /admin/settings reads them. */
export async function loadLapsedFormMembers(supabase: SupabaseAdminClient): Promise<{ member_id: string; season: number }[]> {
  return everyRow((from, to) => supabase.from('safeguarding_forms').select('member_id, season').order('member_id').range(from, to));
}
