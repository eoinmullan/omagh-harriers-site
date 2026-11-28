import { describe, expect, it } from 'vitest';
import { HOLDS_NOTHING, type Holds } from '../auth/roles';
import { sectionOfPath, sectionsFor, switcherIsWorthShowing } from './sections';

const MEMBER = HOLDS_NOTHING;
const REGISTRAR: Holds = { ...HOLDS_NOTHING, registersRunners: true };
const ADMIN: Holds = { ...HOLDS_NOTHING, role: 'admin' };
const SUPERUSER: Holds = { ...HOLDS_NOTHING, role: 'superuser' };

const keys = (holds: Holds | undefined) => sectionsFor(holds).map((section) => section.key);

describe('sectionsFor', () => {
  it('gives a member Home and nothing else', () => {
    const held = keys(MEMBER);

    expect(held).toEqual(['home']);
  });

  it('gives a member holding the registrar flag Home and Registration', () => {
    const held = keys(REGISTRAR);

    expect(held).toEqual(['home', 'registration']);
  });

  it('gives an admin all three without the flag, Registration before Admin', () => {
    const held = keys(ADMIN);

    expect(held).toEqual(['home', 'registration', 'admin']);
  });

  it('treats a superuser as an admin', () => {
    const held = keys(SUPERUSER);

    expect(held).toEqual(['home', 'registration', 'admin']);
  });

  it('adds Emergency contacts for whoever holds the flag, whatever their role', () => {
    expect(keys({ ...MEMBER, opensEmergencyContacts: true })).toEqual(['home', 'emergency']);
    expect(keys({ ...ADMIN, opensEmergencyContacts: true })).toEqual(['home', 'registration', 'emergency', 'admin']);
  });

  it('gives an unreadable role Home only', () => {
    const held = keys(undefined);

    expect(held).toEqual(['home']);
  });
});

describe('switcherIsWorthShowing', () => {
  it('hides the switcher from somebody who holds only Home', () => {
    const shown = switcherIsWorthShowing(sectionsFor(MEMBER));

    expect(shown).toBe(false);
  });

  it('shows it to somebody with a tool', () => {
    const shown = switcherIsWorthShowing(sectionsFor(REGISTRAR));

    expect(shown).toBe(true);
  });
});

describe('sectionOfPath', () => {
  it('places the members area in Home', () => {
    expect(sectionOfPath('/members')).toBe('home');
    expect(sectionOfPath('/members/credits')).toBe('home');
  });

  it('places the registrar app in Registration, with or without the slash', () => {
    expect(sectionOfPath('/registrar/')).toBe('registration');
    expect(sectionOfPath('/registrar')).toBe('registration');
  });

  it('places the emergency contacts section in Emergency', () => {
    expect(sectionOfPath('/emergency/')).toBe('emergency');
  });

  it('places admin pages in Admin', () => {
    expect(sectionOfPath('/admin/households/abc')).toBe('admin');
  });

  it('leaves public pages and look-alike paths out of the app', () => {
    expect(sectionOfPath('/')).toBeUndefined();
    expect(sectionOfPath('/juniors')).toBeUndefined();
    expect(sectionOfPath('/members-news')).toBeUndefined();
    expect(sectionOfPath('/administration')).toBeUndefined();
  });
});
