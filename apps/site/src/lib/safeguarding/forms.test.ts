import { describe, expect, it } from 'vitest';
import {
  childrenWithNoForm,
  emergencyContactFrom,
  isOnFile,
  planSafeguardingForm,
  reminderLine,
  typedFrom,
  whyNotThisChild,
  type FormOnFile,
} from './forms';
import { EMERGENCY_CONTACT, QUESTIONS as ACTUAL_QUESTIONS, QUESTIONS_VERSION, TEXT_ANSWER_MAX, type Question } from './questions';

const TODAY = '2026-11-28';
const HOUSEHOLD = 'h-kelly';

const QUESTIONS: Question[] = [
  { key: 'consent', kind: 'yes-no', label: 'First aid' },
  { key: 'email', kind: 'email', label: 'Email' },
  { key: 'phone', kind: 'phone', label: 'Phone' },
  { key: 'notes', kind: 'text', label: 'Notes', optional: true },
];

function typed(values: Record<string, string>) {
  return (name: string) => values[name] ?? '';
}

const FILLED_IN = { consent: 'yes', email: 'parent@example.com', phone: '07700 900123', notes: '' };

function child(id: string, first_name: string, date_of_birth: string) {
  return { id, first_name, date_of_birth, principal_id: HOUSEHOLD };
}

function formFor(member_id: string, questions_version = QUESTIONS_VERSION): FormOnFile {
  return { member_id, questions_version, updated_at: '2026-11-20T10:00:00Z' };
}

describe('planSafeguardingForm', () => {
  it('turns what was typed into answers', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, notes: 'Asthma\ninhaler in bag' }), QUESTIONS);

    expect(plan).toEqual({
      answers: { consent: true, email: 'parent@example.com', phone: '07700 900123', notes: 'Asthma\ninhaler in bag' },
    });
  });

  it('stores No as false', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, consent: 'no' }), QUESTIONS);

    expect(plan).toMatchObject({ answers: { consent: false } });
  });

  it('leaves out an optional answer left blank', () => {
    const plan = planSafeguardingForm(typed(FILLED_IN), QUESTIONS);

    expect(plan).toEqual({ answers: { consent: true, email: 'parent@example.com', phone: '07700 900123' } });
  });

  it('tidies stray spaces from a one-line answer', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, phone: '  07700   900123 ' }), QUESTIONS);

    expect(plan).toMatchObject({ answers: { phone: '07700 900123' } });
  });

  it('asks for a yes or no that was skipped', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, consent: '' }), QUESTIONS);

    expect(plan).toEqual({ problem: 'Choose Yes or No for "First aid".' });
  });

  it('asks for a required answer left blank', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, email: '  ' }), QUESTIONS);

    expect(plan).toEqual({ problem: 'Fill in "Email".' });
  });

  it('refuses an email address with no domain', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, email: 'parent@example' }), QUESTIONS);

    expect(plan).toEqual({ problem: '"parent@example" doesn\'t look like an email address. Check it for "Email".' });
  });

  it('accepts an international phone number', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, phone: '+353 (87) 123-4567' }), QUESTIONS);

    expect(plan).toMatchObject({ answers: { phone: '+353 (87) 123-4567' } });
  });

  it('refuses a phone number with letters in it, or too few digits', () => {
    const letters = planSafeguardingForm(typed({ ...FILLED_IN, phone: 'ring mum' }), QUESTIONS);
    const short = planSafeguardingForm(typed({ ...FILLED_IN, phone: '12345' }), QUESTIONS);

    expect(letters).toEqual({ problem: '"ring mum" doesn\'t look like a phone number. Check it for "Phone".' });
    expect(short).toEqual({ problem: '"12345" doesn\'t look like a phone number. Check it for "Phone".' });
  });

  it('refuses free text that is too long', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, notes: 'x'.repeat(TEXT_ANSWER_MAX + 1) }), QUESTIONS);

    expect(plan).toEqual({ problem: `"Notes" can be up to ${TEXT_ANSWER_MAX} characters. That's ${TEXT_ANSWER_MAX + 1}.` });
  });
});

describe('isOnFile', () => {
  it('counts a form that answers the current questions', () => {
    expect(isOnFile(formFor('m-aoife'))).toBe(true);
  });

  it("doesn't count a form saved against older questions, or no form", () => {
    expect(isOnFile(formFor('m-aoife', QUESTIONS_VERSION - 1))).toBe(false);
    expect(isOnFile(undefined)).toBe(false);
  });
});

describe('childrenWithNoForm', () => {
  const aoife = child('m-aoife', 'Aoife', '2014-03-02');
  const cian = child('m-cian', 'Cian', '2016-09-10');
  const niall = child('m-niall', 'Niall', '1980-01-15');

  it('lists the under-18s with no current form, and never an adult', () => {
    const forms = new Map([[aoife.id, formFor(aoife.id)]]);

    expect(childrenWithNoForm([aoife, cian, niall], forms, TODAY)).toEqual([cian]);
  });

  it('asks again for a form saved against older questions', () => {
    const forms = new Map([[aoife.id, formFor(aoife.id, QUESTIONS_VERSION - 1)]]);

    expect(childrenWithNoForm([aoife], forms, TODAY)).toEqual([aoife]);
  });

  it('stops asking on their eighteenth birthday', () => {
    const turning18 = child('m-orla', 'Órla', '2008-11-28');

    expect(childrenWithNoForm([turning18], new Map(), TODAY)).toEqual([]);
  });
});

describe('reminderLine', () => {
  it('names one child', () => {
    expect(reminderLine([{ first_name: 'Cian' }])).toBe('Cian needs a safeguarding form.');
  });

  it('names several', () => {
    expect(reminderLine([{ first_name: 'Aoife' }, { first_name: 'Cian' }])).toBe('Aoife and Cian need a safeguarding form.');
  });
});

describe('whyNotThisChild', () => {
  it('lets a household fill in a form for its own child', () => {
    expect(whyNotThisChild(child('m-cian', 'Cian', '2016-09-10'), HOUSEHOLD, TODAY)).toBeNull();
  });

  it("refuses somebody else's child, or nobody", () => {
    const elsewhere = { ...child('m-pat', 'Pat', '2015-01-01'), principal_id: 'h-doyle' };

    expect(whyNotThisChild(elsewhere, HOUSEHOLD, TODAY)).toBe("That member isn't in your household.");
    expect(whyNotThisChild(null, HOUSEHOLD, TODAY)).toBe("That member isn't in your household.");
  });

  it('refuses an adult', () => {
    expect(whyNotThisChild(child('m-niall', 'Niall', '1980-01-15'), HOUSEHOLD, TODAY)).toBe(
      "Niall is 18 or over, so doesn't need a safeguarding form.",
    );
  });
});

describe('typedFrom', () => {
  it('fills the boxes from the answers on file', () => {
    const form = { answers: { consent: false, email: 'parent@example.com' }, questions_version: QUESTIONS_VERSION };

    expect(typedFrom(form)).toEqual({ consent: 'no', email: 'parent@example.com' });
  });

  it('starts blank when the answers were to older questions', () => {
    const form = { answers: { consent: true }, questions_version: QUESTIONS_VERSION - 1 };

    expect(typedFrom(form)).toEqual({});
  });
});

describe('emergencyContactFrom', () => {
  const which = { nameKey: 'contact_name', phoneKey: 'contact_phone' };

  it('takes the contact from the answers that hold it', () => {
    const contact = emergencyContactFrom({ contact_name: 'Mary Kelly', contact_phone: '07700 900123', consent: true }, which);

    expect(contact).toEqual({ name: 'Mary Kelly', phone: '07700 900123' });
  });

  it('gives a number with no name when the name was left out', () => {
    expect(emergencyContactFrom({ contact_phone: '07700 900123' }, which)).toEqual({ name: null, phone: '07700 900123' });
  });

  it('gives no contact without a number', () => {
    expect(emergencyContactFrom({ contact_name: 'Mary Kelly' }, which)).toBeNull();
  });

  it('points at questions the form really asks', () => {
    const keys = ACTUAL_QUESTIONS.map((question) => question.key);

    expect(keys).toContain(EMERGENCY_CONTACT.phoneKey);
    if (EMERGENCY_CONTACT.nameKey) expect(keys).toContain(EMERGENCY_CONTACT.nameKey);
  });
});
