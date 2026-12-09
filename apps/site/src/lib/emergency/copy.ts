import { clubDayKey, formatClubNight, formatClubTime } from '../training/club-time';
import { bySurname as byCoachSurname, coachFrom, fullName, type CoachNamed } from '../training/coaches';
import { matchesName } from '../training/names';
import { QUESTIONS_VERSION } from '../safeguarding/questions';
import type { EmergencyContactSource } from '../supabase/types';

// What the Emergency contacts section keeps on the phone, and the rules about
// keeping it (Phase 8 decisions, 28 November 2026): whatever the section needs
// to work, refreshed on every online open, deleted after a year without a
// refresh, and deleted as soon as the login is found not to hold the flag.
// Signing out leaves it.

export interface Contact {
  name: string | null;
  /** How they're related to the child, when the safeguarding form says. Absent from copies saved before 0036. */
  relationship?: string;
  phone: string;
}

/** What the safeguarding form says to know at an incident (0038). */
export interface PersonDetails {
  medical: string | null;
  medication: string | null;
  support: string | null;
  firstAidRefused: boolean;
}

export interface ContactPerson {
  memberId: string;
  firstName: string;
  surname: string;
  /** Who to call, the safeguarding form's contact first. Empty when nobody is on file. */
  contacts: Contact[];
  /** An adult's own mobile, from Klubfunder (0050). Not somebody to call for them. */
  ownMobile?: string;
  /** Absent when the form says nothing to know, and from copies saved before 0038. */
  details?: PersonDetails;
}

export interface SignedInRunner {
  /** Null for a guest. */
  memberId: string | null;
  /** A guest's id. Absent for a member, and from copies saved before 0040. */
  guestId?: string;
  firstName: string;
  surname: string;
  /**
   * A guest's contact, given when they were added (0040). A member's are on
   * their `ContactPerson`, because a member can be found by search too.
   */
  contacts?: Contact[];
}

export interface SessionToday {
  id: string;
  startsAt: string;
  groupName: string;
  isCancelled: boolean;
  signedIn: SignedInRunner[];
  /** Who is coaching it, by surname (0041). Absent from copies saved before. */
  coaches?: string[];
}

export interface EmergencyCopy {
  /** The login the copy was taken for, which is who an opening is recorded against. */
  loginId: string;
  people: ContactPerson[];
  sessions: SessionToday[];
}

export const COPY_LIFETIME_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

export type CopyDecision = 'keep' | 'delete';

export function decideAboutCopy(state: { holdsFlag: boolean; savedAt: number; now: Date }): CopyDecision {
  if (!state.holdsFlag) return 'delete';
  return state.now.getTime() - state.savedAt > COPY_LIFETIME_DAYS * DAY_MS ? 'delete' : 'keep';
}

/** Today's sessions in the copy, soonest first. A copy from another day has none. */
export function sessionsToday(copy: EmergencyCopy, now: Date = new Date()): SessionToday[] {
  const today = clubDayKey(now);
  return copy.sessions
    .filter((session) => !session.isCancelled && clubDayKey(session.startsAt) === today)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

export function bySurname<T extends { firstName: string; surname: string }>(people: readonly T[]): T[] {
  return [...people].sort(
    (a, b) => a.surname.localeCompare(b.surname, 'en-GB') || a.firstName.localeCompare(b.firstName, 'en-GB'),
  );
}

/** Everybody whose name matches, surname order. An empty term matches everybody. */
export function findPeople(people: readonly ContactPerson[], term: string): ContactPerson[] {
  return bySurname(people.filter((person) => matchesName(person, term)));
}

/**
 * A number as a `tel:` link: digits and a leading plus only, since a phone's
 * dialler takes nothing else. Too short to be a number, and there's no link,
 * only the text as it was given.
 */
export function telHref(phone: string): string | undefined {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 6) return undefined;
  return `tel:${trimmed.startsWith('+') ? '+' : ''}${digits}`;
}

export interface StoredContact {
  member_id: string;
  source: EmergencyContactSource;
  /** 1 or 2 for the form's adults, in the form's order; always 1 for Klubfunder's (0036). */
  position: number;
  contact_name: string | null;
  contact_relationship: string | null;
  contact_phone: string;
  questions_version: number | null;
}

/**
 * Whether a stored contact is shown as somebody to call. Klubfunder's and a
 * guest's always are. The form's is only while it answers today's questions,
 * as the form itself only counts then, so a placeholder answer never reaches
 * a coach's phone. An adult's own mobile never is: it isn't a contact.
 */
export function isShownContact(contact: Pick<StoredContact, 'source' | 'questions_version'>): boolean {
  if (contact.source === 'own') return false;
  return contact.source !== 'form' || contact.questions_version === QUESTIONS_VERSION;
}

/** An adult's own mobile, from Klubfunder, if they gave one. */
export function ownMobile(stored: readonly Pick<StoredContact, 'source' | 'contact_phone'>[]): string | undefined {
  return stored.find((contact) => contact.source === 'own')?.contact_phone;
}

type ContactSource = Exclude<EmergencyContactSource, 'own'>;

const SOURCE_ORDER: Record<ContactSource, number> = { form: 0, klubfunder: 1, guest: 2 };

/**
 * One member's contacts in the order to try them: the safeguarding form's
 * adults, in the form's order, since the household gave the club those most
 * recently, then Klubfunder's, then the one given when they were a guest,
 * each unless it repeats a number. A second number is worth having at an
 * incident.
 */
export function whoToCall(stored: readonly StoredContact[]): Contact[] {
  const shown = stored
    .filter(isShownContact)
    .sort((a, b) => SOURCE_ORDER[a.source as ContactSource] - SOURCE_ORDER[b.source as ContactSource] || a.position - b.position);
  const contacts: Contact[] = [];
  for (const contact of shown) {
    if (contacts.some((already) => sameNumber(already.phone, contact.contact_phone))) continue;
    contacts.push({
      name: contact.contact_name,
      ...(contact.contact_relationship ? { relationship: contact.contact_relationship } : {}),
      phone: contact.contact_phone,
    });
  }
  return contacts;
}

const SOURCE_NAMES: Record<ContactSource, string> = {
  form: 'the safeguarding form',
  klubfunder: 'Klubfunder',
  guest: 'when they were a guest',
};

/** Whether an adult gave their own mobile to Klubfunder, for an admin, who doesn't see the number. */
export function hasOwnMobile(stored: readonly Pick<StoredContact, 'source'>[]): boolean {
  return stored.some((contact) => contact.source === 'own');
}

/** Where a member's contacts came from, for an admin, who doesn't see the numbers. Null when none is shown. */
export function describeContactSources(stored: readonly Pick<StoredContact, 'source' | 'questions_version'>[]): string | null {
  const sources = [...new Set(stored.filter(isShownContact).map((contact) => contact.source as ContactSource))].sort(
    (a, b) => SOURCE_ORDER[a] - SOURCE_ORDER[b],
  );
  if (sources.length === 0) return null;
  const names = sources.map((source) => SOURCE_NAMES[source]);
  return `On file, from ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`}`;
}

function sameNumber(a: string, b: string): boolean {
  return a.replace(/\D/g, '') === b.replace(/\D/g, '');
}

/**
 * A copy as this version of the app reads it. A phone saved one contact per
 * person before 0031, and that copy may be all it has with no signal, so it's
 * read rather than thrown away.
 */
export function upgradeCopy(saved: EmergencyCopy): EmergencyCopy {
  return {
    ...saved,
    people: saved.people.map((person) => {
      if (Array.isArray(person.contacts)) return person;
      const { contactName, contactPhone, ...rest } = person as ContactPerson & { contactName?: string | null; contactPhone?: string | null };
      return { ...rest, contacts: contactPhone ? [{ name: contactName ?? null, phone: contactPhone }] : [] };
    }),
  };
}

export interface StoredDetails {
  member_id: string;
  medical: string | null;
  medication: string | null;
  support: string | null;
  first_aid_refused: boolean;
  questions_version: number;
}

export interface CopyRows {
  loginId: string;
  members: { id: string; first_name: string; surname: string; is_active: boolean }[];
  contacts: StoredContact[];
  details: StoredDetails[];
  sessions: { id: string; starts_at: string; is_cancelled: boolean; group: { name: string } | null }[];
  attendance: {
    session_id: string;
    member_id: string | null;
    guest: { id: string; first_name: string; surname: string } | null;
  }[];
  /** The contacts of guests signed in today (0040). */
  guestContacts: { guest_id: string; contact_name: string; contact_phone: string }[];
  /** Today's sessions' coaches (0041). */
  sessionCoaches: { session_id: string; coach: CoachNamed | null }[];
}

/**
 * The copy, from what the database returned. Search covers active members;
 * a session lists whoever is signed in to it, active or not, because somebody
 * on the track is somebody to call for. A guest is found only there, with
 * the contact given when they were added: tonight's guests, and no others.
 */
export function assembleCopy(rows: CopyRows): EmergencyCopy {
  const contactsByMember = new Map<string, StoredContact[]>();
  for (const contact of rows.contacts) {
    contactsByMember.set(contact.member_id, [...(contactsByMember.get(contact.member_id) ?? []), contact]);
  }
  const memberById = new Map(rows.members.map((member) => [member.id, member]));
  const guestContactById = new Map(rows.guestContacts.map((contact) => [contact.guest_id, contact]));
  // Like a form's contacts, its details are shown only while it answers today's questions.
  const detailsByMember = new Map(
    rows.details.filter((row) => row.questions_version === QUESTIONS_VERSION).map((row) => [row.member_id, row]),
  );

  const people = rows.members
    .filter((member) => member.is_active)
    .map((member): ContactPerson => {
      const details = detailsByMember.get(member.id);
      const own = ownMobile(contactsByMember.get(member.id) ?? []);
      return {
        memberId: member.id,
        firstName: member.first_name,
        surname: member.surname,
        contacts: whoToCall(contactsByMember.get(member.id) ?? []),
        ...(own ? { ownMobile: own } : {}),
        ...(details
          ? { details: { medical: details.medical, medication: details.medication, support: details.support, firstAidRefused: details.first_aid_refused } }
          : {}),
      };
    });

  const sessions = rows.sessions.map((session) => ({
    id: session.id,
    startsAt: session.starts_at,
    groupName: session.group?.name ?? 'A session',
    isCancelled: session.is_cancelled,
    coaches: [...rows.sessionCoaches]
      .flatMap((row) => (row.session_id === session.id && row.coach ? [coachFrom(row.coach)] : []))
      .sort(byCoachSurname)
      .map(fullName),
    signedIn: bySurname(
      rows.attendance
        .filter((row) => row.session_id === session.id)
        .flatMap((row): SignedInRunner[] => {
          if (row.member_id) {
            const member = memberById.get(row.member_id);
            return member ? [{ memberId: member.id, firstName: member.first_name, surname: member.surname }] : [];
          }
          if (!row.guest) return [];
          const contact = guestContactById.get(row.guest.id);
          return [{
            memberId: null,
            guestId: row.guest.id,
            firstName: row.guest.first_name,
            surname: row.guest.surname,
            contacts: contact ? [{ name: contact.contact_name, phone: contact.contact_phone }] : [],
          }];
        }),
    ),
  }));

  return { loginId: rows.loginId, people, sessions };
}

/**
 * Above a screen drawn from the phone's copy rather than a fresh read. It
 * names a time, and a day when it isn't today, since a copy can be months old.
 */
export function describeCopyAge(savedAt: number, now: Date = new Date()): string {
  const saved = new Date(savedAt).toISOString();
  return clubDayKey(savedAt) === clubDayKey(now)
    ? `Saved on this phone at ${formatClubTime(saved)}.`
    : `Saved on this phone on ${formatClubNight(saved)} at ${formatClubTime(saved)}.`;
}
