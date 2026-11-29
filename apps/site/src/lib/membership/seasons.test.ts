import { describe, expect, it } from 'vitest';
import { SEASONS, seasonOnSale } from './seasons';

describe('SEASONS', () => {
  it('runs a year at a time, oldest first, with no gaps', () => {
    const steps = SEASONS.slice(1).map((season, index) => season - SEASONS[index]);

    expect(steps.every((step) => step === 1)).toBe(true);
  });

  it('starts with 2026, the first season the site records', () => {
    expect(SEASONS[0]).toBe(2026);
  });
});

describe('seasonOnSale', () => {
  it('is the newest season', () => {
    expect(seasonOnSale([2026, 2027, 2028])).toBe(2028);
  });
});
