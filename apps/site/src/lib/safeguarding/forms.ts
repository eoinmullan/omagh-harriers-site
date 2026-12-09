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
  /** Empty only for an anonymised member (0046), who needs no form. */
  date_of_birth: string | null;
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

/** What a child's line on the list leads to: the summary of a sent form, renewing last season's, or filling one in. */
export type FormAction = 'view' | 'renew' | 'fill-in';

/** One child's line on the account's list of forms, and what tapping it does. */
export function formStatusLine(form: FormOnFile | undefined, now: SeasonsNow): { line: string; action: FormAction } {
  const standing = formStandingOf(form, now);
  const action = formAction(form, now.onSale);
  if (form && standing === 'current') return { line: `Sent ${formatClubDate(form.updated_at)}`, action };
  if (form && standing === 'due') return { line: `${form.season} form on file. Please renew it for ${now.onSale}`, action };
  if (form && form.questions_version !== QUESTIONS_VERSION && seasonStanding(form.season, now) !== 'missing') {
    return { line: 'The questions have changed. Please fill it in again', action };
  }
  return { line: `Not filled in for ${now.onSale} yet`, action };
}

function formAction(form: Pick<FormOnFile, 'questions_version' | 'season'> | undefined, onSale: number): FormAction {
  const mode = formMode(form, onSale, false);
  return mode === 'view' ? 'view' : mode === 'renew' ? 'renew' : 'fill-in';
}

/**
 * How a child's form page opens. A form sent for the season on sale opens as
 * a summary (`view`), and as the form itself once the parent asks to change
 * it (`change`). Last season's answers to today's questions open the form
 * filled in for renewing (`renew`). Anything else is filled in from scratch
 * (`new`).
 */
export type FormMode = 'view' | 'change' | 'renew' | 'new';

export function formMode(
  form: Pick<FormOnFile, 'questions_version' | 'season'> | null | undefined,
  onSale: number,
  changing: boolean,
): FormMode {
  if (!form || form.questions_version !== QUESTIONS_VERSION) return 'new';
  if (form.season < onSale) return 'renew';
  return changing ? 'change' : 'view';
}

/** Whether a change leaves the answers on file exactly as they were, so there's nothing to save. */
export function isUnchanged(answers: Answers, onFile: unknown): boolean {
  if (typeof onFile !== 'object' || onFile === null) return false;
  const before = onFile as Record<string, unknown>;
  const keys = new Set([...Object.keys(answers), ...Object.keys(before)]);
  return [...keys].every((key) => answers[key] === before[key]);
}

/**
 * The members whose form is for a season that's over, grace period and all.
 * Deleted at the yearly step on /admin/settings, with the emergency
 * contacts the form gave. A form whose season still counts is kept even if
 * the questions have changed since: it's replaced when it's filled in again.
 */
export function formsToDelete(forms: readonly Pick<FormOnFile, 'member_id' | 'season'>[], now: SeasonsNow): string[] {
  return forms.filter((form) => seasonStanding(form.season, now) === 'missing').map((form) => form.member_id);
}

/** Where a sent form stands, at the top of its summary. */
export function sentLine(form: Pick<FormOnFile, 'season' | 'updated_at'>): string {
  return `Sent ${formatClubDate(form.updated_at)}, for the ${form.season} season`;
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

/** Something to fix before the form can be sent, said beside the question it's about. */
export interface Problem {
  key: string;
  message: string;
}

/** The answers to store, or every problem with them, so a parent fixes them all in one go. */
export function planSafeguardingForm(
  field: (name: string) => string,
  questions: readonly Question[] = QUESTIONS,
): { answers: Answers } | { problems: Problem[] } {
  const answers: Answers = {};
  const problems: Problem[] = [];
  for (const question of questions) {
    if (!isAsked(question, answers)) continue;
    const answer = answerTo(question, tidied(question, field(question.key)));
    if ('problem' in answer) problems.push({ key: question.key, message: answer.problem });
    else if (answer.value !== undefined) answers[question.key] = answer.value;
  }
  return problems.length > 0 ? { problems } : { answers };
}

/**
 * The problems to keep on screen as a parent fixes them: only those already
 * shown after a Save, each cleared as soon as it's fixed. A new one, like a
 * follow-up that's just appeared, waits for the next Save.
 */
export function problemsStillShown(shown: ReadonlySet<string>, problems: readonly Problem[]): Problem[] {
  return problems.filter((problem) => shown.has(problem.key));
}

/** Leaving an email or phone box: something typed in the wrong shape is said at once, before Save. */
export function problemOnLeaving(question: Question, typed: string): Problem | null {
  if (question.kind !== 'email' && question.kind !== 'phone') return null;
  const tidy = tidied(question, typed);
  if (tidy === '') return null;
  const answer = answerTo(question, tidy);
  return 'problem' in answer ? { key: question.key, message: answer.problem } : null;
}

/** A question's label where it's read on its own, away from its group: "First adult's name". */
export function fullLabel(question: Pick<Question, 'label' | 'group' | 'labelAway'>): string {
  if (question.labelAway) return question.labelAway;
  if (!question.group) return question.label;
  return `${question.group}'s ${question.label.charAt(0).toLowerCase()}${question.label.slice(1)}`;
}

/** Asked afresh each season: not filled in from last season's form. */
export function isAskedEachSeason(question: Question): boolean {
  return question.kind === 'agreement' || question.freshEachSeason === true;
}

/** A question with no triggers is always asked; one with triggers once any is met by the answers so far. */
function isAsked(question: Question, answersSoFar: Answers): boolean {
  if (!question.shownAfter) return true;
  return question.shownAfter.some((trigger) => {
    if ('yesTo' in trigger) return answersSoFar[trigger.yesTo] === true;
    if ('choiceOf' in trigger) return answersSoFar[trigger.choiceOf] === trigger.is;
    return answersSoFar[trigger.anyAnswerTo] !== undefined;
  });
}

/** Free text keeps its line breaks; a one-line answer loses stray spaces. */
function tidied(question: Question, typed: string): string {
  return question.kind === 'text' ? typed.trim() : typed.trim().replace(/\s+/g, ' ');
}

const PHONE_EXAMPLE = '07700 900123';

function answerTo(question: Question, typed: string): { value: Answer | undefined } | { problem: string } {
  if (question.kind === 'yes-no') {
    if (typed === 'yes') return { value: true };
    if (typed === 'no') return { value: false };
    return { problem: 'Choose Yes or No.' };
  }

  if (question.kind === 'choice') {
    return question.options.includes(typed) ? { value: typed } : { problem: 'Choose one from the list.' };
  }

  if (question.kind === 'agreement') {
    return typed === 'yes' ? { value: true } : { problem: 'Tick the box to agree.' };
  }

  if (question.kind === 'tick') return { value: typed === 'yes' ? true : undefined };

  if (question.kind === 'pick') {
    return question.options.some((option) => option.value === typed) ? { value: typed } : { problem: 'Choose one.' };
  }

  if (typed === '' && question.optional) return { value: undefined };
  if (question.kind === 'email' && (typed === '' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed))) {
    return { problem: 'Enter an email address, like name@example.com.' };
  }
  if (question.kind === 'phone' && (typed === '' || !looksLikeAPhoneNumber(typed))) {
    return { problem: `Enter a phone number, like ${PHONE_EXAMPLE}.` };
  }
  if (typed === '') return { problem: 'Fill this in.' };
  if (typed.length > TEXT_ANSWER_MAX) {
    return { problem: `Use up to ${TEXT_ANSWER_MAX} characters. This has ${typed.length}.` };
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
    form.season < onSale ? questions.filter(isAskedEachSeason).map((question) => question.key) : [],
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
        .map((question) => ({ label: fullLabel(question), value: shownAnswer(question, answers[question.key]) })),
    }))
    .filter((section) => section.rows.length > 0);
}

function shownAnswer(question: Question, answer: Answer): string {
  if (question.kind === 'agreement') return answer === true ? `Agreed: ${question.statement}` : 'Not agreed';
  if (question.kind === 'tick') return answer === true ? question.statement : 'No';
  if (question.kind === 'pick') return question.options.find((option) => option.value === answer)?.label ?? String(answer);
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
 * the id `question-<key>`, a free-text box carries a placeholder of a single
 * space so `:placeholder-shown` can tell it's empty, and a choice's dropdown
 * starts on a blank option, so it's answered once that isn't selected.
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

/**
 * The CSS that hides a group's heading with its questions, when every
 * question in it waits for the same triggers. Each group is drawn in an
 * element with the id `group-<first question's key>`.
 */
export function groupRevealRule(group: readonly Question[], allQuestions: readonly Question[], formId: string): string {
  const [first] = group;
  if (!first?.shownAfter) return '';
  const triggers = JSON.stringify(first.shownAfter);
  if (!group.every((question) => JSON.stringify(question.shownAfter) === triggers)) return '';
  const byKey = new Map(allQuestions.map((question) => [question.key, question]));
  const met = first.shownAfter.map((trigger) => triggerMetSelector(trigger, byKey)).join(', ');
  return `#${formId}:not(:has(${met})) #group-${first.key} { display: none; }`;
}

function triggerMetSelector(trigger: Trigger, byKey: ReadonlyMap<string, Question>): string {
  if ('yesTo' in trigger) return `input[name="${trigger.yesTo}"][value="yes"]:checked`;
  if ('choiceOf' in trigger) return `input[name="${trigger.choiceOf}"][value="${trigger.is}"]:checked`;
  const key = trigger.anyAnswerTo;
  const kind = byKey.get(key)?.kind;
  if (kind === 'choice') return `select[name="${key}"] option[value=""]:not(:checked)`;
  if (kind === 'line' || kind === 'text' || kind === 'email' || kind === 'phone') {
    return `:is(input, textarea)[name="${key}"]:not(:placeholder-shown)`;
  }
  return `input[name="${key}"]:checked`;
}
