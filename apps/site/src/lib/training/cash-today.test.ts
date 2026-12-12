import { describe, expect, it } from 'vitest';
import type { CashRow } from './cash';
import { rowCashNote, sheetCashLine, type CashElsewhere } from './cash-today';

const KELLYS = 'account-kellys';
const BURNS = 'account-burns';

const alice = { id: 'alice', firstName: 'Alice', principalId: KELLYS };
const james = { id: 'james', firstName: 'James', principalId: KELLYS };
const ciara = { id: 'ciara', firstName: 'Ciara', principalId: KELLYS };
const carl = { id: 'carl', firstName: 'Carl', principalId: BURNS };
const runners = [alice, james, ciara, carl];

function cash(memberId: string, amountPence: number, principalId = KELLYS): CashRow {
  return { principalId, memberId, type: amountPence > 0 ? 'top_up_cash' : 'refund', amountPence };
}

function elsewhere(memberId: string, amountPence: number, squad: string): CashElsewhere {
  return { ...cash(memberId, amountPence), sessionId: `session-${squad}`, squad };
}

function today(runner: typeof alice, tonight: CashRow[], elsewhereToday: CashElsewhere[] = []) {
  return { runner, runners, tonight, elsewhereToday };
}

describe('sheetCashLine', () => {
  it('says nothing has been added, without promising anything will be', () => {
    expect(sheetCashLine(today(james, []))).toBe('Nothing added tonight');
  });

  it('doesn’t name the runner whose sheet it is', () => {
    expect(sheetCashLine(today(alice, [cash('alice', 500)]))).toBe('£5 added tonight');
  });

  it('names the sibling who added money at this session', () => {
    expect(sheetCashLine(today(james, [cash('alice', 500)]))).toBe('Alice added £5 tonight');
  });

  it('names the squad of another session, which isn’t implied', () => {
    expect(sheetCashLine(today(james, [], [elsewhere('alice', 500, 'Middle Distance')]))).toBe(
      'Alice added £5 at Middle Distance',
    );
  });

  it('says what the runner added at another session, for when they train twice in a day', () => {
    expect(sheetCashLine(today(alice, [], [elsewhere('alice', 500, 'Juniors')]))).toBe('£5 added at Juniors');
  });

  it('puts the runner’s own money first, since it’s what the sheet edits', () => {
    expect(sheetCashLine(today(alice, [cash('james', 200), cash('alice', 500)]))).toBe(
      '£5 added tonight, James added £2',
    );
    expect(sheetCashLine(today(james, [cash('james', 200), cash('alice', 500)]))).toBe(
      '£2 added tonight, Alice added £5',
    );
  });

  it('says nothing about money from another account', () => {
    expect(sheetCashLine(today(james, [cash('carl', 1000, BURNS)]))).toBe('Nothing added tonight');
  });

  it('nets money handed back, and forgets money handed straight back', () => {
    expect(sheetCashLine(today(james, [cash('alice', 1000), cash('alice', -500)]))).toBe('Alice added £5 tonight');
    expect(sheetCashLine(today(james, [cash('alice', 1000), cash('alice', -1000)]))).toBe('Nothing added tonight');
  });
});

describe('rowCashNote', () => {
  it('says which sibling added money at this session', () => {
    expect(rowCashNote(today(james, [cash('alice', 1000)]))).toBe('Alice added £10');
  });

  it('leaves the runner’s own money here to their cash cell', () => {
    expect(rowCashNote(today(alice, [cash('alice', 1000)]))).toBeUndefined();
  });

  it('says what the runner added at another session, which their cash cell doesn’t show', () => {
    expect(rowCashNote(today(alice, [], [elsewhere('alice', 500, 'Juniors')]))).toBe('£5 added at Juniors');
  });

  it('names the squad when a sibling added money at another session', () => {
    expect(rowCashNote(today(james, [], [elsewhere('alice', 1000, 'Juniors')]))).toBe('Alice added £10 at Juniors');
  });

  it('lists everybody, the runner’s own first, then this session before the day’s others', () => {
    const note = rowCashNote(
      today(james, [cash('ciara', 500)], [elsewhere('alice', 1000, 'Juniors'), elsewhere('james', 200, 'Endurance')]),
    );

    expect(note).toBe('£2 added at Endurance, Ciara added £5, Alice added £10 at Juniors');
  });

  it('ignores credit moving within the account, which is not money handed over', () => {
    const debit: CashRow = { principalId: KELLYS, memberId: 'alice', type: 'session', amountPence: -200 };

    expect(rowCashNote(today(james, [debit]))).toBeUndefined();
  });

  it('ignores cash with no runner, from a snapshot taken before runners were named', () => {
    const unnamed: CashRow = { principalId: KELLYS, type: 'top_up_cash', amountPence: 1000 };

    expect(rowCashNote(today(james, [unnamed]))).toBeUndefined();
  });

  it('still says money was added when the sibling is no longer on the list', () => {
    expect(rowCashNote(today(james, [cash('someone-gone', 1000)]))).toBe('Someone on the account added £10');
  });
});
