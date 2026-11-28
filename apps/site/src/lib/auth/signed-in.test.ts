import { describe, expect, it } from 'vitest';
import { whoIsSignedIn } from './signed-in';

const user = { id: 'auth-id', email: 'mary@example.com' };
const login = {
  id: 'login-id',
  name: 'Mary Kelly',
  role: 'admin' as const,
  registersRunners: false,
  opensEmergencyContacts: false,
};
const household = { id: 'household-id', display_name: 'Kellys' };

describe('whoIsSignedIn', () => {
  it('hands a page the user, login and household the middleware already looked up', () => {
    const who = whoIsSignedIn({ user, login, household });

    expect(who).toEqual({ user, login, household });
  });

  it('fails loudly on a page the middleware does not gate, instead of rendering as nobody', () => {
    expect(() => whoIsSignedIn({})).toThrow('whoIsSignedIn() was used on a page the middleware does not gate');
  });
});
