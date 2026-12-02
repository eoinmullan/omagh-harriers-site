import { describe, expect, it } from 'vitest';
import {
  associateToOffer,
  askTheSuperusers,
  isOnePersons,
  loginName,
  needsALoginOfTheirOwn,
  planAssociateLogin,
  planNewLogin,
  planWhose,
  theirLoginIsStopped,
  whoseLogin,
} from './whose';

const HOUSEHOLD = 'household-id';
const AOIFE = 'aoife-id';
const NIALL = 'niall-id';

function whoseRequest(overrides: Partial<Parameters<typeof planWhose>[0]> = {}) {
  return {
    choice: AOIFE,
    personName: '',
    associateId: '',
    associatesFree: ['a-pat'],
    householdMemberIds: [AOIFE, NIALL],
    membersWithAnotherLogin: [],
    holdsAccess: false,
    ...overrides,
  };
}

function newLoginRequest(overrides: Partial<Parameters<typeof planNewLogin>[0]> = {}) {
  return {
    householdId: HOUSEHOLD,
    email: ' Aoife.Kelly@Work.com ',
    choice: AOIFE,
    personName: '',
    associateId: '',
    associatesFree: ['a-pat'],
    householdMemberIds: [AOIFE, NIALL],
    membersWithALogin: [],
    ...overrides,
  };
}

describe('whoseLogin', () => {
  it('names the member', () => {
    expect(whoseLogin({ member_id: AOIFE, associate_id: null })).toEqual({ kind: 'member', memberId: AOIFE });
  });

  it('names somebody who is not a member', () => {
    expect(whoseLogin({ member_id: null, associate_id: 'a-pat', associate: { name: 'Pat Doyle' } })).toEqual({
      kind: 'person',
      associateId: 'a-pat',
      name: 'Pat Doyle',
    });
  });

  it('calls a login with neither shared', () => {
    expect(whoseLogin({ member_id: null, associate_id: null })).toEqual({ kind: 'shared' });
    expect(isOnePersons({ member_id: null, associate_id: null })).toBe(false);
  });
});

describe('loginName', () => {
  it('names the person whose login it is', () => {
    const name = loginName({ associate: null, member: { first_name: 'Aoife', surname: 'Kelly' }, household: { display_name: 'Kellys' } });

    expect(name).toBe('Aoife Kelly');
  });

  it('names somebody who is not a member by their own name', () => {
    expect(loginName({ associate: { name: 'Pat Doyle' }, member: null, household: { display_name: 'Pat Doyle' } })).toBe('Pat Doyle');
  });

  it('names the household for a shared login', () => {
    expect(loginName({ associate: null, member: null, household: { display_name: 'Kellys' } })).toBe('Kellys');
  });

  it('says somebody when there is nothing to name', () => {
    expect(loginName(null)).toBe('Somebody');
  });
});

describe('askTheSuperusers', () => {
  it('names one', () => {
    expect(askTheSuperusers(['Eoin Mullan'])).toBe('Ask Eoin Mullan');
  });

  it('names several, the last after or', () => {
    expect(askTheSuperusers(['A Bee', 'C Dee', 'E Eff'])).toBe('Ask A Bee, C Dee or E Eff');
  });

  it('still says something with nobody to name', () => {
    expect(askTheSuperusers([])).toBe('Ask whoever looks after the site');
  });
});

describe('needsALoginOfTheirOwn', () => {
  it('says why and who to ask, without the word superuser', () => {
    const sentence = needsALoginOfTheirOwn({ first_name: 'Aoife', surname: 'Kelly' }, ['Eoin Mullan']);

    expect(sentence).toBe(
      "Aoife Kelly signs in with the account's shared email, so can't be given access yet. Ask Eoin Mullan to add a login just for Aoife.",
    );
  });
});

describe('theirLoginIsStopped', () => {
  it("says their own login can't sign in, not that they share an email", () => {
    const sentence = theirLoginIsStopped({ first_name: 'Aoife', surname: 'Kelly' }, ['Eoin Mullan']);

    expect(sentence).toBe(
      "Aoife Kelly's own login can't sign in at the moment, so their access can't be changed. Ask Eoin Mullan if it should sign in again.",
    );
  });
});

describe('planWhose', () => {
  it('links the login to a member of the household', () => {
    expect(planWhose(whoseRequest())).toEqual({ member_id: AOIFE, associate: null });
  });

  it('names somebody who is not a member, tidied', () => {
    expect(planWhose(whoseRequest({ choice: 'person', personName: '  Pat   Doyle ' }))).toEqual({
      member_id: null,
      associate: { name: 'Pat Doyle' },
    });
  });

  it('gives it to an associate already on file', () => {
    expect(planWhose(whoseRequest({ choice: 'person', associateId: 'a-pat' }))).toEqual({
      member_id: null,
      associate: { id: 'a-pat' },
    });
  });

  it('refuses an associate who already has a login of their own', () => {
    expect(planWhose(whoseRequest({ choice: 'person', associateId: 'a-mary' }))).toEqual({
      problem: 'That associate already has a login of their own.',
    });
  });

  it('asks for the name of somebody who is not a member', () => {
    expect(planWhose(whoseRequest({ choice: 'person', personName: ' ' }))).toEqual({ problem: 'Say whose login it is.' });
  });

  it('makes it shared again', () => {
    expect(planWhose(whoseRequest({ choice: 'shared' }))).toEqual({ member_id: null, associate: null });
  });

  it('refuses to make it shared while it holds access', () => {
    expect(planWhose(whoseRequest({ choice: 'shared', holdsAccess: true }))).toEqual({
      problem: 'Take away its access first. A shared login holds none.',
    });
  });

  it('refuses a member from another household', () => {
    expect(planWhose(whoseRequest({ choice: 'someone-else' }))).toEqual({ problem: expect.stringContaining('Choose a member') });
  });

  it('refuses a member who already has a login of their own', () => {
    expect(planWhose(whoseRequest({ membersWithAnotherLogin: [AOIFE] }))).toEqual({
      problem: 'That member already has a login of their own.',
    });
  });
});

describe('planAssociateLogin', () => {
  it('adds a login on a new account of their own', () => {
    expect(planAssociateLogin({ email: ' Pat@Example.com ', account: '', accountIds: [HOUSEHOLD] })).toEqual({
      email: 'pat@example.com',
      accountId: null,
    });
  });

  it('adds one on an account already on file', () => {
    expect(planAssociateLogin({ email: 'pat@example.com', account: HOUSEHOLD, accountIds: [HOUSEHOLD] })).toEqual({
      email: 'pat@example.com',
      accountId: HOUSEHOLD,
    });
  });

  it('refuses an account that is not on file', () => {
    expect(planAssociateLogin({ email: 'pat@example.com', account: 'gone', accountIds: [HOUSEHOLD] })).toEqual({
      problem: 'Choose an account, or a new one of their own.',
    });
  });

  it('asks for an email', () => {
    expect(planAssociateLogin({ email: 'pat', account: '', accountIds: [] })).toEqual({
      problem: 'Enter the email address they’ll sign in with.',
    });
  });
});

describe('planNewLogin', () => {
  it('adds a login for a member, the email tidied', () => {
    expect(planNewLogin(newLoginRequest())).toEqual({
      insert: { principal_id: HOUSEHOLD, email: 'aoife.kelly@work.com', source: 'manual', member_id: AOIFE },
      associate: null,
    });
  });

  it('adds one for somebody who is not a member', () => {
    const plan = planNewLogin(newLoginRequest({ choice: 'person', personName: 'Pat Doyle' }));

    expect(plan).toEqual({ insert: expect.objectContaining({ member_id: null }), associate: { name: 'Pat Doyle' } });
  });

  it('refuses something that is not an email', () => {
    expect(planNewLogin(newLoginRequest({ email: 'aoife' }))).toEqual({ problem: expect.stringContaining('email address') });
  });

  it('refuses a shared added login', () => {
    expect(planNewLogin(newLoginRequest({ choice: 'shared' }))).toEqual({ problem: expect.stringContaining('one person') });
  });

  it('refuses a member who already has one', () => {
    expect(planNewLogin(newLoginRequest({ membersWithALogin: [AOIFE] }))).toEqual({
      problem: 'That member already has a login of their own.',
    });
  });
});

describe('associateToOffer', () => {
  const shared = { id: 'l-kelly', source: 'klubfunder', is_active: true, member_id: null, associate_id: null };
  const children = [
    { first_name: 'Ciara', surname: 'Kelly', is_active: true },
    { first_name: 'Sean', surname: 'Kelly', is_active: true },
  ];

  it("offers the holder of a parent's account", () => {
    expect(associateToOffer('Mary Kelly', [shared], children)).toEqual({ loginId: 'l-kelly', name: 'Mary Kelly' });
  });

  it('offers nobody when the account is named after one of its members', () => {
    expect(associateToOffer('Ciara Kelly', [shared], children)).toBeUndefined();
  });

  it('offers nobody once the login is one person’s, or stopped', () => {
    expect(associateToOffer('Mary Kelly', [{ ...shared, associate_id: 'a-mary' }], children)).toBeUndefined();
    expect(associateToOffer('Mary Kelly', [{ ...shared, is_active: false }], children)).toBeUndefined();
  });

  it('only names the Klubfunder login, not one the superuser added', () => {
    expect(associateToOffer('Mary Kelly', [{ ...shared, source: 'manual' }], children)).toBeUndefined();
  });

  it('offers the associate already on file by that name, rather than a second one', () => {
    const onFile = [
      { id: 'a-pat', name: 'Pat Doyle' },
      { id: 'a-mary', name: 'mary  kelly' },
    ];

    expect(associateToOffer('Mary Kelly', [shared], children, onFile)).toEqual({
      loginId: 'l-kelly',
      name: 'mary  kelly',
      associateId: 'a-mary',
    });
  });
});
