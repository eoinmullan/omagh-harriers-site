import { cashLabel } from '../credits/cash-label';
import type { CreditTransactionInsert, CreditTransactionType } from '../supabase/types';

// Money handed over at the track.
//
// The row shows what that runner has handed over tonight. Getting from the
// figure on screen to the one the registrar wants is the ledger's problem, not
// theirs — they say what it should be and the right row is written to make it
// so.

export interface CashRow {
  principalId: string;
  /**
   * The runner it was handed over with (migration 0051). Null for cash with
   * no runner, and absent from a snapshot taken before 0051.
   */
  memberId?: string | null;
  type: CreditTransactionType;
  amountPence: number;
}

const MONEY_TYPES: readonly CreditTransactionType[] = ['top_up_cash', 'refund'];

/** Money handed over or back, as opposed to credit moving within an account. */
export function isMoney(row: Pick<CashRow, 'type'>): boolean {
  return MONEY_TYPES.includes(row.type);
}

/**
 * What a runner has handed over tonight, net of anything handed back.
 *
 * The money goes into the account's pot, but it's shown on the row of the
 * runner it came with, because that's what the registrar remembers: "Aoife
 * gave me £10", not "the Kellys did". A brother or sister's row says so
 * instead (`siblingCashNote`), without looking as if they handed it over.
 */
export function cashTonight(rows: readonly CashRow[], memberId: string): number {
  return rows
    .filter((row) => row.memberId === memberId && isMoney(row))
    .reduce((total, row) => total + row.amountPence, 0);
}

/**
 * Everything taken tonight, which is the figure the tin is checked against.
 *
 * Two halves, and leaving either out makes the tin wrong. Members' money is in
 * the ledger as `top_up_cash` less `refund`; a guest has no pot, so what they
 * handed over sits on their attendance row. `session-cash.ts` computes the same
 * figure for the admin screen and must keep agreeing with this one.
 */
export function moneyCollected(rows: readonly CashRow[], guestPaymentsPence: (number | null)[] = []): number {
  const fromMembers = rows
    .filter(isMoney)
    .reduce((total, row) => total + row.amountPence, 0);

  const fromGuests = guestPaymentsPence.reduce<number>(
    (total, pence) => total + (pence ?? 0),
    0,
  );

  return fromMembers + fromGuests;
}

/** The runners with money against them tonight, which is who Paid lists. */
export function runnersWhoPaid(rows: readonly CashRow[]): Set<string> {
  const runners = new Set(rows.flatMap((row) => (row.memberId && isMoney(row) ? [row.memberId] : [])));
  return new Set([...runners].filter((memberId) => cashTonight(rows, memberId) !== 0));
}

/**
 * The row that moves tonight's figure from what it is to what it should be.
 *
 * More money is a `top_up_cash`. Less is a **`refund`**, never a negative
 * top-up: the sign CHECK forbids one, and `manual_adjustment` would be both
 * unattached to the session and misleading on the member's page. `refund` is
 * already constrained negative and already means money going back out, so the
 * night's total nets itself without anything having to know about this.
 *
 * `member_id` names the runner it was handed over with, which a CHECK
 * requires of cash at a session (migration 0051). The money is still the
 * account's: `principal_id` is the pot it goes into.
 */
export function planCashChange(request: {
  currentPence: number;
  targetPence: number;
  principalId: string;
  memberId: string;
  sessionId: string;
  recordedBy: string;
  /** Minted once per action and reused on retry, so a resend writes nothing. */
  clientId: string;
}): CreditTransactionInsert | undefined {
  if (request.targetPence < 0) return undefined;

  const difference = request.targetPence - request.currentPence;
  if (difference === 0) return undefined;

  const takingMoney = difference > 0;

  return {
    principal_id: request.principalId,
    member_id: request.memberId,
    amount_pence: difference,
    type: takingMoney ? 'top_up_cash' : 'refund',
    idempotency_key: `${takingMoney ? 'cash' : 'refund'}:${request.principalId}:${request.clientId}`,
    created_by: request.recordedBy,
    session_id: request.sessionId,
    notes: takingMoney ? 'Cash at training' : 'Cash handed back at training',
  };
}

// The notes and coins that actually change hands. Anything else is keyed in.
export const QUICK_AMOUNTS_PENCE = [200, 500, 1000, 2000] as const;

const MOST_ANYONE_HANDS_OVER_PENCE = 100_000;

/**
 * Digits shift in from the right, the way a card machine takes an amount, so
 * there is no decimal point to place in the cold and the dark. Typing 1, 0, 0
 * gives £1.00.
 */
export function appendDigit(pence: number, digit: string): number {
  if (!/^[0-9]$/.test(digit)) return pence;

  const next = pence * 10 + Number(digit);
  return next > MOST_ANYONE_HANDS_OVER_PENCE ? pence : next;
}

/** The backspace: the last digit falls off the right. */
export function dropDigit(pence: number): number {
  return Math.floor(pence / 10);
}

/**
 * What the cash sheet's save button says.
 *
 * The sheet edits the total a runner has handed over tonight, so the
 * button describes the change to that total. It used to describe the
 * difference as something done at the gate, "Take £5" or "Give back £5", which
 * is wrong whenever the change is a correction: a £5 typed as the £10 that was
 * actually handed over isn't another £5 taken. The sheet can't tell a
 * correction from more money changing hands, so it says what will be recorded
 * and leaves what happened to the registrar, who saw it.
 */
export function describeCashChange(currentPence: number, targetPence: number): string {
  if (targetPence === currentPence) return 'No change';
  if (currentPence === 0) return `Record ${cashLabel(targetPence)}`;
  if (targetPence === 0) return `Remove the ${cashLabel(currentPence)}`;
  return `Change ${cashLabel(currentPence)} to ${cashLabel(targetPence)}`;
}
