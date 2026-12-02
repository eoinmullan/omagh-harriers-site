import { describe, expect, it } from 'vitest';
import { fakeAdminClient } from '../testing/fake-admin-client';
import { saveSessionCoaches, setCoach } from './coach-page';

describe('setCoach', () => {
  it('marks a member as a coach with a row of their own', async () => {
    const fake = fakeAdminClient();

    await setCoach(fake.client, { member_id: 'm-1' }, true);

    expect(fake.writesTo('coaches')).toEqual([{ table: 'coaches', op: 'insert', payload: { member_id: 'm-1' }, filters: [] }]);
  });

  it('keeps the row when coaching is taken away, so the sessions they coached keep their name', async () => {
    const fake = fakeAdminClient((call) => (call.op === 'select' ? { data: { id: 'c-1', is_active: true } } : {}));

    await setCoach(fake.client, { associate_id: 'a-1' }, false);

    expect(fake.writesTo('coaches')).toEqual([
      { table: 'coaches', op: 'update', payload: { is_active: false }, filters: [['id', 'c-1']] },
    ]);
  });

  it('writes nothing to take away coaching from somebody who never had it', async () => {
    const fake = fakeAdminClient();

    await setCoach(fake.client, { associate_id: 'a-1' }, false);

    expect(fake.writesTo('coaches')).toEqual([]);
  });
});

describe('saveSessionCoaches', () => {
  it('adds and removes in the admin’s name', async () => {
    const fake = fakeAdminClient();

    await saveSessionCoaches(fake.client, 's-1', { add: ['c-pat'], remove: ['c-sean'] }, 'l-admin');

    expect(fake.writesTo('session_coaches').map((call) => [call.op, call.payload, call.filters])).toEqual([
      ['upsert', [{ session_id: 's-1', coach_id: 'c-pat', recorded_by: 'l-admin' }], []],
      ['delete', undefined, [['session_id', 's-1'], ['coach_id', ['c-sean']]]],
    ]);
  });

  it('stops at the first refusal', async () => {
    const fake = fakeAdminClient((call) => (call.op === 'upsert' ? { error: { message: 'refused' } } : {}));

    const failed = await saveSessionCoaches(fake.client, 's-1', { add: ['c-pat'], remove: ['c-sean'] }, 'l-admin');

    expect(failed).toBe('refused');
    expect(fake.writesTo('session_coaches').map((call) => call.op)).toEqual(['upsert']);
  });
});
