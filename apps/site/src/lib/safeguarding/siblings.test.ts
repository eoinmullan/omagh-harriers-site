import { describe, expect, it } from 'vitest';
import { groupRevealRule, planSafeguardingForm, revealRules, type Answers } from './forms';
import { SECTIONS, type Question } from './questions';
import {
  DIFFERENT_DETAILS,
  FOR_THIS_CHILD_ONLY,
  PARENT_DETAILS_CHOICE,
  SHARES_PARENT_DETAILS,
  answersToStore,
  describeDetails,
  detailsOnFile,
  followers,
  parentDetailsView,
  savedLine,
  typedForView,
  withParentDetailsChoice,
  type SiblingForm,
} from './siblings';

const mumAndDad: Answers = {
  adult_1_name: 'Mary Hackett',
  adult_1_relationship: 'Mother',
  adult_1_phone: '07700 900123',
  adult_1_email: 'mary@example.com',
  adult_2_name: 'John Hackett',
  adult_2_relationship: 'Father',
  adult_2_phone: '07700 900456',
  adult_2_email: 'john@example.com',
};

const grandparents: Answers = { ...mumAndDad, adult_1_name: 'Nora Hackett', adult_1_relationship: 'Grandmother', adult_1_phone: '07700 900789' };

function sibling(overrides: Partial<SiblingForm> = {}): SiblingForm {
  return { memberId: 'm-paidi', firstName: 'Páidí', answers: { school: 'St Conor’s', ...mumAndDad }, ...overrides };
}

const sharing = sibling({ memberId: 'm-saorlaith', firstName: 'Saorlaith', answers: { school: 'Gaelscoil', ...mumAndDad, [SHARES_PARENT_DETAILS]: true } });

function parentQuestions(sections: ReturnType<typeof withParentDetailsChoice>): Question[] {
  return sections.find((section) => section.questions.some((question) => question.key === 'adult_1_name'))!.questions as Question[];
}

describe('detailsOnFile', () => {
  it("offers a sibling's details, choosing that sibling's form", () => {
    expect(detailsOnFile([sibling()])).toEqual([{ value: 'same:m-paidi', firstNames: ['Páidí'], details: mumAndDad }]);
  });

  it('offers details two siblings share once, naming both', () => {
    const sets = detailsOnFile([sibling(), sibling({ memberId: 'm-orla', firstName: 'Orla' })]);

    expect(sets.map((set) => set.firstNames)).toEqual([['Páidí', 'Orla']]);
  });

  it('offers each different set of details, in the order given', () => {
    const sets = detailsOnFile([sibling(), sibling({ memberId: 'm-orla', firstName: 'Orla', answers: grandparents })]);

    expect(sets.map((set) => set.value)).toEqual(['same:m-paidi', 'same:m-orla']);
  });
});

describe('parentDetailsView', () => {
  it('is the form as it always was with no sibling on file', () => {
    expect(parentDetailsView(mumAndDad, []).kind).toBe('alone');
  });

  it('asks the parent to choose on a new form', () => {
    expect(parentDetailsView(null, [sibling()]).kind).toBe('choose');
  });

  it("shares a form's details with a sibling that chose them", () => {
    const view = parentDetailsView(mumAndDad, [sharing]);

    expect(view.kind === 'shared' && view.with.map((form) => form.firstName)).toEqual(['Saorlaith']);
  });

  it('shares with a sibling when this form chose to share', () => {
    expect(parentDetailsView({ ...mumAndDad, [SHARES_PARENT_DETAILS]: true }, [sibling()]).kind).toBe('shared');
  });

  it('keeps the same details typed twice apart, since nobody said to share them', () => {
    expect(parentDetailsView(mumAndDad, [sibling()]).kind).toBe('own');
  });

  it('keeps details of its own apart', () => {
    expect(parentDetailsView(grandparents, [sharing]).kind).toBe('own');
  });
});

describe('withParentDetailsChoice', () => {
  it('leaves the form as it was with no sibling on file', () => {
    expect(withParentDetailsChoice(SECTIONS, 'Saorlaith', { kind: 'alone' })).toEqual(SECTIONS);
  });

  it('asks the choice first on a new form, with nothing chosen, and the boxes only for different details', () => {
    const sections = withParentDetailsChoice(SECTIONS, 'Saorlaith', parentDetailsView(null, [sibling()]));

    const plan = planSafeguardingForm(() => '', sections.flatMap((section) => section.questions));

    const keys = 'problems' in plan ? plan.problems.map((problem) => problem.key) : [];
    expect(keys).toContain(PARENT_DETAILS_CHOICE);
    expect(keys).not.toContain('adult_1_name');
  });

  it("words a new form's options, with the sibling's details under the first", () => {
    const [choice] = parentQuestions(withParentDetailsChoice(SECTIONS, 'Saorlaith', parentDetailsView(null, [sibling()])));

    expect(choice!.kind === 'pick' && choice.options).toEqual([
      {
        value: 'same:m-paidi',
        label: "Use the same details as Páidí's form",
        detail: 'Mary Hackett (Mother)\n07700 900123, mary@example.com\nJohn Hackett (Father)\n07700 900456, john@example.com',
      },
      { value: DIFFERENT_DETAILS, label: 'Enter different details for Saorlaith' },
    ]);
  });

  it('offers keeping its own details first, chosen, on a form that has them', () => {
    const view = parentDetailsView(grandparents, [sharing]);
    const [choice] = parentQuestions(withParentDetailsChoice(SECTIONS, 'Páidí', view));

    expect(choice!.kind === 'pick' && choice.options.map((option) => option.label)).toEqual([
      "Keep Páidí's own details",
      "Use the same details as Saorlaith's form",
    ]);
    expect(typedForView(view)).toEqual({ [PARENT_DETAILS_CHOICE]: DIFFERENT_DETAILS });
  });

  it('shows a shared form its boxes, naming the forms a change also changes', () => {
    const questions = parentQuestions(withParentDetailsChoice(SECTIONS, 'Páidí', parentDetailsView(mumAndDad, [sharing])));

    expect(questions[0]).toEqual({
      key: FOR_THIS_CHILD_ONLY,
      kind: 'tick',
      label: "Shared with Saorlaith's form",
      hint: "Changing these details here changes them on Saorlaith's form too.",
      statement: 'Change these for Páidí only',
    });
    expect(questions.find((question) => question.key === 'adult_1_name')!.shownAfter).toBeUndefined();
  });

  it('shows the boxes without JavaScript once different details are chosen', () => {
    const sections = withParentDetailsChoice(SECTIONS, 'Saorlaith', parentDetailsView(null, [sibling()]));

    const css = revealRules(sections.flatMap((section) => section.questions), 'f');

    expect(css).toContain(`#f:not(:has(input[name="${PARENT_DETAILS_CHOICE}"][value="different"]:checked)) #question-adult_1_name { display: none; }`);
  });
});

describe('groupRevealRule', () => {
  it("hides an adult's heading until different details are chosen", () => {
    const sections = withParentDetailsChoice(SECTIONS, 'Saorlaith', parentDetailsView(null, [sibling()]));
    const questions = sections.flatMap((section) => section.questions);
    const firstAdult = questions.filter((question) => question.group === 'First adult');

    expect(groupRevealRule(firstAdult, questions, 'f')).toBe(
      `#f:not(:has(input[name="${PARENT_DETAILS_CHOICE}"][value="different"]:checked)) #group-adult_1_name { display: none; }`,
    );
  });

  it('hides nothing for a group asked whatever the answers', () => {
    const firstAdult = SECTIONS.flatMap((section) => section.questions).filter((question) => question.group === 'First adult');

    expect(groupRevealRule(firstAdult, firstAdult, 'f')).toBe('');
  });
});

describe('describeDetails', () => {
  it('leaves out what was never given', () => {
    expect(describeDetails({ adult_1_name: 'Mary Hackett', adult_1_phone: '07700 900123' })).toBe('Mary Hackett\n07700 900123');
  });
});

describe('answersToStore', () => {
  const choose = parentDetailsView(null, [sibling()]);

  it("stores the sibling's details for the same details, and that the form shares them", () => {
    const answers = answersToStore({ school: 'St Conor’s', [PARENT_DETAILS_CHOICE]: 'same:m-paidi' }, choose);

    expect(answers).toEqual({ school: 'St Conor’s', ...mumAndDad, [SHARES_PARENT_DETAILS]: true });
  });

  it('stores what was typed for different details, and that the form stands alone', () => {
    const answers = answersToStore({ ...grandparents, [PARENT_DETAILS_CHOICE]: DIFFERENT_DETAILS }, choose);

    expect(answers).toEqual({ ...grandparents, [SHARES_PARENT_DETAILS]: false });
  });

  it('stores a form with no sibling on file as it was answered', () => {
    expect(answersToStore(mumAndDad, { kind: 'alone' })).toEqual(mumAndDad);
  });

  it('stops a shared form sharing when it is changed for this child only', () => {
    const answers = answersToStore({ ...grandparents, [FOR_THIS_CHILD_ONLY]: true }, parentDetailsView(mumAndDad, [sharing]), mumAndDad);

    expect(answers).toEqual({ ...grandparents, [SHARES_PARENT_DETAILS]: false });
  });

  it('leaves a shared form that never said it shared as it was, so an unchanged form writes nothing', () => {
    expect(answersToStore(mumAndDad, parentDetailsView(mumAndDad, [sharing]), mumAndDad)).toEqual(mumAndDad);
  });

  it('marks a shared form that had stood alone as sharing again', () => {
    const before = { ...mumAndDad, [SHARES_PARENT_DETAILS]: false };

    expect(answersToStore(mumAndDad, parentDetailsView(before, [sharing]), before)).toEqual({ ...mumAndDad, [SHARES_PARENT_DETAILS]: true });
  });

  it('leaves a form keeping its own details as it was', () => {
    const answers = answersToStore({ ...grandparents, [PARENT_DETAILS_CHOICE]: DIFFERENT_DETAILS }, parentDetailsView(grandparents, [sharing]), grandparents);

    expect(answers).toEqual(grandparents);
  });
});

describe('followers', () => {
  const changed = { ...mumAndDad, adult_1_phone: '07700 900999' };

  it('changes the details on a form that chose to share them, keeping its other answers', () => {
    const [follower] = followers(mumAndDad, changed, [sharing]);

    expect(follower!.answers).toEqual({ school: 'Gaelscoil', ...changed, [SHARES_PARENT_DETAILS]: true });
    expect(follower!.contacts.map((contact) => contact.phone)).toEqual(['07700 900999', '07700 900456']);
  });

  it('changes the form a sharing form chose the details of', () => {
    const before = { ...mumAndDad, [SHARES_PARENT_DETAILS]: true };

    const followed = followers(before, { ...changed, [SHARES_PARENT_DETAILS]: true }, [sibling()]);

    expect(followed.map((follower) => follower.firstName)).toEqual(['Páidí']);
  });

  it('changes nothing else when a form stops sharing', () => {
    expect(followers(mumAndDad, { ...changed, [SHARES_PARENT_DETAILS]: false }, [sharing])).toEqual([]);
  });

  it('leaves the same details typed twice apart', () => {
    expect(followers(mumAndDad, changed, [sibling()])).toEqual([]);
  });

  it('changes nothing when the details are as they were, or the form is new', () => {
    expect(followers(mumAndDad, { ...mumAndDad, school: 'Elsewhere' }, [sharing])).toEqual([]);
    expect(followers(null, grandparents, [sharing])).toEqual([]);
  });
});

describe('savedLine', () => {
  it('says which other forms changed', () => {
    expect(savedLine('Páidí', [])).toBe("Páidí's form is saved. Thank you.");
    expect(savedLine('Páidí', [{ firstName: 'Saorlaith' }])).toBe(
      "Páidí's form is saved, and the parent or guardian details are changed on Saorlaith's too. Thank you.",
    );
  });
});
