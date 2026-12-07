import { cashLabel } from './cash-label';
import { DEFAULT_SESSION_PRICE_PENCE } from './ledger';

// Ways of making training cheaper for the households that pay the most, as
// the committee compares them on /training-discounts/calculator. Nothing charges by
// these yet. A season is 40 training weeks: ten months of four weeks.

export const SEASON_MONTHS_IN_WEEKS = [4, 4, 4, 4, 4, 4, 4, 4, 4, 4] as const;
export const SEASON_WEEKS = SEASON_MONTHS_IN_WEEKS.reduce((total, weeks) => total + weeks, 0);
export const SESSIONS_A_WEEK = [1, 2, 3, 4, 6] as const;
export const COUNTDOWN_CARDS = [10, 9, 8, 7, 6, 5, 4, 3] as const;

// No squad trains more than twice a week, so a household's sessions are
// counted as members training twice each, and the last once if it's odd.
export const MOST_SESSIONS_A_WEEK_FOR_A_MEMBER = 2;

export interface BuyGetFree {
  buy: number;
  free: number;
}

export type Period = 'week' | 'month';
export type CountedFor = 'household' | 'member';

export interface PeriodDiscount {
  after: number;
  period: Period;
  per: CountedFor;
  percentOff: number;
}

export interface SeasonCost {
  pence: number;
  savingPercent: number;
}

export interface ComparisonRow {
  sessionsAWeek: number;
  eachMembersSessionsAWeek: number[];
  sessionsASeason: number;
  today: SeasonCost;
  buyGetFree: SeasonCost | undefined;
  periodDiscount: SeasonCost | undefined;
  countdown: SeasonCost;
}

export const DEFAULT_BUY_GET_FREE: BuyGetFree = { buy: 5, free: 1 };
export const DEFAULT_PERIOD_DISCOUNT: PeriodDiscount = { after: 8, period: 'month', per: 'household', percentOff: 100 };

export const BUY_CHOICES = wholeNumbersFrom(2, 12);
export const FREE_CHOICES = wholeNumbersFrom(1, 3);
export const AFTER_CHOICES = wholeNumbersFrom(1, 16);
export const PERIOD_CHOICES: readonly Period[] = ['week', 'month'];
export const COUNTED_FOR_CHOICES: readonly CountedFor[] = ['household', 'member'];
export const PERCENT_OFF_CHOICES = [50, 100] as const;

export function readBuyGetFree(buy: string, free: string): BuyGetFree | undefined {
  const buyCount = wholeNumber(buy);
  const freeCount = wholeNumber(free);
  if (buyCount === undefined || buyCount < 1 || freeCount === undefined) return undefined;
  return { buy: buyCount, free: freeCount };
}

export function readPeriodDiscount(
  after: string,
  period: string,
  per: string,
  percentOff: string,
): PeriodDiscount | undefined {
  const afterCount = wholeNumber(after);
  const percent = wholeNumber(percentOff);
  const knownPeriod = PERIOD_CHOICES.find((choice) => choice === period);
  const knownPer = COUNTED_FOR_CHOICES.find((choice) => choice === per);
  if (afterCount === undefined || percent === undefined || percent > 100 || !knownPeriod || !knownPer) {
    return undefined;
  }
  return { after: afterCount, period: knownPeriod, per: knownPer, percentOff: percent };
}

export function eachMembersSessionsAWeek(householdSessionsAWeek: number): number[] {
  const members = Math.ceil(householdSessionsAWeek / MOST_SESSIONS_A_WEEK_FOR_A_MEMBER);
  return Array.from({ length: members }, (_, member) =>
    Math.min(MOST_SESSIONS_A_WEEK_FOR_A_MEMBER, householdSessionsAWeek - member * MOST_SESSIONS_A_WEEK_FOR_A_MEMBER),
  );
}

// A part-filled card carries over into the next season, so every household
// saves the same share however many sessions it trains.
export function seasonCostUnderBuyGetFree(
  sessions: number,
  scheme: BuyGetFree,
  pricePence: number = DEFAULT_SESSION_PRICE_PENCE,
): number {
  return Math.round((sessions * pricePence * scheme.buy) / (scheme.buy + scheme.free));
}

export function sessionsPaidForUnderCountdown(sessions: number, cards: readonly number[] = COUNTDOWN_CARDS): number {
  let paidFor = 0;
  let stillToCome = sessions;
  for (let cardsFilled = 0; stillToCome > 0; cardsFilled++) {
    const stamps = cards[Math.min(cardsFilled, cards.length - 1)];
    const stamped = Math.min(stillToCome, stamps);
    paidFor += stamped;
    stillToCome -= stamped + Math.min(stillToCome - stamped, 1);
  }
  return paidFor;
}

export function seasonCostUnderPeriodDiscount(
  householdSessionsAWeek: number,
  scheme: PeriodDiscount,
  pricePence: number = DEFAULT_SESSION_PRICE_PENCE,
): number {
  const discountedPence = Math.round((pricePence * (100 - scheme.percentOff)) / 100);
  const counted = scheme.per === 'member' ? eachMembersSessionsAWeek(householdSessionsAWeek) : [householdSessionsAWeek];
  const costOfOnePeriod = (weeks: number, sessionsAWeek: number) => {
    const sessions = sessionsAWeek * weeks;
    const atFullPrice = Math.min(sessions, scheme.after);
    return atFullPrice * pricePence + (sessions - atFullPrice) * discountedPence;
  };
  return weeksInEachPeriod(scheme.period).reduce(
    (total, weeks) => total + counted.reduce((sum, sessionsAWeek) => sum + costOfOnePeriod(weeks, sessionsAWeek), 0),
    0,
  );
}

export function comparisonRows(
  buyGetFree: BuyGetFree | undefined,
  periodDiscount: PeriodDiscount | undefined,
  pricePence: number = DEFAULT_SESSION_PRICE_PENCE,
): ComparisonRow[] {
  return SESSIONS_A_WEEK.map((sessionsAWeek) => {
    const sessionsASeason = sessionsAWeek * SEASON_WEEKS;
    const todayPence = sessionsASeason * pricePence;
    const against = (pence: number): SeasonCost => ({ pence, savingPercent: savingPercent(todayPence, pence) });
    return {
      sessionsAWeek,
      eachMembersSessionsAWeek: eachMembersSessionsAWeek(sessionsAWeek),
      sessionsASeason,
      today: against(todayPence),
      buyGetFree: buyGetFree && against(seasonCostUnderBuyGetFree(sessionsASeason, buyGetFree, pricePence)),
      periodDiscount:
        periodDiscount && against(seasonCostUnderPeriodDiscount(sessionsAWeek, periodDiscount, pricePence)),
      countdown: against(sessionsPaidForUnderCountdown(sessionsASeason) * pricePence),
    };
  });
}

export function describeSeasonCost(cost: SeasonCost | undefined): string {
  if (!cost) return '—';
  return `${cashLabel(cost.pence)} (${cost.savingPercent}%)`;
}

export function describeMembers(sessionsAWeek: readonly number[]): string {
  if (sessionsAWeek.length === 1) return '1 member';
  return `${sessionsAWeek.length} members, ${sessionsAWeek.join(' + ')}`;
}

export function describeBuyGetFree(scheme: BuyGetFree | undefined): string {
  if (!scheme) return 'Buy some, get some free';
  return `Buy ${scheme.buy}, get ${scheme.free} free`;
}

export function describePeriodDiscount(scheme: PeriodDiscount | undefined): string {
  if (!scheme) return 'A discount after so many';
  const discount = scheme.percentOff === 100 ? 'free' : `${scheme.percentOff}% off`;
  return `After ${scheme.after} a ${scheme.period} per ${scheme.per}, ${discount}`;
}

function weeksInEachPeriod(period: Period): readonly number[] {
  return period === 'week' ? Array.from({ length: SEASON_WEEKS }, () => 1) : SEASON_MONTHS_IN_WEEKS;
}

function savingPercent(todayPence: number, pence: number): number {
  return Math.round(((todayPence - pence) / todayPence) * 100);
}

function wholeNumbersFrom(first: number, last: number): number[] {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

function wholeNumber(text: string): number | undefined {
  const trimmed = text.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : undefined;
}
