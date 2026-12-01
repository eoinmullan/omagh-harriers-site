import { describe, expect, it } from 'vitest';
import {
  childrenToAsk,
  childrenWithNoForm,
  formStandingOf,
  formMode,
  formStatusLine,
  fullLabel,
  isUnchanged,
  problemOnLeaving,
  problemsStillShown,
  sentLine,
  formsToDelete,
  answeredSections,
  emergencyContactsFrom,
  emergencyDetailsFrom,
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
  EMERGENCY_DETAILS,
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

const NOW = { today: TODAY, grace: new Map([[2027, '2027-01-31']]), onSale: 2027 };

function formFor(member_id: string, overrides: Partial<FormOnFile> = {}): FormOnFile {
  return { member_id, questions_version: QUESTIONS_VERSION, season: 2027, updated_at: '2026-11-20T10:00:00Z', ...overrides };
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

    expect(plan).toEqual({ problems: [{ key: 'consent', message: 'Choose Yes or No.' }] });
  });

  it('asks for a required answer left blank', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, email: '  ' }), QUESTIONS);

    expect(plan).toEqual({ problems: [{ key: 'email', message: 'Enter an email address, like name@example.com.' }] });
  });

  it('refuses an email address with no domain', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, email: 'parent@example' }), QUESTIONS);

    expect(plan).toEqual({ problems: [{ key: 'email', message: 'Enter an email address, like name@example.com.' }] });
  });

  it('accepts an international phone number', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, phone: '+353 (87) 123-4567' }), QUESTIONS);

    expect(plan).toMatchObject({ answers: { phone: '+353 (87) 123-4567' } });
  });

  it('refuses a phone number with letters in it, or too few digits', () => {
    const letters = planSafeguardingForm(typed({ ...FILLED_IN, phone: 'ring mum' }), QUESTIONS);
    const short = planSafeguardingForm(typed({ ...FILLED_IN, phone: '12345' }), QUESTIONS);

    expect(letters).toEqual({ problems: [{ key: 'phone', message: 'Enter a phone number, like 07700 900123.' }] });
    expect(short).toEqual({ problems: [{ key: 'phone', message: 'Enter a phone number, like 07700 900123.' }] });
  });

  it('refuses free text that is too long', () => {
    const plan = planSafeguardingForm(typed({ ...FILLED_IN, notes: 'x'.repeat(TEXT_ANSWER_MAX + 1) }), QUESTIONS);

    expect(plan).toEqual({ problems: [{ key: 'notes', message: `Use up to ${TEXT_ANSWER_MAX} characters. This has ${TEXT_ANSWER_MAX + 1}.` }] });
  });
});

describe('planSafeguardingForm, several problems', () => {
  it('lists every problem at once, in the order the form asks them', () => {
    const plan = planSafeguardingForm(typed({ consent: '', email: 'parent@example', phone: '' }), QUESTIONS);

    expect(plan).toEqual({
      problems: [
        { key: 'consent', message: 'Choose Yes or No.' },
        { key: 'email', message: 'Enter an email address, like name@example.com.' },
        { key: 'phone', message: 'Enter a phone number, like 07700 900123.' },
      ],
    });
  });
});

describe('problemsStillShown', () => {
  const problems = [
    { key: 'email', message: 'Enter an email address, like name@example.com.' },
    { key: 'conditions_detail', message: 'Fill this in.' },
  ];

  it('keeps a problem shown after Save until it is fixed', () => {
    expect(problemsStillShown(new Set(['email', 'phone']), problems)).toEqual([problems[0]]);
  });

  it('holds back a new problem until the next Save', () => {
    expect(problemsStillShown(new Set(['email']), problems).map((problem) => problem.key)).not.toContain('conditions_detail');
  });
});

describe('problemOnLeaving', () => {
  const email: Question = { key: 'email', kind: 'email', label: 'Email' };

  it('says at once when an email address is the wrong shape', () => {
    expect(problemOnLeaving(email, 'parent@example')).toEqual({ key: 'email', message: 'Enter an email address, like name@example.com.' });
  });

  it('says nothing about an empty box until Save', () => {
    expect(problemOnLeaving(email, '  ')).toBeNull();
  });

  it('says nothing about a good answer, or a box that is not an email or phone', () => {
    expect(problemOnLeaving(email, 'parent@example.com')).toBeNull();
    expect(problemOnLeaving({ key: 'school', kind: 'line', label: 'School' }, 'x')).toBeNull();
  });
});

describe('fullLabel', () => {
  it("names a grouped question's group, for reading away from the form", () => {
    expect(fullLabel({ group: 'First adult', label: 'Emergency phone number' })).toBe("First adult's emergency phone number");
  });

  it('leaves an ungrouped label as it is', () => {
    expect(fullLabel({ label: 'School' })).toBe('School');
  });
});

describe('formMode', () => {
  it("opens this season's form as a summary, and as the form when changing it", () => {
    expect(formMode(formFor('m-aoife', { season: 2027 }), 2027, false)).toBe('view');
    expect(formMode(formFor('m-aoife', { season: 2027 }), 2027, true)).toBe('change');
  });

  it("opens last season's form for renewing", () => {
    expect(formMode(formFor('m-aoife', { season: 2026 }), 2027, false)).toBe('renew');
  });

  it('opens a new form when there is none, or it answered older questions', () => {
    expect(formMode(undefined, 2027, false)).toBe('new');
    expect(formMode(formFor('m-aoife', { questions_version: QUESTIONS_VERSION - 1 }), 2027, false)).toBe('new');
  });
});

describe('isUnchanged', () => {
  it('sees answers exactly as they are on file as unchanged', () => {
    expect(isUnchanged({ consent: true, email: 'a@b.com' }, { email: 'a@b.com', consent: true })).toBe(true);
  });

  it('sees a changed, added or removed answer as a change', () => {
    expect(isUnchanged({ consent: false, email: 'a@b.com' }, { consent: true, email: 'a@b.com' })).toBe(false);
    expect(isUnchanged({ consent: true, email: 'a@b.com', notes: 'x' }, { consent: true, email: 'a@b.com' })).toBe(false);
    expect(isUnchanged({ consent: true }, { consent: true, email: 'a@b.com' })).toBe(false);
  });

  it('sees anything but answers on file as a change', () => {
    expect(isUnchanged({ consent: true }, null)).toBe(false);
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

    expect(plan).toEqual({ problems: [{ key: 'school', message: 'Fill this in.' }] });
  });

  it('asks for a choice that was skipped', () => {
    const plan = planSafeguardingForm(typed({ ...ALL_GIVEN, school_year: '' }), OTHER_KINDS);

    expect(plan).toEqual({ problems: [{ key: 'school_year', message: 'Choose one from the list.' }] });
  });

  it('refuses a choice the question does not offer', () => {
    const plan = planSafeguardingForm(typed({ ...ALL_GIVEN, school_year: 'Year 14' }), OTHER_KINDS);

    expect(plan).toEqual({ problems: [{ key: 'school_year', message: 'Choose one from the list.' }] });
  });

  it('refuses the form until an agreement is ticked', () => {
    const plan = planSafeguardingForm(typed({ ...ALL_GIVEN, training: '' }), OTHER_KINDS);

    expect(plan).toEqual({ problems: [{ key: 'training', message: 'Tick the box to agree.' }] });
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

    expect(plan).toEqual({ problems: [{ key: 'conditions_detail', message: 'Fill this in.' }] });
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

    expect(plan).toEqual({ problems: [{ key: 'consent', message: 'Tick the box to agree.' }] });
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
      intro: 'Tell us about {name} for {season}.',
      questions: [
        { key: 'first_aid', kind: 'yes-no', label: 'Can our coaches give {name} basic first aid?', hint: 'If {name} is hurt' },
        { key: 'training', kind: 'agreement', label: 'Taking part', statement: '{name} may train.' },
      ],
    },
  ];

  it("puts the child's first name and the season wherever the form asks for them", () => {
    const [section] = sectionsFor({ name: 'Aoife', season: 2027 }, SECTIONS_WITH_NAMES);

    expect(section.title).toBe('About Aoife');
    expect(section.intro).toBe('Tell us about Aoife for 2027.');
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

  it('counts a choice as answered once the dropdown is off its blank first option', () => {
    const questions: Question[] = [
      { key: 'year', kind: 'choice', label: 'Year', options: ['P7', 'Year 8'] },
      { key: 'why', kind: 'line', label: 'Why', shownAfter: [{ anyAnswerTo: 'year' }] },
    ];

    expect(revealRules(questions, 'f')).toBe('#f:not(:has(select[name="year"] option[value=""]:not(:checked))) #question-why { display: none; }');
  });

  it('has nothing to hide when nothing follows on', () => {
    expect(revealRules(QUESTIONS, 'the-form')).toBe('');
  });
});

describe('formStandingOf', () => {
  const grace = new Map([[2027, '2027-01-31']]);
  const inNovember = { today: '2026-11-28', grace, onSale: 2027 };
  const inJanuary = { ...inNovember, today: '2027-01-31' };
  const inFebruary = { ...inNovember, today: '2027-02-01' };

  it("is current with a form for the season on sale", () => {
    expect(formStandingOf(formFor('m-aoife', { season: 2027 }), inNovember)).toBe('current');
  });

  it("is due with last season's form while it still counts", () => {
    expect(formStandingOf(formFor('m-aoife', { season: 2026 }), inNovember)).toBe('due');
    expect(formStandingOf(formFor('m-aoife', { season: 2026 }), inJanuary)).toBe('due');
  });

  it("is missing once last season's grace period has ended", () => {
    expect(formStandingOf(formFor('m-aoife', { season: 2026 }), inFebruary)).toBe('missing');
  });

  it('is missing with no grace period set, from 1 January', () => {
    expect(formStandingOf(formFor('m-aoife', { season: 2026 }), { ...inJanuary, grace: new Map() })).toBe('missing');
  });

  it('is missing with a form saved against older questions, or no form', () => {
    expect(formStandingOf(formFor('m-aoife', { season: 2027, questions_version: QUESTIONS_VERSION - 1 }), inNovember)).toBe('missing');
    expect(formStandingOf(undefined, inNovember)).toBe('missing');
  });
});

describe('childrenWithNoForm and childrenToAsk', () => {
  const aoife = child('m-aoife', 'Aoife', '2014-03-02');
  const cian = child('m-cian', 'Cian', '2016-09-10');
  const niall = child('m-niall', 'Niall', '1980-01-15');
  const forms = new Map([
    [aoife.id, formFor(aoife.id, { season: 2026 })],
    [niall.id, formFor(niall.id, { season: 2027 })],
  ]);

  it('finds the under-18s whose form no longer counts, and never an adult', () => {
    expect(childrenWithNoForm([aoife, cian, niall], forms, NOW)).toEqual([cian]);
  });

  it("asks for this season's form from those with none and those with last season's", () => {
    expect(childrenToAsk([aoife, cian, niall], forms, NOW)).toEqual([aoife, cian]);
  });

  it('stops asking on their eighteenth birthday', () => {
    const turning18 = child('m-orla', 'Órla', '2008-11-28');

    expect(childrenToAsk([turning18], new Map(), NOW)).toEqual([]);
  });
});

describe('reminderLine', () => {
  it("names one child and the season's form they need", () => {
    expect(reminderLine([{ first_name: 'Cian' }], 2027)).toBe('Cian needs a 2027 safeguarding form.');
  });

  it('names several', () => {
    expect(reminderLine([{ first_name: 'Aoife' }, { first_name: 'Cian' }], 2027)).toBe('Aoife and Cian need a 2027 safeguarding form.');
  });
});

describe('formStatusLine', () => {
  it('says when a current form was sent', () => {
    expect(formStatusLine(formFor('m-aoife', { season: 2027 }), NOW)).toEqual({ line: 'Sent 20 November 2026', action: 'view' });
  });

  it("asks for this season's when last season's is on file", () => {
    expect(formStatusLine(formFor('m-aoife', { season: 2026 }), NOW)).toEqual({ line: '2026 form on file. Please renew it for 2027', action: 'renew' });
  });

  it("renews last season's form even after its grace period", () => {
    const now = { ...NOW, today: '2027-03-01' };

    expect(formStatusLine(formFor('m-aoife', { season: 2026 }), now)).toEqual({ line: 'Not filled in for 2027 yet', action: 'renew' });
  });

  it('says the questions changed when the form answered older ones', () => {
    expect(formStatusLine(formFor('m-aoife', { season: 2027, questions_version: QUESTIONS_VERSION - 1 }), NOW)).toEqual({
      line: 'The questions have changed. Please fill it in again',
      action: 'fill-in',
    });
  });

  it('says it has not been filled in for this season', () => {
    expect(formStatusLine(undefined, NOW)).toEqual({ line: 'Not filled in for 2027 yet', action: 'fill-in' });
  });
});

describe('sentLine', () => {
  it('says when a form was sent, and for which season', () => {
    expect(sentLine(formFor('m-aoife'))).toBe('Sent 20 November 2026, for the 2027 season');
  });
});

describe('formsToDelete', () => {
  const grace = new Map([[2027, '2027-01-31']]);

  it("deletes a form once its season and the next one's grace period are over", () => {
    const forms = [formFor('m-old', { season: 2026 }), formFor('m-new', { season: 2027 })];

    expect(formsToDelete(forms, { today: '2027-02-01', grace, onSale: 2027 })).toEqual(['m-old']);
  });

  it("keeps last season's form while it still counts", () => {
    expect(formsToDelete([formFor('m-old', { season: 2026 })], { today: '2027-01-31', grace, onSale: 2027 })).toEqual([]);
  });

  it('keeps a form for a season that still counts even if the questions have changed since', () => {
    const form = formFor('m-aoife', { season: 2027, questions_version: QUESTIONS_VERSION - 1 });

    expect(formsToDelete([form], { today: '2027-02-01', grace, onSale: 2027 })).toEqual([]);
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
  const questions: Question[] = [
    { key: 'email', kind: 'email', label: 'Email' },
    { key: 'school_year', kind: 'choice', label: 'School year', options: ['P6', 'P7'], freshEachSeason: true },
    { key: 'photos', kind: 'yes-no', label: 'Photos?', freshEachSeason: true },
    { key: 'training', kind: 'agreement', label: 'Taking part', statement: 'Aoife may train.' },
  ];
  const answers = { email: 'parent@example.com', school_year: 'P6', photos: true, training: true };

  it("fills the boxes from this season's form, as it was sent", () => {
    const form = { answers, questions_version: QUESTIONS_VERSION, season: 2027 };

    expect(typedFrom(form, 2027, questions)).toEqual({ email: 'parent@example.com', school_year: 'P6', photos: 'yes', training: 'yes' });
  });

  it("fills last season's answers in, but asks the consents and the school year again", () => {
    const form = { answers, questions_version: QUESTIONS_VERSION, season: 2026 };

    expect(typedFrom(form, 2027, questions)).toEqual({ email: 'parent@example.com' });
  });

  it('starts blank when the answers were to older questions', () => {
    const form = { answers, questions_version: QUESTIONS_VERSION - 1, season: 2027 };

    expect(typedFrom(form, 2027, questions)).toEqual({});
  });
});

describe('the questions asked again each season', () => {
  it('include every consent and the school year', () => {
    const fresh = ACTUAL_QUESTIONS.filter((question) => question.kind === 'agreement' || question.freshEachSeason).map((question) => question.key);

    expect(fresh).toEqual(expect.arrayContaining(['school_year', 'medical_consent', 'training', 'keeping_details_up_to_date', 'first_aid', 'photos']));
  });
});

describe('emergencyDetailsFrom', () => {
  const keys = { medicalKey: 'conditions_detail', medicationKey: 'medication_detail', supportKey: 'support', firstAidKey: 'first_aid' };

  it('takes what to know at an incident, and whether first aid was refused', () => {
    const details = emergencyDetailsFrom(
      { conditions_detail: 'Asthma', medication_detail: 'Inhaler', support: 'Wears glasses', first_aid: false, photos: false, school: 'St Mary’s' },
      keys,
    );

    expect(details).toEqual({ medical: 'Asthma', medication: 'Inhaler', support: 'Wears glasses', firstAidRefused: true });
  });

  it('gives nothing when there is nothing to know', () => {
    expect(emergencyDetailsFrom({ first_aid: true, photos: false }, keys)).toBeNull();
  });

  it('gives a refusal of first aid on its own', () => {
    expect(emergencyDetailsFrom({ first_aid: false }, keys)).toEqual({ medical: null, medication: null, support: null, firstAidRefused: true });
  });

  it('points at questions the form really asks', () => {
    const keys = ACTUAL_QUESTIONS.map((question) => question.key);

    expect(keys).toEqual(expect.arrayContaining(Object.values(EMERGENCY_DETAILS)));
  });
});

describe('answeredSections', () => {
  const sections: Section[] = [
    {
      title: 'About Aoife',
      questions: [
        { key: 'school', kind: 'line', label: 'School' },
        { key: 'first_aid', kind: 'yes-no', label: 'First aid?' },
      ],
    },
    {
      title: 'Medical',
      questions: [
        { key: 'conditions', kind: 'yes-no', label: 'Any conditions?' },
        { key: 'conditions_detail', kind: 'text', label: 'Details', shownAfter: [{ yesTo: 'conditions' }] },
      ],
    },
    { title: 'To take part', questions: [{ key: 'training', kind: 'agreement', label: 'Taking part', statement: 'Aoife may train.' }] },
  ];

  it('lists each answer under its question, in the form\'s order', () => {
    const answered = answeredSections(sections, { school: 'St Mary’s PS', first_aid: false, conditions: false, training: true });

    expect(answered).toEqual([
      { title: 'About Aoife', rows: [{ label: 'School', value: 'St Mary’s PS' }, { label: 'First aid?', value: 'No' }] },
      { title: 'Medical', rows: [{ label: 'Any conditions?', value: 'No' }] },
      { title: 'To take part', rows: [{ label: 'Taking part', value: 'Agreed: Aoife may train.' }] },
    ]);
  });

  it("names a grouped question's group", () => {
    const grouped: Section[] = [{ title: 'Parents', questions: [{ key: 'adult_1_name', group: 'First adult', kind: 'line', label: 'Name' }] }];

    expect(answeredSections(grouped, { adult_1_name: 'Mary Kelly' })).toEqual([
      { title: 'Parents', rows: [{ label: "First adult's name", value: 'Mary Kelly' }] },
    ]);
  });

  it('leaves out a section with nothing answered in it', () => {
    expect(answeredSections(sections, { school: 'St Mary’s PS' }).map((section) => section.title)).toEqual(['About Aoife']);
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
