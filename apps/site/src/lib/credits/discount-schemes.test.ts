import { describe, expect, it } from 'vitest';
import {
  AFTER_CHOICES,
  BUY_CHOICES,
  comparisonRows,
  DEFAULT_BUY_GET_FREE,
  COUNTED_FOR_CHOICES,
  DEFAULT_PERIOD_DISCOUNT,
  eachMembersSessionsAWeek,
  FREE_CHOICES,
  PERCENT_OFF_CHOICES,
  PERIOD_CHOICES,
  describeBuyGetFree,
  describeMembers,
  describePeriodDiscount,
  describeSeasonCost,
  readBuyGetFree,
  readPeriodDiscount,
  SEASON_WEEKS,
  seasonCostUnderBuyGetFree,
  seasonCostUnderPeriodDiscount,
  sessionsPaidForUnderCountdown,
} from './discount-schemes';

describe('the season', () => {
  it('is 40 training weeks', () => {
    expect(SEASON_WEEKS).toBe(40);
  });
});

describe('seasonCostUnderBuyGetFree', () => {
  it('takes the free share off every session', () => {
    expect(seasonCostUnderBuyGetFree(240, { buy: 5, free: 1 })).toBe(40_000);
  });

  it('saves the same share when the last card is part filled', () => {
    expect(seasonCostUnderBuyGetFree(40, { buy: 5, free: 1 })).toBe(6_667);
  });

  it('charges for everything when nothing is free', () => {
    expect(seasonCostUnderBuyGetFree(45, { buy: 5, free: 0 })).toBe(9_000);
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

describe('eachMembersSessionsAWeek', () => {
  it('counts a household as members training twice a week, the last once if odd', () => {
    expect(eachMembersSessionsAWeek(1)).toEqual([1]);
    expect(eachMembersSessionsAWeek(3)).toEqual([2, 1]);
    expect(eachMembersSessionsAWeek(6)).toEqual([2, 2, 2]);
  });
});

describe('seasonCostUnderPeriodDiscount', () => {
  const monthlyForTheHousehold = { after: 8, period: 'month', per: 'household' } as const;
  const weeklyForEachMember = { after: 1, period: 'week', per: 'member' } as const;

  it('charges nothing past the threshold when the discount is everything', () => {
    expect(seasonCostUnderPeriodDiscount(6, { ...monthlyForTheHousehold, percentOff: 100 })).toBe(16_000);
  });

  it('charges half for every session past the threshold at half price', () => {
    expect(seasonCostUnderPeriodDiscount(6, { ...monthlyForTheHousehold, percentOff: 50 })).toBe(32_000);
  });

  it('charges in full up to the threshold', () => {
    expect(seasonCostUnderPeriodDiscount(2, { ...monthlyForTheHousehold, percentOff: 100 })).toBe(16_000);
  });

  it('leaves a household under the threshold at full price', () => {
    expect(seasonCostUnderPeriodDiscount(1, { ...monthlyForTheHousehold, percentOff: 100 })).toBe(8_000);
  });

  it('counts the threshold each week', () => {
    expect(seasonCostUnderPeriodDiscount(3, { after: 1, period: 'week', per: 'household', percentOff: 50 })).toBe(
      16_000,
    );
  });

  it('counts the threshold for each member on their own', () => {
    expect(seasonCostUnderPeriodDiscount(2, { ...weeklyForEachMember, percentOff: 50 })).toBe(12_000);
    expect(seasonCostUnderPeriodDiscount(3, { ...weeklyForEachMember, percentOff: 50 })).toBe(20_000);
    expect(seasonCostUnderPeriodDiscount(6, { ...weeklyForEachMember, percentOff: 50 })).toBe(36_000);
  });
});

describe('comparisonRows', () => {
  it('has a row for each number of sessions a week', () => {
    const rows = comparisonRows({ buy: 5, free: 1 }, DEFAULT_PERIOD_DISCOUNT);

    expect(rows.map((row) => row.sessionsAWeek)).toEqual([1, 2, 3, 4, 6]);
  });

  it('gives each scheme its cost and what it saves on today', () => {
    const rows = comparisonRows({ buy: 5, free: 1 }, DEFAULT_PERIOD_DISCOUNT);

    expect(rows[4]).toEqual({
      sessionsAWeek: 6,
      eachMembersSessionsAWeek: [2, 2, 2],
      sessionsASeason: 240,
      today: { pence: 48_000, savingPercent: 0 },
      buyGetFree: { pence: 40_000, savingPercent: 17 },
      periodDiscount: { pence: 16_000, savingPercent: 67 },
      countdown: { pence: 37_400, savingPercent: 22 },
    });
  });

  it('leaves out a scheme that could not be read', () => {
    const rows = comparisonRows(undefined, undefined);

    expect(rows[0].buyGetFree).toBeUndefined();
    expect(rows[0].periodDiscount).toBeUndefined();
  });
});

describe('the choices offered', () => {
  it('include the defaults', () => {
    expect(BUY_CHOICES).toContain(DEFAULT_BUY_GET_FREE.buy);
    expect(FREE_CHOICES).toContain(DEFAULT_BUY_GET_FREE.free);
    expect(AFTER_CHOICES).toContain(DEFAULT_PERIOD_DISCOUNT.after);
    expect(PERIOD_CHOICES).toContain(DEFAULT_PERIOD_DISCOUNT.period);
    expect(COUNTED_FOR_CHOICES).toContain(DEFAULT_PERIOD_DISCOUNT.per);
    expect(PERCENT_OFF_CHOICES).toContain(DEFAULT_PERIOD_DISCOUNT.percentOff);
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

describe('readPeriodDiscount', () => {
  it('reads the figures and the choices', () => {
    expect(readPeriodDiscount('1', 'week', 'member', '50')).toEqual({
      after: 1,
      period: 'week',
      per: 'member',
      percentOff: 50,
    });
  });

  it('refuses more than everything off', () => {
    expect(readPeriodDiscount('8', 'month', 'household', '101')).toBeUndefined();
  });

  it('refuses a blank', () => {
    expect(readPeriodDiscount('', 'month', 'household', '50')).toBeUndefined();
  });

  it('refuses a period or a count it does not know', () => {
    expect(readPeriodDiscount('8', 'year', 'household', '50')).toBeUndefined();
    expect(readPeriodDiscount('8', 'month', 'squad', '50')).toBeUndefined();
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
    expect(describePeriodDiscount(DEFAULT_PERIOD_DISCOUNT)).toBe('After 8 a month per household, free');
    expect(describePeriodDiscount({ after: 1, period: 'week', per: 'member', percentOff: 50 })).toBe(
      'After 1 a week per member, 50% off',
    );
  });

  it('says how many members a household is counted as', () => {
    expect(describeMembers([2])).toBe('1 member');
    expect(describeMembers([2, 1])).toBe('2 members, 2 + 1');
  });
});
