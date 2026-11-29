import type { GuestInsert } from '../supabase/types';
import { matchesName } from './names';
import { bySurname, type RosterMember } from './usuals';

// A non-member at a session: a name, an attendance row, and the money taken at
// the time. No account, no credit, no balance that could go negative.

export interface Guest {
  id: string;
  firstName: string;
  surname: string;
}

/** Surname first, like everyone else on the screen. */
export function guestsToShow(guests: Guest[], term?: string): Guest[] {
  const needle = term?.trim() ?? '';

  return guests
    .filter((guest) => !needle || matchesName(guest, needle))
    .sort(
      (a, b) => a.surname.localeCompare(b.surname) || a.firstName.localeCompare(b.firstName),
    );
}

/** A row under Guests: a guest, or a lapsed member who trains like one. */
export type GuestsTabRow = { kind: 'guest'; guest: Guest } | { kind: 'member'; member: RosterMember };

export interface GuestsTab {
  /** Everybody under Guests signed in tonight, which the header's figure counts. */
  tonight: GuestsTabRow[];
  lapsed: RosterMember[];
  previous: Guest[];
}

/**
 * The Guests tab (Phase 13): tonight, lapsed members, previous guests.
 *
 * Without a search it stays short: the lapsed members who were this squad's
 * Usuals, and the guests seen lately. A search reaches everybody, guests and
 * lapsed members alike. `recentGuests` is missing from a snapshot taken
 * before it existed, and then every guest is shown, as they were.
 */
export function guestsTab(options: {
  guests: Guest[];
  members: RosterMember[];
  guestsHere: ReadonlySet<string>;
  membersHere: ReadonlySet<string>;
  usuals: ReadonlySet<string>;
  recentGuests?: ReadonlySet<string>;
  term?: string;
}): GuestsTab {
  const term = options.term?.trim() ?? '';
  const matches = (name: { firstName: string; surname: string }) => !term || matchesName(name, term);
  const lapsed = options.members.filter((member) => member.lapsed && matches(member));
  const guests = options.guests.filter(matches);

  const tonight: GuestsTabRow[] = [
    ...guests.filter((guest) => options.guestsHere.has(guest.id)).map((guest) => ({ kind: 'guest' as const, guest })),
    ...lapsed.filter((member) => options.membersHere.has(member.id)).map((member) => ({ kind: 'member' as const, member })),
  ].sort((a, b) => bySurname(personOf(a), personOf(b)));

  return {
    tonight,
    lapsed: lapsed
      .filter((member) => !options.membersHere.has(member.id) && (term || options.usuals.has(member.id)))
      .sort(bySurname),
    previous: guests
      .filter((guest) => !options.guestsHere.has(guest.id) && (term || !options.recentGuests || options.recentGuests.has(guest.id)))
      .sort(bySurname),
  };
}

function personOf(row: GuestsTabRow): { firstName: string; surname: string } {
  return row.kind === 'guest' ? row.guest : row.member;
}

export type GuestCreation = { insert: GuestInsert } | { problem: string };

/**
 * Adding a guest nobody has seen before.
 *
 * **A repeated name is not refused.** The table carries no uniqueness on names
 * on purpose: two genuine Jack Kellys would collide, and a constraint violation
 * in front of a queue is the exact failure this phase exists to avoid. Keeping
 * one person from becoming three is the picker's job — `likelyAlready` is what
 * it offers before this is ever called.
 */
export function planNewGuest(request: {
  firstName: string;
  surname: string;
  createdBy: string;
}): GuestCreation {
  const firstName = request.firstName.trim();
  const surname = request.surname.trim();

  if (!firstName || !surname) {
    return { problem: 'A guest needs a first name and a surname.' };
  }

  return { insert: { first_name: firstName, surname, created_by: request.createdBy } };
}

/**
 * Guests already on file who look like the one being typed, so a returning
 * non-member is a tap rather than a retype — and so the same person does not
 * become three spellings over a season.
 */
export function likelyAlready(guests: Guest[], firstName: string, surname: string): Guest[] {
  const typed = `${firstName} ${surname}`.trim();
  if (!typed) return [];

  return guestsToShow(
    guests.filter(
      (guest) =>
        (surname.trim() && matchesName(guest, surname.trim())) ||
        (firstName.trim() && matchesName(guest, firstName.trim())),
    ),
  );
}
