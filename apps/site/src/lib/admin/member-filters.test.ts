import { describe, expect, it } from 'vitest';
import { associateTags, guestTags, isNewThisSeason, memberTags, roleMenu, roleTagsOf } from './member-filters';

const member = {
  isActive: true,
  isJunior: false,
  standing: { kind: 'member', season: 2027 } as const,
  holds: null,
  coaches: false,
  trainsFree: false,
  inSquad: false,
  trainedRecently: false,
  needsAForm: false,
  hasEmergencyContact: true,
  newThisSeason: false,
};

describe('memberTags', () => {
  it('says what a plain paid-up adult member is, and nothing more', () => {
    expect(memberTags(member)).toEqual(['member', 'adult', 'paid-up']);
  });

  it('tags each status worth finding', () => {
    const tags = memberTags({
      ...member,
      isJunior: true,
      standing: { kind: 'due', season: 2027, graceEndsOn: undefined, inGrace: false },
      needsAForm: true,
      hasEmergencyContact: false,
      inSquad: true,
      trainedRecently: true,
      newThisSeason: true,
    });

    expect(tags).toEqual(['member', 'junior', 'renewal-due', 'no-safeguarding-form', 'no-emergency-contact', 'in-squad', 'trained-recently', 'new-this-season']);
  });

  it('tags a lapsed member as lapsed, not due', () => {
    expect(memberTags({ ...member, standing: { kind: 'lapsed', lastSeason: 2025 } })).toContain('lapsed');
  });

  it('tags a member whose renewal is due as not paid up', () => {
    expect(memberTags({ ...member, standing: { kind: 'due', season: 2027, graceEndsOn: undefined, inGrace: true } })).not.toContain('paid-up');
  });

  it('tags a coach who trains free with their roles', () => {
    expect(memberTags({ ...member, coaches: true, trainsFree: true })).toEqual(['member', 'adult', 'coach', 'any-role', 'trains-free', 'paid-up']);
  });

  it('tags somebody who has left with that alone', () => {
    expect(memberTags({ ...member, isActive: false, coaches: true, hasEmergencyContact: false })).toEqual(['left']);
  });
});

describe('roleTagsOf', () => {
  it('counts a superuser as an admin too', () => {
    expect(roleTagsOf({ role: 'superuser', registersRunners: false, opensEmergencyContacts: true }, false)).toEqual([
      'emergency',
      'admin',
      'superuser',
      'any-role',
    ]);
  });

  it('gives nobody without a role any role tag', () => {
    expect(roleTagsOf({ role: 'member', registersRunners: false, opensEmergencyContacts: false }, false)).toEqual([]);
  });
});

describe('associateTags', () => {
  it('tags an associate who coaches', () => {
    expect(associateTags({ isActive: true, holds: null, coaches: true })).toEqual(['associate', 'coach', 'any-role']);
  });

  it('tags one taken off the list as having left', () => {
    expect(associateTags({ isActive: false, holds: null, coaches: true })).toEqual(['left']);
  });
});

describe('guestTags', () => {
  it('tags an under-18 guest as a junior, with what they lack', () => {
    expect(guestTags({ under18: true, hasEmergencyContact: false, trainedRecently: true })).toEqual([
      'guest',
      'junior',
      'no-emergency-contact',
      'trained-recently',
    ]);
  });
});

describe('isNewThisSeason', () => {
  it('is new when the season on sale is their first', () => {
    expect(isNewThisSeason([2027], 2027)).toBe(true);
  });

  it('is not new with an earlier season, or none', () => {
    expect(isNewThisSeason([2026, 2027], 2027)).toBe(false);
    expect(isNewThisSeason([], 2027)).toBe(false);
  });
});

describe('roleMenu', () => {
  it('lists Superuser only for a superuser', () => {
    expect(roleMenu(false).options.map((option) => option.tag)).not.toContain('superuser');
    expect(roleMenu(true).options.map((option) => option.tag)).toContain('superuser');
  });
});
