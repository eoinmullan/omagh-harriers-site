// What the safeguarding form asks (Phase 8). These are placeholders, one of
// each kind of question, until the committee settles the real ones. The form,
// the reminder and the admin screens are built around whatever this list
// holds, so the real questions are a change to this file and nothing else.
//
// Changing the questions means raising QUESTIONS_VERSION. A form saved
// against an older version no longer counts as on file, so every household
// is asked again, and nobody's placeholder answers stand in for a real form.

export type QuestionKind = 'yes-no' | 'email' | 'phone' | 'text';

export interface Question {
  /** The answer's name in the stored answers. Never reuse one for a different question. */
  key: string;
  kind: QuestionKind;
  label: string;
  hint?: string;
  optional?: boolean;
}

export const QUESTIONS_VERSION = 1;

export const QUESTIONS_ARE_PLACEHOLDERS = true;

export const TEXT_ANSWER_MAX = 1000;

/**
 * Which answers are the member's emergency contact. Emergency contacts shows
 * it first, before Klubfunder's. The placeholders ask no name, so a contact
 * from them shows as "Name not given".
 */
export const EMERGENCY_CONTACT: { nameKey?: string; phoneKey: string } = { phoneKey: 'example_phone' };

export const QUESTIONS: readonly Question[] = [
  { key: 'example_yes_no', kind: 'yes-no', label: 'An example yes or no question' },
  { key: 'example_email', kind: 'email', label: 'An example email address', hint: "A parent or guardian's, say" },
  { key: 'example_phone', kind: 'phone', label: 'An example phone number', hint: 'A mobile, say' },
  { key: 'example_text', kind: 'text', label: 'An example free text question', hint: 'Anything else the club should know', optional: true },
];
