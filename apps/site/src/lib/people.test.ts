import { describe, expect, it } from 'vitest';
import {
  ageOn,
  FREE_TRAINING_REASON_MAX,
  isJunior,
  planAssociateName,
  planDisplayName,
  planFreeTraining,
  contactEmailOf,
  describeMembers,
  planHousehold,
  planMember,
  planMemberEdit,
} from './people';

const TODAY = '2026-11-20';

const child = {
  principalId: 'household-id',
  firstName: ' Jack ',
  surname: ' Kelly ',
  dateOfBirth: '2014-03-09',
  gender: 'Male',
  associationNumber: ' ANI123 ',
};

const problemOf = (plan: object) => ('problem' in plan ? plan.problem : undefined);

describe('planMember', () => {
  it('turns the form into a manual, paid member with the names tidied', () => {
    const plan = planMember(child, TODAY);

    expect(plan).toEqual({
      row: {
        principal_id: 'household-id',
        first_name: 'Jack',
        surname: 'Kelly',
        date_of_birth: '2014-03-09',
        gender: 'Male',
        athletic_association_number: 'ANI123',
        source: 'manual',
      },
    });
  });

  it('stores a blank gender or association number as nothing, not an empty string', () => {
    const plan = planMember({ ...child, gender: '', associationNumber: '  ' }, TODAY);

    expect('row' in plan && plan.row.gender).toBeNull();
    expect('row' in plan && plan.row.athletic_association_number).toBeNull();
  });

  it('needs an account', () => {
    expect(problemOf(planMember({ ...child, principalId: '' }, TODAY))).toBe(
      'Choose the account this member belongs to.',
    );
  });

  it('needs a first name, a surname and a date of birth', () => {
    const expected = 'First name, surname and date of birth are required.';

    expect(problemOf(planMember({ ...child, firstName: '  ' }, TODAY))).toBe(expected);
    expect(problemOf(planMember({ ...child, surname: '' }, TODAY))).toBe(expected);
    expect(problemOf(planMember({ ...child, dateOfBirth: '' }, TODAY))).toBe(expected);
  });

  it('refuses a date of birth in the future, which is a mistyped year', () => {
    expect(problemOf(planMember({ ...child, dateOfBirth: '2109-03-09' }, TODAY))).toBe(
      'That date of birth is in the future. Check the year.',
    );
  });

  it('accepts a child born today', () => {
    expect(problemOf(planMember({ ...child, dateOfBirth: TODAY }, TODAY))).toBeUndefined();
  });

  it('refuses a date of birth before 1900', () => {
    expect(problemOf(planMember({ ...child, dateOfBirth: '1814-03-09' }, TODAY))).toBe(
      'That date of birth is before 1900. Check the year.',
    );
  });

  it('refuses a date that does not exist', () => {
    expect(problemOf(planMember({ ...child, dateOfBirth: '2014-02-30' }, TODAY))).toBe(
      'Enter the date of birth as a real date.',
    );
  });
});

describe('planMemberEdit', () => {
  const edit = child;

  it('turns the form into an update', () => {
    const plan = planMemberEdit(edit, TODAY);

    expect(plan).toEqual({
      update: {
        first_name: 'Jack',
        surname: 'Kelly',
        date_of_birth: '2014-03-09',
        gender: 'Male',
        athletic_association_number: 'ANI123',
      },
    });
  });

  it('checks the date of birth the same way as adding does', () => {
    expect(problemOf(planMemberEdit({ ...edit, dateOfBirth: '2109-03-09' }, TODAY))).toBe(
      'That date of birth is in the future. Check the year.',
    );
  });
});

describe('planHousehold', () => {
  it("turns the form into a household and a login that's the person's own, email lower-cased", () => {
    const plan = planHousehold({ email: ' Mary.Kelly@Example.com ', displayName: ' Mary Kelly ' });

    expect(plan).toEqual({
      rows: {
        household: { display_name: 'Mary Kelly', source: 'manual' },
        login: { email: 'mary.kelly@example.com', source: 'manual' },
        associate: { name: 'Mary Kelly' },
      },
    });
  });

  it('needs an email address that looks like one', () => {
    expect(problemOf(planHousehold({ email: '', displayName: 'Mary Kelly' }))).toBe(
      'Enter the email address they’ll sign in with.',
    );
    expect(problemOf(planHousehold({ email: 'mary at example', displayName: 'Mary Kelly' }))).toBe(
      "That doesn't look like an email address.",
    );
  });

  it('needs their name', () => {
    expect(problemOf(planHousehold({ email: 'mary@example.com', displayName: '  ' }))).toBe('Enter their name.');
  });

  it('needs their name, or an associate on file, when there are some to choose', () => {
    const associatesFree = [{ id: 'a-mark', name: 'Mark McConnell' }];

    expect(problemOf(planHousehold({ email: 'mary@example.com', displayName: '', associatesFree }))).toBe(
      'Enter their name, or choose who it’s for.',
    );
  });

  it("is for an associate already on file, named after them", () => {
    const plan = planHousehold({
      email: 'mark@example.com',
      displayName: '',
      associateId: 'a-mark',
      associatesFree: [{ id: 'a-mark', name: 'Mark McConnell' }],
    });

    expect(plan).toEqual({
      rows: {
        household: { display_name: 'Mark McConnell', source: 'manual' },
        login: { email: 'mark@example.com', source: 'manual' },
        associate: { id: 'a-mark' },
      },
    });
  });

  it('refuses an associate who already has a login', () => {
    const plan = planHousehold({ email: 'mark@example.com', displayName: '', associateId: 'a-mark', associatesFree: [] });

    expect(problemOf(plan)).toBe('That associate already has a login of their own.');
  });
});

describe('planDisplayName', () => {
  it('tidies a new name', () => {
    expect(planDisplayName('  Mary Kelly ')).toEqual({ displayName: 'Mary Kelly' });
  });

  it('refuses a blank one', () => {
    expect(planDisplayName('   ')).toEqual({ problem: 'Display name is required.' });
  });
});

describe('planFreeTraining', () => {
  it('turns it on with the reason tidied', () => {
    const plan = planFreeTraining({ trainsFree: 'yes', reason: '  Life   member ' });

    expect(plan).toEqual({ update: { trains_free: true, trains_free_reason: 'Life member' } });
  });

  it('asks for a reason when it is turned on without one', () => {
    const plan = planFreeTraining({ trainsFree: 'yes', reason: '  ' });

    expect(plan).toEqual({ problem: 'Say why they train free, such as Coach or Life member.' });
  });

  it('refuses a reason too long to be a label', () => {
    const plan = planFreeTraining({ trainsFree: 'yes', reason: 'x'.repeat(FREE_TRAINING_REASON_MAX + 1) });

    expect(plan).toEqual({ problem: expect.stringContaining(`${FREE_TRAINING_REASON_MAX} characters`) });
  });

  it('turns it off and clears the reason, whatever was typed', () => {
    const plan = planFreeTraining({ trainsFree: 'no', reason: 'Coach' });

    expect(plan).toEqual({ update: { trains_free: false, trains_free_reason: null } });
  });
});

describe('ageOn', () => {
  it('counts whole years, the day of the birthday included', () => {
    expect(ageOn('2008-11-20', TODAY)).toBe(18);
  });

  it('is a year younger the day before the birthday', () => {
    expect(ageOn('2008-11-21', TODAY)).toBe(17);
  });

  it('handles a birthday on the 29th of February', () => {
    expect(ageOn('2008-02-29', '2026-02-28')).toBe(17);
    expect(ageOn('2008-02-29', '2026-03-01')).toBe(18);
  });
});

describe('isJunior', () => {
  it('counts a member under eighteen as a junior', () => {
    expect(isJunior('2014-03-09', TODAY)).toBe(true);
  });

  it('counts a member as an adult from their eighteenth birthday', () => {
    expect(isJunior('2008-11-20', TODAY)).toBe(false);
  });
});

describe('contactEmailOf', () => {
  const logins = [
    { principal_id: 'h-1', email: 'aoife@work.com', source: 'manual' },
    { principal_id: 'h-1', email: 'kellys@gmail.com', source: 'klubfunder' },
    { principal_id: 'h-2', email: 'pat@example.com', source: 'manual' },
  ];

  it("gives a Klubfunder household its Klubfunder login's email, not one added for a person", () => {
    expect(contactEmailOf({ id: 'h-1', source: 'klubfunder' }, logins)).toBe('kellys@gmail.com');
  });

  it("gives a household added by hand its own login's email", () => {
    expect(contactEmailOf({ id: 'h-2', source: 'manual' }, logins)).toBe('pat@example.com');
  });

  it('gives nothing for a household with no login', () => {
    expect(contactEmailOf({ id: 'h-3', source: 'manual' }, logins)).toBe('');
  });
});

describe('describeMembers', () => {
  it('says when there are none', () => {
    expect(describeMembers([])).toBe('No members');
  });

  it('names one, two and three', () => {
    expect(describeMembers(['Aoife'])).toBe('Aoife');
    expect(describeMembers(['Aoife', 'Niall'])).toBe('Aoife and Niall');
    expect(describeMembers(['Aoife', 'Ciarán', 'Niall'])).toBe('Aoife, Ciarán and Niall');
  });

  it('counts the rest of a large household', () => {
    expect(describeMembers(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C and 2 more');
  });
});

describe('planAssociateName', () => {
  it('takes a tidied name', () => {
    expect(planAssociateName('  Seán   O’Neill ')).toEqual({ name: 'Seán O’Neill' });
  });

  it('asks for one', () => {
    expect(planAssociateName(' ')).toEqual({ problem: 'Enter their name.' });
  });
});
