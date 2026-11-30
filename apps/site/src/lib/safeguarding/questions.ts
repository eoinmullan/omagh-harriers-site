// What the safeguarding form asks (Phase 8). These are placeholders, one of
// each kind of question, until the committee settles the real ones. The form,
// the reminder and the admin screens are built around whatever this list
// holds, so the real questions are a change to this file and nothing else.
//
// Changing the questions means raising QUESTIONS_VERSION. A form saved
// against an older version no longer counts as on file, so every household
// is asked again, and nobody's placeholder answers stand in for a real form.

/** Shows a question once an earlier one is answered Yes, or answered at all. */
export type Trigger = { yesTo: string } | { anyAnswerTo: string };

interface AnyQuestion {
  /** The answer's name in the stored answers. Never reuse one for a different question. */
  key: string;
  label: string;
  hint?: string;
  /** Asked only when one of these is met. Each names a question asked earlier. */
  shownAfter?: readonly Trigger[];
}

export type Question =
  | (AnyQuestion & { kind: 'yes-no' })
  | (AnyQuestion & { kind: 'line' | 'text' | 'email' | 'phone'; optional?: boolean })
  | (AnyQuestion & { kind: 'choice'; options: readonly string[] })
  /** A box that must be ticked to send the form. The label names it; the statement is what's agreed to. */
  | (AnyQuestion & { kind: 'agreement'; statement: string });

export type QuestionKind = Question['kind'];

/** Titles, intros, labels, hints and statements may say {name}, which the form fills in with the child's first name. */
export interface Section {
  title: string;
  intro?: string;
  links?: readonly { text: string; href: string }[];
  questions: readonly Question[];
}

export const QUESTIONS_VERSION = 1;

export const QUESTIONS_ARE_PLACEHOLDERS = true;

export const TEXT_ANSWER_MAX = 1000;

/** The answers that make up one emergency contact. */
export interface ContactKeys {
  nameKey?: string;
  relationshipKey?: string;
  phoneKey: string;
}

/**
 * The emergency contacts the form gives, in the order to try them. Emergency
 * contacts shows them first, before Klubfunder's. The placeholders ask no
 * name, so a contact from them shows as "Name not given". Two at most: the
 * table keeps a form contact's position as 1 or 2 (0036).
 */
export const EMERGENCY_CONTACTS: readonly ContactKeys[] = [{ phoneKey: 'example_phone' }];

export const SECTIONS: readonly Section[] = [
  {
    title: 'Example questions',
    questions: [
      { key: 'example_yes_no', kind: 'yes-no', label: 'An example yes or no question' },
      { key: 'example_email', kind: 'email', label: 'An example email address', hint: "A parent or guardian's, say" },
      { key: 'example_phone', kind: 'phone', label: 'An example phone number', hint: 'A mobile, say' },
      { key: 'example_text', kind: 'text', label: 'An example free text question', hint: 'Anything else the club should know', optional: true },
    ],
  },
];

export const QUESTIONS: readonly Question[] = SECTIONS.flatMap((section) => section.questions);

export function isOptional(question: Question): boolean {
  return 'optional' in question && question.optional === true;
}

export function triggerKey(trigger: Trigger): string {
  return 'yesTo' in trigger ? trigger.yesTo : trigger.anyAnswerTo;
}
