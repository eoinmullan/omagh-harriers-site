import type { CreditTransactionInsert, TrainingSessionInsert } from '../supabase/types';

// The write queue: what a tap becomes before it reaches the database.
//
// Training venues mostly have coverage, so the common failure is not a phone
// with no signal but a phone whose request hangs for twenty seconds in a
// leisure centre. Either way the registrar must not be made to wait, and the
// screen must not lie about what has landed.
//
// Two properties make this safe, and both are decided at the moment of the tap
// rather than at the moment of the write:
//
//   1. Every write carries its own identity. A retry hours later presents the
//      same key and the database refuses the duplicate.
//   2. The attendance row's id is generated here, not by Postgres. That is what
//      lets an untick name the row it reverses while that row is still only a
//      promise sitting in this queue.

/**
 * A session started at the track.
 *
 * It queues like everything else, which is what lets a registrar start one with
 * no signal and tick people in immediately. The order matters more here than
 * anywhere: `attendance.session_id` is a RESTRICT reference, so an attendance
 * row that reaches Postgres before its session is refused outright. The queue
 * is strictly first-in-first-out and stops on a failure rather than skipping
 * ahead, so the session is always written first.
 */
export interface CreateSession {
  kind: 'create_session';
  row: TrainingSessionInsert;
  /**
   * A squad named at the track, sent with the session in one call
   * (`start_session_with_new_squad`, migration 0052). `row.group_id` is its
   * id, unless another phone named it first, when the server uses theirs.
   */
  newSquad?: { id: string; name: string };
}

export interface SignIn {
  kind: 'sign_in';
  memberId: string;
  sessionId: string;
  /** Minted at tick time, so the untick has something to name. */
  attendanceId: string;
  /**
   * A lapsed member paid the session price in cash, as a guest does, because
   * their credit didn't cover it (Phase 13). Absent from writes queued before.
   */
  paidCash?: boolean;
}

export interface UndoSignIn {
  kind: 'undo_sign_in';
  attendanceId: string;
  /**
   * The session it belongs to, so the other phone can be told (nudge.ts).
   * Optional because a queue saved before this existed has entries without it.
   */
  sessionId?: string;
  /**
   * Who is being unticked, for the sentence shown if Postgres refuses it.
   * Optional because a queue saved before this existed has entries without it.
   */
  memberId?: string;
}

export interface GuestSignIn {
  kind: 'guest_sign_in';
  guestId: string;
  sessionId: string;
  /**
   * Minted at tick time, as a member's is, so the untick can name this row and
   * never the guest's next one (migration 0023). Optional because a queue
   * saved before this existed has entries without it.
   */
  attendanceId?: string;
  pricePence: number;
  /**
   * Who took the money, settled when the finger came off the screen.
   *
   * Every other write already carries its author — the RPCs read it from the
   * token, and the cash and session rows have `created_by` on them. This one
   * used to be handed in at send time, which meant a write queued at seven
   * depended on who could be resolved at nine. A queued write should describe
   * itself completely or it is not really queued.
   */
  recordedBy: string;
}

export interface GuestUndo {
  kind: 'guest_undo';
  guestId: string;
  sessionId: string;
  /** The row being unticked. Optional for the same reason as on the tick. */
  attendanceId?: string;
}

export interface Cash {
  kind: 'cash';
  row: CreditTransactionInsert;
}

/**
 * Somebody opened a member's emergency contact (migration 0026). Queued like
 * everything else, so an opening at a track with no signal is still recorded
 * once there is some. The id is minted at the tap, so a retry lands once, and
 * the write names who opened it, since a different login may be signed in by
 * the time it's sent.
 */
export interface EmergencyOpening {
  kind: 'emergency_opening';
  openingId: string;
  /** Null for a guest's contact (0040). */
  memberId: string | null;
  /** Absent for a member's, and from openings queued before 0040. */
  guestId?: string;
  openedBy: string;
  openedAt: string;
}

/**
 * A coach added to a session, or taken off it (migration 0041). Keyed on the
 * pair, not on an id minted here: two phones adding the same coach is one
 * fact, and taking them off should take them off whichever phone added them.
 * Who recorded it is the token's, as the sign-in functions' is.
 */
export interface CoachAdd {
  kind: 'coach_add';
  sessionId: string;
  coachId: string;
}

export interface CoachRemove {
  kind: 'coach_remove';
  sessionId: string;
  coachId: string;
}

export type Write =
  | CreateSession
  | SignIn
  | UndoSignIn
  | GuestSignIn
  | GuestUndo
  | Cash
  | EmergencyOpening
  | CoachAdd
  | CoachRemove;

export interface Queued {
  /** Stable across retries, and what the store keys on. */
  id: string;
  write: Write;
  queuedAt: number;
}

/**
 * Add a write, cancelling anything still waiting that it undoes.
 *
 * This is the coalescing window in its only honest form. A registrar who taps a
 * name and taps it again two seconds later has not changed their mind twice —
 * they mis-tapped — and the database should never hear about either. Letting
 * the pair through would leave a charge and a compensating adjustment on a
 * member's statement for something that never happened.
 *
 * Once a write has left, it is history and the reversal is a real reversal.
 * That is the difference between this and an undo button.
 */
export function enqueue(queue: Queued[], item: Queued): Queued[] {
  const cancels = whatItCancels(item.write);
  if (!cancels) return [...queue, item];

  const at = queue.findIndex((pending) => cancels(pending.write));
  if (at === -1) return [...queue, item];

  return [...queue.slice(0, at), ...queue.slice(at + 1)];
}

function whatItCancels(write: Write): ((pending: Write) => boolean) | undefined {
  if (write.kind === 'undo_sign_in') {
    return (pending) =>
      pending.kind === 'sign_in' && pending.attendanceId === write.attendanceId;
  }

  if (write.kind === 'guest_undo') {
    return (pending) =>
      pending.kind === 'guest_sign_in' &&
      (write.attendanceId && pending.attendanceId
        ? pending.attendanceId === write.attendanceId
        : pending.guestId === write.guestId && pending.sessionId === write.sessionId);
  }

  // A coach ticked and unticked before either was sent is nothing at all.
  if (write.kind === 'coach_add' || write.kind === 'coach_remove') {
    const opposite = write.kind === 'coach_add' ? 'coach_remove' : 'coach_add';
    return (pending) =>
      pending.kind === opposite && pending.sessionId === write.sessionId && pending.coachId === write.coachId;
  }

  // Cash is never cancelled. Each entry is a difference from the figure that
  // was on screen when it was made, so dropping one silently changes what the
  // others mean.
  //
  // Nor is a session. Cancelling one is a soft disable the admin site does, and
  // dropping the row would strand every attendance queued behind it.
  return undefined;
}

/** Oldest first. Order is kept so a tick never arrives after its own untick. */
export function nextToSend(queue: Queued[]): Queued | undefined {
  return queue[0];
}

export function settle(queue: Queued[], id: string): Queued[] {
  return queue.filter((item) => item.id !== id);
}

/**
 * Whether to try this write again, or give up and tell the registrar.
 *
 * A dropped connection is the normal case and must be retried forever —
 * abandoning a sign-in because a leisure centre's wifi blinked is how somebody
 * ends up unrecorded. A refusal from Postgres is the app being wrong, and
 * retrying it just hides the problem until the end of the night.
 */
/** A write that didn't land, as the server reported it. */
export interface Failure {
  /** The HTTP status the response carried. 0 or absent: it never arrived. */
  status?: number;
  /** The Postgres SQLSTATE, or PostgREST's `PGRST…` code. */
  code?: string;
  message: string;
}

/**
 * The failure a supabase-js response describes, with the status the server
 * actually sent.
 *
 * The sender used to throw that status away and guess one from the code,
 * mapping every `PGRST…` code and every SQLSTATE it didn't know to 400.
 * PostgREST's own "can't reach the database" errors arrive as 503 and 504,
 * so a database outage was read as a refusal and every tick queued during it
 * was dropped. Keep what the server said.
 */
export function failureFrom(response: {
  error: { message: string; code?: string } | null;
  status?: number;
}): Failure | undefined {
  if (!response.error) return undefined;
  return {
    status: response.status,
    code: response.error.code || undefined,
    message: response.error.message,
  };
}

// Postgres errors that mean "this attempt failed, the next may not", whatever
// HTTP status PostgREST attaches: serialization failure, deadlock, statement
// timeout, too many connections, admin shutdown, cannot connect now, and the
// connection-exception class. Plus PostgREST's codes for not reaching the
// database at all.
const TRANSIENT_CODES = new Set([
  '40001', '40P01', '57014', '53300', '57P01', '57P02', '57P03',
  'PGRST000', 'PGRST001', 'PGRST002', 'PGRST003',
]);

export function isWorthRetrying(failure: { status?: number; code?: string; message?: string }): boolean {
  const { status, code } = failure;

  // No status at all means the request never reached PostgREST.
  if (status === undefined || status === 0) return true;

  // 408 timeout, 429 too many, and anything the server broke on.
  if (status === 408 || status === 429 || status >= 500) return true;

  // The database itself said "not now", even if it came back as a 4xx.
  if (code && (TRANSIENT_CODES.has(code) || code.startsWith('08'))) return true;

  // The access token expired because its refresh couldn't reach Supabase Auth
  // while the API could. supabase-js refreshes before each request, so the next
  // attempt carries a new token once Auth answers. Matched on the message
  // because PostgREST has moved the code between versions (PGRST301, then
  // PGRST303). A token that's wrong rather than expired is still a refusal.
  if (status === 401 && /JWT expired/i.test(failure.message ?? '')) return true;

  return false;
}

/**
 * What the night's figures are worth while the phone is offline.
 *
 * A registrar working offline sees what their own phone has taken, not the
 * session's, and the screen has to say so rather than show a confident wrong
 * number. That gets a line of its own under the header, because the sync
 * status's one word can't say it. Online there is nothing to add: writes
 * still sending are the sync status's job, and a line that came and went with
 * every tap moved the whole list.
 */
export function moneyCaveat(state: { pending: number; online: boolean }): string | undefined {
  if (state.online) return undefined;

  return state.pending > 0
    ? `Offline — ${countOf(state.pending)} waiting to send, and another phone's may be missing.`
    : "Offline — another phone's takings may be missing.";
}

export type SyncKind = 'saved' | 'saving' | 'offline';

export interface SyncStatus {
  kind: SyncKind;
  /** The one word shown beside the icon. */
  word: string;
  /** The whole sentence, for a screen reader. */
  spoken: string;
}

/**
 * The save indicator in the header, the pattern of Google Docs and Notion:
 * one small status in a fixed place, whose icon and word change while the
 * space it takes doesn't. Writes go out on nearly every tap, so anything that
 * appeared and disappeared with them would move the list under the
 * registrar's finger.
 */
export function syncStatus(state: { pending: number; online: boolean }): SyncStatus {
  if (!state.online) {
    return {
      kind: 'offline',
      word: 'Offline',
      spoken: state.pending > 0 ? `Offline, ${countOf(state.pending)} waiting to send` : 'Offline',
    };
  }

  return state.pending > 0
    ? { kind: 'saving', word: 'Saving', spoken: `${countOf(state.pending)} still sending` }
    : { kind: 'saved', word: 'Saved', spoken: 'All changes saved' };
}

function countOf(pending: number): string {
  return pending === 1 ? '1 change' : `${pending} changes`;
}
