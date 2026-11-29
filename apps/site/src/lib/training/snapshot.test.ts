import { describe, expect, it } from 'vitest';
import { newSessionParts } from './snapshot';

const lastNight = { inGroup: ['m-aoife'], attendedBefore: ['m-cian'] };

describe('newSessionParts', () => {
  it('starts with nobody here and no money taken', () => {
    const parts = newSessionParts(lastNight, true);

    expect(parts).toEqual({
      inGroup: ['m-aoife'],
      attendedBefore: ['m-cian'],
      here: new Map(),
      guestsHere: new Map(),
      guestPayments: [],
      memberCash: new Map(),
      cash: [],
    });
  });

  it('keeps the Usuals only for the same squad', () => {
    const parts = newSessionParts(lastNight, false);

    expect(parts.inGroup).toEqual([]);
    expect(parts.attendedBefore).toEqual([]);
  });
});
