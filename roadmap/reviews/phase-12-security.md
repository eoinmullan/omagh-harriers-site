# Phase 12 — Security review: logins of their own

Reviewed at `f850e78` (`main`), 28 November 2026.

Scoped to what Phase 12 changed: migrations `0028` and `0029` (the `logins`
table, its RLS and column grants, the token hook, `current_login_id()`,
`current_household_id()`, `registers_runners()`, `can_run_a_session()`, the
three sign-in functions), the middleware and sign-in, the rules in
`lib/auth/{roles,whose,access-change,access-page,not-members}.ts`, the
Klubfunder sync, and the admin screens that give access or manage logins
(`/admin/members/[id]`, `/admin/volunteers/[id]`, `/admin/households/[id]`).

Judged against the trust model in `CLAUDE.md`: volunteers are trusted, so the
questions are honest mistakes, our own bugs, privacy, and outsiders (a lost
phone, a stolen login).

Probed against a throwaway Postgres with every migration applied and a set of
sample households, and read against the live data. No member's login was
touched.

Three medium findings and three low. P12-3 to P12-6 are fixed; P12-2 is
accepted; P12-1 is the superuser's to do.

---

## What holds

A member's token (`app_role: member`, Emergency contacts only) tried each of
these against the scratch database:

| Attempt | Result |
|---|---|
| Raise its own role to superuser | `permission denied for table logins` |
| Give itself the registrar flag | refused, as above |
| Add a second login into another household | refused, as above |
| Point its login at another household | refused, as above |
| Read any login but its own | 0 rows |
| Read any login's email or Emergency contacts reason | `permission denied` (column grant) |
| Call the token hook | `permission denied for function` |
| Record an Emergency contacts opening in another login's name | refused by RLS |

Also checked and fine:

- **Access on a shared login is refused by the database**
  (`logins_access_only_on_ones_own`), not only by the screens
- **Every gate on a role reads the token**, and the token is signed, so a
  claim can't be added by the caller
- **Roles are the superuser's**: `planAccessChange` refuses an admin a role
  change before anything is written, and the Change button isn't drawn
- **A superuser can't give away their own role**, or make their own login
  shared while it holds access
- **Sign-in refuses a stopped login or one into an inactive household**
  (`findMembership`), and the middleware signs either out on the next page
- **Names typed by the superuser** (`person_name`) are escaped wherever
  they're drawn
- **`0029` left no dependency on the dropped columns**: the hook, every
  function and every policy were rebuilt or checked on the scratch database
  before it ran

---

## P12-1. Four volunteers' access sits on a family's email

**Severity: medium.** Data, not code. It's the problem Phase 12 was built to
fix, carried across by its own migration.

`0028` linked each volunteer's Klubfunder login to the member it was named
after, because before Phase 12 there was nowhere else for their access to go.
The database now treats those logins as one person's. Four of them are also
the email the rest of the household uses:

| Access | Others on the same email, by age |
|---|---|
| Registrar | 54, 15, 13 |
| Admin | 16, 14 |
| Registrar | 14 |
| Registrar | 12, 9 |

So another adult and two teenagers can sign in as a registrar, and two
teenagers as an admin. The younger children are unlikely to sign in, but the
email is theirs as much as their parent's.

**Proposed:** the superuser, for each of the four, asks for an email of
their own, adds it as a login on the household (it names them), moves the
access across on their member page, and marks the Klubfunder login *Shared*.
Until then, nothing in the code can tell these four from a single adult with
an email of their own.

## P12-2. Stopping a login takes up to an hour to reach the registrar app

**Severity: medium.** An outsider with a lost phone.

**Accepted, 28 November 2026.** For Emergency contacts the club would rather
err on the side of access, and the window is at most an hour, on a login
somebody has stopped on purpose. The phone's offline copy is unaffected
either way: it doesn't need a token to be read.

*Stop this login signing in* bans the Supabase user and marks the login
inactive. The middleware reads the login on every page, so the members' area
and admin stop at once. But every RLS gate reads the **token**
(`can_run_a_session()`, `registers_runners()`, `opens_emergency_contacts()`),
and the three sign-in functions find the caller with `current_login_id()`,
which doesn't check `is_active`. A token lasts an hour. So a phone that's been
lost can still sign runners in, take cash and read the club, or open
Emergency contacts, for up to an hour after its login is stopped.

This was true of a lapsed household before Phase 12. Phase 12 makes it
matter more, because stopping one person's login is now something the
superuser does on purpose, often because a phone has gone.

**Proposed:** a migration that makes `current_login_id()` and
`current_household_id()` return nothing for an inactive login, and has
`can_run_a_session()`, `registers_runners()` and `opens_emergency_contacts()`
also require one. Every policy already wraps them as `(select …)`, so it's
one lookup per query, not per row. Stopping a login then takes effect on the
next request.

## P12-3. A stopped or lapsed login never deletes the phone's Emergency contacts

**Severity: medium.** Privacy, and Phase 8's own decision not being met.

**Fixed, 28 November 2026.** supabase-js doesn't say why a refresh was
refused, so the section can't tell a ban from a sign-out on its own. Instead,
when it opens online signed out with a copy on the phone, it asks
`POST /api/emergency-copy` whether the copy's login could still open
Emergency contacts (active, holding the flag, in an active household), and
deletes the copy only on a clear no. No answer keeps it. The rules are in
`lib/emergency/still-held.ts`, with tests. This also catches a flag taken
away while the phone was signed out. The endpoint answers one yes or no
about a random id the phone already holds.

Phase 8 decided that losing the flag deletes the phone's copy the next time
the section opens online, *"taken away, or the login lapsed"*. The app
deletes it when a token says the login doesn't hold the flag. But a stopped
or lapsed login is banned, so its refresh is refused and it never gets a new
token to read. supabase-js signs it out, the section shows the signed-out
screen, and *signing out leaves the copy*. The copy stays until a year after
its last refresh.

Taking the flag away from a login that still works is fine: its next token
says so, and the copy goes.

**Proposed:** when the section opens online, if the refresh is refused
because the user is banned (Supabase's `user_banned`), delete the copy
before showing the signed-out screen. A routine sign-out still leaves it.

## P12-4. Deactivating your own household locks you out

**Severity: low.** An honest mistake.

**Fixed, 28 November 2026.** Refused with *"That's the household you sign in
to, so it would sign you out for good. Ask another superuser."* Checked in
the dev server.

*Deactivate this household* stops every login into it. Nothing stops a
superuser doing it to the household their own login signs into, which signs
them out of the only screen that could undo it. The single-login *Stop this
login* already refuses this.

**Proposed:** refuse it with the same sentence, in `changeSiteRecords`.

## P12-5. Add a login can report success when nothing was written

**Severity: low.** Our own bug.

**Fixed, 28 November 2026.** The id goes through `submittedFormId`, and a
form whose login is already there says it succeeded before any other check.
Checked in the dev server: the same form twice succeeds once and says so
twice; a new form for the same email is refused. The dialogs also now leave
out a member whose own login is stopped, which the rules refused anyway.

The form's id comes from `field('form_id')` unchecked, where every other
admin form uses `submittedFormId`, which insists on a UUID. And the insert
ignores a conflict without checking whether it wrote, so a form id that
already belongs to a login reports *"can sign in to this household"* while
writing nothing and leaving a Supabase user with no login. A double click
does the opposite: the second request finds the email taken and says so,
though the first succeeded.

**Proposed:** use `submittedFormId`, and treat *"this email already has this
form's login"* as the success it is.

## P12-6. A member whose own login is stopped is told they share an email

**Severity: low.** Wording.

**Fixed, 28 November 2026.** It now says their own login can't sign in at
the moment, and who to ask (`theirLoginIsStopped`).

The Access section shows *"signs in with the household's shared email"* when
a member's own login exists but has been stopped. It should say their login
can't sign in, and leave it to the superuser.

---

## Noted, not a finding

- **A Klubfunder email that's already a hand-added login.** If Klubfunder
  later lists somebody's personal email as a family's contact, the sync's
  Add fails on the unique email on every run, with Postgres's message. Rare,
  and visible in the sync's errors. Worth a clearer sentence if it ever
  happens
- **`registers_runners()` still accepts `app_role: registrar`**, for tokens
  issued before `0029`. They've all expired; the clause can go with the next
  migration that touches it
