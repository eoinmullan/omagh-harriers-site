import { describe, expect, it } from 'vitest';
import {
  accessOf,
  assignableRoles,
  HOLDS_NOTHING,
  planEmergencyAccess,
  planRegistration,
  planRoleChange,
  runsSessions,
  shownRole,
  type RoleChange,
} from './roles';

const SUPERUSER = 'superuser-login-id';
const TARGET = 'target-login-id';

function request(overrides: Partial<Parameters<typeof planRoleChange>[0]> = {}) {
  return {
    actingRole: 'superuser' as const,
    actingLoginId: SUPERUSER,
    targetLoginId: TARGET,
    currentRole: 'member' as const,
    requestedRole: 'admin',
    targetIsOnePersons: true,
    ...overrides,
  };
}

function roleOf(change: RoleChange) {
  if ('problem' in change) throw new Error(`expected a role, got: ${change.problem}`);
  return change.role;
}

function problemOf(change: RoleChange): string {
  if (!('problem' in change)) throw new Error('expected a problem');
  return change.problem;
}

describe('assignableRoles', () => {
  it('offers a superuser the three roles', () => {
    expect(assignableRoles('superuser')).toEqual(['member', 'admin', 'superuser']);
  });

  it('offers nobody else any', () => {
    expect(assignableRoles('admin')).toEqual([]);
    expect(assignableRoles('member')).toEqual([]);
  });
});

describe('planRoleChange', () => {
  it('lets a superuser make somebody an admin', () => {
    expect(roleOf(planRoleChange(request()))).toBe('admin');
  });

  it('refuses an admin', () => {
    expect(problemOf(planRoleChange(request({ actingRole: 'admin' })))).toBe('Only a superuser can change roles.');
  });

  it('refuses a role that is no longer one, registrar included', () => {
    expect(problemOf(planRoleChange(request({ requestedRole: 'registrar' })))).toBe('Choose member, admin or superuser.');
  });

  it('says when nothing would change', () => {
    expect(problemOf(planRoleChange(request({ currentRole: 'admin' })))).toBe('They are already admin.');
  });

  it('refuses to make a shared login an admin', () => {
    const change = planRoleChange(request({ targetIsOnePersons: false }));

    expect(problemOf(change)).toContain("A shared login can't be an admin");
  });

  it('lets a shared login go back to member', () => {
    const change = planRoleChange(request({ currentRole: 'admin', requestedRole: 'member', targetIsOnePersons: false }));

    expect(roleOf(change)).toBe('member');
  });

  it('refuses a superuser giving away their own role', () => {
    const change = planRoleChange(
      request({ targetLoginId: SUPERUSER, currentRole: 'superuser', requestedRole: 'admin' }),
    );

    expect(problemOf(change)).toContain('lock you out');
  });
});

describe('runsSessions', () => {
  it('lets a registrar run a session', () => {
    expect(runsSessions({ ...HOLDS_NOTHING, registersRunners: true })).toBe(true);
  });

  it('lets an admin run one without the flag', () => {
    expect(runsSessions({ ...HOLDS_NOTHING, role: 'admin' })).toBe(true);
    expect(runsSessions({ ...HOLDS_NOTHING, role: 'superuser' })).toBe(true);
  });

  it('refuses a member, Emergency contacts or not', () => {
    expect(runsSessions(HOLDS_NOTHING)).toBe(false);
    expect(runsSessions({ ...HOLDS_NOTHING, opensEmergencyContacts: true })).toBe(false);
  });

  it('refuses when nothing is known', () => {
    expect(runsSessions(undefined)).toBe(false);
  });
});

describe('accessOf', () => {
  it('shows nothing for a member', () => {
    expect(accessOf(HOLDS_NOTHING)).toEqual([]);
  });

  it('shows the role, then each flag held', () => {
    expect(accessOf({ role: 'admin', registersRunners: true, opensEmergencyContacts: true })).toEqual([
      'admin',
      'registrar',
      'emergency',
    ]);
  });

  it("doesn't call an admin a registrar without the flag", () => {
    expect(accessOf({ ...HOLDS_NOTHING, role: 'admin' })).toEqual(['admin']);
  });

  it('shows the flags on a member', () => {
    expect(accessOf({ ...HOLDS_NOTHING, registersRunners: true })).toEqual(['registrar']);
    expect(accessOf({ ...HOLDS_NOTHING, opensEmergencyContacts: true })).toEqual(['emergency']);
  });
});

describe('planRegistration', () => {
  it('gives it with no reason asked', () => {
    expect(planRegistration({ choice: 'yes' })).toEqual({ update: { registers_runners: true } });
  });

  it('takes it away', () => {
    expect(planRegistration({ choice: 'no' })).toEqual({ update: { registers_runners: false } });
  });

  it('asks for a choice when none was made', () => {
    expect(planRegistration({ choice: '' })).toEqual({ problem: expect.stringContaining('Choose') });
  });
});

describe('planEmergencyAccess', () => {
  it('gives it with a tidied reason', () => {
    const plan = planEmergencyAccess({ choice: 'yes', reason: '  Coach,   Juniors ' });

    expect(plan).toEqual({ update: { opens_emergency_contacts: true, emergency_contacts_reason: 'Coach, Juniors' } });
  });

  it('asks why when it is given without a reason', () => {
    const plan = planEmergencyAccess({ choice: 'yes', reason: '   ' });

    expect(plan).toEqual({ problem: expect.stringContaining('Say why') });
  });

  it('refuses a reason longer than a label', () => {
    const plan = planEmergencyAccess({ choice: 'yes', reason: 'x'.repeat(61) });

    expect(plan).toEqual({ problem: expect.stringContaining('60 characters') });
  });

  it('takes it away and clears the reason, whatever was typed', () => {
    const plan = planEmergencyAccess({ choice: 'no', reason: 'Coach' });

    expect(plan).toEqual({ update: { opens_emergency_contacts: false, emergency_contacts_reason: null } });
  });

  it('asks for a choice when none was made', () => {
    const plan = planEmergencyAccess({ choice: '', reason: '' });

    expect(plan).toEqual({ problem: expect.stringContaining('Choose') });
  });
});

describe('shownRole', () => {
  it('shows a superuser as an admin to anybody who is not one', () => {
    expect(shownRole('superuser', 'admin')).toBe('admin');
    expect(shownRole('superuser', 'member')).toBe('admin');
  });

  it('shows a superuser as one to another superuser', () => {
    expect(shownRole('superuser', 'superuser')).toBe('superuser');
  });

  it('shows every other role as it is', () => {
    expect(shownRole('admin', 'admin')).toBe('admin');
    expect(shownRole('member', 'admin')).toBe('member');
  });
});
