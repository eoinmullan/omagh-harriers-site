import type { CashRow } from './cash';
import { read, SNAPSHOTS, write } from './idb';

// What the phone last believed about a session, so it can be opened at a track
// with no signal and still be useful.
//
// The important choice here is *when* a snapshot is taken. Not on a successful
// load — on every change the registrar sees. A tick made offline is part of what
// this phone believes, even though the write is still sitting in the queue, and
// a registrar who closes the app and opens it again two minutes later must see
// the same screen they left. The queue replays the writes separately; every one
// of them is idempotent, so a write already reflected here lands harmlessly.

export interface Snapshot<T> {
  data: T;
  savedAt: number;
}

export async function saveSnapshot<T>(key: string, data: T): Promise<void> {
  await write(SNAPSHOTS, key, { data, savedAt: Date.now() } satisfies Snapshot<T>);
}

export async function loadSnapshot<T>(key: string): Promise<Snapshot<T> | undefined> {
  const stored = await read<Snapshot<T>>(SNAPSHOTS, key);
  if (!stored || typeof stored.savedAt !== 'number') return undefined;
  return stored;
}

/** The parts of a night that belong to its session rather than to the club. */
export interface SessionParts {
  inGroup: string[];
  attendedBefore: string[];
  here: Map<string, string>;
  guestsHere: Map<string, string>;
  guestPayments: (number | null)[];
  memberCash: Map<string, number>;
  cash: CashRow[];
  /** The session's coaches (0041). */
  coachesTonight: string[];
  /** Who has coached this squad lately, which the coach sheet offers first. */
  recentCoaches: string[];
}

/**
 * A session started with no signal has nothing saved of its own. The club
 * hasn't changed since the phone last opened a night: the same names, the same
 * balances, the same guests. So the new night starts from that one, with these
 * parts in place of its own: nobody here, no money taken, and the Usuals only
 * if it's the same squad.
 */
export function newSessionParts(
  last: Pick<SessionParts, 'inGroup' | 'attendedBefore'> & { recentCoaches?: string[] },
  sameSquad: boolean,
): SessionParts {
  return {
    inGroup: sameSquad ? last.inGroup : [],
    attendedBefore: sameSquad ? last.attendedBefore : [],
    here: new Map(),
    guestsHere: new Map(),
    guestPayments: [],
    memberCash: new Map(),
    cash: [],
    coachesTonight: [],
    recentCoaches: sameSquad ? (last.recentCoaches ?? []) : [],
  };
}
