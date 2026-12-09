import { describe, expect, it } from 'vitest';
import { fullLabel, groupRevealRule, planSafeguardingForm, type Answers } from './forms';
import { SECTIONS, type Question } from './questions';
import { parentDetailsView, type SiblingForm } from './siblings';
import {
  ACCOUNT_HOLDER,
  FIRST_ADULT_CHOICE,
  SOMEONE_ELSE,
  accountHolderToOffer,
  offersAccountHolder,
  withAccountHolderChoice,
  withAccountHolderDetails,
  type AccountHolder,
} from './account-holder';

const mary: AccountHolder = { name: 'Mary Kelly', phone: '07700 900123', email: 'mary@example.com' };

const secondAdult: Answers = {
  adult_2_name: 'John Kelly',
  adult_2_relationship: 'Father',
  adult_2_phone: '07700 900456',
  adult_2_email: 'john@example.com',
};

const sibling: SiblingForm = {
  memberId: 'm-paidi',
  firstName: 'Páidí',
  answers: { adult_1_name: 'Mary Kelly', adult_1_relationship: 'Mother', adult_1_phone: '07700 900123', adult_1_email: 'mary@example.com', ...secondAdult },
};

const alone = parentDetailsView(null, []);

function questionsOf(sections: ReturnType<typeof withAccountHolderChoice>): Question[] {
  return sections.flatMap((section) => section.questions) as Question[];
}

function askedKeys(questions: readonly Question[], typed: Record<string, string>): string[] {
  const plan = planSafeguardingForm((key) => typed[key] ?? '', questions);
  return 'problems' in plan ? plan.problems.map((problem) => problem.key) : [];
}

describe('accountHolderToOffer', () => {
  it("offers the child's Klubfunder parent or guardian, with the account's email, when the account is named after them", () => {
    const holder = accountHolderToOffer(
      { name: 'Mary Kelly', email: 'mary@example.com' },
      { contact_name: 'Mary Kelly', contact_phone: '07700 900123' },
    );

    expect(holder).toEqual(mary);
  });

  it('matches the name however its case, accents and spaces are written', () => {
    const holder = accountHolderToOffer(
      { name: 'Áine  O’Neill', email: 'aine@example.com' },
      { contact_name: 'aine o’neill', contact_phone: '07700 900123' },
    );

    expect(holder?.name).toBe('aine o’neill');
  });

  it("offers nobody when Klubfunder's parent or guardian isn't who the account is named after", () => {
    const holder = accountHolderToOffer(
      { name: 'Eoin Mullan', email: 'eoin@example.com' },
      { contact_name: 'Mary Kelly', contact_phone: '07700 900123' },
    );

    expect(holder).toBeNull();
  });

  it('offers nobody without a Klubfunder contact, a name on it or an email for the account', () => {
    const account = { name: 'Mary Kelly', email: 'mary@example.com' };

    expect(accountHolderToOffer(account, null)).toBeNull();
    expect(accountHolderToOffer(account, { contact_name: null, contact_phone: '07700 900123' })).toBeNull();
    expect(accountHolderToOffer({ ...account, email: null }, { contact_name: 'Mary Kelly', contact_phone: '07700 900123' })).toBeNull();
  });
});

describe('offersAccountHolder', () => {
  it('offers them on a first form with no sibling details to share', () => {
    expect(offersAccountHolder(mary, null, alone)).toBe(true);
  });

  it('offers nobody when a sibling’s details can be shared instead', () => {
    expect(offersAccountHolder(mary, null, parentDetailsView(null, [sibling]))).toBe(false);
  });

  it('offers nobody on a form that already gives contacts, as a renewal or a form already sent does', () => {
    expect(offersAccountHolder(mary, sibling.answers, alone)).toBe(false);
  });

  it('offers nobody when there is nobody to offer', () => {
    expect(offersAccountHolder(null, null, alone)).toBe(false);
  });
});

describe('withAccountHolderChoice', () => {
  const questions = questionsOf(withAccountHolderChoice(SECTIONS, mary));

  it('asks who the first adult is under their heading, before their details, naming the account holder with their number and email', () => {
    const index = questions.findIndex((question) => question.key === FIRST_ADULT_CHOICE);

    expect(questions[index]).toMatchObject({
      kind: 'pick',
      group: 'First adult',
      label: 'Who is it?',
      options: [
        { value: ACCOUNT_HOLDER, label: 'Mary Kelly', detail: '07700 900123\nmary@example.com' },
        { value: SOMEONE_ELSE, label: 'Someone else' },
      ],
    });
    expect(questions[index + 1]!.key).toBe('adult_1_name');
  });

  it('asks only the relationship once the account holder is chosen', () => {
    const asked = askedKeys(questions, { [FIRST_ADULT_CHOICE]: ACCOUNT_HOLDER });

    expect(asked).toContain('adult_1_relationship');
    expect(asked).not.toContain('adult_1_name');
    expect(asked).not.toContain('adult_1_phone');
    expect(asked).not.toContain('adult_1_email');
  });

  it("asks the first adult's details in full for someone else", () => {
    const asked = askedKeys(questions, { [FIRST_ADULT_CHOICE]: SOMEONE_ELSE });

    expect(asked).toEqual(expect.arrayContaining(['adult_1_name', 'adult_1_relationship', 'adult_1_phone', 'adult_1_email']));
  });

  it('asks for the second adult whichever is chosen', () => {
    const asked = askedKeys(questions, { [FIRST_ADULT_CHOICE]: ACCOUNT_HOLDER });

    expect(asked).toEqual(expect.arrayContaining(['adult_2_name', 'adult_2_relationship', 'adult_2_phone', 'adult_2_email']));
  });

  it("asks who the first adult is before anything of theirs", () => {
    const asked = askedKeys(questions, {});

    expect(asked).toContain(FIRST_ADULT_CHOICE);
    expect(asked).not.toContain('adult_1_relationship');
  });

  it("shows the first adult's heading from the start, with the choice under it", () => {
    const firstAdult = questions.filter((question) => question.group === 'First adult');

    expect(groupRevealRule(firstAdult, questions, 'f')).toBe('');
  });

  it("names the choice away from its heading as who the first adult is", () => {
    const choice = questions.find((question) => question.key === FIRST_ADULT_CHOICE)!;

    expect(fullLabel(choice)).toBe("Who's the first adult?");
  });
});

describe('withAccountHolderDetails', () => {
  it("stores the account holder's details as the first adult's, with the relationship given", () => {
    const answers = withAccountHolderDetails({ [FIRST_ADULT_CHOICE]: ACCOUNT_HOLDER, adult_1_relationship: 'Mother', ...secondAdult }, mary);

    expect(answers).toEqual({
      adult_1_name: 'Mary Kelly',
      adult_1_relationship: 'Mother',
      adult_1_phone: '07700 900123',
      adult_1_email: 'mary@example.com',
      ...secondAdult,
    });
  });

  it('stores what was typed for someone else, without the choice', () => {
    const typed: Answers = { adult_1_name: 'Nora Kelly', adult_1_relationship: 'Grandmother', adult_1_phone: '07700 900789', adult_1_email: 'nora@example.com' };

    expect(withAccountHolderDetails({ [FIRST_ADULT_CHOICE]: SOMEONE_ELSE, ...typed }, mary)).toEqual(typed);
  });
});
