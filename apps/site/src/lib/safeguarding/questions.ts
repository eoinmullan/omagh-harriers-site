// What the safeguarding form asks (Phase 8): the club's Junior Academy
// registration form, agreed with the committee for 2027 (roadmap/
// safeguarding-form.md). The form, the reminder and the admin screens are
// built around whatever this list holds, so changing a question is a change
// to this file and nothing else.
//
// Changing the questions means raising QUESTIONS_VERSION. A form saved
// against an older version no longer counts as on file, so every household
// is asked again, and nobody's old answers stand in for the new questions.
//
// The child's name, date of birth, age and gender aren't asked: the form
// shows them from the member's Klubfunder record.

/** Shows a question once an earlier one is answered Yes, answered at all, or given one answer in particular. */
export type Trigger = { yesTo: string } | { anyAnswerTo: string } | { choiceOf: string; is: string };

interface AnyQuestion {
  /** The answer's name in the stored answers. Never reuse one for a different question. */
  key: string;
  label: string;
  hint?: string;
  /**
   * Questions in a row with the same group are drawn together under it, as
   * "First adult" with its Name, Phone and so on. Away from the form (an
   * admin reading the answers) the label says the group: "First adult's name".
   */
  group?: string;
  /** The label away from its group, where "First adult's" and the label don't read as one: "Who's the first adult?". */
  labelAway?: string;
  /** Asked only when one of these is met. Each names a question asked earlier. */
  shownAfter?: readonly Trigger[];
  /**
   * Not filled in from last season's form: a consent must be given afresh,
   * never pre-ticked, and some answers change every year. Agreements always
   * are, without saying so.
   */
  freshEachSeason?: boolean;
}

export type Question =
  | (AnyQuestion & { kind: 'yes-no' })
  | (AnyQuestion & {
      kind: 'line' | 'text' | 'email' | 'phone';
      optional?: boolean;
      /** What the browser may fill the box with: the parent's own name, phone or email. Off unless given. */
      autocomplete?: 'name' | 'tel' | 'email';
    })
  | (AnyQuestion & { kind: 'choice'; options: readonly string[] })
  /** A box that must be ticked to send the form. The label names it; the statement is what's agreed to. */
  | (AnyQuestion & { kind: 'agreement'; statement: string })
  /** One of a few answers, each drawn as a tile with its own wording, none chosen to begin with. */
  | (AnyQuestion & { kind: 'pick'; options: readonly PickOption[] })
  /** A box that may be left unticked. The statement is what ticking it says. */
  | (AnyQuestion & { kind: 'tick'; statement: string });

export interface PickOption {
  value: string;
  label: string;
  /** Said under the label, line by line. */
  detail?: string;
}

export type QuestionKind = Question['kind'];

/** Titles, intros, labels, hints and statements may say {name} and {season}: the child's first name and the season on sale. */
export interface Section {
  title: string;
  intro?: string;
  links?: readonly { text: string; href: string }[];
  questions: readonly Question[];
}

export const QUESTIONS_VERSION = 2;

export const QUESTIONS_ARE_PLACEHOLDERS = false;

export const TEXT_ANSWER_MAX = 1000;

/** The answers that make up one emergency contact. */
export interface ContactKeys {
  nameKey?: string;
  relationshipKey?: string;
  phoneKey: string;
}

/**
 * The emergency contacts the form gives, in the order to try them: the two
 * legally responsible adults. Emergency contacts shows them first, before
 * Klubfunder's. Two at most: the table keeps a form contact's position as 1
 * or 2 (0036).
 */
export const EMERGENCY_CONTACTS: readonly ContactKeys[] = [
  { nameKey: 'adult_1_name', relationshipKey: 'adult_1_relationship', phoneKey: 'adult_1_phone' },
  { nameKey: 'adult_2_name', relationshipKey: 'adult_2_relationship', phoneKey: 'adult_2_phone' },
];

/** The answers that say what to know about a child at an incident. */
export interface EmergencyDetailKeys {
  medicalKey: string;
  medicationKey: string;
  supportKey: string;
  /** A Yes/No question: No means the parent didn't consent to basic first aid. */
  firstAidKey: string;
}

/**
 * What Emergency contacts shows a flag holder beside the contacts: medical
 * conditions, medication, support needs, and a No to first aid. Copied when
 * the form is saved (0038). Nothing else on the form reaches their phone:
 * not the adults' emails, the school or the answer about photos.
 */
export const EMERGENCY_DETAILS: EmergencyDetailKeys = {
  medicalKey: 'medical_conditions_detail',
  medicationKey: 'medication_detail',
  supportKey: 'support',
  firstAidKey: 'first_aid',
};

const POLICIES = { text: 'Read the policies', href: '/policies/safeguarding-digital-media' };

const SCHOOL_YEARS = ['P3', 'P4', 'P5', 'P6', 'P7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12', 'Post-16 / 6th Form'];

/** The committee's wording, approved 30 November 2026. */
const MEDICAL_CONSENT =
  "I consent to Omagh Harriers keeping the medical and support information I've given about {name}, to keep them safe at " +
  'club activities. It can only be seen by club administrators, and by the coaches and club helpers given access to ' +
  "emergency details. It's replaced by next year's form, and deleted if {name} doesn't re-register. I can withdraw " +
  'consent by removing it from this form or by emailing info@omaghharriers.com.';

/**
 * One legally responsible adult's questions, under "First adult" or "Second
 * adult". The first is usually whoever's filling in the form, so the browser
 * may offer their own details there, and not for the second.
 */
function adultQuestions(n: 1 | 2): Question[] {
  const group = n === 1 ? 'First adult' : 'Second adult';
  const own = <T extends 'name' | 'tel' | 'email'>(token: T) => (n === 1 ? { autocomplete: token } : {});
  return [
    { key: `adult_${n}_name`, group, kind: 'line', label: 'Name', ...own('name') },
    { key: `adult_${n}_relationship`, group, kind: 'line', label: 'Relationship to {name}', hint: 'Mother, father, guardian…' },
    { key: `adult_${n}_phone`, group, kind: 'phone', label: 'Emergency phone number', hint: 'For example, 07700 900123.', ...own('tel') },
    { key: `adult_${n}_email`, group, kind: 'email', label: 'Email address', ...own('email') },
  ];
}

/** The answers a child's brothers and sisters may share: both adults' details (lib/safeguarding/siblings.ts). */
export const PARENT_DETAILS_KEYS: readonly string[] = [...adultQuestions(1), ...adultQuestions(2)].map((question) => question.key);

export const SECTIONS: readonly Section[] = [
  {
    title: 'About {name}',
    intro:
      "Every junior member is registered again each year, so this form is for {name}'s {season} season. " +
      '{name} also needs to be a registered, paid-up club member on Klubfunder.',
    questions: [
      { key: 'school', kind: 'line', label: 'School' },
      { key: 'school_year', kind: 'choice', label: 'Current school year', options: SCHOOL_YEARS, freshEachSeason: true },
    ],
  },
  {
    title: 'Parent or guardian details',
    intro: "Who we'll contact in an emergency. We need the details of two adults who are legally responsible for {name}.",
    questions: [...adultQuestions(1), ...adultQuestions(2)],
  },
  {
    title: 'Medical and access information',
    intro:
      "As our constitution says, we're an inclusive club, and we want every member to get the most out of training. " +
      "Please tell us about anything medical, or any access needs, that will help us look after {name}.\n" +
      'This information is kept confidential.',
    questions: [
      { key: 'medical_conditions', kind: 'yes-no', label: 'Does {name} have any medical conditions, allergies or injuries we should be aware of?' },
      {
        key: 'medical_conditions_detail',
        kind: 'text',
        label: "{name}'s medical conditions, allergies or injuries",
        hint: 'As much detail as you can.',
        shownAfter: [{ yesTo: 'medical_conditions' }],
      },
      { key: 'medication', kind: 'yes-no', label: 'Is {name} taking any medication at the moment?' },
      {
        key: 'medication_detail',
        kind: 'text',
        label: "{name}'s medication",
        hint: 'As much detail as you can.',
        shownAfter: [{ yesTo: 'medication' }],
      },
      {
        key: 'support',
        kind: 'text',
        label: 'Anything else that would help our coaches and helpers support {name}?',
        hint: 'For example, access or SEND arrangements in place at school.',
        optional: true,
      },
      {
        key: 'medical_consent',
        kind: 'agreement',
        label: 'Keeping this information',
        statement: MEDICAL_CONSENT,
        shownAfter: [{ yesTo: 'medical_conditions' }, { yesTo: 'medication' }, { anyAnswerTo: 'support' }],
      },
    ],
  },
  {
    title: 'To take part',
    intro: "Sending this form confirms you've read and agree to our Safeguarding and Photo & Video Use policies.",
    links: [POLICIES],
    questions: [
      {
        key: 'training',
        kind: 'agreement',
        label: 'Taking part',
        statement: 'I give permission for {name} to take part in Omagh Harriers Junior Academy training sessions.',
      },
      {
        key: 'keeping_details_up_to_date',
        kind: 'agreement',
        label: 'Keeping details up to date',
        statement: "I understand it's my responsibility to tell the coaches about any changes to {name}'s medical or contact details.",
      },
    ],
  },
  {
    title: 'Your choices',
    intro: 'Either answer is fine. {name} can train whichever you choose.',
    questions: [
      { key: 'first_aid', kind: 'yes-no', label: "Can our coaches and helpers give {name} basic first aid if it's needed?", freshEachSeason: true },
      {
        key: 'photos',
        kind: 'yes-no',
        label: "Can photos and videos of {name} be taken for the club's promotion and social media?",
        freshEachSeason: true,
      },
    ],
  },
];

export const QUESTIONS: readonly Question[] = SECTIONS.flatMap((section) => section.questions);

export function isOptional(question: Question): boolean {
  return 'optional' in question && question.optional === true;
}

export function triggerKey(trigger: Trigger): string {
  if ('yesTo' in trigger) return trigger.yesTo;
  return 'anyAnswerTo' in trigger ? trigger.anyAnswerTo : trigger.choiceOf;
}
