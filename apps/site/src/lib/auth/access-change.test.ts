import { describe, expect, it } from 'vitest';
import { planAccessChange, type LoginWithAccess } from './access-change';

const AOIFES_OWN: LoginWithAccess = { id: 'l-aoife', role: 'member', member_id: 'm-aoife', associate_id: null };
const SHARED: LoginWithAccess = { id: 'l-kellys', role: 'member', member_id: null, associate_id: null };
const ADMIN = { id: 'l-admin', role: 'admin' as const };
const SUPERUSER = { id: 'l-super', role: 'superuser' as const };

function fields(values: Record<string, string>) {
  return (name: string) => values[name] ?? '';
}

describe('planAccessChange', () => {
  it('lets an admin give Registration', () => {
    const change = planAccessChange({
      action: 'set_registration',
      field: fields({ registers_runners: 'yes' }),
      login: AOIFES_OWN,
      acting: ADMIN,
    });

    expect(change).toEqual({ update: { registers_runners: true }, success: expect.stringContaining('can open Registration') });
  });

  it('lets an admin give Emergency contacts with a reason', () => {
    const change = planAccessChange({
      action: 'set_emergency',
      field: fields({ opens_emergency_contacts: 'yes', emergency_contacts_reason: 'Coach, Juniors' }),
      login: AOIFES_OWN,
      acting: ADMIN,
    });

    expect(change).toEqual({
      update: { opens_emergency_contacts: true, emergency_contacts_reason: 'Coach, Juniors' },
      success: expect.stringContaining('can open Emergency contacts'),
    });
  });

  it('passes on what the Emergency contacts rule refuses', () => {
    const change = planAccessChange({
      action: 'set_emergency',
      field: fields({ opens_emergency_contacts: 'yes' }),
      login: AOIFES_OWN,
      acting: ADMIN,
    });

    expect(change).toEqual({ problem: expect.stringContaining('Say why') });
  });

  it('refuses an admin changing a role', () => {
    const change = planAccessChange({ action: 'set_role', field: fields({ role: 'admin' }), login: AOIFES_OWN, acting: ADMIN });

    expect(change).toEqual({ problem: 'Only a superuser can change roles.' });
  });

  it('lets the superuser make somebody an admin', () => {
    const change = planAccessChange({ action: 'set_role', field: fields({ role: 'admin' }), login: AOIFES_OWN, acting: SUPERUSER });

    expect(change).toEqual({ update: { role: 'admin' }, success: 'Role updated to admin.' });
  });

  it('refuses access on a shared login', () => {
    const change = planAccessChange({
      action: 'set_registration',
      field: fields({ registers_runners: 'yes' }),
      login: SHARED,
      acting: ADMIN,
    });

    expect(change).toEqual({ problem: expect.stringContaining('shared email') });
  });

  it('refuses when there is no login at all', () => {
    const change = planAccessChange({
      action: 'set_registration',
      field: fields({ registers_runners: 'yes' }),
      login: undefined,
      acting: ADMIN,
    });

    expect(change).toEqual({ problem: expect.stringContaining('login of their own') });
  });
});
