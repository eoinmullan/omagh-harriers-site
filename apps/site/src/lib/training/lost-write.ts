import { cashLabel } from '../credits/cash-label';
import type { Write } from './queue';

// What a registrar is told when Postgres refuses a queued write.
//
// The refusal used to be shown in Postgres's own words: fine for "That
// session was cancelled.", meaningless for "new row violates row-level
// security policy". Either way it never said what had been lost. The write
// itself knows: whose tick, how much cash, from which runner. That's the
// fact the registrar can act on, and for money it decides whether anything
// gets recorded at all, because cash handed over and then lost is only
// recovered if somebody writes it down now.
//
// Postgres's text is kept beside this sentence for whoever investigates
// later. It isn't what the registrar reads first.

export interface Names {
  member(id: string): string | undefined;
  household(id: string): string | undefined;
  guest(id: string): string | undefined;
  /** Absent where no coach is ever shown, as in Emergency contacts. */
  coach?(id: string): string | undefined;
}

const NOTE_IT = 'Note it on paper.';

export function describeLostWrite(write: Write, names: Names): string {
  switch (write.kind) {
    case 'create_session':
      return write.newSquad
        ? `Tonight's session for the new squad ${write.newSquad.name} couldn't be started, so nothing on it was saved. Note the night on paper.`
        : "Tonight's session couldn't be started, so nothing on it was saved. Note the night on paper.";

    case 'sign_in': {
      const who = names.member(write.memberId);
      return who ? `${who}'s sign-in wasn't saved.` : "A runner's sign-in wasn't saved.";
    }

    case 'undo_sign_in': {
      const who = write.memberId ? names.member(write.memberId) : undefined;
      return who
        ? `${who}'s untick wasn't saved, so they're still signed in.`
        : "An untick wasn't saved, so that runner is still signed in.";
    }

    case 'guest_sign_in': {
      const who = names.guest(write.guestId);
      return `${who ? `${who}'s` : "A guest's"} sign-in wasn't saved. If they paid, ${NOTE_IT.toLowerCase()}`;
    }

    case 'guest_undo': {
      const who = names.guest(write.guestId);
      return who
        ? `${who}'s untick wasn't saved, so they're still signed in.`
        : "A guest's untick wasn't saved, so they're still signed in.";
    }

    case 'emergency_opening': {
      const who = write.memberId ? names.member(write.memberId) : write.guestId ? names.guest(write.guestId) : undefined;
      return `The record of opening ${who ? `${who}'s` : write.memberId ? "a member's" : "a guest's"} emergency contact wasn't saved.`;
    }

    case 'coach_add': {
      const who = names.coach?.(write.coachId);
      return `${who ?? 'A coach'} wasn't saved as coaching this session.`;
    }

    case 'coach_remove': {
      const who = names.coach?.(write.coachId);
      return `${who ?? 'A coach'} wasn't taken off this session, so they're still recorded as coaching it.`;
    }

    case 'cash': {
      const amount = cashLabel(Math.abs(write.row.amount_pence));
      // The runner it came with, as the registrar will remember it (0051).
      // A write queued before then names only the account.
      const who =
        (write.row.member_id ? names.member(write.row.member_id) : undefined) ??
        names.household(write.row.principal_id) ??
        'an account';
      return write.row.type === 'refund'
        ? `${amount} handed back to ${who} wasn't recorded. ${NOTE_IT}`
        : `${amount} from ${who} wasn't recorded. ${NOTE_IT}`;
    }
  }
}
