// A member's training history as an admin reads it: the nights they were
// signed in, newest first. A household sees its own on the training credit
// page, merged with its payments (lib/credits/history.ts). Long-standing members have years of it, so the
// page shows the most recent and says how many there are in all.

export interface AttendedSession {
  sessionId: string;
  startsAt: string;
  squad: string;
  /** What the household was charged for it: 0 at a free session, or for a member who trains free. */
  chargedPence: number;
  /** Cash handed over at the gate: as a guest, or as a lapsed member (0033). Absent when none. */
  paidCashPence?: number;
  /** Signed in as a guest, before they were linked to this member (0040). */
  asGuest?: boolean;
}

/**
 * Whether a sign-in was made as a guest. Linking a guest to a member moves
 * the row and keeps its key, which `sign_in_guest` writes as
 * `attendance:guest:<guest>:<session>`.
 */
export function wasSignedInAsGuest(idempotencyKey: string): boolean {
  return idempotencyKey.startsWith('attendance:guest:');
}

/** What a night cost, as the member's page says it. */
export function describeCost(session: Pick<AttendedSession, 'chargedPence' | 'paidCashPence'>, formatPounds: (pence: number) => string): string {
  if (session.paidCashPence) return `${formatPounds(session.paidCashPence)} cash`;
  return session.chargedPence === 0 ? 'Free' : formatPounds(session.chargedPence);
}

/**
 * What each sign-in cost, by attendance id, from the member's session debits.
 * A sign-in with no debit cost nothing, so it's absent and reads as 0.
 */
export function chargesBySignIn(debits: { idempotency_key: string; amount_pence: number }[]): Map<string, number> {
  return new Map(
    debits
      .filter((debit) => debit.idempotency_key.startsWith('session:'))
      .map((debit) => [debit.idempotency_key.slice('session:'.length), -debit.amount_pence]),
  );
}

export const HISTORY_SHOWN = 20;

export function recentAttendance(
  sessions: AttendedSession[],
  limit: number = HISTORY_SHOWN,
): { shown: AttendedSession[]; total: number } {
  const newestFirst = [...sessions].sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  return { shown: newestFirst.slice(0, limit), total: sessions.length };
}

/** How far back "trained recently" looks on the members list. */
export const RECENT_TRAINING_DAYS = 28;

export function recentTrainingSince(now: Date, days: number = RECENT_TRAINING_DAYS): Date {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}
