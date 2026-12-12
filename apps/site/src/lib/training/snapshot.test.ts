import { describe, expect, it } from 'vitest';
import { isRegistrarSnapshot, newSessionParts, SNAPSHOT_KEPT_MS, staleSnapshots } from './snapshot';

const lastNight = { inGroup: ['m-aoife'], attendedBefore: ['m-cian'], recentCoaches: ['c-mary'] };

describe('newSessionParts', () => {
  it('starts with nobody here, no money taken and no coach', () => {
    const parts = newSessionParts(lastNight, true);

    expect(parts).toEqual({
      inGroup: ['m-aoife'],
      attendedBefore: ['m-cian'],
      here: new Map(),
      guestsHere: new Map(),
      guestPayments: [],
      memberCash: new Map(),
      cash: [],
      cashElsewhereToday: [],
      coachesTonight: [],
      recentCoaches: ['c-mary'],
    });
  });

  it("keeps the Usuals and recent coaches only for the same squad", () => {
    const parts = newSessionParts(lastNight, false);

    expect(parts.inGroup).toEqual([]);
    expect(parts.attendedBefore).toEqual([]);
    expect(parts.recentCoaches).toEqual([]);
  });
});

describe('staleSnapshots', () => {
  const now = Date.parse('2026-12-04T19:00:00Z');
  const saved = (ageMs: number) => ({ data: {}, savedAt: now - ageMs });

  it('forgets a night and a day’s list saved more than two days ago', () => {
    const stale = staleSnapshots(
      [
        ['night:s-old', saved(SNAPSHOT_KEPT_MS + 1)],
        ['tonight:2026-12-01', saved(SNAPSHOT_KEPT_MS + 1)],
        ['night:s-recent', saved(SNAPSHOT_KEPT_MS)],
      ],
      now,
    );

    expect(stale).toEqual(['night:s-old', 'tonight:2026-12-01']);
  });

  it('keeps the last night for each squad, the squads and the login, however old', () => {
    const stale = staleSnapshots(
      [
        ['squad-night:g-1', saved(30 * SNAPSHOT_KEPT_MS)],
        ['latest-night', saved(30 * SNAPSHOT_KEPT_MS)],
        ['squads', saved(30 * SNAPSHOT_KEPT_MS)],
        ['actor:u-1', saved(30 * SNAPSHOT_KEPT_MS)],
        ['emergency-contacts', saved(30 * SNAPSHOT_KEPT_MS)],
      ],
      now,
    );

    expect(stale).toEqual([]);
  });

  it('forgets a night with no saved time', () => {
    const stale = staleSnapshots([['night:s-1', { data: {} }]], now);

    expect(stale).toEqual(['night:s-1']);
  });
});

describe('isRegistrarSnapshot', () => {
  it.each(['squads', 'actor:u-1', 'tonight:2026-12-04', 'night:s-1', 'squad-night:g-1', 'latest-night'])('claims %s', (key) => {
    expect(isRegistrarSnapshot(key)).toBe(true);
  });

  it('leaves Emergency contacts’ copy alone', () => {
    expect(isRegistrarSnapshot('emergency-contacts')).toBe(false);
  });
});
