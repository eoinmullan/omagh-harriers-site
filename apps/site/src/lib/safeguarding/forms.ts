import { describeMembers, isJunior } from '../people';
import { standingOf, type GracePeriods } from '../membership/standing';
import {
  EMERGENCY_CONTACTS,
  EMERGENCY_DETAILS,
  QUESTIONS,
  QUESTIONS_VERSION,
  SECTIONS,
  TEXT_ANSWER_MAX,
  type ContactKeys,
  type EmergencyDetailKeys,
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
  /** The membership season it's for: the season on sale when it was saved (0037). */
  season: number;
  updated_at: string;
}

/** What a form's season is weighed against: today, each season's grace period, and the season on sale. */
export interface SeasonsNow {
  today: string;
  grace: GracePeriods;
  onSale: number;
}

/**
 * Whether a child's form counts, by the rule a membership counts by
 * (standingOf), so a form and a membership lapse on the same day.
 * `current` is a form for the season on sale. `due` is last season's while it
 * still counts: it's kept and the registrar isn't warned, but the household
 * is asked for this season's. `missing` is no form, one answering older
 * questions, or one whose season and grace period are over. The registrar
 * app's no-form check is the same rule in SQL (0037), and the two must agree.
 */
export type FormStanding = 'current' | 'due' | 'missing';

interface Child {
  id: string;
  first_name: string;
  date_of_birth: string;
}

/** A child under 18 needs a form. Adults don't, for now. */
export function needsAForm(member: Pick<Child, 'date_of_birth'>, today: string): boolean {
  return isJunior(member.date_of_birth, today);
}

export function formStandingOf(form: Pick<FormOnFile, 'questions_version' | 'season'> | undefined, now: SeasonsNow): FormStanding {
  if (!form || form.questions_version !== QUESTIONS_VERSION) return 'missing';
  return seasonStanding(form.season, now);
}

function seasonStanding(season: number, now: SeasonsNow): FormStanding {
  const standing = standingOf([season], now.today, now.grace, now.onSale);
  if (standing.kind === 'member') return 'current';
  return standing.kind === 'due' ? 'due' : 'missing';
}

/** The children the registrar is warned about: under 18, with no form that counts. */
export function childrenWithNoForm<T extends Child>(members: readonly T[], forms: ReadonlyMap<string, FormOnFile>, now: SeasonsNow): T[] {
  return members.filter((member) => needsAForm(member, now.today) && formStandingOf(forms.get(member.id), now) === 'missing');
}

/** The children Home asks a form for: under 18, with no form for the season on sale. */
export function childrenToAsk<T extends Child>(members: readonly T[], forms: ReadonlyMap<string, FormOnFile>, now: SeasonsNow): T[] {
  return members.filter((member) => needsAForm(member, now.today) && formStandingOf(forms.get(member.id), now) !== 'current');
}

/** The reminder on Home, naming each child still to do. A form saved now is for the season on sale. */
export function reminderLine(children: readonly Pick<Child, 'first_name'>[], onSale: number): string {
  const names = describeMembers(children.map((child) => child.first_name));
  return `${names} ${children.length === 1 ? 'needs' : 'need'} a ${onSale} safeguarding form.`;
}

/** One child's line on the account's list of forms, and whether it asks them to do something. */
export function formStatusLine(form: FormOnFile | undefined, now: SeasonsNow): { line: string; needsDoing: boolean } {
  const standing = formStandingOf(form, now);
  if (form && standing === 'current') return { line: `Sent ${formatClubDate(form.updated_at)}`, needsDoing: false };
  if (form && standing === 'due') return { line: `${form.season} form on file. Please fill in ${now.onSale}`, needsDoing: true };
  if (form && form.questions_version !== QUESTIONS_VERSION && seasonStanding(form.season, now) !== 'missing') {
    return { line: 'The questions have changed. Please fill it in again', needsDoing: true };
  }
  return { line: `Not filled in for ${now.onSale} yet`, needsDoing: true };
}

/**
 * The members whose form is for a season that's over, grace period and all.
 * Deleted at the yearly step on /admin/membership, with the emergency
 * contacts the form gave. A form whose season still counts is kept even if
 * the questions have changed since: it's replaced when it's filled in again.
 */
export function formsToDelete(forms: readonly Pick<FormOnFile, 'member_id' | 'season'>[], now: SeasonsNow): string[] {
  return forms.filter((form) => seasonStanding(form.season, now) === 'missing').map((form) => form.member_id);
}

function formatClubDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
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

/**
 * What to show in each box: the answers on file, if they answer today's
 * questions. Last season's fill in this season's, so renewing is mostly a
 * check, except the consents and anything else asked afresh each season
 * (Phase 8 review, D8-1): a pre-ticked consent isn't consent.
 */
export function typedFrom(
  form: { answers: unknown; questions_version: number; season: number } | null | undefined,
  onSale: number,
  questions: readonly Question[] = QUESTIONS,
): Record<string, string> {
  if (!form || form.questions_version !== QUESTIONS_VERSION || typeof form.answers !== 'object' || form.answers === null) return {};
  const askedAgain = new Set(
    form.season < onSale ? questions.filter((question) => question.kind === 'agreement' || question.freshEachSeason).map((question) => question.key) : [],
  );
  return Object.fromEntries(
    Object.entries(form.answers as Record<string, unknown>)
      .filter(([key]) => !askedAgain.has(key))
      .map(([key, value]) => [key, value === true ? 'yes' : value === false ? 'no' : String(value)]),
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

export interface EmergencyDetails {
  medical: string | null;
  medication: string | null;
  support: string | null;
  firstAidRefused: boolean;
}

/** What Emergency contacts shows beside the contacts, or null when the form says nothing to know. */
export function emergencyDetailsFrom(answers: Answers, keys: EmergencyDetailKeys = EMERGENCY_DETAILS): EmergencyDetails | null {
  const details = {
    medical: givenText(answers, keys.medicalKey),
    medication: givenText(answers, keys.medicationKey),
    support: givenText(answers, keys.supportKey),
    firstAidRefused: answers[keys.firstAidKey] === false,
  };
  const anythingToKnow = details.medical !== null || details.medication !== null || details.support !== null || details.firstAidRefused;
  return anythingToKnow ? details : null;
}

export interface AnsweredSection {
  title: string;
  rows: { label: string; value: string }[];
}

/** A form's answers as an admin reads them: each under its question, sections with nothing answered left out. */
export function answeredSections(sections: readonly Section[], answers: Answers): AnsweredSection[] {
  return sections
    .map((section) => ({
      title: section.title,
      rows: section.questions
        .filter((question) => answers[question.key] !== undefined)
        .map((question) => ({ label: question.label, value: shownAnswer(question, answers[question.key]) })),
    }))
    .filter((section) => section.rows.length > 0);
}

function shownAnswer(question: Question, answer: Answer): string {
  if (question.kind === 'agreement') return answer === true ? `Agreed: ${question.statement}` : 'Not agreed';
  if (typeof answer === 'boolean') return answer ? 'Yes' : 'No';
  return answer;
}

function givenText(answers: Answers, key: string | undefined): string | null {
  const value = key ? answers[key] : undefined;
  return typeof value === 'string' && value !== '' ? value : null;
}

/** The form as one child's household reads it, with {name} and {season} filled in throughout. */
export function sectionsFor(fill: { name: string; season: number }, sections: readonly Section[] = SECTIONS): Section[] {
  const named = (text: string) => text.replaceAll('{name}', fill.name).replaceAll('{season}', String(fill.season));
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
