import { describe, expect, it } from 'vitest';
import { describeOwnLoginPlan, planOwnLogins } from './own-logins';

const DOYLE = 'h-doyle';
const KELLY = 'h-kelly';
const ONEILL = 'h-oneill';

function household(id: string, display_name: string) {
  return { id, display_name };
}

function member(id: string, principal_id: string, first_name: string, surname: string, is_active = true) {
  return { id, principal_id, first_name, surname, is_active };
}

function login(id: string, principal_id: string, overrides: Partial<Parameters<typeof planOwnLogins>[0]['logins'][number]> = {}) {
  return { id, principal_id, member_id: null, associate_id: null, source: 'klubfunder' as const, is_active: true, ...overrides };
}

const CLUB = {
  principals: [household(DOYLE, 'Pat Doyle'), household(KELLY, 'Niall Kelly'), household(ONEILL, "Mary O'Neill")],
  members: [
    member('m-pat', DOYLE, 'Pat', 'Doyle'),
    member('m-niall', KELLY, 'Niall', 'Kelly'),
    member('m-orla', KELLY, 'Órla', 'Kelly'),
    member('m-ciara', ONEILL, 'Ciara', 'O Neill'),
    member('m-sean', ONEILL, 'Sean', 'O Neill'),
  ],
  logins: [login('l-doyle', DOYLE), login('l-kelly', KELLY), login('l-oneill', ONEILL)],
};

describe('planOwnLogins', () => {
  it('links a login to the member its household is named after', () => {
    const links = planOwnLogins(CLUB);

    expect(links).toEqual([
      { loginId: 'l-kelly', memberId: 'm-niall', label: 'Niall Kelly' },
      { loginId: 'l-doyle', memberId: 'm-pat', label: 'Pat Doyle' },
    ]);
  });

  it('leaves a parent who is not a member with a shared login', () => {
    const links = planOwnLogins(CLUB);

    expect(links.map((link) => link.loginId)).not.toContain('l-oneill');
  });

  it('matches names without their accents, apostrophes or spacing', () => {
    const club = {
      principals: [household(KELLY, 'Orla  Kelly')],
      members: [member('m-orla', KELLY, 'Órla', 'Kelly')],
      logins: [login('l-kelly', KELLY)],
    };

    expect(planOwnLogins(club)).toEqual([{ loginId: 'l-kelly', memberId: 'm-orla', label: 'Órla Kelly' }]);
  });

  it('leaves alone a login that already says whose it is', () => {
    const club = { ...CLUB, logins: [login('l-doyle', DOYLE, { associate_id: 'a-somebody-else' })] };

    expect(planOwnLogins(club)).toEqual([]);
  });

  it('leaves alone a member who already has a login of their own', () => {
    const club = { ...CLUB, logins: [login('l-doyle', DOYLE), login('l-pat-work', DOYLE, { source: 'manual', member_id: 'm-pat' })] };

    expect(planOwnLogins(club)).toEqual([]);
  });

  it('leaves logins the superuser added, and lapsed ones', () => {
    const club = { ...CLUB, logins: [login('l-doyle', DOYLE, { source: 'manual' }), login('l-kelly', KELLY, { is_active: false })] };

    expect(planOwnLogins(club)).toEqual([]);
  });

  it('skips a lapsed member, and a name two members share', () => {
    const club = {
      principals: [household(DOYLE, 'Pat Doyle'), household(KELLY, 'Niall Kelly')],
      members: [
        member('m-pat', DOYLE, 'Pat', 'Doyle', false),
        member('m-niall', KELLY, 'Niall', 'Kelly'),
        member('m-niall-jr', KELLY, 'Niall', 'Kelly'),
      ],
      logins: [login('l-doyle', DOYLE), login('l-kelly', KELLY)],
    };

    expect(planOwnLogins(club)).toEqual([]);
  });
});

describe('describeOwnLoginPlan', () => {
  it('lists whose logins are being linked', () => {
    const text = describeOwnLoginPlan([{ loginId: 'l-doyle', memberId: 'm-pat', label: 'Pat Doyle' }]);

    expect(text).toBe('Own logins: link (1)\n    ⇄ Pat Doyle');
  });
});
