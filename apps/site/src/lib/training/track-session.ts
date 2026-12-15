import { DEFAULT_SESSION_PRICE_PENCE } from '../credits/ledger';
import type { TrainingSessionInsert } from '../supabase/types';
import { clubDayKey } from './club-time';
import { normaliseForSearch } from './names';
import type { Queued } from './queue';
import type { SelectableSession } from './tonight';

// Starting a session at the track, because nobody got round to it beforehand.
//
// Spond makes an admin create every session in advance. Treating that as a bug:
// a registrar turns up, finds nothing, makes one, and starts ticking people in.
// Creating sessions in the admin console stays the tidier way to do it ahead of
// time, but nothing depends on it having happened.

export interface SessionGroup {
  id: string;
  name: string;
}

/**
 * The session a registrar is about to start.
 *
 * **The id is minted here, on the phone.** That is what lets the session be
 * created with no signal and still be one session: a retry presents the same
 * id, and the attendance rows queued behind it already reference it. Postgres
 * generating it would mean nothing could be ticked until the write had landed.
 *
 * It starts now. A registrar creating a session is standing at the track with
 * runners in front of them, and asking them to pick a time in the cold would be
 * a question with only one sensible answer.
 *
 * Nothing is asked beyond the squad. A session is its squad and its time, and
 * both are already known by the time this is called.
 */
export function planTrackSession(request: {
  group: SessionGroup;
  createdBy: string;
  id: string;
  now?: Date;
}): TrainingSessionInsert {
  const now = request.now ?? new Date();

  return {
    id: request.id,
    group_id: request.group.id,
    starts_at: now.toISOString(),
    price_pence: DEFAULT_SESSION_PRICE_PENCE,
    created_by: request.createdBy,
  };
}

/**
 * Sessions already on tonight for this group.
 *
 * A busy track has more than one phone open, and two registrars each starting
 * "Endurance" would split the evening in half: two headcounts, two Money
 * collected figures, and members charged against whichever row their registrar
 * happened to be holding. Idempotency keys do not help — those are two
 * genuinely different sessions as far as the database is concerned.
 *
 * So the app warns and names what is already there. It does not refuse: the
 * schema deliberately lets a member train twice in a day, and a group really
 * can train twice. The registrar is the one who can see the track.
 */
export function alreadyOnTonight(
  sessions: SelectableSession[],
  groupId: string,
  now: Date = new Date(),
): SelectableSession[] {
  const today = clubDayKey(now);

  return sessions.filter(
    (session) =>
      session.groupId === groupId &&
      !session.isCancelled &&
      clubDayKey(session.startsAt) === today,
  );
}

export type SquadChoice =
  | { existing: SessionGroup }
  | { newSquad: SessionGroup }
  | { problem: string };

/**
 * The squad a typed name already is, as the phone knows them.
 *
 * Matched the way an admin's new squad is checked (`groups.ts`): case,
 * spaces, apostrophes, hyphens and accents folded. Stricter than the database's
 * `lower(name)`, which is what settles a clash between two phones.
 */
export function squadCalled(name: string, squads: SessionGroup[]): SessionGroup | undefined {
  const key = normaliseForSearch(name.trim());
  if (!key) return undefined;
  return squads.find((squad) => normaliseForSearch(squad.name) === key);
}

/**
 * A squad named at the track, for the first night it trains.
 *
 * The id is minted on the phone, as the session's is, so the squad can be
 * started with no signal. A name the phone already knows is that squad, not a
 * new one. A name another phone has just used, unseen here, is settled by
 * `start_session_with_new_squad` (migration 0052): the session goes to the
 * squad that got there first.
 */
export function planTrackSquad(request: {
  name: string;
  squads: SessionGroup[];
  id: string;
}): SquadChoice {
  const name = request.name.trim().replace(/\s+/g, ' ');
  if (!name) return { problem: 'Give the squad a name.' };

  const existing = squadCalled(name, request.squads);
  if (existing) return { existing };

  return { newSquad: { id: request.id, name } };
}

/**
 * The squads to offer, including any this phone has named and not yet sent.
 *
 * The list is refreshed from the database every minute, and a squad still
 * waiting in the outbox isn't there yet. Without this it would vanish from the
 * list until the write landed, and a second session for it couldn't be
 * started offline.
 */
export function squadsIncludingQueued(squads: SessionGroup[], pending: Queued[]): SessionGroup[] {
  const queued = pending.flatMap((item) =>
    item.write.kind === 'create_session' && item.write.newSquad ? [item.write.newSquad] : [],
  );
  const added = queued.filter(
    (squad, index) =>
      !squads.some((known) => known.id === squad.id) &&
      !squadCalled(squad.name, squads) &&
      queued.findIndex((other) => other.id === squad.id) === index,
  );
  if (added.length === 0) return squads;

  return [...squads, ...added].sort((a, b) => a.name.localeCompare(b.name));
}
