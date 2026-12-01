import { describe, expect, it } from 'vitest';
import { newSessionParts } from './snapshot';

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
