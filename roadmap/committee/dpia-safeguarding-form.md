# Data protection impact assessment: the junior safeguarding form

**Approved by the committee, unanimously, on 16 December 2026.** Drafted
30 November 2026, revised 4 December 2026. The committee's copy, without
the review references, is the Claude doc "DPIA: the junior safeguarding
form". Follows the ICO's DPIA template. Not legal advice. The decisions
that settled the items once marked TBD are recorded where each was.

| | |
|---|---|
| Controller | Omagh Harriers AC |
| Contact | info@omaghharriers.com |
| Data protection officer | None appointed. The committee confirmed on 16 December 2026 that the club isn't required to have one |
| Prepared by | The club's website developer, from the Phase 8 reviews (`roadmap/reviews/phase-8-*.md`) |
| Processing starts | When the committee signs this off and the members' area opens to parents |

---

## 1. Why a DPIA is needed

The club will collect health information about children through the
website. That meets several of the ICO's criteria for a DPIA:

- **Special category data.** Medical conditions, allergies, injuries,
  medication and support needs (such as SEND arrangements) are health data
  under UK GDPR Article 9
- **Vulnerable people.** Everyone the health data is about is under 18
- **Kept on personal devices.** A copy is kept on the phones of the coaches
  and helpers who handle incidents, so it can be read with no signal
- **A change in how the club works.** It replaces a Microsoft Form whose
  responses went to the form's owner, with records kept in the club's own
  database and readable by named people

## 2. The processing

### Nature

1. **Collection.** A parent or guardian signs in to the members' area and
   fills in a form for each junior on their account, once a season. The
   child's name, date of birth and gender aren't asked: they're shown from
   the club's Klubfunder record.
2. **Storage.** Answers are stored in the club's database (Supabase, hosted
   in Ireland). One form per child, replaced when it's filled in again.
3. **Use at an incident.** Coaches and helpers whom the committee has
   given Emergency contacts access open a child's screen in the club app
   and see:
   - the two emergency contacts, each with their relationship to the child
   - any medical conditions, medication and support needs
   - whether the parent said no to basic first aid

   This works with no signal, from a copy kept on the phone.
4. **Checking the data.** Club administrators can read a whole form, to
   make sure the club's records are good.
5. **Registration.** Registrars see only whether a child has a form on
   file, never what it says.
6. **Deletion.** A form is replaced by the next season's. One whose season
   has ended, grace period included, is deleted with what it gave
   Emergency contacts, by the Klubfunder sync's housekeeping or a button
   on the admin site.

**Every opening** of a child's emergency details, and **every admin view**
of a form, is recorded: who, which child, when. Neither record can be edited
or deleted from the site.

### Scope

| What | Whose | Required? |
|---|---|---|
| School, school year | The child | Yes |
| Name, relationship to the child, emergency phone number, email | Two legally responsible adults | Yes |
| Medical conditions, allergies or injuries, with details | The child | Yes/No required; details if Yes |
| Medication, with details | The child | Yes/No required; details if Yes |
| Other support needs, e.g. SEND | The child | Optional |
| Consent to the club keeping the medical and support information | Given by the parent | Required when any is given |
| Consent to taking part, and to keeping details up to date | Given by the parent | Required |
| Basic first aid, photos and videos | Given by the parent | Required to answer; either answer accepted |

**Volume:** 175 active junior members today, so about 175 forms a season
and 350 adults' contact details.

**Who can see a child's health data:**
- **Emergency contacts holders:** 3 logins hold it today (see risk R3).
- **Club administrators:** 4 logins today.
- **The parent's own account.**

Nobody else, including the developer, unless the committee gives them one of
these.

### Context

- Parents expect the club to know about a condition that matters at
  training, and to share it with whoever is looking after their child. The
  form says exactly who.
- Children can't consent for themselves at these ages; a parent or guardian
  gives it.
- The club's volunteers and coaches are trusted, and some are paid. The
  system is built to stop honest mistakes and to make access visible, not to
  defend against the people the club has chosen.
- The club runs training at venues with poor signal, which is why a copy is
  kept on the phone.

### Purposes

- Keeping each junior safe at club activities, and getting help to them
  quickly at an incident.
- Knowing who to contact in an emergency.
- Supporting each junior to take part, as the club's constitution commits it
  to.
- Recording the parent's permission for training, first aid and photos.

## 3. Consultation

- **The committee:** agreed the scope on 26 November 2026, and on
  30 November:
  - the four consents, with first aid optional
  - who sees medical answers
  - the medical consent wording
- **Safeguarding officers** (the club's two, named on the safeguarding
  policy page): consulted at the committee meeting on 16 December 2026,
  and in agreement with the measures, including the chair approving who
  holds Emergency contacts access.
- **Athletics NI guidance:** checked on 4 December 2026 against Athletics
  NI's template parent consent form (`Welfare-ParentGuardianConsentForm.doc`)
  and the UKA and Athletics NI codes of conduct. The form covers the
  template's medical, emergency contact, participation and photo questions,
  and leaves out the GP and health number on purpose. The template keeps a
  form for 12 months before re-registering; ours is replaced each season.
  The codes' requirement that online membership includes agreeing to the
  codes of conduct is met by Klubfunder's sign-up. Left out for now (4
  December 2026): the template's wider emergency-treatment consent,
  travel to competitions, the GP and health number, and a child's own
  signature.
- **Parents:** told when the members' area opens, with the revised privacy
  notice, which has a section on the form (P8-1, drafted 4 December 2026).

## 4. Necessity and proportionality

### Lawful basis and Article 9 condition

| Data | Article 6 basis | Article 9 condition |
|---|---|---|
| Medical and support information | Consent, 6(1)(a) | Explicit consent, 9(2)(a), asked on the form whenever any is given |
| Emergency contacts, school, school year | Legitimate interests, 6(1)(f): keeping children in the club's care safe | — |
| Permission to train, keeping details up to date | Contract, 6(1)(b): the child's membership | — |
| First aid, photos | Consent, 6(1)(a), a free Yes or No | — |

A sports club can't rely on Article 9(2)(d), which is for bodies with a
political, philosophical, religious or trade-union aim. Vital interests,
9(2)(c), would cover only the moment of an emergency, not keeping the
information.

### Consent that's valid

- **Withdrawing is easy.** The parent changes the form, or emails the club.
- **Consent is given fresh every season.** No box is ticked in advance. A
  renewed form leaves the consents blank rather than copying last season's
  (review finding D8-1, fixed).
- **Saying no stops nothing.** A No to first aid or photos doesn't stop a
  child training.

### Minimisation

- The child's identity isn't asked again.
- Coaches see only what an incident needs. The adults' emails, the school
  and the photos answer never reach their phones.
- Registrars see only that a form is missing.
- **The adults' emails** are for contact about a safeguarding matter, where
  others in the club, such as the safeguarding officers, can be copied in
  (the vice chair, 1 December 2026).

### Accuracy

- A form is asked for again every season, and last season's answers are
  filled in to be checked, apart from the consents and school year.
- Parents agree to tell the club about changes, and can change the form at
  any time.
- Answers to older questions are never shown once the questions change.

### Retention

| What | Kept until |
|---|---|
| A form | Replaced by next season's, or deleted at the yearly step once its season's grace period ends |
| Emergency contacts and details from a form | Deleted with the form |
| A coach's phone copy | Refreshed on every online open; deleted after a year without one, or when the login loses access |
| Records of openings and admin views | Six years, proposed in the privacy notice (P8-4). Deleting them is built once the committee agrees the period |

Deleting lapsed forms is a step in the Klubfunder sync's housekeeping,
which somebody runs every so often, and a button on the admin site.
Nothing runs on a schedule.

### Rights

- **Access, rectification, erasure:** through info@omaghharriers.com,
  within one month (privacy notice decision 6).
- **Rectification and withdrawal by the parent:** directly on the form.
- **Subject access requests:** can be answered about who looked at a child's
  details from the two access records.

### Processors and transfers

- **Supabase:** database, Ireland.
- **Cloudflare:** hosting.
- **Resend:** sign-in emails, no form data.

All are already listed in the privacy notice. No form data goes to any
other service.

## 5. Risks

Likelihood and severity are before the measures in section 6.

| # | Risk to the people involved | Likelihood | Severity | Overall |
|---|---|---|---|---|
| R1 | A coach's phone with the offline copy is lost or stolen, and a child's medical details are read | Possible | Significant | Medium |
| R2 | A stolen or shared login with Emergency contacts or admin access is used to read children's details | Remote | Significant | Medium |
| R3 | Access is broader than it should be: holders the committee hasn't confirmed, or somebody looking out of curiosity | Possible | Significant | Medium |
| R4 | Wrong or out-of-date information at an incident: an old number, a condition no longer listed | Possible | Severe | High |
| R5 | No information at an incident: no form, or no signal | Possible | Severe | High |
| R6 | Data kept longer than promised, because the yearly step is missed | Probable | Minimal | Low |
| R7 | Consent isn't valid: pre-ticked, bundled, or not explicit | Remote (after D8-1) | Significant | Low |
| R8 | Parents aren't told accurately what's held: the privacy notice says no medical information is held | Certain until changed | Significant | High |
| R9 | A breach at a processor | Remote | Significant | Low |
| R10 | A child's answers are seen on a shared family or club computer | Possible | Minimal | Low |
| R11 | The access records outlive their purpose | Probable | Minimal | Low |

## 6. Measures

| Risk | Measures | Effect | Residual risk |
|---|---|---|---|
| R1 | Phones need their own lock and encryption (the volunteers' terms ask for this). A lost phone is reported to the committee straight away, and its login's access is removed, which deletes the copy the next time the app opens online. The copy expires after a year unrefreshed. The committee agreed on 16 December 2026 that the phone's own encryption is enough for health data, if a lost phone is reported at once (P8-3) | Reduced | Medium → Low |
| R2 | Sign-in is by email link or code, or Google or Microsoft. Access goes only on a login that's one person's own, never a shared family one. Every opening and view is recorded. Access is removed on one admin's page | Reduced | Low |
| R3 | Emergency contacts access is a named list, each with a reason, given and removed one person at a time; nobody gets it by role. Every opening and every admin view is recorded. The chair approves each addition and removal, so the list can change between meetings, and administrators make the change once the chair agrees. Agreed by the committee on 16 December 2026, with the list reviewed each season. Every flag given before then was taken away, so the chair adds each holder afresh | Reduced | Low |
| R4 | A form is renewed every season. Parents agree to report changes and can edit at any time. Saving the form replaces its contacts and details together, so an old number is never left behind. Old answers are hidden once the questions change. Klubfunder's number is shown as a second number to try | Reduced | Medium |
| R5 | Works offline from a copy refreshed every minute while open. The registrar app marks each child with no form, and Home asks parents for missing forms. Klubfunder's contact remains as a fallback | Reduced | Medium |
| R6 | A step in the Klubfunder sync, with a count on the admin page showing forms waiting to be deleted, so a missed step shows itself. The database refuses to delete a current form (D8-2) | Reduced | Low |
| R7 | Separate consents, none ticked in advance, asked afresh each season, worded as the committee approved | Eliminated in practice | Low |
| R8 | The revised privacy notice was approved on 16 December 2026 and published at `/privacy` on 17 December 2026 (P8-1) | Eliminated | Low |
| R9 | Processors named in the privacy notice, with form data held only by the database in Ireland; row-level security in the database; the service key never leaves the server | Accepted | Low |
| R10 | Pages with answers aren't kept by the browser (S8-1). The volunteers' terms ask for signing out of shared devices | Reduced | Low |
| R11 | Six years, agreed by the committee on 16 December 2026 (P8-4) | Reduced | Low |

**Residual risks R4 and R5 stay Medium.** They're inherent to relying on
what parents tell the club and on phones at a track. They're risks of
*not* holding the information as much as of holding it, and the measures
are the ones available. The committee should accept them knowingly. If any
residual risk were High, the club would need to consult the ICO before
starting. None is.

## 7. Sign-off

| Item | Name and date | Notes |
|---|---|---|
| Measures approved by | The committee, unanimously, 16 December 2026 | Integrate the actions into the go-live checklist (`roadmap/safeguarding-form.md`) |
| Residual risks approved by | The committee, unanimously, 16 December 2026 | R4 and R5 accepted at Medium |
| Safeguarding officers' view | In agreement, 16 December 2026 | |
| Summary of advice | None taken | |
| Kept under review by | The chair | Suggested: every season, when the questions or the access list change, and after any incident involving the data |

### Actions before go-live

1. Approve and publish the privacy notice section (R8, P8-1).
2. Agree that the chair approves who holds Emergency contacts access, and that a phone's own
   encryption is enough (R1, R3, P8-3).
3. Set the retention period for the access records (R11, P8-4).
4. Get the safeguarding officers' view, and check against Athletics NI
   guidance.
5. ~~Run `clear-safeguarding-test-data.sql`, then remove the WIP flag.~~ The WIP flag came off on 1 December 2026. The script was retired on 17 December 2026 without being run: every form on file is a real parent's, and the access records are genuine.
