import { describe, expect, it } from 'vitest';
import {
  coachFrom,
  coachesNamed,
  coachesToChoose,
  coachList,
  coachesLabel,
  describeCoachChanges,
  everyCoachOnce,
  listCoaches,
  planCoach,
  sessionCoachChanges,
  toggleCoachTonight,
  tonightsCoachesFrom,
  type Coach,
} from './coaches';

const mary: Coach = { id: 'c-mary', firstName: 'Mary', surname: 'Kelly' };
const sean: Coach = { id: 'c-sean', firstName: 'Seán', surname: "O'Neill" };
const pat: Coach = { id: 'c-pat', firstName: 'Pat', surname: 'Doyle' };
const coaches = [mary, sean, pat];

describe('coachFrom', () => {
  it("takes a member's names as they are", () => {
    expect(coachFrom({ id: 'c-1', member: { first_name: 'Mary', surname: 'Kelly', is_active: true }, associate: null })).toEqual({
      id: 'c-1',
      firstName: 'Mary',
      surname: 'Kelly',
    });
  });

  it("takes an associate's last word as their surname", () => {
    expect(coachFrom({ id: 'c-2', member: null, associate: { name: ' Mary Ann  Kelly ', is_active: true } })).toEqual({
      id: 'c-2',
      firstName: 'Mary Ann',
      surname: 'Kelly',
    });
  });
});

describe('coachList', () => {
  it('lists every coach by surname', () => {
    expect(coachList([sean, mary, pat])).toEqual([pat, mary, sean]);
  });
});

describe('coachesLabel', () => {
  it('reads as a count, as Signed in does', () => {
    expect([0, 1, 2].map(coachesLabel)).toEqual(['Coaches', 'Coach', 'Coaches']);
  });
});

describe('coachesToChoose', () => {
  it('leaves out a member who has left and an associate taken off the list, by surname', () => {
    const rows = [
      { id: 'c-1', member: { first_name: 'Sean', surname: 'Quinn', is_active: true }, associate: null },
      { id: 'c-2', member: { first_name: 'Ann', surname: 'Left', is_active: false }, associate: null },
      { id: 'c-3', member: null, associate: { name: 'Mark McConnell', is_active: true } },
      { id: 'c-4', member: null, associate: { name: 'Off List', is_active: false } },
    ];

    expect(coachesToChoose(rows).map((coach) => coach.id)).toEqual(['c-3', 'c-1']);
  });
});

describe('listCoaches', () => {
  it('names everybody, by surname', () => {
    expect(listCoaches([sean, mary, pat])).toBe("Pat Doyle, Mary Kelly and Seán O'Neill");
  });

  it('names one coach alone', () => {
    expect(listCoaches([mary])).toBe('Mary Kelly');
  });
});

describe('planCoach', () => {
  it('marks somebody as a coach', () => {
    expect(planCoach({ coach: 'yes' })).toEqual({ isCoach: true, success: 'They’re now a coach.' });
  });

  it('takes it away', () => {
    expect(planCoach({ coach: 'no' })).toEqual({ isCoach: false, success: 'They’re no longer a coach.' });
  });

  it('asks for an answer', () => {
    expect(planCoach({ coach: '' })).toEqual({ problem: 'Choose whether they coach.' });
  });
});

describe('sessionCoachChanges', () => {
  it('adds the newly ticked and removes the unticked', () => {
    const changes = sessionCoachChanges({
      recorded: ['c-mary', 'c-sean'],
      chosen: ['c-mary', 'c-pat'],
      coaches: new Set(['c-mary', 'c-sean', 'c-pat']),
    });

    expect(changes).toEqual({ add: ['c-pat'], remove: ['c-sean'] });
  });

  it('ignores a tick for somebody who is no longer a coach', () => {
    const changes = sessionCoachChanges({ recorded: [], chosen: ['c-gone'], coaches: new Set(['c-mary']) });

    expect(changes).toEqual({ add: [], remove: [] });
  });
});

describe('describeCoachChanges', () => {
  it('says when nothing changed', () => {
    expect(describeCoachChanges({ recorded: [mary], changes: { add: [], remove: [] }, choices: coaches })).toBe(
      'No change to the coaches.',
    );
  });

  it('names who coaches the session now', () => {
    const description = describeCoachChanges({
      recorded: [mary, sean],
      changes: { add: ['c-pat'], remove: ['c-sean'] },
      choices: coaches,
    });

    expect(description).toBe('Coached by Pat Doyle and Mary Kelly.');
  });

  it('says when nobody is recorded any more', () => {
    expect(describeCoachChanges({ recorded: [mary], changes: { add: [], remove: ['c-mary'] }, choices: coaches })).toBe(
      'No coaches recorded for this session now.',
    );
  });
});

describe('tonightsCoachesFrom', () => {
  it('takes the ids, and names those it can', () => {
    const tonight = tonightsCoachesFrom([
      { coach_id: 'c-1', coach: { id: 'c-1', member: { first_name: 'Mary', surname: 'Kelly', is_active: true }, associate: null } },
      { coach_id: 'c-2', coach: null },
    ]);

    expect(tonight).toEqual({ ids: ['c-1', 'c-2'], named: [{ id: 'c-1', firstName: 'Mary', surname: 'Kelly' }] });
  });
});

describe('everyCoachOnce', () => {
  it('keeps those known first and adds only the new', () => {
    expect(everyCoachOnce([mary, sean], [sean, pat])).toEqual([mary, sean, pat]);
  });
});

describe('coachesNamed', () => {
  it('names the ids in order, leaving out any not known', () => {
    expect(coachesNamed(['c-pat', 'c-gone', 'c-mary'], coaches)).toEqual([pat, mary]);
  });
});

describe('toggleCoachTonight', () => {
  it('adds a coach who isn’t on tonight, queuing an add', () => {
    expect(toggleCoachTonight(['c-mary'], 'c-pat')).toEqual({ tonight: ['c-mary', 'c-pat'], write: 'coach_add' });
  });

  it('takes off a coach who is, queuing a removal', () => {
    expect(toggleCoachTonight(['c-mary', 'c-pat'], 'c-mary')).toEqual({ tonight: ['c-pat'], write: 'coach_remove' });
  });
});
