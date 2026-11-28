import type { Holds } from '../auth/roles';
import type { LoginRole } from '../supabase/types';

// Who the app will show a session to, and why the claim is read rather than
// the `logins` table.
//
// The authoritative gate is RLS, server side: a member who got this far could
// not write an attendance row if they tried. What is decided here is only what
// the app puts on screen — and it has to be decidable with no connection at
// all, because a registrar opening the app at a track with no signal still
// needs to see their session list. What a login holds travels in the access
// token, which is in local storage, so the answer is already on the phone.
//
// The cost of that is staleness: a role taken away is still in the token until
// it next refreshes. That is the right trade for a screen, and the wrong one
// for a write, which is why the write is RLS's business and not this
// function's.

const KNOWN_ROLES: readonly LoginRole[] = ['member', 'admin', 'superuser'];

/**
 * What a Supabase access token says this login holds: its role and its two
 * flags (migration 0028).
 *
 * The role claim is **`app_role`**, never `role` — PostgREST reserves `role`
 * for the PostgreSQL session role, which is why migration `0004` moved it.
 * Reading the wrong one gets `authenticated` back, which is not a club role.
 * A token issued before 0028 says `app_role: registrar`, and is read as a
 * member holding the registrar flag, which is what it became.
 *
 * Anything unreadable, unsigned-looking or carrying a role we don't know about
 * comes back undefined. A token is not trusted here for authority — it is read
 * for a hint about what to draw — so the only sane response to a surprise is to
 * draw nothing.
 */
export function holdsFromAccessToken(token: string | null | undefined): Holds | undefined {
  const claims = claimsFromAccessToken(token);
  if (typeof claims !== 'object' || claims === null) return undefined;
  const claimed = claims as Record<string, unknown>;

  const legacyRegistrar = claimed['app_role'] === 'registrar';
  const role = legacyRegistrar ? 'member' : KNOWN_ROLES.find((known) => known === claimed['app_role']);
  if (!role) return undefined;

  return {
    role,
    registersRunners: legacyRegistrar || claimed['registrar'] === true,
    opensEmergencyContacts: claimed['emergency_contacts'] === true,
  };
}

/**
 * True when a readable token carries no `app_role` claim at all.
 *
 * That isn't a member: the access-token hook writes `member` for a member and
 * `none` for a login with no household. A token with no claim means the hook
 * isn't running. It's registered by hand in the Supabase dashboard
 * (Authentication -> Hooks) and in no migration, so a restored project or a
 * mis-click loses it. Without this, every registrar would be told they're
 * "a club member rather than a registrar" and sent to an admin who'd find
 * their role already set.
 */
export function roleClaimIsMissing(token: string | null | undefined): boolean {
  const claims = claimsFromAccessToken(token);
  return typeof claims === 'object' && claims !== null && !('app_role' in claims);
}

/**
 * Whether the token says this login holds Emergency contacts (migration 0026).
 * Read for what to draw, as the role is; RLS is what decides what's read.
 */
export function opensEmergencyContacts(token: string | null | undefined): boolean {
  const claims = claimsFromAccessToken(token);
  return typeof claims === 'object' && claims !== null && (claims as Record<string, unknown>)['emergency_contacts'] === true;
}

function claimsFromAccessToken(token: string | null | undefined): unknown {
  const payload = token?.split('.')[1];
  if (!payload) return undefined;

  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const bytes = Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
}
