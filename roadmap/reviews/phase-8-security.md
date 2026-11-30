# Phase 8 — Security review: safeguarding form and emergency details

Reviewed at `618518e` (`main`), 30 November 2026.

Scoped to what Phase 8 added since the Emergency contacts section: migrations
`0030` to `0038` (the forms table, the form's contacts and details, seasons,
`season_still_counts`, `members_with_no_safeguarding_form`, the save and
delete functions, the admin view log), `lib/safeguarding/`, the form pages
(`/members/safeguarding`, `/members/safeguarding/[id]`), the admin screens
(`/admin/members/[id]`, `/admin/members/[id]/safeguarding`,
`/admin/safeguarding-form`, `/admin/membership`), and the Emergency contacts
person screen and its copy (`lib/emergency/copy.ts`, `fetch-copy.ts`).

Judged against the trust model in `CLAUDE.md`: volunteers are trusted, so the
questions are honest mistakes, our own bugs, privacy, and outsiders (a lost
phone, a stolen login, the public site).

Probed against a throwaway Postgres 17 with every migration applied and
Supabase's roles and `auth` functions stubbed, using a parent's, a flag
holder's, a registrar's and an admin's token. No live data was read beyond
row counts.

One low finding, fixed. Nothing of medium or higher.

---

## What holds

| Who | Attempt | Result |
|---|---|---|
| Member | Read `emergency_details` | 0 rows |
| Member | Read `safeguarding_forms` | `permission denied` |
| Member | Call `save_safeguarding_form` or `delete_safeguarding_forms` | `permission denied for function` |
| Member | Read or write `safeguarding_form_views` | `permission denied` |
| Member | Ask who has no form | refused: only somebody who runs sessions |
| Anon | Read `emergency_details`, call `season_still_counts` | `permission denied` |
| Flag holder | Read `emergency_details` | the one row, as intended |
| Flag holder | Change, delete or add `emergency_details` | `permission denied` |
| Flag holder | Read `safeguarding_forms` or the view log | `permission denied` |
| Registrar, admin (no flag) | Read `emergency_details` | 0 rows |
| Service role | Change, delete or truncate a form view | refused: append-only |
| Service role | Save three contacts | refused by the function |
| Service role | Write details that say nothing | refused by `emergency_details_say_something` |

Also checked and fine:

- **A flag holder sees only what an incident needs.** `emergency_details`
  holds medical conditions, medication, support and a No to first aid;
  the adults' emails, the school and the photos answer never leave
  `safeguarding_forms`, which no login can read
- **A household reaches only its own children.** `whyNotThisChild` refuses
  any other account's member before anything is read or written, and the
  page writes through the service role only after it
- **Forms are protected from other sites.** `security.checkOrigin` is on,
  so a POST from another origin is refused before the page runs
- **Every admin view is logged before anything is shown**, and nothing is
  shown if it can't be. The log is append-only, has no foreign keys and no
  API reader, like `emergency_contact_openings`
- **Every opening of a child's emergency details is logged**, because the
  details are on the person screen, whose opening was already recorded
- **Nothing a parent types can run as code.** Astro and React escape every
  answer; the one `set:html` is the reveal CSS, built from question keys
  that a test holds to `[a-z0-9_]`
- **The yearly delete is the superuser's**, checked by the page before the
  function is called; the function is the service role's alone
- **The preview page writes nothing** and makes no database call
- **The admin pages are behind the `/admin` gate**, so a registrar can't
  reach the answers, the preview or the delete

---

## S8-1. The pages with a child's medical answers could be kept by the browser

**Severity: low. Fixed.**

`/members/safeguarding/[id]` (filled in with the answers on file) and
`/admin/members/[id]/safeguarding` sent no `Cache-Control`. On a shared
family or club computer, back after signing out could show a child's medical
answers from the browser's history or back-forward cache. The CSV reports
already send `no-store` for this reason (round 4).

**Fix:** both pages send `Cache-Control: no-store`.

---

## Noted, not findings

- **The phone keeps the details.** Emergency contacts' copy on a flag
  holder's phone now holds medical details as well as contacts, protected by
  the phone's own lock and encryption, deleted after a year unrefreshed or
  when the flag goes. The decision that the phone's encryption is enough was
  taken for contacts only; it belongs in the DPIA (privacy review, P8-3)
- **Any admin can read any child's form.** That's the decision of 30
  November 2026, made accountable by the log. The log has no screen, so
  reading it needs the project's owner (privacy review, P8-4)
