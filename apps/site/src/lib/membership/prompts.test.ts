import { describe, expect, it } from 'vitest';
import { creditLine, memberPill, renewalPrompts } from './prompts';

const due = { kind: 'due', season: 2027, graceEndsOn: '2027-01-31', inGrace: false } as const;
const lapsed = { kind: 'lapsed', lastSeason: 2026 } as const;

describe('renewalPrompts', () => {
  it('says whose season is due and by when', () => {
    expect(renewalPrompts([{ firstName: 'Aoife', standing: due }])).toEqual([
      {
        heading: "Aoife's 2027 membership is due.",
        detail: 'Renew on Klubfunder by 31 January 2027 to keep training as a member.',
      },
    ]);
  });

  it('names several on one line', () => {
    const prompts = renewalPrompts([
      { firstName: 'Aoife', standing: due },
      { firstName: 'Cian', standing: due },
    ]);

    expect(prompts[0].heading).toBe("Aoife and Cian's 2027 memberships are due.");
  });

  it('leaves the date out when no grace period is set', () => {
    const prompts = renewalPrompts([{ firstName: 'Aoife', standing: { ...due, graceEndsOn: undefined } }]);

    expect(prompts[0].detail).toBe('Renew on Klubfunder to keep training as a member.');
  });

  it('says when a membership has lapsed', () => {
    expect(renewalPrompts([{ firstName: 'James', standing: lapsed }])).toEqual([
      { heading: "James' membership has lapsed.", detail: 'Renew on Klubfunder to train as a member again.' },
    ]);
  });

  it('says nothing for a member who has paid', () => {
    expect(renewalPrompts([{ firstName: 'Aoife', standing: { kind: 'member', season: 2027 } }])).toEqual([]);
  });
});

describe('creditLine', () => {
  it('tells an account with nobody in good standing what its credit is still good for', () => {
    expect(creditLine(800, false)).toBe(
      "Nobody on your account is a member at the moment, so it can't take more credit. " +
        'The £8.00 it holds still pays for sessions until it runs out, or a member of the committee can arrange a refund.',
    );
  });

  it('says nothing while somebody is a member, or there is no credit', () => {
    expect(creditLine(800, true)).toBeUndefined();
    expect(creditLine(0, false)).toBeUndefined();
  });
});

describe('memberPill', () => {
  it('reads the standing', () => {
    expect(memberPill({ kind: 'member', season: 2027 })).toEqual({ label: 'Member 2027', tone: 'green' });
    expect(memberPill(due)).toEqual({ label: '2027 due', tone: 'amber' });
    expect(memberPill(lapsed)).toEqual({ label: 'Lapsed', tone: 'gray' });
  });
});
