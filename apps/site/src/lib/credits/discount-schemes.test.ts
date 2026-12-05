import { describe, expect, it } from 'vitest';
import {
  AFTER_CHOICES,
  BUY_CHOICES,
  comparisonRows,
  DEFAULT_BUY_GET_FREE,
  DEFAULT_MONTHLY_DISCOUNT,
  FREE_CHOICES,
  PERCENT_OFF_CHOICES,
  describeBuyGetFree,
  describeMonthlyDiscount,
  describeSeasonCost,
  readBuyGetFree,
  readMonthlyDiscount,
  SEASON_WEEKS,
  seasonCostUnderMonthlyDiscount,
  sessionsPaidForUnderBuyGetFree,
  sessionsPaidForUnderCountdown,
} from './discount-schemes';

describe('the season', () => {
  it('is 40 training weeks', () => {
    expect(SEASON_WEEKS).toBe(40);
  });
});

describe('sessionsPaidForUnderBuyGetFree', () => {
  it('gives the sixth free after five paid for', () => {
    expect(sessionsPaidForUnderBuyGetFree(6, { buy: 5, free: 1 })).toBe(5);
    expect(sessionsPaidForUnderBuyGetFree(45, { buy: 5, free: 1 })).toBe(38);
  });

  it('charges for a part-filled card', () => {
    expect(sessionsPaidForUnderBuyGetFree(4, { buy: 5, free: 1 })).toBe(4);
  });

  it('gives several free at once', () => {
    expect(sessionsPaidForUnderBuyGetFree(12, { buy: 4, free: 2 })).toBe(8);
  });

  it('charges for everything when nothing is free', () => {
    expect(sessionsPaidForUnderBuyGetFree(45, { buy: 5, free: 0 })).toBe(45);
  });
});

describe('sessionsPaidForUnderCountdown', () => {
  it('gives the eleventh free after the first card of ten', () => {
    expect(sessionsPaidForUnderCountdown(10)).toBe(10);
    expect(sessionsPaidForUnderCountdown(11)).toBe(10);
  });

  it('makes each card one stamp shorter', () => {
    expect(sessionsPaidForUnderCountdown(21)).toBe(19);
  });

  it('stays at three stamps once it gets there', () => {
    expect(sessionsPaidForUnderCountdown(56)).toBe(49);
    expect(sessionsPaidForUnderCountdown(60)).toBe(52);
  });

  it('matches the figures given to the committee', () => {
    expect(sessionsPaidForUnderCountdown(45)).toBe(40);
    expect(sessionsPaidForUnderCountdown(270)).toBe(210);
  });
});

describe('seasonCostUnderMonthlyDiscount', () => {
  it('charges nothing past the threshold when the discount is everything', () => {
    expect(seasonCostUnderMonthlyDiscount(6, { after: 8, percentOff: 100 })).toBe(16_000);
  });

  it('charges half for every session past the threshold at half price', () => {
    expect(seasonCostUnderMonthlyDiscount(6, { after: 8, percentOff: 50 })).toBe(32_000);
  });

  it('charges in full up to the threshold', () => {
    expect(seasonCostUnderMonthlyDiscount(2, { after: 8, percentOff: 100 })).toBe(16_000);
  });

  it('leaves a household under the threshold at full price', () => {
    expect(seasonCostUnderMonthlyDiscount(1, { after: 8, percentOff: 100 })).toBe(8_000);
  });
});

describe('comparisonRows', () => {
  it('has a row for each number of sessions a week', () => {
    const rows = comparisonRows({ buy: 5, free: 1 }, { after: 8, percentOff: 100 });

    expect(rows.map((row) => row.sessionsAWeek)).toEqual([1, 2, 3, 4, 6]);
  });

  it('gives each scheme its cost and what it saves on today', () => {
    const rows = comparisonRows({ buy: 5, free: 1 }, { after: 8, percentOff: 100 });

    expect(rows[4]).toEqual({
      sessionsAWeek: 6,
      sessionsASeason: 240,
      today: { pence: 48_000, savingPercent: 0 },
      buyGetFree: { pence: 40_000, savingPercent: 17 },
      monthly: { pence: 16_000, savingPercent: 67 },
      countdown: { pence: 37_400, savingPercent: 22 },
    });
  });

  it('leaves out a scheme that could not be read', () => {
    const rows = comparisonRows(undefined, undefined);

    expect(rows[0].buyGetFree).toBeUndefined();
    expect(rows[0].monthly).toBeUndefined();
  });
});

describe('the choices offered', () => {
  it('include the defaults', () => {
    expect(BUY_CHOICES).toContain(DEFAULT_BUY_GET_FREE.buy);
    expect(FREE_CHOICES).toContain(DEFAULT_BUY_GET_FREE.free);
    expect(AFTER_CHOICES).toContain(DEFAULT_MONTHLY_DISCOUNT.after);
    expect(PERCENT_OFF_CHOICES).toContain(DEFAULT_MONTHLY_DISCOUNT.percentOff);
  });

  it('run in whole numbers between their ends', () => {
    expect(FREE_CHOICES).toEqual([1, 2, 3]);
    expect(BUY_CHOICES[0]).toBe(2);
    expect(BUY_CHOICES[BUY_CHOICES.length - 1]).toBe(12);
  });
});

describe('readBuyGetFree', () => {
  it('reads whole numbers', () => {
    expect(readBuyGetFree(' 5 ', '1')).toEqual({ buy: 5, free: 1 });
  });

  it('refuses buying nothing, fractions and blanks', () => {
    expect(readBuyGetFree('0', '1')).toBeUndefined();
    expect(readBuyGetFree('5.5', '1')).toBeUndefined();
    expect(readBuyGetFree('5', '')).toBeUndefined();
  });
});

describe('readMonthlyDiscount', () => {
  it('reads whole numbers', () => {
    expect(readMonthlyDiscount('8', '50')).toEqual({ after: 8, percentOff: 50 });
  });

  it('refuses more than everything off', () => {
    expect(readMonthlyDiscount('8', '101')).toBeUndefined();
  });

  it('refuses a blank', () => {
    expect(readMonthlyDiscount('', '50')).toBeUndefined();
  });
});

describe('describing', () => {
  it('gives the cost with the saving in brackets', () => {
    expect(describeSeasonCost({ pence: 15_000, savingPercent: 17 })).toBe('£150 (17%)');
  });

  it('marks a cost that could not be worked out', () => {
    expect(describeSeasonCost(undefined)).toBe('—');
  });

  it('names the schemes from their figures', () => {
    expect(describeBuyGetFree({ buy: 5, free: 1 })).toBe('Buy 5, get 1 free');
    expect(describeMonthlyDiscount({ after: 8, percentOff: 100 })).toBe('After 8 a month, free');
    expect(describeMonthlyDiscount({ after: 8, percentOff: 50 })).toBe('After 8 a month, 50% off');
  });
});
