import { describe, expect, it } from 'vitest';
import { fakeAdminClient, type Call } from '../testing/fake-admin-client';
import { addAssociateLogin, addLogin, setWhose } from './associate-login';

const refused = { error: { message: 'refused' } };
const fails = (table: string, op: Call['op']) => (call: Call) =>
  call.table === table && call.op === op ? refused : call.table === 'associates' && call.op === 'insert' ? { data: { id: 'a-new' } } : {};

const loginRequest = (associate: Parameters<typeof addLogin>[1]['associate']) => ({
  id: 'l-1',
  insert: { principal_id: 'p-1', email: 'mary@example.com', source: 'manual' as const },
  associate,
});

describe('addLogin', () => {
  it('refuses an email that already signs in, before making anything', async () => {
    const fake = fakeAdminClient((call) => (call.table === 'logins' && call.op === 'select' ? { data: { id: 'l-other' } } : {}));

    const failed = await addLogin(fake.client, loginRequest(null));

    expect(failed).toBe('mary@example.com already signs in to an account.');
    expect(fake.createdUsers).toEqual([]);
  });

  it('undoes the associate it added and the sign-in it made when the login is refused', async () => {
    const fake = fakeAdminClient(fails('logins', 'insert'));

    const failed = await addLogin(fake.client, loginRequest({ name: 'Mary Kelly' }));

    expect(failed).toBe('refused');
    expect(fake.writesTo('associates').map((call) => call.op)).toEqual(['insert', 'delete']);
    expect(fake.deletedUsers).toEqual(['user-for-mary@example.com']);
  });

  it('leaves an associate on file and a sign-in it found when the login is refused', async () => {
    const fake = fakeAdminClient(fails('logins', 'insert'), { existing: { 'mary@example.com': 'u-earlier' } });

    await addLogin(fake.client, loginRequest({ id: 'a-mary' }));

    expect(fake.writesTo('associates')).toEqual([]);
    expect(fake.deletedUsers).toEqual([]);
  });

  it('undoes the sign-in it made when the new associate is refused', async () => {
    const fake = fakeAdminClient((call) => (call.table === 'associates' && call.op === 'insert' ? refused : {}));

    const failed = await addLogin(fake.client, loginRequest({ name: 'Mary Kelly' }));

    expect(failed).toBe('refused');
    expect(fake.deletedUsers).toEqual(['user-for-mary@example.com']);
    expect(fake.writesTo('logins')).toEqual([]);
  });
});

describe('addAssociateLogin', () => {
  const request = { id: 'l-1', associate: { id: 'a-mary', name: 'Mary Kelly' }, email: 'mary@example.com' };

  it('takes away the account of their own it made when the login fails', async () => {
    const fake = fakeAdminClient(fails('logins', 'insert'));

    await addAssociateLogin(fake.client, { ...request, accountId: null });

    expect(fake.writesTo('principals').map((call) => [call.op, call.filters])).toEqual([
      ['insert', []],
      ['delete', [['id', 'l-1']]],
    ]);
  });

  it('leaves an account already on file when the login fails', async () => {
    const fake = fakeAdminClient(fails('logins', 'insert'));

    await addAssociateLogin(fake.client, { ...request, accountId: 'p-kellys' });

    expect(fake.writesTo('principals')).toEqual([]);
  });
});

describe('setWhose', () => {
  it('takes away the associate it added when the login can’t be pointed at them', async () => {
    const fake = fakeAdminClient(fails('logins', 'update'));

    const failed = await setWhose(fake.client, { id: 'l-1' }, { member_id: null, associate: { name: 'Mary Kelly' } });

    expect(failed).toBe('refused');
    expect(fake.writesTo('associates').map((call) => call.op)).toEqual(['insert', 'delete']);
  });

  it('leaves an associate on file when the login can’t be pointed at them', async () => {
    const fake = fakeAdminClient(fails('logins', 'update'));

    await setWhose(fake.client, { id: 'l-1' }, { member_id: null, associate: { id: 'a-mary' } });

    expect(fake.writesTo('associates')).toEqual([]);
  });
});
