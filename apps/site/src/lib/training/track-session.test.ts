import { describe, expect, it } from 'vitest';
import { alreadyOnTonight, planTrackSession, planTrackSquad, squadCalled, squadsIncludingQueued } from './track-session';
import type { Queued } from './queue';
import type { SelectableSession } from './tonight';

const endurance = { id: 'group-endurance', name: 'Endurance' };
const mondayEvening = new Date('2026-11-19T19:00:00.000Z');

function session(overrides: Partial<SelectableSession> = {}): SelectableSession {
  return {
    id: 's1',
    startsAt: '2026-11-19T19:00:00.000Z',
    note: null,
    pricePence: 200,
    isCancelled: false,
    groupId: 'group-endurance',
    groupName: 'Endurance',
    ...overrides,
  };
}

describe('planTrackSession', () => {
  const plan = () =>
    planTrackSession({
      group: endurance,
      createdBy: 'registrar-1',
      id: 'client-made-id',
      now: mondayEvening,
    });

  it('uses the id the phone minted, so a retry is one session not two', () => {
    expect(plan().id).toBe('client-made-id');
  });

  it('is for the squad that was picked, which is the whole of what it is called', () => {
    expect(plan().group_id).toBe('group-endurance');
  });

  it('starts now, because that is where the runners are', () => {
    expect(plan().starts_at).toBe('2026-11-19T19:00:00.000Z');
  });

  it('takes the usual price, which a registrar cannot change', () => {
    expect(plan().price_pence).toBe(200);
  });

  it('names who started it', () => {
    expect(plan().created_by).toBe('registrar-1');
  });

  it('carries no note, there being nothing to say about a session nobody planned', () => {
    expect(plan().is_cancelled).toBeUndefined();
    expect(plan().note).toBeUndefined();
  });
});

describe('alreadyOnTonight', () => {
  it('names a session the other phone has already started for this group', () => {
    const found = alreadyOnTonight([session()], 'group-endurance', mondayEvening);

    expect(found.map((s) => s.id)).toEqual(['s1']);
  });

  it('says nothing about a different group', () => {
    expect(alreadyOnTonight([session()], 'group-sprints', mondayEvening)).toEqual([]);
  });

  it('ignores a session that was called off', () => {
    const off = session({ isCancelled: true });

    expect(alreadyOnTonight([off], 'group-endurance', mondayEvening)).toEqual([]);
  });

  it('ignores last Monday, which is a different night entirely', () => {
    const lastWeek = session({ startsAt: '2026-11-12T19:00:00.000Z' });

    expect(alreadyOnTonight([lastWeek], 'group-endurance', mondayEvening)).toEqual([]);
  });

  it('counts a late finish as tonight, on Omagh clocks', () => {
    const late = session({ startsAt: '2026-11-19T22:45:00.000Z' });

    expect(alreadyOnTonight([late], 'group-endurance', mondayEvening).map((s) => s.id)).toEqual([
      's1',
    ]);
  });

  it('finds both when a group genuinely trains twice, rather than picking one', () => {
    const morning = session({ id: 'morning', startsAt: '2026-11-19T09:00:00.000Z' });
    const found = alreadyOnTonight([morning, session()], 'group-endurance', mondayEvening);

    expect(found.map((s) => s.id)).toEqual(['morning', 's1']);
  });

  it('has nothing to warn about on a night with no sessions', () => {
    expect(alreadyOnTonight([], 'group-endurance', mondayEvening)).toEqual([]);
  });
});

describe('planTrackSquad', () => {
  const squads = [endurance, { id: 'group-md', name: 'Middle Distance' }];
  const plan = (name: string) => planTrackSquad({ name, squads, id: 'phone-made-id' });

  it('names a new squad with the id the phone minted', () => {
    expect(plan('Sprints')).toEqual({ newSquad: { id: 'phone-made-id', name: 'Sprints' } });
  });

  it('tidies the spaces a thumb leaves behind', () => {
    expect(plan('  Hill   Runners ')).toEqual({ newSquad: { id: 'phone-made-id', name: 'Hill Runners' } });
  });

  it('asks for a name rather than starting a squad called nothing', () => {
    expect(plan('   ')).toEqual({ problem: 'Give the squad a name.' });
  });

  it('is the squad already on file when the name only differs by case or a hyphen', () => {
    expect(plan('middle-distance')).toEqual({ existing: squads[1] });
  });
});

describe('squadCalled', () => {
  it('finds nothing for an empty box, so nothing is offered before typing', () => {
    expect(squadCalled('', [endurance])).toBeUndefined();
  });

  it('matches without accents or apostrophes', () => {
    const squad = { id: 'g', name: "Páidí's Juniors" };

    expect(squadCalled('paidis juniors', [squad])).toBe(squad);
  });

  it('does not match a name that is only the start of one', () => {
    expect(squadCalled('Endur', [endurance])).toBeUndefined();
  });
});

describe('squadsIncludingQueued', () => {
  const sprints = { id: 'group-sprints', name: 'Sprints' };

  function queued(newSquad?: { id: string; name: string }, id = 'q1'): Queued {
    return {
      id,
      queuedAt: 0,
      write: {
        kind: 'create_session',
        row: { id: `s-${id}`, group_id: newSquad?.id ?? 'group-endurance', starts_at: '', price_pence: 200, created_by: 'r' },
        newSquad,
      },
    };
  }

  it('keeps a squad named here on the list while it waits in the outbox', () => {
    const squads = squadsIncludingQueued([endurance], [queued(sprints)]);

    expect(squads).toEqual([endurance, sprints]);
  });

  it('puts it in alphabetical order with the rest', () => {
    const squads = squadsIncludingQueued([{ id: 'w', name: 'Walkers' }], [queued(sprints)]);

    expect(squads.map((s) => s.name)).toEqual(['Sprints', 'Walkers']);
  });

  it('lists it once when two sessions for it are queued', () => {
    const squads = squadsIncludingQueued([], [queued(sprints, 'q1'), queued(sprints, 'q2')]);

    expect(squads).toEqual([sprints]);
  });

  it('drops it once the database has a squad by that name, whoever named it', () => {
    const theirs = { id: 'other-phone', name: 'sprints' };

    expect(squadsIncludingQueued([theirs], [queued(sprints)])).toEqual([theirs]);
  });

  it('adds nothing for a session started for a squad already on file', () => {
    const squads = [endurance];

    expect(squadsIncludingQueued(squads, [queued()])).toBe(squads);
  });
});
