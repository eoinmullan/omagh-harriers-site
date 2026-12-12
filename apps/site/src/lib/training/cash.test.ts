import { describe, expect, it } from 'vitest';
import {
  describeCashChange,
  appendDigit,
  cashTonight,
  dropDigit,
  moneyCollected,
  planCashChange,
  runnersWhoPaid,
  type CashRow,
} from './cash';

const ASHBY = 'household-ashby';
const BURNS = 'household-burns';
const AOIFE = 'member-aoife';
const BRIAN = 'member-brian';
const CARL = 'member-carl';

const change = {
  principalId: ASHBY,
  memberId: AOIFE,
  sessionId: 'session-1',
  recordedBy: 'registrar-1',
  clientId: 'client-abc',
};

describe('cashTonight', () => {
  const rows: CashRow[] = [
    { principalId: ASHBY, memberId: AOIFE, type: 'top_up_cash', amountPence: 1000 },
    { principalId: ASHBY, memberId: AOIFE, type: 'refund', amountPence: -200 },
    { principalId: ASHBY, memberId: BRIAN, type: 'top_up_cash', amountPence: 300 },
    { principalId: BURNS, memberId: CARL, type: 'top_up_cash', amountPence: 500 },
  ];

  it('nets what was handed over against what was handed back', () => {
    expect(cashTonight(rows, AOIFE)).toBe(800);
  });

  it('keeps a sibling’s money on the sibling’s row', () => {
    expect(cashTonight(rows, BRIAN)).toBe(300);
  });

  it('keeps one account out of another', () => {
    expect(cashTonight(rows, CARL)).toBe(500);
  });

  it('is nothing for a runner who handed nothing over', () => {
    expect(cashTonight(rows, 'member-nobody')).toBe(0);
  });

  it('ignores the session debit, which moves credit rather than money', () => {
    const withDebit: CashRow[] = [...rows, { principalId: ASHBY, memberId: AOIFE, type: 'session', amountPence: -200 }];

    expect(cashTonight(withDebit, AOIFE)).toBe(800);
  });

  it('ignores an adjustment, which is how a mis-tapped charge is given back', () => {
    const withUntick: CashRow[] = [
      ...rows,
      { principalId: ASHBY, memberId: AOIFE, type: 'manual_adjustment', amountPence: 200 },
    ];

    expect(cashTonight(withUntick, AOIFE)).toBe(800);
  });
});

describe('moneyCollected', () => {
  it('adds up the night, less anything handed back', () => {
    expect(
      moneyCollected([
        { principalId: ASHBY, type: 'top_up_cash', amountPence: 1000 },
        { principalId: BURNS, type: 'top_up_cash', amountPence: 500 },
        { principalId: ASHBY, type: 'refund', amountPence: -200 },
        { principalId: ASHBY, type: 'session', amountPence: -200 },
      ]),
    ).toBe(1300);
  });

  it('is nothing before anybody has paid', () => {
    expect(moneyCollected([])).toBe(0);
  });

  it('counts what the guests handed over, which is not in the ledger at all', () => {
    expect(
      moneyCollected([{ principalId: ASHBY, type: 'top_up_cash', amountPence: 1000 }], [200, 200]),
    ).toBe(1400);
  });

  it('counts a guest at a free session as nothing rather than crashing on a null', () => {
    expect(moneyCollected([], [null])).toBe(0);
  });

  it('is just the guests when no member handed anything over', () => {
    expect(moneyCollected([], [200])).toBe(200);
  });
});

describe('runnersWhoPaid', () => {
  it('names the runners with money against them tonight', () => {
    const paid = runnersWhoPaid([
      { principalId: ASHBY, memberId: AOIFE, type: 'top_up_cash', amountPence: 1000 },
      { principalId: BURNS, memberId: CARL, type: 'session', amountPence: -200 },
    ]);

    expect([...paid]).toEqual([AOIFE]);
  });

  it('leaves out a sibling on the same account who handed nothing over', () => {
    const paid = runnersWhoPaid([{ principalId: ASHBY, memberId: AOIFE, type: 'top_up_cash', amountPence: 1000 }]);

    expect(paid.has(BRIAN)).toBe(false);
  });

  it('drops a runner whose money was handed straight back', () => {
    const paid = runnersWhoPaid([
      { principalId: ASHBY, memberId: AOIFE, type: 'top_up_cash', amountPence: 1000 },
      { principalId: ASHBY, memberId: AOIFE, type: 'refund', amountPence: -1000 },
    ]);

    expect([...paid]).toEqual([]);
  });
});

describe('planCashChange', () => {
  it('takes money as a top-up', () => {
    const row = planCashChange({ ...change, currentPence: 0, targetPence: 1000 });

    expect(row?.type).toBe('top_up_cash');
    expect(row?.amount_pence).toBe(1000);
  });

  it('writes only the difference when the figure goes up', () => {
    const row = planCashChange({ ...change, currentPence: 1000, targetPence: 1500 });

    expect(row?.type).toBe('top_up_cash');
    expect(row?.amount_pence).toBe(500);
  });

  it('hands money back as a refund, never a negative top-up', () => {
    const row = planCashChange({ ...change, currentPence: 1500, targetPence: 1000 });

    expect(row?.type).toBe('refund');
    expect(row?.amount_pence).toBe(-500);
  });

  it('takes it all back when the figure goes to nothing', () => {
    const row = planCashChange({ ...change, currentPence: 1000, targetPence: 0 });

    expect(row?.type).toBe('refund');
    expect(row?.amount_pence).toBe(-1000);
  });

  it('writes nothing when the figure has not moved', () => {
    expect(planCashChange({ ...change, currentPence: 1000, targetPence: 1000 })).toBeUndefined();
  });

  it('writes nothing for a negative figure, which is not a thing to type', () => {
    expect(planCashChange({ ...change, currentPence: 0, targetPence: -500 })).toBeUndefined();
  });

  it('names the runner it was handed over with, and puts it in their account’s pot', () => {
    const row = planCashChange({ ...change, currentPence: 0, targetPence: 1000 });

    expect(row?.member_id).toBe(AOIFE);
    expect(row?.principal_id).toBe(ASHBY);
  });

  it('always carries the session, so the night can be reconciled', () => {
    const row = planCashChange({ ...change, currentPence: 0, targetPence: 1000 });

    expect(row?.session_id).toBe('session-1');
    expect(row?.created_by).toBe('registrar-1');
  });

  it('keys a retry so a resend writes nothing twice', () => {
    const first = planCashChange({ ...change, currentPence: 0, targetPence: 1000 });
    const resent = planCashChange({ ...change, currentPence: 0, targetPence: 1000 });

    expect(first?.idempotency_key).toBe(resent?.idempotency_key);
    expect(first?.idempotency_key).toBe(`cash:${ASHBY}:client-abc`);
  });

  it('keys a take-back apart from a top-up of the same action', () => {
    const row = planCashChange({ ...change, currentPence: 1000, targetPence: 0 });

    expect(row?.idempotency_key).toBe(`refund:${ASHBY}:client-abc`);
  });

  it('obeys the sign CHECK in both directions', () => {
    const up = planCashChange({ ...change, currentPence: 0, targetPence: 500 });
    const down = planCashChange({ ...change, currentPence: 500, targetPence: 0 });

    expect(up!.amount_pence).toBeGreaterThan(0);
    expect(down!.amount_pence).toBeLessThan(0);
  });
});

describe('appendDigit', () => {
  it('shifts digits in from the right, so 1 0 0 is a pound', () => {
    expect(['1', '0', '0'].reduce(appendDigit, 0)).toBe(100);
  });

  it('builds a tenner without a decimal point being typed', () => {
    expect(['1', '0', '0', '0'].reduce(appendDigit, 0)).toBe(1000);
  });

  it('ignores a leading zero rather than counting it', () => {
    expect(appendDigit(0, '0')).toBe(0);
  });

  it('ignores anything that is not a digit', () => {
    expect(appendDigit(500, '.')).toBe(500);
    expect(appendDigit(500, 'a')).toBe(500);
  });

  it('refuses a figure nobody hands over at a track', () => {
    expect(appendDigit(100_000, '0')).toBe(100_000);
  });
});

describe('dropDigit', () => {
  it('takes the last digit off the right', () => {
    expect(dropDigit(1000)).toBe(100);
  });

  it('bottoms out at nothing rather than going negative', () => {
    expect(dropDigit(0)).toBe(0);
    expect(dropDigit(5)).toBe(0);
  });

  it('undoes an append', () => {
    expect(dropDigit(appendDigit(250, '7'))).toBe(250);
  });
});

describe('describeCashChange', () => {
  it('records the first money handed over', () => {
    expect(describeCashChange(0, 1000)).toBe('Record £10');
  });

  it('describes a correction upwards as a change to the total, not more money taken', () => {
    expect(describeCashChange(500, 1000)).toBe('Change £5 to £10');
  });

  it('describes a correction downwards the same way, not as money given back', () => {
    expect(describeCashChange(1000, 500)).toBe('Change £10 to £5');
  });

  it('removes what was recorded when the total goes to nothing', () => {
    expect(describeCashChange(500, 0)).toBe('Remove the £5');
  });

  it('keeps the pence on an amount that is not round', () => {
    expect(describeCashChange(500, 750)).toBe('Change £5 to £7.50');
  });

  it('says so when nothing would change', () => {
    expect(describeCashChange(500, 500)).toBe('No change');
  });
});
