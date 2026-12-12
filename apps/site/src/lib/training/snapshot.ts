import type { CashRow } from './cash';
import type { CashElsewhere } from './sibling-cash';
import { entries, read, remove, SNAPSHOTS, write } from './idb';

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

// The registrar's keys. A night's data holds every member's name, account and
// balance, so it's most of the club (round 1 privacy, P3). The privacy notice
// says the phone keeps a copy of a night's list, so each night's own copy and
// each day's session list go after two days. The last night seen for each
// squad stays, at most one per squad and replaced every time, because a
// session started with no signal starts from it (newSessionParts). The squads
// and the login's id say nothing about anybody else.

/** Kept so a session can be started with no signal. */
export const SQUADS_KEY = 'squads';
export const actorKey = (authUserId: string): string => `actor:${authUserId}`;
/** Omagh's day, so last Monday's sessions are never offered as tonight's. */
export const tonightKey = (clubDay: string): string => `tonight:${clubDay}`;
/** One per session, so last Monday's list is never mistaken for tonight's. */
export const nightKey = (sessionId: string): string => `night:${sessionId}`;
/** The last night this phone saw for a squad, and for any squad. */
export const squadNightKey = (groupId: string): string => `squad-night:${groupId}`;
export const LATEST_NIGHT_KEY = 'latest-night';

const KEPT_FOR_TWO_DAYS = ['tonight:', 'night:'];
const REGISTRARS = [SQUADS_KEY, 'actor:', ...KEPT_FOR_TWO_DAYS, 'squad-night:', LATEST_NIGHT_KEY];

export const SNAPSHOT_KEPT_MS = 2 * 24 * 60 * 60 * 1000;

/** Each night's copy and each day's list saved more than two days ago. */
export function staleSnapshots(saved: readonly [string, unknown][], now: number): string[] {
  return saved
    .filter(([key]) => KEPT_FOR_TWO_DAYS.some((prefix) => key.startsWith(prefix)))
    .filter(([, value]) => !isSnapshot(value) || now - value.savedAt > SNAPSHOT_KEPT_MS)
    .map(([key]) => key);
}

/** Whether a key is the registrar's, as Emergency contacts' copy isn't. */
export function isRegistrarSnapshot(key: string): boolean {
  return REGISTRARS.some((prefix) => key === prefix || (prefix.endsWith(':') && key.startsWith(prefix)));
}

function isSnapshot(value: unknown): value is Snapshot<unknown> {
  return typeof value === 'object' && value !== null && typeof (value as Snapshot<unknown>).savedAt === 'number';
}

export async function forgetStaleSnapshots(now: number = Date.now()): Promise<void> {
  for (const key of staleSnapshots(await entries(SNAPSHOTS), now)) await remove(SNAPSHOTS, key);
}

/**
 * Every copy the registrar app made, for a login that no longer holds
 * Registration. The outbox stays: a queued write is owed money.
 */
export async function forgetRegistrarSnapshots(): Promise<void> {
  for (const [key] of await entries(SNAPSHOTS)) {
    if (isRegistrarSnapshot(key)) await remove(SNAPSHOTS, key);
  }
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
  /** Cash taken at the day's other sessions, for a sibling's row (0051). */
  cashElsewhereToday: CashElsewhere[];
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
    cashElsewhereToday: [],
    coachesTonight: [],
    recentCoaches: sameSquad ? (last.recentCoaches ?? []) : [],
  };
}
