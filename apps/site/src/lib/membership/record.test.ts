import { describe, expect, it } from 'vitest';
import { planGracePeriod, planSeasonRecord, seasonsToOffer, whyNotRemoveSeason } from './record';

describe('planSeasonRecord', () => {
  const request = { memberId: 'm-pat', season: '2027', held: [2026], recordedBy: 'login-1' };

  it('records a season by hand', () => {
    expect(planSeasonRecord(request)).toEqual({
      row: { member_id: 'm-pat', season: 2027, source: 'manual', recorded_by: 'login-1' },
    });
  });

  it('refuses a season the club has not sold', () => {
    expect(planSeasonRecord({ ...request, season: '2031' })).toEqual({
      problem: 'Choose one of the seasons the club has sold: 2026, 2027.',
    });
  });

  it('refuses a season already recorded', () => {
    expect(planSeasonRecord({ ...request, season: '2026' })).toEqual({ problem: '2026 is already recorded.' });
  });
});

describe('seasonsToOffer', () => {
  it('offers the seasons not yet held', () => {
    expect(seasonsToOffer([2026])).toEqual([2027]);
  });
});

describe('whyNotRemoveSeason', () => {
  it('lets a season recorded by hand be taken away', () => {
    expect(whyNotRemoveSeason({ source: 'manual' })).toBeNull();
  });

  it('keeps a season from Klubfunder', () => {
    expect(whyNotRemoveSeason({ source: 'klubfunder' })).toBe('That season came from Klubfunder, so it stays.');
  });
});

describe('planGracePeriod', () => {
  const now = new Date('2026-11-29T18:00:00Z');
  const request = { season: '2027', endsOn: '2027-02-28', updatedBy: 'login-1', now };

  it('sets the last day of the grace period', () => {
    expect(planGracePeriod(request)).toEqual({
      row: { season: 2027, grace_ends_on: '2027-02-28', updated_by: 'login-1', updated_at: '2026-11-29T18:00:00.000Z' },
    });
  });

  it('refuses a date outside the season', () => {
    expect(planGracePeriod({ ...request, endsOn: '2026-12-31' })).toEqual({
      problem: 'The grace period for 2027 has to end during 2027.',
    });
  });

  it('refuses a date that does not exist', () => {
    expect(planGracePeriod({ ...request, endsOn: '2027-02-30' })).toEqual({
      problem: 'Enter the last day of the grace period as a real date.',
    });
  });

  it('refuses the first season, which follows none', () => {
    expect(planGracePeriod({ ...request, season: '2026', endsOn: '2026-01-31' })).toEqual({
      problem: 'Choose a season that follows another.',
    });
  });
});
