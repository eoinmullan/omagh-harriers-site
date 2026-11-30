import { describeMembers, isJunior } from '../people';
import {
  EMERGENCY_CONTACTS,
  QUESTIONS,
  QUESTIONS_VERSION,
  SECTIONS,
  TEXT_ANSWER_MAX,
  type ContactKeys,
  type Question,
  type Section,
  type Trigger,
} from './questions';

// The rules of the safeguarding form: who needs one, whether the one on file
// still counts, and turning what a guardian typed into answers to store or
// one sentence saying what to fix.

export type Answer = string | boolean;
export type Answers = Record<string, Answer>;

export interface FormOnFile {
  member_id: string;
  questions_version: number;
  updated_at: string;
}

interface Child {
  id: string;
  first_name: string;
  date_of_birth: string;
}

/** A child under 18 needs a form. Adults don't, for now. */
export function needsAForm(member: Pick<Child, 'date_of_birth'>, today: string): boolean {
  return isJunior(member.date_of_birth, today);
}

/** Only a form answering today's questions counts. One saved against older ones is asked for again. */
export function isOnFile(form: Pick<FormOnFile, 'questions_version'> | undefined): boolean {
  return form?.questions_version === QUESTIONS_VERSION;
}

export function childrenWithNoForm<T extends Child>(members: readonly T[], forms: ReadonlyMap<string, FormOnFile>, today: string): T[] {
  return members.filter((member) => needsAForm(member, today) && !isOnFile(forms.get(member.id)));
}

/** The reminder on Home, naming each child still to do. */
export function reminderLine(children: readonly Pick<Child, 'first_name'>[]): string {
  const names = describeMembers(children.map((child) => child.first_name));
  return `${names} ${children.length === 1 ? 'needs' : 'need'} a safeguarding form.`;
}

/** Why this household can't fill in a form for this member, or null if it can. */
export function whyNotThisChild(member: (Child & { principal_id: string }) | null | undefined, householdId: string, today: string): string | null {
  if (!member || member.principal_id !== householdId) return "That member isn't on your account.";
  if (!needsAForm(member, today)) return `${member.first_name} is 18 or over, so doesn't need a safeguarding form.`;
  return null;
}

export function planSafeguardingForm(
  field: (name: string) => string,
  questions: readonly Question[] = QUESTIONS,
): { answers: Answers } | { problem: string } {
  const answers: Answers = {};
  for (const question of questions) {
    if (!isAsked(question, answers)) continue;
    const answer = answerTo(question, tidied(question, field(question.key)));
    if ('problem' in answer) return answer;
    if (answer.value !== undefined) answers[question.key] = answer.value;
  }
  return { answers };
}

/** A question with no triggers is always asked; one with triggers once any is met by the answers so far. */
function isAsked(question: Question, answersSoFar: Answers): boolean {
  if (!question.shownAfter) return true;
  return question.shownAfter.some((trigger) =>
    'yesTo' in trigger ? answersSoFar[trigger.yesTo] === true : answersSoFar[trigger.anyAnswerTo] !== undefined,
  );
}

/** Free text keeps its line breaks; a one-line answer loses stray spaces. */
function tidied(question: Question, typed: string): string {
  return question.kind === 'text' ? typed.trim() : typed.trim().replace(/\s+/g, ' ');
}

function answerTo(question: Question, typed: string): { value: Answer | undefined } | { problem: string } {
  if (question.kind === 'yes-no') {
    if (typed === 'yes') return { value: true };
    if (typed === 'no') return { value: false };
    return { problem: `Choose Yes or No for "${question.label}".` };
  }

  if (question.kind === 'choice') {
    return question.options.includes(typed) ? { value: typed } : { problem: `Choose an answer for "${question.label}".` };
  }

  if (question.kind === 'agreement') {
    return typed === 'yes' ? { value: true } : { problem: `Tick the box for "${question.label}" to send the form.` };
  }

  if (typed === '') return question.optional ? { value: undefined } : { problem: `Fill in "${question.label}".` };

  if (question.kind === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) {
    return { problem: `"${typed}" doesn't look like an email address. Check it for "${question.label}".` };
  }
  if (question.kind === 'phone' && !looksLikeAPhoneNumber(typed)) {
    return { problem: `"${typed}" doesn't look like a phone number. Check it for "${question.label}".` };
  }
  if (typed.length > TEXT_ANSWER_MAX) {
    return { problem: `"${question.label}" can be up to ${TEXT_ANSWER_MAX} characters. That's ${typed.length}.` };
  }
  return { value: typed };
}

function looksLikeAPhoneNumber(typed: string): boolean {
  if (!/^\+?[\d\s()-]+$/.test(typed)) return false;
  const digits = typed.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15;
}

/** What to show in each box: the answers on file, if they answer today's questions. */
export function typedFrom(form: { answers: unknown; questions_version: number } | null | undefined): Record<string, string> {
  if (!form || !isOnFile(form) || typeof form.answers !== 'object' || form.answers === null) return {};
  return Object.fromEntries(
    Object.entries(form.answers as Record<string, unknown>).map(([key, value]) => [
      key,
      value === true ? 'yes' : value === false ? 'no' : String(value),
    ]),
  );
}

export interface FormContact {
  name: string | null;
  relationship: string | null;
  phone: string;
}

/** The emergency contacts a form gives, in order, leaving out any with no number. */
export function emergencyContactsFrom(answers: Answers, which: readonly ContactKeys[] = EMERGENCY_CONTACTS): FormContact[] {
  return which.flatMap((keys) => {
    const phone = answers[keys.phoneKey];
    if (typeof phone !== 'string' || phone === '') return [];
    return [{ name: givenText(answers, keys.nameKey), relationship: givenText(answers, keys.relationshipKey), phone }];
  });
}

function givenText(answers: Answers, key: string | undefined): string | null {
  const value = key ? answers[key] : undefined;
  return typeof value === 'string' && value !== '' ? value : null;
}

/** The form as one child's household reads it, with {name} filled in throughout. */
export function sectionsFor(firstName: string, sections: readonly Section[] = SECTIONS): Section[] {
  const named = (text: string) => text.replaceAll('{name}', firstName);
  const namedIfGiven = (text: string | undefined) => (text === undefined ? undefined : named(text));
  return sections.map((section) => ({
    ...section,
    title: named(section.title),
    intro: namedIfGiven(section.intro),
    questions: section.questions.map((question) => ({
      ...question,
      label: named(question.label),
      hint: namedIfGiven(question.hint),
      ...(question.kind === 'agreement' ? { statement: named(question.statement) } : {}),
    })),
  }));
}

/**
 * CSS that hides each follow-up question until one of its triggers is met, so
 * the form works without JavaScript. Each question is drawn in an element with
 * the id `question-<key>`, and a free-text box carries a placeholder of a single
 * space so `:placeholder-shown` can tell it's empty.
 */
export function revealRules(questions: readonly Question[], formId: string): string {
  const byKey = new Map(questions.map((question) => [question.key, question]));
  return questions
    .filter((question) => question.shownAfter)
    .map((question) => {
      const met = question.shownAfter!.map((trigger) => triggerMetSelector(trigger, byKey)).join(', ');
      return `#${formId}:not(:has(${met})) #question-${question.key} { display: none; }`;
    })
    .join('\n');
}

function triggerMetSelector(trigger: Trigger, byKey: ReadonlyMap<string, Question>): string {
  if ('yesTo' in trigger) return `input[name="${trigger.yesTo}"][value="yes"]:checked`;
  const typedIn = ['line', 'text', 'email', 'phone'].includes(byKey.get(trigger.anyAnswerTo)?.kind ?? '');
  return typedIn
    ? `:is(input, textarea)[name="${trigger.anyAnswerTo}"]:not(:placeholder-shown)`
    : `input[name="${trigger.anyAnswerTo}"]:checked`;
}
