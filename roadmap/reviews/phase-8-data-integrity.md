# Phase 8 — Data integrity: safeguarding form

Reviewed at `618518e` (`main`), 30 November 2026.

The question for this phase: **can a coach at an incident be shown the
wrong thing, or nothing when there should be something?** Asked of how a
form is saved, renewed, counted, shown and deleted: `lib/safeguarding/`,
`lib/emergency/copy.ts`, migrations `0030` to `0038`, and the Klubfunder
sync's emergency contacts. Probed on the same throwaway database as the
security review, and with row counts from the live one.

Three findings, all fixed. `0039` applied 30 November 2026.

---

## What holds

- **A form, its contacts and its details are saved together**, in one
  function call (`save_safeguarding_form`), so a coach never sees a number
  the household has just replaced, or medical details from before a change
- **Changed answers replace the details as a whole.** A No after a Yes
  drops the hidden follow-up before it's saved, and a form with nothing to
  know deletes its details row
- **Old answers don't reach a coach.** Contacts and details carry the
  questions' version and are left out once it changes (`isShownContact`,
  `assembleCopy`)
- **The form and the registrar agree about who has no form.**
  `childrenWithNoForm` and `members_with_no_safeguarding_form` apply the same
  rule, and `season_still_counts` matches `standingOf` (checked on scratch:
  2025 no, 2026 and 2027 yes, in November 2026)
- **The Klubfunder sync can't touch the form's contacts**, and its upsert on
  the new key updates in place (checked live with a ZZ child in step 3)
- **Three contacts, or details that say nothing, are refused** by the
  database, not only by the code

---

## D8-1. Renewing filled in last season's consents and school year

**Severity: medium. Fixed.**

`typedFrom` filled the new season's form from last season's answers. That
was meant to make renewing a check, but it pre-ticked the three consent
boxes, pre-selected the first aid and photos answers, and kept last year's
school year, which is wrong for every child after September. A parent
saving without reading would have renewed consent they never gave this
season (see the privacy review) and sent a wrong school year.

**Fix:** a question can be `freshEachSeason`, and every agreement is.
Filling in from an earlier season leaves those blank: the school year, the
medical consent, taking part, keeping details up to date, first aid and
photos. Editing this season's own form still shows everything as sent.
Tested in `forms.test.ts`, including a check that the real questions mark
all six.

---

## D8-2. The yearly delete would delete any form it was given

**Severity: medium-low. Fixed by migration `0039`, applied 30 November 2026.**

`delete_safeguarding_forms` deleted whatever member ids `/admin/membership`
passed it, trusting `formsToDelete` to have chosen only lapsed ones. A bug
there, or a parent saving the new season's form between the page being drawn
and Delete being pressed, would have deleted a current form, and with it the
emergency contacts and details a coach relies on.

**Fix:** the function deletes only forms whose season no longer counts
(`season_still_counts`), whatever it's asked, and returns how many it did.
Tested on scratch: asked to delete a 2027 form and a 2025 one, it deleted
the 2025 one and left the 2027 form with its contact and details.

---

## D8-3. Test data in the live database before go-live

**Severity: low. Fixed by a script, to run at go-live.**

The live database holds what testing left: one form on the placeholder
questions with its contact, 18 Emergency contacts openings and 2 admin views
of forms. None counts or is shown, but the logs would start life claiming
views that never concerned a real child, and the old form would linger
until its season's grace period ends.

**Fix:** `supabase/scripts/clear-safeguarding-test-data.sql`, a dry run
unless confirmed like the other clean-up scripts, clears every form with its
contacts and details and both logs, and keeps Klubfunder's contacts. It's
the go-live step before the WIP flag comes off (`OPERATIONS.md`, the plan).
Tested on scratch: the dry run changes nothing, the confirmed run clears all
five, and both logs are append-only again afterwards.

**Retired 17 Dec 2026, never run.** By then every form on file had been
filled in by a real parent (three families, six forms), so the forms and the
logs of who looked at them were real records, not test data. ZZ test
records are removed by `remove-zz-test-data.sql`.

---

## Noted, not findings

- **A form's season is the season on sale.** If next year's season isn't
  added to `SEASONS` before 1 January, a form saved in January is for last
  season and lapses when its grace period ends, as a membership bought then
  would. The yearly steps in `OPERATIONS.md` already put adding the season
  first
- **A lapsed season's contacts and details are still shown** until the
  yearly delete, to a child who may now train as a guest. That's the right
  way round at an incident, and the yearly step bounds it
