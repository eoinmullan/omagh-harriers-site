import { describeMembers } from '../people';
import { emergencyContactsFrom, type Answers, type FormContact } from './forms';
import { PARENT_DETAILS_KEYS, type Question, type Section } from './questions';

// Brothers and sisters sharing parent or guardian details (9 December 2026).
// A second child's form shows the details already on a sibling's form, and
// the parent chooses: the same details, or different ones. Nothing is chosen
// to begin with, so the parent reads whose details they're agreeing to.
//
// A form that chose the same details is marked as sharing them
// (`parent_details_shared`) and follows: when the details change on a form
// it shares with, they change on it too, in the same transaction. A form
// that chose different details stands alone. Each form keeps its own copy of
// the details, so its emergency contacts are stored as they always were.

/** The question asked when a sibling's form is on file. Its answer isn't stored; whether the form shares is. */
export const PARENT_DETAILS_CHOICE = 'parent_details';
export const SHARES_PARENT_DETAILS = 'parent_details_shared';
export const DIFFERENT_DETAILS = 'different';

/** A brother's or sister's form on the same account, answering today's questions, most recently sent first. */
export interface SiblingForm {
  memberId: string;
  firstName: string;
  answers: Answers;
}

/** One set of details already on file, and whose forms give it. */
export interface DetailsOnFile {
  /** What choosing it sends: `same:` and the first of those forms' member. */
  value: string;
  firstNames: string[];
  details: Answers;
}

export function parentDetailsOf(answers: Answers): Answers {
  return Object.fromEntries(PARENT_DETAILS_KEYS.flatMap((key) => (answers[key] === undefined ? [] : [[key, answers[key]]])));
}

export function sameParentDetails(a: Answers, b: Answers): boolean {
  return PARENT_DETAILS_KEYS.every((key) => (a[key] ?? '') === (b[key] ?? ''));
}

/** Each different set of details on the siblings' forms, the most recently sent first. */
export function detailsOnFile(siblings: readonly SiblingForm[]): DetailsOnFile[] {
  const sets: DetailsOnFile[] = [];
  for (const sibling of siblings) {
    if (emergencyContactsFrom(sibling.answers).length === 0) continue;
    const already = sets.find((set) => sameParentDetails(set.details, sibling.answers));
    if (already) already.firstNames.push(sibling.firstName);
    else sets.push({ value: `same:${sibling.memberId}`, firstNames: [sibling.firstName], details: parentDetailsOf(sibling.answers) });
  }
  return sets;
}

/**
 * The form with the choice in it, when a sibling's details are on file: the
 * choice first in the parent or guardian section, and the adults' boxes
 * asked only once the parent chooses different details. With nothing on
 * file, the form is as it always was.
 */
export function withParentDetailsChoice(sections: readonly Section[], firstName: string, onFile: readonly DetailsOnFile[]): Section[] {
  if (onFile.length === 0) return [...sections];
  const choice: Question = {
    key: PARENT_DETAILS_CHOICE,
    kind: 'pick',
    label: `${firstName}'s parent or guardian details`,
    options: [
      ...onFile.map((set) => ({
        value: set.value,
        label: `Use the same details as ${describeMembers(set.firstNames)}'s ${set.firstNames.length === 1 ? 'form' : 'forms'}`,
        detail: describeDetails(set.details),
      })),
      { value: DIFFERENT_DETAILS, label: `Enter different details for ${firstName}` },
    ],
  };
  const isAdultDetail = (question: Question) => PARENT_DETAILS_KEYS.includes(question.key);
  return sections.map((section) => {
    if (!section.questions.some(isAdultDetail)) return section;
    return {
      ...section,
      questions: [
        choice,
        ...section.questions.map((question) =>
          isAdultDetail(question) ? { ...question, shownAfter: [{ choiceOf: PARENT_DETAILS_CHOICE, is: DIFFERENT_DETAILS }] } : question,
        ),
      ],
    };
  });
}

/** Two lines per adult, so a number isn't broken on a phone: "Mary Hackett (Mother)", then "07700 900123, mary@example.com". */
export function describeDetails(details: Answers): string {
  return [1, 2]
    .map((n) => {
      const given = (field: string) => {
        const value = details[`adult_${n}_${field}`];
        return typeof value === 'string' && value !== '' ? value : null;
      };
      const name = given('name');
      const relationship = given('relationship');
      const who = name && relationship ? `${name} (${relationship})` : name ?? relationship;
      const reach = [given('phone'), given('email')].filter(Boolean).join(', ');
      return [who, reach].filter(Boolean).join('\n');
    })
    .filter((lines) => lines !== '')
    .join('\n');
}

/**
 * The answers to store: the chosen sibling's details in place of the boxes,
 * and whether the form shares them, without the choice itself. A form asked
 * no choice is stored as it was answered.
 */
export function answersToStore(answers: Answers, onFile: readonly DetailsOnFile[]): Answers {
  const chosen = answers[PARENT_DETAILS_CHOICE];
  if (chosen === undefined) return answers;
  const { [PARENT_DETAILS_CHOICE]: _, ...rest } = answers;
  const set = onFile.find((candidate) => candidate.value === chosen);
  if (!set) return { ...rest, [SHARES_PARENT_DETAILS]: false };
  const withoutDetails = Object.fromEntries(Object.entries(rest).filter(([key]) => !PARENT_DETAILS_KEYS.includes(key)));
  return { ...withoutDetails, ...set.details, [SHARES_PARENT_DETAILS]: true };
}

/**
 * The choice as it was made last time, from the form on file: the set its
 * details match if it shares them, or different details if it doesn't. A
 * form that never chose, or shares details no longer on any sibling's form,
 * chooses again.
 */
export function choiceOnFile(answers: Answers | null | undefined, onFile: readonly DetailsOnFile[]): string | undefined {
  if (!answers) return undefined;
  if (answers[SHARES_PARENT_DETAILS] === false) return DIFFERENT_DETAILS;
  if (answers[SHARES_PARENT_DETAILS] !== true) return undefined;
  return onFile.find((set) => sameParentDetails(set.details, answers))?.value;
}

export interface Follower {
  memberId: string;
  firstName: string;
  answers: Answers;
  contacts: FormContact[];
}

/**
 * The siblings' forms that take this form's new details: those that share
 * details, and shared the ones this form had before. Nothing follows a form
 * whose details haven't changed, or a form sent for the first time.
 */
export function followers(before: Answers | null | undefined, saved: Answers, siblings: readonly SiblingForm[]): Follower[] {
  if (!before || sameParentDetails(before, saved)) return [];
  const details = parentDetailsOf(saved);
  return siblings
    .filter((sibling) => sibling.answers[SHARES_PARENT_DETAILS] === true && sameParentDetails(sibling.answers, before))
    .map((sibling) => {
      const kept = Object.fromEntries(Object.entries(sibling.answers).filter(([key]) => !PARENT_DETAILS_KEYS.includes(key)));
      const answers = { ...kept, ...details };
      return { memberId: sibling.memberId, firstName: sibling.firstName, answers, contacts: emergencyContactsFrom(answers) };
    });
}

/** What the parent is told once the form is saved. */
export function savedLine(firstName: string, followed: readonly Pick<Follower, 'firstName'>[]): string {
  if (followed.length === 0) return `${firstName}'s form is saved. Thank you.`;
  const names = describeMembers(followed.map((follower) => follower.firstName));
  return `${firstName}'s form is saved, and the parent or guardian details are changed on ${names}'s too. Thank you.`;
}
