import { describe, expect, it } from 'vitest';
import { holdsFromAccessToken, opensEmergencyContacts, roleClaimIsMissing } from './registrar';

function tokenCarrying(claims: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(claims), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `header.${payload}.signature`;
}

describe('holdsFromAccessToken', () => {
  it('reads the role and both flags', () => {
    const holds = holdsFromAccessToken(tokenCarrying({ app_role: 'admin', registrar: true, emergency_contacts: true }));

    expect(holds).toEqual({ role: 'admin', registersRunners: true, opensEmergencyContacts: true });
  });

  it('reads a member holding neither flag', () => {
    const holds = holdsFromAccessToken(tokenCarrying({ app_role: 'member', registrar: false, emergency_contacts: false }));

    expect(holds).toEqual({ role: 'member', registersRunners: false, opensEmergencyContacts: false });
  });

  it('reads a token from before the flag as a member who registers', () => {
    const holds = holdsFromAccessToken(tokenCarrying({ app_role: 'registrar' }));

    expect(holds).toEqual({ role: 'member', registersRunners: true, opensEmergencyContacts: false });
  });

  it('ignores the reserved role claim, which is never a club role', () => {
    expect(holdsFromAccessToken(tokenCarrying({ role: 'authenticated' }))).toBeUndefined();
  });

  it('reads app_role even when the reserved claim is there too', () => {
    const holds = holdsFromAccessToken(tokenCarrying({ role: 'authenticated', app_role: 'superuser' }));

    expect(holds?.role).toBe('superuser');
  });

  it('draws nothing for a role it does not know', () => {
    expect(holdsFromAccessToken(tokenCarrying({ app_role: 'treasurer' }))).toBeUndefined();
    expect(holdsFromAccessToken(tokenCarrying({ app_role: 'none' }))).toBeUndefined();
  });

  it('draws nothing for a token with no claims or no token at all', () => {
    expect(holdsFromAccessToken(tokenCarrying({ sub: 'abc' }))).toBeUndefined();
    expect(holdsFromAccessToken('not-a-jwt')).toBeUndefined();
    expect(holdsFromAccessToken('header.{nonsense}.signature')).toBeUndefined();
    expect(holdsFromAccessToken(null)).toBeUndefined();
    expect(holdsFromAccessToken(undefined)).toBeUndefined();
  });

  it('reads a payload carrying non-ASCII characters', () => {
    const holds = holdsFromAccessToken(tokenCarrying({ app_role: 'member', name: 'Róisín Ó Ceallaigh' }));

    expect(holds?.role).toBe('member');
  });
});

describe('roleClaimIsMissing', () => {
  it('notices a token with no club role at all, which is the access-token hook not running', () => {
    expect(roleClaimIsMissing(tokenCarrying({ sub: 'user', email: 'a@example.com' }))).toBe(true);
  });

  it('takes a member at their word, because the hook ran and said so', () => {
    expect(roleClaimIsMissing(tokenCarrying({ sub: 'user', app_role: 'member' }))).toBe(false);
  });

  it("takes the hook's 'none' at its word too: the hook ran and found no household", () => {
    expect(roleClaimIsMissing(tokenCarrying({ sub: 'user', app_role: 'none' }))).toBe(false);
  });

  it('says nothing about a token it cannot read', () => {
    expect(roleClaimIsMissing('not-a-token')).toBe(false);
    expect(roleClaimIsMissing(undefined)).toBe(false);
  });
});

describe('opensEmergencyContacts', () => {
  it('reads the emergency_contacts claim', () => {
    expect(opensEmergencyContacts(tokenCarrying({ app_role: 'member', emergency_contacts: true }))).toBe(true);
  });

  it('is false when the claim says so, or is missing', () => {
    expect(opensEmergencyContacts(tokenCarrying({ app_role: 'admin', emergency_contacts: false }))).toBe(false);
    expect(opensEmergencyContacts(tokenCarrying({ app_role: 'admin' }))).toBe(false);
  });

  it('is false for an unreadable token', () => {
    expect(opensEmergencyContacts('not-a-token')).toBe(false);
  });
});
