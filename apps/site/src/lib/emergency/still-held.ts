// Whether a phone's Emergency contacts copy may stay once its login is signed
// out (Phase 12 review, P12-3).
//
// The section deletes its copy when a token says the login no longer holds
// the flag. A stopped or lapsed login never gets that token: its refresh is
// refused and supabase-js signs it out, which looks like an ordinary sign-out,
// and signing out leaves the copy. So when the section opens online with no
// session but a copy, it asks the server about the login the copy was taken
// for, and deletes the copy only on a clear no. No answer, or a failed one,
// keeps it: in an emergency the club would rather a phone had too much than
// too little.

export const STILL_HELD_PATH = '/api/emergency-copy';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isLoginId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

/** True while the login could still open Emergency contacts if it signed in. */
export function stillOpensEmergencyContacts(
  login: { is_active: boolean; opens_emergency_contacts: boolean; household: { is_active: boolean } | null } | null,
): boolean {
  return Boolean(login?.is_active && login.opens_emergency_contacts && login.household?.is_active);
}

/** Only an explicit `{ held: false }` deletes the copy. */
export function answerSaysForget(answer: unknown): boolean {
  return typeof answer === 'object' && answer !== null && (answer as { held?: unknown }).held === false;
}
