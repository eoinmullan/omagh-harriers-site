import { describe, expect, it } from 'vitest';
import { answerSaysForget, isLoginId, stillOpensEmergencyContacts } from './still-held';

const holder = { is_active: true, opens_emergency_contacts: true, household: { is_active: true } };

describe('stillOpensEmergencyContacts', () => {
  it('says yes for an active login holding the flag', () => {
    expect(stillOpensEmergencyContacts(holder)).toBe(true);
  });

  it('says no once the login is stopped', () => {
    expect(stillOpensEmergencyContacts({ ...holder, is_active: false })).toBe(false);
  });

  it('says no once the flag is taken away', () => {
    expect(stillOpensEmergencyContacts({ ...holder, opens_emergency_contacts: false })).toBe(false);
  });

  it('says no once the household has lapsed', () => {
    expect(stillOpensEmergencyContacts({ ...holder, household: { is_active: false } })).toBe(false);
  });

  it('says no for a login that no longer exists', () => {
    expect(stillOpensEmergencyContacts(null)).toBe(false);
  });
});

describe('answerSaysForget', () => {
  it('forgets on a clear no', () => {
    expect(answerSaysForget({ held: false })).toBe(true);
  });

  it('keeps the copy on a yes, a garbled answer or none', () => {
    expect(answerSaysForget({ held: true })).toBe(false);
    expect(answerSaysForget({})).toBe(false);
    expect(answerSaysForget(null)).toBe(false);
    expect(answerSaysForget('no')).toBe(false);
  });
});

describe('isLoginId', () => {
  it('accepts a uuid and nothing else', () => {
    expect(isLoginId('53625acf-4fd4-40f2-80a8-e8596a598f2e')).toBe(true);
    expect(isLoginId('not-an-id')).toBe(false);
    expect(isLoginId(42)).toBe(false);
  });
});
