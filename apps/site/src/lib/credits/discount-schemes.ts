import { cashLabel } from './cash-label';
import { DEFAULT_SESSION_PRICE_PENCE } from './ledger';

// Ways of making training cheaper for the households that pay the most, as
// the committee compares them on /training-discounts. Nothing charges by
// these yet. A season is 40 training weeks: ten months of four weeks.

export const SEASON_MONTHS_IN_WEEKS = [4, 4, 4, 4, 4, 4, 4, 4, 4, 4] as const;
export const SEASON_WEEKS = SEASON_MONTHS_IN_WEEKS.reduce((total, weeks) => total + weeks, 0);
export const SESSIONS_A_WEEK = [1, 2, 3, 4, 6] as const;
export const COUNTDOWN_CARDS = [10, 9, 8, 7, 6, 5, 4, 3] as const;

export interface BuyGetFree {
  buy: number;
  free: number;
}

export interface MonthlyDiscount {
  after: number;
  percentOff: number;
}

export interface SeasonCost {
  pence: number;
  savingPercent: number;
}

export interface ComparisonRow {
  sessionsAWeek: number;
  sessionsASeason: number;
  today: SeasonCost;
  buyGetFree: SeasonCost | undefined;
  monthly: SeasonCost | undefined;
  countdown: SeasonCost;
}

export const DEFAULT_BUY_GET_FREE: BuyGetFree = { buy: 5, free: 1 };
export const DEFAULT_MONTHLY_DISCOUNT: MonthlyDiscount = { after: 8, percentOff: 100 };

export const BUY_CHOICES = wholeNumbersFrom(2, 12);
export const FREE_CHOICES = wholeNumbersFrom(1, 3);
export const AFTER_CHOICES = wholeNumbersFrom(4, 16);
export const PERCENT_OFF_CHOICES = [50, 100] as const;

export function readBuyGetFree(buy: string, free: string): BuyGetFree | undefined {
  const buyCount = wholeNumber(buy);
  const freeCount = wholeNumber(free);
  if (buyCount === undefined || buyCount < 1 || freeCount === undefined) return undefined;
  return { buy: buyCount, free: freeCount };
}

export function readMonthlyDiscount(after: string, percentOff: string): MonthlyDiscount | undefined {
  const afterCount = wholeNumber(after);
  const percent = wholeNumber(percentOff);
  if (afterCount === undefined || percent === undefined || percent > 100) return undefined;
  return { after: afterCount, percentOff: percent };
}

export function sessionsPaidForUnderBuyGetFree(sessions: number, scheme: BuyGetFree): number {
  const cycle = scheme.buy + scheme.free;
  return Math.floor(sessions / cycle) * scheme.buy + Math.min(sessions % cycle, scheme.buy);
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

export function seasonCostUnderMonthlyDiscount(
  sessionsAWeek: number,
  scheme: MonthlyDiscount,
  pricePence: number = DEFAULT_SESSION_PRICE_PENCE,
): number {
  const discountedPence = Math.round((pricePence * (100 - scheme.percentOff)) / 100);
  return SEASON_MONTHS_IN_WEEKS.reduce((total, weeks) => {
    const sessions = sessionsAWeek * weeks;
    const atFullPrice = Math.min(sessions, scheme.after);
    return total + atFullPrice * pricePence + (sessions - atFullPrice) * discountedPence;
  }, 0);
}

export function comparisonRows(
  buyGetFree: BuyGetFree | undefined,
  monthly: MonthlyDiscount | undefined,
  pricePence: number = DEFAULT_SESSION_PRICE_PENCE,
): ComparisonRow[] {
  return SESSIONS_A_WEEK.map((sessionsAWeek) => {
    const sessionsASeason = sessionsAWeek * SEASON_WEEKS;
    const todayPence = sessionsASeason * pricePence;
    const against = (pence: number): SeasonCost => ({ pence, savingPercent: savingPercent(todayPence, pence) });
    return {
      sessionsAWeek,
      sessionsASeason,
      today: against(todayPence),
      buyGetFree: buyGetFree && against(sessionsPaidForUnderBuyGetFree(sessionsASeason, buyGetFree) * pricePence),
      monthly: monthly && against(seasonCostUnderMonthlyDiscount(sessionsAWeek, monthly, pricePence)),
      countdown: against(sessionsPaidForUnderCountdown(sessionsASeason) * pricePence),
    };
  });
}

export function describeSeasonCost(cost: SeasonCost | undefined): string {
  if (!cost) return '—';
  return `${cashLabel(cost.pence)} (${cost.savingPercent}%)`;
}

export function describeBuyGetFree(scheme: BuyGetFree | undefined): string {
  if (!scheme) return 'Buy some, get some free';
  return `Buy ${scheme.buy}, get ${scheme.free} free`;
}

export function describeMonthlyDiscount(scheme: MonthlyDiscount | undefined): string {
  if (!scheme) return 'A discount after so many a month';
  const discount = scheme.percentOff === 100 ? 'free' : `${scheme.percentOff}% off`;
  return `After ${scheme.after} a month, ${discount}`;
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
