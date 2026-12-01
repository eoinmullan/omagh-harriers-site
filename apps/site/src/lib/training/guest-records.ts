import { normaliseForSearch } from './names';

// What the admin area does with a guest (1 December 2026): lists them under
// Members, shows their page, corrects their details, and links them to the
// member they became. The registrar's rules for adding one are in guests.ts.

/** Guests not seen for this long are left off the Members list until searched for. */
export const GUEST_LIST_MONTHS = 12;

export interface GuestAttendance {
  guestId: string;
  startsAt: string;
}

export interface GuestSeen {
  sessions: number;
  lastSeen: string | null;
}

/** How many sessions each guest came to, and when they last did. */
export function seenByGuest(attendance: readonly GuestAttendance[]): Map<string, GuestSeen> {
  const seen = new Map<string, GuestSeen>();
  for (const row of attendance) {
    const current = seen.get(row.guestId) ?? { sessions: 0, lastSeen: null };
    seen.set(row.guestId, {
      sessions: current.sessions + 1,
      lastSeen: current.lastSeen && current.lastSeen > row.startsAt ? current.lastSeen : row.startsAt,
    });
  }
  return seen;
}

/**
 * Whether a guest is listed before anybody searches: seen, or added, within
 * the last twelve months. Everybody else is still found by a search.
 */
export function isListedWithoutSearch(guest: { createdAt: string; lastSeen: string | null }, now: Date): boolean {
  const since = new Date(now);
  since.setMonth(since.getMonth() - GUEST_LIST_MONTHS);
  const latest = guest.lastSeen && guest.lastSeen > guest.createdAt ? guest.lastSeen : guest.createdAt;
  return Date.parse(latest) >= since.getTime();
}

export type GuestNameEdit = { update: { first_name: string; surname: string } } | { problem: string };

export function planGuestName(form: { firstName: string; surname: string }): GuestNameEdit {
  const firstName = form.firstName.trim();
  const surname = form.surname.trim();
  if (!firstName || !surname) return { problem: 'A guest needs a first name and a surname.' };
  return { update: { first_name: firstName, surname } };
}

export type GuestAgeEdit = { update: { under_18: boolean } } | { problem: string };

/** A guest marked under 18 must already have a contact, as one added under 18 must. */
export function planGuestAge(form: { under18: string; hasContact: boolean }): GuestAgeEdit {
  if (form.under18 !== 'yes' && form.under18 !== 'no') return { problem: 'Choose whether they are under 18.' };
  const under18 = form.under18 === 'yes';
  if (under18 && !form.hasContact) {
    return { problem: "Add a parent or guardian's contact first: a guest under 18 must have one." };
  }
  return { update: { under_18: under18 } };
}

const SHORTEST_PHONE_DIGITS = 6;

export type GuestContactEdit =
  | { set: { contact_name: string; contact_phone: string } }
  | { remove: true }
  | { problem: string };

/**
 * Replacing a guest's contact. Leaving both boxes empty removes it, except
 * for a guest under 18, who must keep one.
 */
export function planGuestContact(form: { contactName: string; contactPhone: string; under18: boolean }): GuestContactEdit {
  const name = form.contactName.trim();
  const phone = form.contactPhone.trim();
  if (!name && !phone) {
    return form.under18 ? { problem: "A guest under 18 must keep a parent or guardian's contact." } : { remove: true };
  }
  if (!name || !phone) return { problem: 'An emergency contact needs a name and a number.' };
  if (phone.replace(/\D/g, '').length < SHORTEST_PHONE_DIGITS) return { problem: 'That number looks too short.' };
  return { set: { contact_name: name, contact_phone: phone } };
}

export interface MemberName {
  id: string;
  firstName: string;
  surname: string;
}

/**
 * Members who look like the guest, to offer first when linking: the same
 * surname, and a first name that's the same or begins the other ("Jack",
 * "Jackson"). A guest usually joins under the name they trained under.
 */
export function likelyMembers<T extends MemberName>(guest: { firstName: string; surname: string }, members: readonly T[]): T[] {
  const surname = normaliseForSearch(guest.surname);
  const firstName = normaliseForSearch(guest.firstName);
  return members.filter((member) => {
    if (normaliseForSearch(member.surname) !== surname) return false;
    const theirs = normaliseForSearch(member.firstName);
    return theirs.startsWith(firstName) || firstName.startsWith(theirs);
  });
}

/** What an admin is told once a guest is linked, on the member's page they're sent to. */
export function describeLink(guestName: string, moved: number): string {
  if (moved === 0) return `${guestName}'s guest record is linked here.`;
  return `${guestName}'s guest record is linked here, with ${moved === 1 ? 'their session' : `their ${moved} sessions`}.`;
}
