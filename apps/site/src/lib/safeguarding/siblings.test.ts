import { describe, expect, it } from 'vitest';
import { groupRevealRule, planSafeguardingForm, revealRules, type Answers } from './forms';
import { SECTIONS } from './questions';
import {
  DIFFERENT_DETAILS,
  PARENT_DETAILS_CHOICE,
  SHARES_PARENT_DETAILS,
  answersToStore,
  choiceOnFile,
  describeDetails,
  detailsOnFile,
  followers,
  savedLine,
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

describe('withParentDetailsChoice', () => {
  it('leaves the form as it was with no sibling on file', () => {
    expect(withParentDetailsChoice(SECTIONS, 'Saorlaith', [])).toEqual(SECTIONS);
  });

  it('asks the choice first, with nothing chosen, and the boxes only for different details', () => {
    const sections = withParentDetailsChoice(SECTIONS, 'Saorlaith', detailsOnFile([sibling()]));
    const questions = sections.flatMap((section) => section.questions);

    const plan = planSafeguardingForm(() => '', questions);

    expect('problems' in plan && plan.problems.map((problem) => problem.key)).toContain(PARENT_DETAILS_CHOICE);
    expect('problems' in plan && plan.problems.map((problem) => problem.key)).not.toContain('adult_1_name');
  });

  it("words each option for the parent, with the sibling's details under it", () => {
    const [, parents] = withParentDetailsChoice(SECTIONS, 'Saorlaith', detailsOnFile([sibling()]));
    const choice = parents!.questions[0]!;

    expect(choice.kind === 'pick' && choice.options).toEqual([
      {
        value: 'same:m-paidi',
        label: "Use the same details as Páidí's form",
        detail: 'Mary Hackett (Mother)\n07700 900123, mary@example.com\nJohn Hackett (Father)\n07700 900456, john@example.com',
      },
      { value: DIFFERENT_DETAILS, label: 'Enter different details for Saorlaith' },
    ]);
  });

  it('shows the boxes without JavaScript once different details are chosen', () => {
    const sections = withParentDetailsChoice(SECTIONS, 'Saorlaith', detailsOnFile([sibling()]));

    const css = revealRules(sections.flatMap((section) => section.questions), 'f');

    expect(css).toContain(`#f:not(:has(input[name="${PARENT_DETAILS_CHOICE}"][value="different"]:checked)) #question-adult_1_name { display: none; }`);
  });
});

describe('groupRevealRule', () => {
  it("hides an adult's heading until different details are chosen", () => {
    const sections = withParentDetailsChoice(SECTIONS, 'Saorlaith', detailsOnFile([sibling()]));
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
  const sets = detailsOnFile([sibling()]);

  it("stores the sibling's details for the same details, and that the form shares them", () => {
    const answers = answersToStore({ school: 'St Conor’s', [PARENT_DETAILS_CHOICE]: 'same:m-paidi' }, sets);

    expect(answers).toEqual({ school: 'St Conor’s', ...mumAndDad, [SHARES_PARENT_DETAILS]: true });
  });

  it('stores what was typed for different details, and that the form stands alone', () => {
    const answers = answersToStore({ ...grandparents, [PARENT_DETAILS_CHOICE]: DIFFERENT_DETAILS }, sets);

    expect(answers).toEqual({ ...grandparents, [SHARES_PARENT_DETAILS]: false });
  });

  it('stores a form asked no choice as it was answered', () => {
    expect(answersToStore(mumAndDad, [])).toEqual(mumAndDad);
  });
});

describe('choiceOnFile', () => {
  const sets = detailsOnFile([sibling()]);

  it('chooses the details a sharing form still matches', () => {
    expect(choiceOnFile({ ...mumAndDad, [SHARES_PARENT_DETAILS]: true }, sets)).toBe('same:m-paidi');
  });

  it('chooses different details for a form that stands alone', () => {
    expect(choiceOnFile({ ...grandparents, [SHARES_PARENT_DETAILS]: false }, sets)).toBe(DIFFERENT_DETAILS);
  });

  it('chooses nothing for a form that never chose, or whose details are on no sibling form now', () => {
    expect(choiceOnFile(mumAndDad, sets)).toBeUndefined();
    expect(choiceOnFile({ ...grandparents, [SHARES_PARENT_DETAILS]: true }, sets)).toBeUndefined();
    expect(choiceOnFile(null, sets)).toBeUndefined();
  });
});

describe('followers', () => {
  const sharing = sibling({ memberId: 'm-saorlaith', firstName: 'Saorlaith', answers: { school: 'Gaelscoil', ...mumAndDad, [SHARES_PARENT_DETAILS]: true } });

  it('changes the details on a form that shares them, keeping its other answers', () => {
    const changed = { ...mumAndDad, adult_1_phone: '07700 900999' };

    const [follower] = followers(mumAndDad, changed, [sharing]);

    expect(follower!.answers).toEqual({ school: 'Gaelscoil', ...changed, [SHARES_PARENT_DETAILS]: true });
    expect(follower!.contacts.map((contact) => contact.phone)).toEqual(['07700 900999', '07700 900456']);
  });

  it('leaves a form that stands alone, or shares other details', () => {
    const alone = sibling({ answers: { ...mumAndDad, [SHARES_PARENT_DETAILS]: false } });
    const other = sibling({ memberId: 'm-orla', answers: { ...grandparents, [SHARES_PARENT_DETAILS]: true } });

    expect(followers(mumAndDad, grandparents, [alone, other])).toEqual([]);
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
