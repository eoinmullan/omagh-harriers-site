import type { LoginRole, LoginUpdate } from '../supabase/types';
import { planEmergencyAccess, planRegistration, planRoleChange } from './roles';
import { isOnePersons } from './whose';

// The Access section on a member's page and on a non-member's: Registration
// and Emergency contacts, which any admin gives, and the role, which only the
// superuser does. Each is written to the person's own login, never a shared
// one (Phase 12).

export const ACCESS_ACTIONS = ['set_registration', 'set_emergency', 'set_role'] as const;
export type AccessAction = (typeof ACCESS_ACTIONS)[number];

export function isAccessAction(action: string): action is AccessAction {
  return (ACCESS_ACTIONS as readonly string[]).includes(action);
}

export interface LoginWithAccess {
  id: string;
  role: LoginRole;
  member_id: string | null;
  associate_id: string | null;
}

export type AccessChange = { update: LoginUpdate; success: string } | { problem: string };

export function planAccessChange(request: {
  action: AccessAction;
  field: (name: string) => string;
  login: LoginWithAccess | undefined;
  acting: { id: string; role: LoginRole };
}): AccessChange {
  const { login, field } = request;
  if (!login || !isOnePersons(login)) {
    return { problem: "They sign in with a shared email, so can't be given access until they have a login of their own." };
  }

  if (request.action === 'set_registration') {
    const change = planRegistration({ choice: field('registers_runners') });
    if ('problem' in change) return change;
    return {
      update: change.update,
      success: change.update.registers_runners
        ? 'They can open Registration, from their next sign-in or within the hour.'
        : 'They can no longer open Registration.',
    };
  }

  if (request.action === 'set_emergency') {
    const change = planEmergencyAccess({
      choice: field('opens_emergency_contacts'),
      reason: field('emergency_contacts_reason'),
    });
    if ('problem' in change) return change;
    return {
      update: change.update,
      success: change.update.opens_emergency_contacts
        ? 'They can open Emergency contacts, from their next sign-in or within the hour.'
        : 'They can no longer open Emergency contacts. Their phone deletes its copy the next time it opens the section.',
    };
  }

  const change = planRoleChange({
    actingRole: request.acting.role,
    actingLoginId: request.acting.id,
    targetLoginId: login.id,
    currentRole: login.role,
    requestedRole: field('role'),
    targetIsOnePersons: true,
  });
  if ('problem' in change) return change;
  return { update: { role: change.role }, success: `Role updated to ${change.role}.` };
}
