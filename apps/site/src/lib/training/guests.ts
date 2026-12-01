import type { Database } from '../supabase/types';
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

/**
 * Guests a search on Everyone finds, by surname, beneath the members it
 * finds. Typing a name searches everybody, so a returning guest is found
 * without switching to Guests. Nobody until something is typed.
 */
export function guestsFound(guests: Guest[], term: string): Guest[] {
  return term.trim() ? guestsToShow(guests, term) : [];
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
 * Without a search it stays short, and lapsed members are treated as guests
 * are: those who've trained with any squad in the last eight weeks. A search
 * reaches everybody, guests and lapsed members alike. `recentGuests` and
 * `recentMembers` are missing from a snapshot taken before they existed:
 * then every guest is shown, as they were, and the lapsed members who were
 * this squad's Usuals.
 */
export function guestsTab(options: {
  guests: Guest[];
  members: RosterMember[];
  guestsHere: ReadonlySet<string>;
  membersHere: ReadonlySet<string>;
  usuals: ReadonlySet<string>;
  recentGuests?: ReadonlySet<string>;
  recentMembers?: ReadonlySet<string>;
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
      .filter((member) => !options.membersHere.has(member.id) && (term || (options.recentMembers ?? options.usuals).has(member.id)))
      .sort(bySurname),
    previous: guests
      .filter((guest) => !options.guestsHere.has(guest.id) && (term || !options.recentGuests || options.recentGuests.has(guest.id)))
      .sort(bySurname),
  };
}

function personOf(row: GuestsTabRow): { firstName: string; surname: string } {
  return row.kind === 'guest' ? row.guest : row.member;
}

export type GuestCreation = { args: Database['public']['Functions']['add_guest']['Args'] } | { problem: string };

const SHORTEST_PHONE_DIGITS = 6;

/**
 * Adding a guest nobody has seen before, with an emergency contact: required
 * for a guest under 18, optional for an adult. `add_guest` (migration 0040)
 * holds the same rules, and the two must agree; the number's length is
 * checked only here, since a number too short to dial is a typo at the gate.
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
  under18: boolean;
  contactName: string;
  contactPhone: string;
}): GuestCreation {
  const firstName = request.firstName.trim();
  const surname = request.surname.trim();
  const contactName = request.contactName.trim();
  const contactPhone = request.contactPhone.trim();

  if (!firstName || !surname) {
    return { problem: 'A guest needs a first name and a surname.' };
  }
  if (request.under18 && (!contactName || !contactPhone)) {
    return { problem: `${firstName} is under 18, so we need a parent or guardian's name and number.` };
  }
  if (!contactName !== !contactPhone) {
    return { problem: 'An emergency contact needs a name and a number.' };
  }
  if (contactPhone && contactPhone.replace(/\D/g, '').length < SHORTEST_PHONE_DIGITS) {
    return { problem: 'That number looks too short. Check it with them.' };
  }

  return {
    args: {
      p_first_name: firstName,
      p_surname: surname,
      p_under_18: request.under18,
      p_contact_name: contactName || null,
      p_contact_phone: contactPhone || null,
    },
  };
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
