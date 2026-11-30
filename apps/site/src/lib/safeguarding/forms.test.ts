import { describe, expect, it } from 'vitest';
import {
  childrenWithNoForm,
  emergencyContactsFrom,
  isOnFile,
  planSafeguardingForm,
  reminderLine,
  revealRules,
  sectionsFor,
  typedFrom,
  whyNotThisChild,
  type FormOnFile,
} from './forms';
import {
  EMERGENCY_CONTACTS,
  QUESTIONS as ACTUAL_QUESTIONS,
  QUESTIONS_VERSION,
  SECTIONS,
  TEXT_ANSWER_MAX,
  triggerKey,
  type Question,
  type Section,
} from './questions';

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

describe('planSafeguardingForm, the other kinds of question', () => {
  const OTHER_KINDS: Question[] = [
    { key: 'school', kind: 'line', label: 'School' },
    { key: 'school_year', kind: 'choice', label: 'School year', options: ['P7', 'Year 8'] },
    { key: 'training', kind: 'agreement', label: 'Taking part', statement: 'I give permission for them to train.' },
  ];
  const ALL_GIVEN = { school: 'St Mary’s  PS', school_year: 'Year 8', training: 'yes' };

  it('turns what was typed into answers', () => {
    const plan = planSafeguardingForm(typed(ALL_GIVEN), OTHER_KINDS);

    expect(plan).toEqual({ answers: { school: 'St Mary’s PS', school_year: 'Year 8', training: true } });
  });

  it('asks for a one-line answer left blank', () => {
    const plan = planSafeguardingForm(typed({ ...ALL_GIVEN, school: ' ' }), OTHER_KINDS);

    expect(plan).toEqual({ problem: 'Fill in "School".' });
  });

  it('asks for a choice that was skipped', () => {
    const plan = planSafeguardingForm(typed({ ...ALL_GIVEN, school_year: '' }), OTHER_KINDS);

    expect(plan).toEqual({ problem: 'Choose an answer for "School year".' });
  });

  it('refuses a choice the question does not offer', () => {
    const plan = planSafeguardingForm(typed({ ...ALL_GIVEN, school_year: 'Year 14' }), OTHER_KINDS);

    expect(plan).toEqual({ problem: 'Choose an answer for "School year".' });
  });

  it('refuses the form until an agreement is ticked', () => {
    const plan = planSafeguardingForm(typed({ ...ALL_GIVEN, training: '' }), OTHER_KINDS);

    expect(plan).toEqual({ problem: 'Tick the box for "Taking part" to send the form.' });
  });
});

describe('planSafeguardingForm, questions shown after an answer', () => {
  const FOLLOW_UPS: Question[] = [
    { key: 'conditions', kind: 'yes-no', label: 'Any conditions?' },
    { key: 'conditions_detail', kind: 'text', label: 'Conditions details', shownAfter: [{ yesTo: 'conditions' }] },
    { key: 'other', kind: 'text', label: 'Anything else', optional: true },
    {
      key: 'consent',
      kind: 'agreement',
      label: 'Consent',
      statement: 'Keep it.',
      shownAfter: [{ yesTo: 'conditions' }, { anyAnswerTo: 'other' }],
    },
  ];

  it('asks a follow-up after a Yes, and needs it answered', () => {
    const plan = planSafeguardingForm(typed({ conditions: 'yes', consent: 'yes' }), FOLLOW_UPS);

    expect(plan).toEqual({ problem: 'Fill in "Conditions details".' });
  });

  it('keeps a follow-up given after a Yes', () => {
    const plan = planSafeguardingForm(typed({ conditions: 'yes', conditions_detail: 'Asthma', consent: 'yes' }), FOLLOW_UPS);

    expect(plan).toEqual({ answers: { conditions: true, conditions_detail: 'Asthma', consent: true } });
  });

  it('skips a follow-up after a No, and drops anything left in it', () => {
    const plan = planSafeguardingForm(typed({ conditions: 'no', conditions_detail: 'Asthma', consent: 'yes' }), FOLLOW_UPS);

    expect(plan).toEqual({ answers: { conditions: false } });
  });

  it('shows a question when any of its triggers is met', () => {
    const plan = planSafeguardingForm(typed({ conditions: 'no', other: 'Wears glasses' }), FOLLOW_UPS);

    expect(plan).toEqual({ problem: 'Tick the box for "Consent" to send the form.' });
  });
});

describe('the questions the form asks', () => {
  const keys = ACTUAL_QUESTIONS.map((question) => question.key);

  it('names every answer once', () => {
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('names answers in lower case, digits and underscores, so they are safe in a CSS selector', () => {
    for (const key of keys) expect(key).toMatch(/^[a-z0-9_]+$/);
  });

  it('flattens the sections in order', () => {
    expect(SECTIONS.flatMap((section) => section.questions)).toEqual(ACTUAL_QUESTIONS);
  });

  it('shows a question only after questions asked before it', () => {
    ACTUAL_QUESTIONS.forEach((question, index) => {
      const earlier = keys.slice(0, index);
      for (const trigger of question.shownAfter ?? []) expect(earlier).toContain(triggerKey(trigger));
    });
  });

  it('gives every choice something to choose', () => {
    for (const question of ACTUAL_QUESTIONS) if (question.kind === 'choice') expect(question.options.length).toBeGreaterThan(1);
  });
});

describe('sectionsFor', () => {
  const SECTIONS_WITH_NAMES: Section[] = [
    {
      title: 'About {name}',
      intro: 'Tell us about {name}.',
      questions: [
        { key: 'first_aid', kind: 'yes-no', label: 'Can our coaches give {name} basic first aid?', hint: 'If {name} is hurt' },
        { key: 'training', kind: 'agreement', label: 'Taking part', statement: '{name} may train.' },
      ],
    },
  ];

  it("puts the child's first name wherever a question asks for it", () => {
    const [section] = sectionsFor('Aoife', SECTIONS_WITH_NAMES);

    expect(section.title).toBe('About Aoife');
    expect(section.intro).toBe('Tell us about Aoife.');
    expect(section.questions[0]).toMatchObject({ label: 'Can our coaches give Aoife basic first aid?', hint: 'If Aoife is hurt' });
    expect(section.questions[1]).toMatchObject({ statement: 'Aoife may train.' });
  });
});

describe('revealRules', () => {
  const FOLLOW_UPS: Question[] = [
    { key: 'conditions', kind: 'yes-no', label: 'Any conditions?' },
    { key: 'conditions_detail', kind: 'text', label: 'Details', shownAfter: [{ yesTo: 'conditions' }] },
    { key: 'other', kind: 'text', label: 'Anything else', optional: true },
    { key: 'consent', kind: 'agreement', label: 'Consent', statement: 'Keep it.', shownAfter: [{ yesTo: 'conditions' }, { anyAnswerTo: 'other' }] },
  ];

  it('hides each follow-up until one of its triggers is met', () => {
    const css = revealRules(FOLLOW_UPS, 'the-form');

    expect(css).toBe(
      [
        '#the-form:not(:has(input[name="conditions"][value="yes"]:checked)) #question-conditions_detail { display: none; }',
        '#the-form:not(:has(input[name="conditions"][value="yes"]:checked, :is(input, textarea)[name="other"]:not(:placeholder-shown))) #question-consent { display: none; }',
      ].join('\n'),
    );
  });

  it('counts a choice as answered once anything is picked', () => {
    const questions: Question[] = [
      { key: 'year', kind: 'choice', label: 'Year', options: ['P7', 'Year 8'] },
      { key: 'why', kind: 'line', label: 'Why', shownAfter: [{ anyAnswerTo: 'year' }] },
    ];

    expect(revealRules(questions, 'f')).toBe('#f:not(:has(input[name="year"]:checked)) #question-why { display: none; }');
  });

  it('has nothing to hide when nothing follows on', () => {
    expect(revealRules(QUESTIONS, 'the-form')).toBe('');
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

    expect(whyNotThisChild(elsewhere, HOUSEHOLD, TODAY)).toBe("That member isn't on your account.");
    expect(whyNotThisChild(null, HOUSEHOLD, TODAY)).toBe("That member isn't on your account.");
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

describe('emergencyContactsFrom', () => {
  const which = [
    { nameKey: 'adult_1_name', relationshipKey: 'adult_1_relationship', phoneKey: 'adult_1_phone' },
    { nameKey: 'adult_2_name', relationshipKey: 'adult_2_relationship', phoneKey: 'adult_2_phone' },
  ];

  it('takes each adult the form names, in order', () => {
    const contacts = emergencyContactsFrom(
      {
        adult_1_name: 'Mary Kelly',
        adult_1_relationship: 'Mother',
        adult_1_phone: '07700 900123',
        adult_2_name: 'Sean Kelly',
        adult_2_relationship: 'Father',
        adult_2_phone: '07700 900456',
      },
      which,
    );

    expect(contacts).toEqual([
      { name: 'Mary Kelly', relationship: 'Mother', phone: '07700 900123' },
      { name: 'Sean Kelly', relationship: 'Father', phone: '07700 900456' },
    ]);
  });

  it('gives a number with no name or relationship when those were left out', () => {
    expect(emergencyContactsFrom({ adult_1_phone: '07700 900123' }, which)).toEqual([{ name: null, relationship: null, phone: '07700 900123' }]);
  });

  it('leaves out an adult with no number', () => {
    expect(emergencyContactsFrom({ adult_1_name: 'Mary Kelly', adult_2_phone: '07700 900456' }, which)).toEqual([
      { name: null, relationship: null, phone: '07700 900456' },
    ]);
  });

  it('points at questions the form really asks', () => {
    const keys = ACTUAL_QUESTIONS.map((question) => question.key);

    for (const contact of EMERGENCY_CONTACTS) {
      expect(keys).toContain(contact.phoneKey);
      if (contact.nameKey) expect(keys).toContain(contact.nameKey);
      if (contact.relationshipKey) expect(keys).toContain(contact.relationshipKey);
    }
  });
});
