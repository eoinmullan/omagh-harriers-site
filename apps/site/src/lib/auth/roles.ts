import type { LoginRole } from '../supabase/types';

// What a login may do, decided here rather than in the page. Since Phase 12
// (migration 0028) that's a role and two flags, all on the login, never the
// household. The role is a short ladder, member, admin, superuser. Registrar
// and Emergency contacts are flags beside it, given by a club admin to a
// login that's one person's.

export const ROLES: readonly LoginRole[] = ['member', 'admin', 'superuser'];

// Said in terms of what the person can do, because that is the question being
// answered when somebody is looking at this choice.
export const ROLE_DESCRIPTIONS: Record<LoginRole, string> = {
  member: 'Sees their own account and nothing else.',
  admin: "Runs the club day to day: sessions, squads, members, accounts and credit.",
  superuser: 'Everything an admin can do, and runs the site: logins and roles.',
};

/** What a login holds, from its row or its access token. */
export interface Holds {
  role: LoginRole;
  registersRunners: boolean;
  opensEmergencyContacts: boolean;
}

export const HOLDS_NOTHING: Holds = { role: 'member', registersRunners: false, opensEmergencyContacts: false };

export function isAnAdmin(role: LoginRole | undefined): boolean {
  return role === 'admin' || role === 'superuser';
}

/** An admin runs sessions without the flag, to put a missed night right. */
export function runsSessions(holds: Holds | undefined): boolean {
  return holds !== undefined && (holds.registersRunners || isAnAdmin(holds.role));
}

export type RoleChange = { role: LoginRole } | { problem: string };

/** Handing out roles is a superuser's job and nobody else's. */
export function assignableRoles(actingRole: LoginRole): readonly LoginRole[] {
  return actingRole === 'superuser' ? ROLES : [];
}

export function planRoleChange(request: {
  actingRole: LoginRole;
  actingLoginId: string;
  targetLoginId: string;
  currentRole: LoginRole;
  requestedRole: string;
  targetIsOnePersons: boolean;
}): RoleChange {
  const assignable = assignableRoles(request.actingRole);
  if (assignable.length === 0) return { problem: 'Only a superuser can change roles.' };

  const role = assignable.find((candidate) => candidate === request.requestedRole);
  if (!role) return { problem: 'Choose member, admin or superuser.' };

  if (role === request.currentRole) return { problem: `They are already ${role}.` };

  if (role !== 'member' && !request.targetIsOnePersons) {
    return { problem: "A shared login can't be an admin. Say whose it is first, or add a login of their own." };
  }

  // A superuser demoting themselves would be locked out of the screen that
  // could put it back, and possibly leave the club with no superuser at all.
  if (request.targetLoginId === request.actingLoginId) {
    return {
      problem: 'Giving away your own superuser role would lock you out of this screen. Ask another superuser to do it.',
    };
  }

  return { role };
}

/**
 * A role as the person looking at it should see it. Superuser is a developer's
 * convenience, not a committee role: to anybody but another superuser it is
 * shown as admin, which is everything a committee member needs. Otherwise the
 * committee sees it and wonders whether the chair should have it too.
 */
export function shownRole(role: LoginRole, viewerRole: LoginRole): LoginRole {
  return role === 'superuser' && viewerRole !== 'superuser' ? 'admin' : role;
}

/** What a login can do beyond seeing their own household, as shown beside their name. */
export type Access = 'admin' | 'superuser' | 'registrar' | 'emergency';

// Only the volunteers have anything to show, so they stand out rather than
// everybody saying "member". An admin runs sessions without the registrar
// flag, so Registrar shows only where the flag was given.
export function accessOf(holds: Holds): Access[] {
  return [
    ...(holds.role === 'member' ? [] : [holds.role]),
    ...(holds.registersRunners ? (['registrar'] as const) : []),
    ...(holds.opensEmergencyContacts ? (['emergency'] as const) : []),
  ];
}

export function holdsOf(login: {
  role: LoginRole;
  registers_runners: boolean;
  opens_emergency_contacts: boolean;
}): Holds {
  return {
    role: login.role,
    registersRunners: login.registers_runners,
    opensEmergencyContacts: login.opens_emergency_contacts,
  };
}

export const REGISTRATION_ACCESS_DESCRIPTION =
  'Can open Registration: signs runners in at training and takes cash on the night. Reads the whole club, changes nothing else.';

export type RegistrationChange = { update: { registers_runners: boolean } } | { problem: string };

// Any admin, as for Emergency contacts: who signs runners in is the club's
// day-to-day. No reason asked, because a registrar is a registrar.
export function planRegistration(request: { choice: string }): RegistrationChange {
  if (request.choice === 'yes') return { update: { registers_runners: true } };
  if (request.choice === 'no') return { update: { registers_runners: false } };
  return { problem: 'Choose whether they can open Registration.' };
}

export const EMERGENCY_ACCESS_DESCRIPTION =
  "Can open Emergency contacts: every member's emergency contact, kept on their phone for up to a year, with every opening recorded.";

export const EMERGENCY_REASON_MAX = 60;

export type EmergencyAccessChange =
  | { update: { opens_emergency_contacts: boolean; emergency_contacts_reason: string | null } }
  | { problem: string };

// Any admin, as with the ledger forms: who may see these details is a
// committee decision an admin carries out, not an identity edit. Giving it
// needs a short reason, so the list of who holds it explains itself (0027);
// taking it away clears the reason, which the database also insists on.
export function planEmergencyAccess(request: { choice: string; reason: string }): EmergencyAccessChange {
  if (request.choice === 'no') return { update: { opens_emergency_contacts: false, emergency_contacts_reason: null } };
  if (request.choice !== 'yes') return { problem: 'Choose whether they can open Emergency contacts.' };

  const reason = request.reason.trim().replace(/\s+/g, ' ');
  if (!reason) return { problem: 'Say why they can open Emergency contacts, such as Coach, Juniors or Safeguarding officer.' };
  if (reason.length > EMERGENCY_REASON_MAX) {
    return { problem: `Keep the reason to ${EMERGENCY_REASON_MAX} characters. It's a label, not a note.` };
  }
  return { update: { opens_emergency_contacts: true, emergency_contacts_reason: reason } };
}
