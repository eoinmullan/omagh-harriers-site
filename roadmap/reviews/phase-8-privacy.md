# Phase 8 — Privacy and data protection: safeguarding form

Reviewed at `618518e` (`main`), 30 November 2026.

The safeguarding form is the most sensitive data the club will hold:
children's medical conditions, medication and support needs are special
category data under UK GDPR, needing an Article 9 condition as well as a
lawful basis. Nothing here is legal advice. As in round 1, code findings and
committee findings are kept apart; the committee's go into the DPIA.

Scope: what's collected (`lib/safeguarding/questions.ts`, version 2), where
it goes (`safeguarding_forms`, `emergency_contacts`, `emergency_details`, the
phone's copy), who can see it, how long it's kept, and what the public
privacy notice says.

One code finding, fixed with D8-1. Five for the committee, one of which
(P8-1) must be done before go-live.

---

## What holds

- **The Article 9 condition is explicit consent**, asked whenever anything
  medical or about support is given, worded as the committee approved: what's
  kept, why, who sees it, how long, and how to withdraw. With nothing
  medical given, nothing medical is held and nothing is asked
- **Withdrawing works as the wording says.** Clearing the details and
  answering No hides the consent and drops the hidden answers
  (`planSafeguardingForm`), and saving deletes the form's emergency details
- **Minimisation.** The child's name, date of birth and gender aren't asked
  again. Coaches see only what an incident needs (`EMERGENCY_DETAILS`); the
  photos answer is left out on purpose
- **Who sees what is short and recorded.** Flag holders, a named list with
  reasons; admins, through a page that logs every view; nobody else. Both
  are what the consent wording says
- **Retention matches the wording.** A form is replaced by next season's,
  and deleted with its contacts and details at the yearly step once its
  season's grace period ends (`OPERATIONS.md`). D8-2 makes that step unable
  to delete a current form
- **Photo consent is separate** from consent to train, as recommended, and a
  No to it, or to first aid, doesn't stop a child training

---

## D8-1 (privacy). Renewing pre-ticked last season's consents

**Severity: medium. Fixed.** Found with the data-integrity review, which has
the details. Renewing filled in last season's answers, so the consent boxes
came pre-ticked and the first aid and photos choices pre-selected. A
pre-ticked box isn't valid consent (UK GDPR Article 4(11), Recital 32). They
are now asked fresh each season.

---

## For the committee

### P8-1. The privacy notice says the club holds no medical information

**Before go-live.** `/privacy` says *"We don't hold medical information"*.
Once the form is live that's untrue. A proposed new section, for the
committee to approve with the rest of the drafts:

> **Safeguarding forms.** For each junior member we ask a parent or guardian
> for two adults to contact in an emergency, with an email address for each
> so we can contact them about a safeguarding matter, the child's school and
> school year, and, if they choose to tell us, medical conditions, allergies,
> injuries, medication and support needs. We keep medical and support
> information only with the parent's explicit consent, given on the form,
> which they can withdraw by changing the form or emailing us. It's used to
> keep the child safe at club activities. Club administrators can see the
> whole form, and every time they do is recorded. Coaches and club helpers
> given access to emergency contacts can see the emergency contacts, the
> medical and support information, and whether the parent agreed to basic
> first aid, on their phones, and every time they open a child's details is
> recorded. A form is replaced by the next season's, and deleted if the child
> doesn't re-register, once the club's grace period for renewing ends.

### P8-2. The adults' email addresses have no stated use

**Settled, 1 December 2026** (the vice chair): they're for contact about a
safeguarding matter, where others in the club can be copied in. The privacy
notice section below says so.

Both adults' emails are required, but nothing uses them. Purpose limitation
asks the club to say what they're for (contacting the second adult about the
child?) in the privacy notice, or stop asking.

### P8-3. Medical details on coaches' phones, and who holds the flag

The Emergency contacts copy on a flag holder's phone now includes medical
details. The 28 November decision that the phone's own lock and encryption
are enough was taken for contacts alone; the DPIA should take it again for
health data, with the lost-phone steps in the volunteers' terms. **3 logins
hold the flag today**, given before the committee signed the list off: the
list should be confirmed before go-live, since from then on it's who can
read children's medical details.

### P8-4. How long the two logs are kept

`emergency_contact_openings` and `safeguarding_form_views` are kept forever:
append-only, outliving the children they name, and readable only by the
project's owner in the SQL Editor. They hold no health data, but they do say
which child's details somebody looked at. The committee should set a period
(the length of a complaint or a subject access request, say six years), and
decide whether the welfare officer needs a screen to read them.

### P8-5. A record of consent

The consent on file is the latest save: `medical_consent` with the form's
`updated_at` and `submitted_by`. Earlier saves aren't kept. That's enough to
show consent was given and by whom; if the DPIA wants a history of consent
and withdrawal, it's a table of its own.
