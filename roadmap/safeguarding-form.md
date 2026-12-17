# Safeguarding form: the real questions (Phase 8)

Source: the club's Microsoft Form, *Omagh Harriers Junior Academy -
Registration 2026* (https://forms.cloud.microsoft/e/k1EkugtPeT), walked page
by page on 30 Nov 2026 with test answers and not submitted. It replaces the
placeholders in `lib/safeguarding/questions.ts`. Yearly references move to
**2027**.

## What the Microsoft Form asks

### Intro

- Parents/guardians complete it for **each junior member** taking part
  during the **2027 calendar year** (was 2026)
- Juniors must be **re-registered every year**, one form per member
- Reminder: the child must also be a registered, paid-up club member
  (omaghharriers.com, i.e. Klubfunder)
- Submitting confirms the parent has read and agrees to the **Safeguarding**
  and **Photo & Video Use** policies
  (`/policies/safeguarding-digital-media`, already on the site)

### Page 1: Athlete details (all required)

| # | Question | Type |
|---|---|---|
| 1 | Forename | Single line |
| 2 | Surname | Single line |
| 3 | Date of birth | Date (dd/MM/yyyy) |
| 4 | Age | Single line (no number check) |
| 5 | Gender | Female / Male / Prefer not to say |
| 6 | School | Single line |
| 7 | Current school year | P3, P4, P5, P6, P7, Year 8, Year 9, Year 10, Year 11, Year 12, Post-16 / 6th Form |

### Page 2: Parent / guardian details (ICE), all required

"Information to be used in case of an emergency. We require the information of
**two** legally responsible adults."

| # | Question | Type |
|---|---|---|
| 8 / 12 | Name of adult #1 / #2 | Single line |
| 9 / 13 | Relationship to junior | Single line |
| 10 / 14 | ICE contact telephone number | Single line (no check) |
| 11 / 15 | Email address | Single line (no check) |

### Page 3: Medical / access information

Intro: inclusive club, tell us important medical or access information,
treated with strict confidentiality.

| # | Question | Type | Shown |
|---|---|---|---|
| 16 | Any medical conditions, allergies or injuries we should be aware of? | Yes / No, required | Always |
| 17 | If yes, as much detail as possible | Long text, optional | 16 = Yes |
| 18 | Currently taking any medication? | Yes / No, required | Always |
| 19 | If yes, as much detail as possible | Long text, optional | 18 = Yes |
| 20 | Any other information to help coaches/volunteers support them (e.g. access/SEND arrangements at school) | Long text, optional | Always |

### Page 4: Declaration

One tick box, *"I agree / consent to the above"*, covering:

- Permission to take part in Junior Academy training sessions
- Parent is responsible for telling coaches about changes to medical or
  contact details
- Consent for basic first aid
- Permission for photos/videos for club promotion and social media

## Gaps in the Microsoft Form we should not copy

- **The declaration isn't required.** A form can be sent without consent
- **Details are optional after a Yes** to conditions or medication
- **No validation** on age, phone numbers or emails
- **Photo/video consent is bundled** with consent to train and to first aid.
  Under UK GDPR consent must be freely given and separable; a parent who
  refuses photos shouldn't have to refuse training. Committee question
- **Asks again what the club already holds**: name, date of birth and gender
  are on the member's record from Klubfunder; age follows from date of birth

## Decisions (30 Nov 2026)

- **This is the 2027 form.** Wording says 2027; forms are for a season
- **Name, date of birth and gender aren't asked.** Shown from the member's
  Klubfunder record at the top, so the parent knows which child it's for.
  Age is worked out from date of birth
- **School and school year are asked**
- **Two adults, both required**: name, relationship, phone, email each
- **Basic checks on phone numbers and emails** (the existing
  `looksLikeAPhoneNumber` and email pattern)
- **Details are required after a Yes** to conditions or medication
- **The declaration becomes four questions, every one answered:**
  - Two required tick boxes: taking part in training, and telling the club
    when medical or contact details change
  - Two Yes/No choices, neither selected to start with, either answer
    accepted: basic first aid (committee: optional), photos/video
  - A No to first aid shows in Emergency contacts beside the child's
    contacts, as does a No to photos (for whoever takes them)
- **Medical answers are shown to Emergency contacts flag holders and to
  admins**, admin views logged. Needs the medical consent question below,
  the privacy notice to say who sees them, and the DPIA (see *GDPR* below)

### The medical consent question

A required tick box at the end of *Medical / access information*, shown
only once any medical or support information is given (a Yes to 16 or 18,
or anything in 20). With nothing given, nothing is held, so nothing needs
consent. `{name}` is the child's first name:

> I consent to Omagh Harriers keeping the medical and support information
> I've given about {name}, to keep them safe at club activities. It can
> only be seen by club administrators, and by the coaches and club helpers
> given access to emergency details. It's replaced by next year's
> form, and deleted if {name} doesn't re-register. I can withdraw consent by
> removing it from this form or by emailing info@omaghharriers.com.

Withdrawing is editing the form: clearing the details and answering No.
Saving details with the box unticked is refused with one sentence.

### Retention

One row per member (`safeguarding_forms` is keyed on `member_id`), so a new
season's form replaces last year's when it's saved. What's left is a form
whose season has ended with no new one: deleted, with its emergency
contacts, once that season's grace period ends. A nightly job isn't
realistic (30 Nov 2026), so it's a yearly step: `OPERATIONS.md`'s
*Membership seasons, once a year* gets "after grace ends, delete lapsed
safeguarding forms", and `CLAUDE.md` records the rule and why. The rule
(which forms have lapsed) lives in `forms.ts`, tested beside `isOnFile`

## GDPR (not legal advice; for the DPIA)

- Health data is special category: needs an Article 6 basis and an
  Article 9 condition. A sports club can't use 9(2)(d) (not-for-profit
  bodies with a political, philosophical, religious or trade-union aim), and
  vital interests (9(2)(c)) covers only the moment of an emergency. So the
  condition is **explicit consent** from the parent: its own question,
  naming what's held, why, and who sees it (flag holders and admins), and
  saying it can be withdrawn
- **Flag holders**: necessary and proportionate. The flag is a short named
  list with reasons, every opening is logged. The phone copy now holds
  medical details, which raises the stakes of a lost phone; the DPIA should
  say whether the phone's own encryption is still enough
- **Admins, for data quality**: defensible if it's need-to-know. Minimise
  by (a) showing completeness without content where that will do (both
  adults given, details given after each Yes), and (b) logging every admin
  view of medical answers, as Emergency contact openings are. If there are
  many admins, limit reading to a named few
- **Retention**: delete a season's form once the next one is on file, or
  when the grace period ends without one

## How it maps onto what's built

Built already (28–29 Nov 2026): one form per under-18 at
`/members/safeguarding/[id]`, questions as data, answers as JSON keyed by
question with `QUESTIONS_VERSION`, the form's contact shown first in
Emergency contacts, the registrar's amber shield, admin's on-file row and
filter. What the real form needs that isn't there:

1. **More kinds of question.** Today: `yes-no`, `email`, `phone`, `text`
   (a textarea). Needed: single-line text (school, name, relationship), a
   choice from a list (school year), and a declaration that must be ticked
2. **Questions shown only after a Yes** (17, 19), required when shown. In
   the rules (`planSafeguardingForm` ignores and drops a hidden answer) and
   on the page (revealed with CSS `:has()`, so it works without JS)
3. **Sections with intro text**, matching the four pages, on one page
   rather than four steps (fewer taps on a phone)
4. **Two emergency contacts.** `EMERGENCY_CONTACT` names one, and
   `emergency_contacts` is keyed `(member_id, source)`, so one per source.
   Needs a migration (`0036`) to hold two form contacts, a change to
   `save_safeguarding_form`, `whoToCall` and the phone copy
   (`upgradeCopy`, as for `0031`)
5. **A form per year.** The club re-registers juniors every calendar year,
   and school year changes each September. `isOnFile` checks only the
   questions' version. Needs the year a form is for (a column on
   `safeguarding_forms`), and `isOnFile`, `members_with_no_safeguarding_form`
   and the Home reminder asking about this year's form. Fits beside
   `memberships.season` and its grace period (`lib/membership/standing.ts`)
6. **Member details shown, not asked.** Name, date of birth, age and gender
   shown from the record at the top, with how to correct them; school and
   school year asked

## Build plan

Each step lands on its own, tested, behind the WIP flag until step 6.

1. **Done (30 Nov 2026).** **Question model** (`questions.ts`, `forms.ts`, `forms.test.ts`): kinds
   `line`, `choice` (with options), `declaration`; `showWhen: { key, equals }`;
   sections with title and intro. Validation: required when shown, hidden
   answers dropped, choice must be one of the options, declaration must be
   ticked. Placeholders kept so nothing changes on screen yet
2. **Done (30 Nov 2026).** **Page rendering** (`members/safeguarding/[id].astro`): sections, a select
   or radios for school year, conditional reveal, the declaration with links
   to the policies, the member's details read-only. Checked at 375 × 812
3. **Done (30 Nov 2026), `0036` applied.** **Two contacts** (migration `0036`, `save_safeguarding_form`,
   `lib/emergency/copy.ts`, `lib/sync/emergency-contacts.ts`): both form
   adults stored with name, relationship and phone; Emergency contacts shows
   adult 1, adult 2, then Klubfunder's unless it repeats a number. Phone copy
   upgraded in place
4. **Done (30 Nov 2026), `0037` applied.** **Yearly forms** (migration `0037`, `forms.ts`, `0032`'s function,
   Home reminder, admin filter, registrar shield): a form is for a season;
   last year's counts until the grace date, then the household is asked
   again, and the yearly step deletes it (see *Retention*)
5. **Done (30 Nov 2026).** **The real questions** in `questions.ts`, with 2027 wording, `QUESTIONS_VERSION`
   raised, `QUESTIONS_ARE_PLACEHOLDERS` false, `EMERGENCY_CONTACT` pointed at
   both adults
6. **Go-live.** Reviews done 30 Nov 2026 (`roadmap/reviews/phase-8-*.md`).
   The members' area itself isn't public yet: only the superuser, the chair
   and the vice chair know where it is. So the form's WIP flags came off
   first, and the rest of this list must be done before the members' area
   opens to parents, not before the form switches on. In order:
   - [x] Apply migration `0039` (D8-2), then push (30 Nov 2026)
   - [x] Take the WIP flag off the Home banner and link, the admin row, the
     Members tile, the Settings group and the registrar shield (1 Dec 2026)
   - [x] Committee: approve the privacy notice's new section (P8-1, draft in
     `phase-8-privacy.md`), the log retention (P8-4) and who holds the
     Emergency contacts flag (P8-3). Approved 16 Dec 2026; the four flags
     given before then were taken away on 17 Dec 2026, for the chair to
     approve each holder afresh
   - [x] The DPIA: drafted 30 Nov 2026 in `roadmap/committee/dpia-safeguarding-form.md`, signed off unanimously on 16 Dec 2026, with the safeguarding officers in agreement. The chair keeps it under review
   - [x] Publish the privacy notice change (17 Dec 2026)
   - [x] ~~Run `clear-safeguarding-test-data.sql` (D8-3)~~ Retired 17 Dec
     2026, never run: every form on file was filled in by a real parent
     (three families, six forms), and the Emergency contacts openings and
     form views are genuine records of real details being looked at. ZZ
     test records go with `remove-zz-test-data.sql`

Added by the decisions above, **built 30 Nov 2026** (migration `0038`):
medical answers and a No to first aid in Emergency contacts (photos left
out: not for an incident, and a common no would be noise), an admin view of
a child's answers with every view logged, and the medical consent question.
Also an admin preview of the form at `/admin/safeguarding-form`, which runs
the rules and saves nothing, so the questions can be checked before go-live.

## Open questions for the committee

- ~~The medical consent wording~~ Approved 30 Nov 2026, as above
- ~~Who sees a "no photos" answer~~ Administrators, who tell the PRO
  privately (1 Dec 2026). It stays out of Emergency contacts
- ~~When does a year's form lapse?~~ With membership's grace period, as
  built: forms are by season (1 Dec 2026)
- ~~Emails~~ For contact about a safeguarding matter, where others in the
  club can be copied in (vice chair, 1 Dec 2026)
- ~~Adults over 18~~ No form, as in previous years (1 Dec 2026)
- Nothing about the members' area has been approved yet: the privacy notice,
  the terms, Emergency contacts and the DPIA all go to the committee on
  16 December 2026. Until then they can be improved freely
