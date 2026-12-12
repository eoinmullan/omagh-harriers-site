import { cashLabel } from '../credits/cash-label';
import { isMoney, type CashRow } from './cash';

// What a runner's row and cash sheet say about money added to the account
// today.
//
// Cash is shown on the row of the runner it came with (migration 0051), so
// "£10 added" in Aoife's cash cell is Aoife's £10 at this session. It goes
// into the account's one pot, though, so Brian's row says "Aoife added £10"
// under his name, in plain text rather than in his cash cell: it mustn't look
// as if Brian handed it over. Siblings often train in different squads on the
// same night, and a runner can train twice in a day, so money handed over at
// another of the day's sessions is said too, with the squad. That's what
// saves the family being asked twice.
//
// Only what isn't implied is said: a runner's own money doesn't name them,
// and money at the session on screen doesn't name its squad.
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

interface CashToday {
  runner: Runner;
  runners: readonly Runner[];
  tonight: readonly CashRow[];
  elsewhereToday: readonly CashElsewhere[];
}

interface Handover {
  memberId: string;
  pence: number;
  /** Absent for money at the session on screen. */
  squad?: string;
}

/**
 * The line under a runner's name: what anybody else on the account handed
 * over today, and what this runner handed over at another session. Their
 * own money at this session is in their cash cell, so it isn't repeated.
 * Nothing when there's nothing to say.
 */
export function rowCashNote(options: CashToday): string | undefined {
  const handovers = handoversToday(options).filter(
    (handover) => handover.memberId !== options.runner.id || handover.squad,
  );
  if (handovers.length === 0) return undefined;
  return handovers.map((handover) => phrase(handover, options)).join(', ');
}

/**
 * The cash sheet's one line under the figure: everything added to the
 * account today, as it stands, from this runner's point of view. Their own
 * money first, since it's what the sheet edits.
 */
export function sheetCashLine(options: CashToday): string {
  const handovers = handoversToday(options);
  if (handovers.length === 0) return 'Nothing added tonight';

  const [first, ...rest] = handovers.map((handover) => phrase(handover, options));
  const tonight = handovers[0]!.squad ? '' : ' tonight';
  return [`${first}${tonight}`, ...rest].join(', ');
}

/**
 * Who on the account handed money over today, one figure per runner per
 * session: this runner first, then their brothers and sisters, each at this
 * session before the day's others. Money handed straight back nets to
 * nothing and isn't mentioned.
 */
function handoversToday(options: CashToday): Handover[] {
  const onTheAccount = (row: CashRow) =>
    row.principalId === options.runner.principalId && Boolean(row.memberId) && isMoney(row);

  const all = [
    ...netted(options.tonight.filter(onTheAccount), () => ''),
    ...netted(options.elsewhereToday.filter(onTheAccount), (row) => row.sessionId),
  ];
  const isOwn = (handover: Handover) => handover.memberId === options.runner.id;
  return [...all.filter(isOwn), ...all.filter((handover) => !isOwn(handover))];
}

function phrase(handover: Handover, options: CashToday): string {
  const amount = cashLabel(handover.pence);
  const where = handover.squad ? ` at ${handover.squad}` : '';
  if (handover.memberId === options.runner.id) return `${amount} added${where}`;

  const name =
    options.runners.find((candidate) => candidate.id === handover.memberId)?.firstName ?? 'Someone on the account';
  return `${name} added ${amount}${where}`;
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
