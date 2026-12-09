import { normaliseForSearch } from '../training/names';
import { emergencyContactsFrom, type Answers } from './forms';
import type { Question, Section } from './questions';
import type { ParentDetailsView } from './siblings';

// The account holder offered as a child's first adult (9 December 2026).
// Klubfunder records a parent or guardian with a number for every junior,
// and for nearly all of them it's whoever the account is named after. So a
// first form, with no sibling's details to share, asks who the first adult
// is: the account holder, named with their number and email, or somebody
// else, under the First adult heading. Nothing is chosen to begin with.
// Choosing the account holder asks only their relationship to the child;
// their name, number and email are stored as the first adult's answers, so
// they're ordinary form contacts from then on. The form names them rather than saying "you": whoever is
// signed in may be a second parent with a login of their own.

/** The question this adds. Its answer isn't stored; the details it chooses are. */
export const FIRST_ADULT_CHOICE = 'adult_1_who';
export const ACCOUNT_HOLDER = 'account_holder';
export const SOMEONE_ELSE = 'someone_else';

export interface AccountHolder {
  name: string;
  phone: string;
  email: string;
}

interface KlubfunderContact {
  contact_name: string | null;
  contact_phone: string;
}

/**
 * The account holder to offer: the child's Klubfunder parent or guardian,
 * with the account's email, when they're who the account is named after.
 * Anybody else Klubfunder names isn't known to read that email.
 */
export function accountHolderToOffer(
  account: { name: string; email: string | null },
  klubfunderContact: KlubfunderContact | null,
): AccountHolder | null {
  const name = klubfunderContact?.contact_name?.trim();
  const phone = klubfunderContact?.contact_phone.trim();
  const email = account.email?.trim();
  if (!name || !phone || !email) return null;
  if (normaliseForSearch(name) !== normaliseForSearch(account.name)) return null;
  return { name, phone, email };
}

/**
 * Offered on a form with no contacts yet and no sibling's details to share
 * instead. A renewal arrives with last season's, and a form already sent
 * has its own.
 */
export function offersAccountHolder(
  holder: AccountHolder | null,
  answersOnFile: Answers | null | undefined,
  parentDetails: ParentDetailsView,
): holder is AccountHolder {
  if (!holder || parentDetails.kind !== 'alone') return false;
  return !answersOnFile || emergencyContactsFrom(answersOnFile).length === 0;
}

const ASKED_ONLY_FOR_SOMEONE_ELSE = ['adult_1_name', 'adult_1_phone', 'adult_1_email'];
const ASKED_EITHER_WAY = 'adult_1_relationship';

/** The form's sections, asking who the first adult is before their details. */
export function withAccountHolderChoice(sections: readonly Section[], holder: AccountHolder): Section[] {
  return sections.map((section) => {
    if (!section.questions.some((question) => question.key === 'adult_1_name')) return section;
    return {
      ...section,
      questions: section.questions.flatMap((question): Question[] => {
        if (question.key === 'adult_1_name') return [choiceOf(holder), onlyFor(question, [SOMEONE_ELSE])];
        if (ASKED_ONLY_FOR_SOMEONE_ELSE.includes(question.key)) return [onlyFor(question, [SOMEONE_ELSE])];
        if (question.key === ASKED_EITHER_WAY) return [onlyFor(question, [ACCOUNT_HOLDER, SOMEONE_ELSE])];
        return [question];
      }),
    };
  });
}

function choiceOf(holder: AccountHolder): Question {
  return {
    key: FIRST_ADULT_CHOICE,
    kind: 'pick',
    group: 'First adult',
    label: 'Who is it?',
    labelAway: "Who's the first adult?",
    options: [
      { value: ACCOUNT_HOLDER, label: holder.name, detail: `${holder.phone}\n${holder.email}` },
      { value: SOMEONE_ELSE, label: 'Someone else' },
    ],
  };
}

function onlyFor(question: Question, choices: readonly string[]): Question {
  return { ...question, shownAfter: choices.map((is) => ({ choiceOf: FIRST_ADULT_CHOICE, is })) };
}

/** The answers to store: the account holder's details as the first adult's, when chosen, and never the choice itself. */
export function withAccountHolderDetails(answers: Answers, holder: AccountHolder): Answers {
  const { [FIRST_ADULT_CHOICE]: chosen, ...rest } = answers;
  if (chosen !== ACCOUNT_HOLDER) return rest;
  return { ...rest, adult_1_name: holder.name, adult_1_phone: holder.phone, adult_1_email: holder.email };
}
