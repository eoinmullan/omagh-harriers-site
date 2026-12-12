import { cashLabel } from '../credits/cash-label';
import { isMoney, type CashRow } from './cash';

// What a runner's row says about money their brother or sister handed over.
//
// Cash is shown on the row of the runner it came with (migration 0051), so
// "£10 added" on Aoife's row is Aoife's £10. It goes into the account's one
// pot, though, so Brian's row says "Aoife added £10" under his name, in
// plain text rather than in his cash cell: it mustn't look as if Brian handed
// it over. Siblings often train in different squads on the same night, so
// money handed over at another of the day's sessions is said too, with the
// squad: "Aoife added £10 at Juniors". That's what saves the family being
// asked twice.
//
// A missing note doesn't mean the family hasn't paid: the other session's
// phone may not have sent its writes yet.

/** Cash taken at another of the day's sessions, with the squad it was for. */
export interface CashElsewhere extends CashRow {
  sessionId: string;
  squad: string;
}

interface Runner {
  id: string;
  firstName: string;
  principalId: string;
}

interface Handover {
  memberId: string;
  pence: number;
  squad?: string;
}

/**
 * The line under a runner's name, or nothing when nobody else on the account
 * handed money over today. This session's money comes first, then the
 * day's other sessions in the order given. Money handed straight back nets to
 * nothing and isn't mentioned.
 */
export function siblingCashNote(options: {
  runner: Runner;
  runners: readonly Runner[];
  tonight: readonly CashRow[];
  elsewhereToday: readonly CashElsewhere[];
}): string | undefined {
  const isSibling = (row: CashRow) =>
    row.principalId === options.runner.principalId &&
    Boolean(row.memberId) &&
    row.memberId !== options.runner.id &&
    isMoney(row);

  const handovers = [
    ...netted(options.tonight.filter(isSibling), () => ''),
    ...netted(options.elsewhereToday.filter(isSibling), (row) => row.sessionId),
  ];
  if (handovers.length === 0) return undefined;

  const firstName = (memberId: string) =>
    options.runners.find((candidate) => candidate.id === memberId)?.firstName ?? 'Someone on the account';

  return handovers
    .map((handover) =>
      `${firstName(handover.memberId)} added ${cashLabel(handover.pence)}${handover.squad ? ` at ${handover.squad}` : ''}`,
    )
    .join(', ');
}

/** One figure per runner per session, keeping the order each first appears in. */
function netted<Row extends CashRow & { squad?: string }>(
  rows: readonly Row[],
  sessionOf: (row: Row) => string,
): Handover[] {
  const bySession = new Map<string, Handover>();
  for (const row of rows) {
    const key = `${row.memberId}|${sessionOf(row)}`;
    const existing = bySession.get(key);
    bySession.set(key, {
      memberId: row.memberId!,
      pence: (existing?.pence ?? 0) + row.amountPence,
      squad: row.squad,
    });
  }
  return [...bySession.values()].filter((handover) => handover.pence > 0);
}
