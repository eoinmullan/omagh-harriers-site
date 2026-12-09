import { describeMembers } from '../people';
import { emergencyContactsFrom, type Answers, type FormContact } from './forms';
import { PARENT_DETAILS_KEYS, type Question, type Section } from './questions';

// Brothers and sisters sharing parent or guardian details (9 December 2026).
// How the parent or guardian section is drawn depends on what's on file
// (parentDetailsView):
//
// - `alone`: no sibling's details are on file. The form as it always was.
// - `choose`: a new form, with a sibling's details on file. The parent picks
//   the same details or different ones, with nothing chosen to begin with, so
//   they read whose details they're agreeing to.
// - `shared`: this form's details are shared with a sibling's. The boxes,
//   filled in, naming the forms a change also changes, and a box to tick to
//   change them for this child only.
// - `own`: this form has details of its own. Keeping them is chosen; the
//   sibling's details are offered beside them.
//
// Forms share details when they hold the same ones and either chose to share
// (`parent_details_shared`). A form that shares follows a change made on
// another, in the same transaction. Each form keeps its own copy of the
// details, so its emergency contacts are stored as they always were. Details
// that merely match, typed twice, aren't shared: the parent never said so.

/** The questions this adds. Their answers aren't stored; whether the form shares is. */
export const PARENT_DETAILS_CHOICE = 'parent_details';
export const FOR_THIS_CHILD_ONLY = 'parent_details_own';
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

export type ParentDetailsView =
  | { kind: 'alone' }
  | { kind: 'choose'; onFile: DetailsOnFile[] }
  | { kind: 'shared'; with: SiblingForm[] }
  | { kind: 'own'; onFile: DetailsOnFile[] };

/** How the parent or guardian section is drawn, from this form's answers on file and its siblings' forms. */
export function parentDetailsView(answers: Answers | null | undefined, siblings: readonly SiblingForm[]): ParentDetailsView {
  const onFile = detailsOnFile(siblings);
  if (onFile.length === 0) return { kind: 'alone' };
  if (!answers || emergencyContactsFrom(answers).length === 0) return { kind: 'choose', onFile };
  const group = sharedWith(answers, siblings);
  return group.length > 0 ? { kind: 'shared', with: group } : { kind: 'own', onFile };
}

/** The siblings' forms that share these details: the same ones, where either form chose to share. */
export function sharedWith(answers: Answers, siblings: readonly SiblingForm[]): SiblingForm[] {
  return siblings.filter(
    (sibling) =>
      sameParentDetails(sibling.answers, answers) &&
      (sibling.answers[SHARES_PARENT_DETAILS] === true || answers[SHARES_PARENT_DETAILS] === true),
  );
}

/** The form's sections, with the parent or guardian section drawn for the view. */
export function withParentDetailsChoice(sections: readonly Section[], firstName: string, view: ParentDetailsView): Section[] {
  if (view.kind === 'alone') return [...sections];
  const isAdultDetail = (question: Question) => PARENT_DETAILS_KEYS.includes(question.key);
  const first = view.kind === 'shared' ? forThisChildOnly(firstName, view.with) : choiceOf(firstName, view);
  return sections.map((section) => {
    if (!section.questions.some(isAdultDetail)) return section;
    return {
      ...section,
      questions: [
        first,
        ...section.questions.map((question) =>
          isAdultDetail(question) && view.kind !== 'shared'
            ? { ...question, shownAfter: [{ choiceOf: PARENT_DETAILS_CHOICE, is: DIFFERENT_DETAILS }] }
            : question,
        ),
      ],
    };
  });
}

function choiceOf(firstName: string, view: { kind: 'choose' | 'own'; onFile: readonly DetailsOnFile[] }): Question {
  return {
    key: PARENT_DETAILS_CHOICE,
    kind: 'pick',
    label: `${firstName}'s parent or guardian details`,
    options: [
      ...(view.kind === 'own' ? [{ value: DIFFERENT_DETAILS, label: `Keep ${firstName}'s own details` }] : []),
      ...view.onFile.map((set) => ({
        value: set.value,
        label: `Use the same details as ${formsOf(set.firstNames)}`,
        detail: describeDetails(set.details),
      })),
      ...(view.kind === 'choose' ? [{ value: DIFFERENT_DETAILS, label: `Enter different details for ${firstName}` }] : []),
    ],
  };
}

function forThisChildOnly(firstName: string, group: readonly SiblingForm[]): Question {
  const forms = formsOf(group.map((sibling) => sibling.firstName));
  return {
    key: FOR_THIS_CHILD_ONLY,
    kind: 'tick',
    label: `Shared with ${forms}`,
    hint: `Changing these details here changes them on ${forms} too.`,
    statement: `Change these for ${firstName} only`,
  };
}

/** "Páidí's form", or "Páidí and Orla's forms". */
function formsOf(firstNames: readonly string[]): string {
  return `${describeMembers(firstNames)}'s ${firstNames.length === 1 ? 'form' : 'forms'}`;
}

/** What to show chosen when the form opens: keeping its own details, when it has some. */
export function typedForView(view: ParentDetailsView): Record<string, string> {
  return view.kind === 'own' ? { [PARENT_DETAILS_CHOICE]: DIFFERENT_DETAILS } : {};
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
 * The answers to store, without the questions this adds: the chosen
 * sibling's details in place of the boxes, and whether the form shares them.
 * A shared form ticked for this child only stops sharing; left unticked it
 * shares. A form that keeps details it never said whether it shared stays
 * as it was, so a change that changes nothing writes nothing.
 */
export function answersToStore(answers: Answers, view: ParentDetailsView, before?: Answers | null): Answers {
  if (view.kind === 'alone') return answers;
  const { [PARENT_DETAILS_CHOICE]: chosen, [FOR_THIS_CHILD_ONLY]: thisChildOnly, ...rest } = answers;
  if (view.kind === 'shared') {
    if (thisChildOnly === true) return { ...rest, [SHARES_PARENT_DETAILS]: false };
    const { [SHARES_PARENT_DETAILS]: _, ...withoutFlag } = rest;
    return before?.[SHARES_PARENT_DETAILS] === undefined ? withoutFlag : { ...withoutFlag, [SHARES_PARENT_DETAILS]: true };
  }
  const set = view.onFile.find((candidate) => candidate.value === chosen);
  if (!set) {
    const keptAsItWas = view.kind === 'own' && before?.[SHARES_PARENT_DETAILS] === undefined;
    return keptAsItWas ? rest : { ...rest, [SHARES_PARENT_DETAILS]: false };
  }
  const withoutDetails = Object.fromEntries(Object.entries(rest).filter(([key]) => !PARENT_DETAILS_KEYS.includes(key)));
  return { ...withoutDetails, ...set.details, [SHARES_PARENT_DETAILS]: true };
}

export interface Follower {
  memberId: string;
  firstName: string;
  answers: Answers;
  contacts: FormContact[];
}

/**
 * The siblings' forms that take this form's new details: those it shared
 * them with. Nothing follows a form that stopped sharing, whose details
 * haven't changed, or that's sent for the first time.
 */
export function followers(before: Answers | null | undefined, saved: Answers, siblings: readonly SiblingForm[]): Follower[] {
  if (!before || saved[SHARES_PARENT_DETAILS] === false || sameParentDetails(before, saved)) return [];
  const details = parentDetailsOf(saved);
  return sharedWith(before, siblings).map((sibling) => {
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
