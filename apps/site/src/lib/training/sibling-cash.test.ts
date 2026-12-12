import { describe, expect, it } from 'vitest';
import type { CashRow } from './cash';
import { siblingCashNote, type CashElsewhere } from './sibling-cash';

const KELLYS = 'account-kellys';
const BURNS = 'account-burns';

const aoife = { id: 'aoife', firstName: 'Aoife', principalId: KELLYS };
const brian = { id: 'brian', firstName: 'Brian', principalId: KELLYS };
const ciara = { id: 'ciara', firstName: 'Ciara', principalId: KELLYS };
const carl = { id: 'carl', firstName: 'Carl', principalId: BURNS };
const runners = [aoife, brian, ciara, carl];

function cash(memberId: string, amountPence: number, principalId = KELLYS): CashRow {
  return { principalId, memberId, type: amountPence > 0 ? 'top_up_cash' : 'refund', amountPence };
}

function elsewhere(memberId: string, amountPence: number, squad: string, sessionId = `session-${squad}`): CashElsewhere {
  return { ...cash(memberId, amountPence), sessionId, squad };
}

function noteFor(runner: typeof aoife, tonight: CashRow[], elsewhereToday: CashElsewhere[] = []) {
  return siblingCashNote({ runner, runners, tonight, elsewhereToday });
}

describe('siblingCashNote', () => {
  it('says which sibling added money at this session', () => {
    const note = noteFor(brian, [cash('aoife', 1000)]);

    expect(note).toBe('Aoife added £10');
  });

  it('names the squad when the money was handed over at another session today', () => {
    const note = noteFor(brian, [], [elsewhere('aoife', 1000, 'Juniors')]);

    expect(note).toBe('Aoife added £10 at Juniors');
  });

  it('says nothing on the row of the runner who handed it over', () => {
    const note = noteFor(aoife, [cash('aoife', 1000)], [elsewhere('aoife', 500, 'Juniors')]);

    expect(note).toBeUndefined();
  });

  it('says nothing about money from another account', () => {
    const note = noteFor(brian, [cash('carl', 1000, BURNS)]);

    expect(note).toBeUndefined();
  });

  it('nets money handed back against what was handed over', () => {
    const note = noteFor(brian, [cash('aoife', 1000), cash('aoife', -500)]);

    expect(note).toBe('Aoife added £5');
  });

  it('says nothing once the money has all been handed back', () => {
    const note = noteFor(brian, [cash('aoife', 1000), cash('aoife', -1000)]);

    expect(note).toBeUndefined();
  });

  it('lists every sibling who added money, this session first', () => {
    const note = noteFor(brian, [cash('ciara', 500)], [elsewhere('aoife', 1000, 'Juniors')]);

    expect(note).toBe('Ciara added £5, Aoife added £10 at Juniors');
  });

  it('keeps two of the day’s other sessions apart', () => {
    const note = noteFor(
      brian,
      [],
      [elsewhere('aoife', 1000, 'Juniors'), elsewhere('aoife', 200, 'Endurance')],
    );

    expect(note).toBe('Aoife added £10 at Juniors, Aoife added £2 at Endurance');
  });

  it('ignores credit moving within the account, which is not money handed over', () => {
    const debit: CashRow = { principalId: KELLYS, memberId: 'aoife', type: 'session', amountPence: -200 };

    expect(noteFor(brian, [debit])).toBeUndefined();
  });

  it('ignores cash with no runner, from a snapshot taken before runners were named', () => {
    const unnamed: CashRow = { principalId: KELLYS, type: 'top_up_cash', amountPence: 1000 };

    expect(noteFor(brian, [unnamed])).toBeUndefined();
  });

  it('still says money was added when the sibling is no longer on the list', () => {
    const note = noteFor(brian, [cash('someone-gone', 1000)]);

    expect(note).toBe('Someone on the account added £10');
  });
});
