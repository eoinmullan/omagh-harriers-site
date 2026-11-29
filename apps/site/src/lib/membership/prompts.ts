import { formatPounds } from '../credits/money';
import { describeMembers } from '../people';
import type { Standing } from './standing';

// What the members' area says about membership (Phase 13): a season that's
// due, from the day it goes on sale until its grace period ends, and a
// membership that has lapsed. The page draws these and decides nothing.

export interface MemberStanding {
  firstName: string;
  standing: Standing;
}

export interface Prompt {
  heading: string;
  detail: string;
}

export function renewalPrompts(members: readonly MemberStanding[]): Prompt[] {
  const prompts: Prompt[] = [];

  const due = members.filter((member) => member.standing.kind === 'due');
  if (due.length > 0) {
    const standing = due[0].standing as Extract<Standing, { kind: 'due' }>;
    const names = possessive(describeMembers(due.map((member) => member.firstName)));
    const by = standing.graceEndsOn ? ` by ${formatDay(standing.graceEndsOn)}` : '';
    prompts.push({
      heading: `${names} ${standing.season} ${due.length === 1 ? 'membership is' : 'memberships are'} due.`,
      detail: `Renew on Klubfunder${by} to keep training as ${due.length === 1 ? 'a member' : 'members'}.`,
    });
  }

  const lapsed = members.filter((member) => member.standing.kind === 'lapsed');
  if (lapsed.length > 0) {
    const names = possessive(describeMembers(lapsed.map((member) => member.firstName)));
    prompts.push({
      heading: `${names} ${lapsed.length === 1 ? 'membership has' : 'memberships have'} lapsed.`,
      detail: `Renew on Klubfunder to train as ${lapsed.length === 1 ? 'a member' : 'members'} again.`,
    });
  }

  return prompts;
}

/**
 * An account nobody on is a member of can't take credit. What it holds isn't
 * lost: it still pays for sessions, or the committee refunds it.
 */
export function creditLine(balancePence: number, canAddCredit: boolean): string | undefined {
  if (canAddCredit || balancePence <= 0) return undefined;
  return (
    `Nobody on your account is a member at the moment, so it can't take more credit. ` +
    `The ${formatPounds(balancePence)} it holds still pays for sessions until it runs out, ` +
    `or a member of the committee can arrange a refund.`
  );
}

/** For a pill beside a member's name. */
export function memberPill(standing: Standing): { label: string; tone: 'green' | 'amber' | 'gray' } {
  if (standing.kind === 'member') return { label: `Member ${standing.season}`, tone: 'green' };
  if (standing.kind === 'due') return { label: `${standing.season} due`, tone: 'amber' };
  return { label: 'Lapsed', tone: 'gray' };
}

function possessive(names: string): string {
  return names.endsWith('s') ? `${names}'` : `${names}'s`;
}

function formatDay(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
