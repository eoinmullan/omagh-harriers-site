# Round 7 — Guests, coaches and associates

A review on 2 December 2026, overnight, of the work done on 1 December:
`cfc906f` (guests' contacts, the admin guest pages, linking a guest to a
member, migration `0040`), `03a2f3b` (its docs and go-live script),
`379dea3` (coaches and associates, migration `0041`, the registrar's coach
line and sheet, the admin pages and dialogs, Emergency contacts, the printed
sheet, the scripts) and `6aa058e` (migration `0042`).

Read from the diffs and the files, and checked in the browser at 375 × 812
and on desktop with a ZZ superuser login, a ZZ coach who doesn't sign in, a
ZZ guest under 18 and a ZZ session. All of it was removed afterwards. No real
record was touched.

**What was done** is under each finding. G1–G4, G6–G9 and G11–G13 were
fixed on 2 December, except where noted; G5 and G10 were decided against, and
G14 is being watched. Severity is how much it matters before
go-live: **High** loses or misattributes data or opens something it
shouldn't; **Medium** is a real problem somebody will meet; **Low** is polish,
consistency or code quality.

Nothing came up as High. The RLS and grants in `0040` and `0041` do what they
say:

- only Emergency contacts flag holders read `guest_contacts`
- associates', coaches' and session coaches' rows are read only by who runs
  a session or holds the flag, and an associate reads their own name
- every new policy wraps its role call as `(select fn())`
- every new function pins its search path and uses `IS NOT TRUE`

The server side guards what the screens do:

- on an account's page, the login actions are refused unless the login is a
  superuser (`changeSiteRecords`)
- **Add a login** on an associate's page checks for a superuser itself
- the guest, associate, coach and session-coach actions are any admin's, as
  intended

The ZZ script removed everything on 1 December.

---

## G1. A coach who leaves the club is still offered as a coach

**Medium · data integrity**

When the Klubfunder sync deactivates a member, nothing touches their
`coaches` row, and the sync never mentions coaches (`lib/sync/`). Everything
that lists coaches reads `coaches.is_active` and nothing else:

- the registrar's coach sheet (`components/registrar/AttendanceView.tsx:330`)
- the admin choices (`lib/training/coach-page.ts:74`)
- the Members filter (`pages/admin/members.astro:141`)

So a member who has left stays in every coach search, and on the Coaches
filter, for good.

**What to do:** filter coaches whose member is inactive out of the lists:
`member:member_id!inner(...)` can't be used, because an associate has no
member, so filter after the read, or in a view. Or have the sync set
`coaches.is_active = false` when it deactivates a member. Filtering is
simpler and survives a reactivation.

**Done (2 December):** filtered. `coachesToChoose` in `coaches.ts` leaves
out a coach whose member is inactive or whose associate is off the list,
for the coach sheet and the admin choices, and Members' Coaches filter uses
the same `isStillWithTheClub`. Every read uses one `COACH_NAMES` select,
which takes the select-string point of G12 with it. Checked with a ZZ member
who had left: not in the sheet, its search or the filter.

## G2. "Make Mary Kelly an associate" makes a second Mary Kelly

**Medium · data integrity**

The one-tap offer on a parent's account posts `associate_name` and no
`associate_id` (`pages/admin/accounts/[id].astro:711–715`), so it always
adds a new associate. If Mary was already added as a coach, from Members →
Add associate, she ends up twice: one with the coaching and one with the
login. Add account and the login forms were fixed for exactly this on
1 December, but this third route wasn't.

**What to do:** have `associateToOffer` look for an associate with no login
whose name matches the account's (`normaliseForSearch`). If there is one,
offer to link that one, posting its `associate_id`.

**Done (2 December):** `associateToOffer` takes the associates with no login
and offers the one whose name matches, and the dialog says they're already
on file. Checked with a ZZ account and associate both named ZZ Mary Kelly:
the login was linked, and there was still one ZZ Mary Kelly.

## G3. Changing whose a login is to "Somebody new" leaves the old associate behind

**Medium · data integrity**

In "Whose login is it?", picking **Somebody new** for a login that's already
an associate's adds a new associate and points the login at them
(`lib/auth/associate-login.ts:45–57`). The old associate stays on file with
no login, still a coach if they were one. Before 1 December this path renamed
the associate, so a superuser fixing a typo the old way now gets a duplicate.

**What to do:** either:

- say under the dropdown that renaming is on the associate's own page, with
  a link, or
- when the login's own associate is replaced, offer to take the old one off
  the list.

**Done (2 December):** the first. Under *Which associate*, for a login that's
already an associate's: "To correct Mary Kely's name, change it on their
page. Somebody new adds a second person", linking to the page.

## G4. The coach sheet is empty until a squad has history

**Medium · usability**

Without a search, the sheet lists only who has coached this squad in the
last eight weeks (`coachesToOffer`). Every squad starts with none, so from
go-live, and for any squad a coach hasn't taken lately, the sheet says
"Search for whoever is coaching." (`components/registrar/CoachSheet.tsx:127`).
The registrar has to type a name every time for the first few weeks. Checked
in the browser: two coaches on file, neither offered.

**What to do:** when a squad has no recent coaches, list every coach by
surname. The club has a handful, so the list stays short. Alternatively,
list every coach under the recent ones, as "Other coaches".

**Done (2 December):** the sheet lists every coach: the squad's recent
coaches first, under *Coached this squad lately*, then *Other coaches* by
surname. With no recent coaches it's the whole list, unheaded. The search
narrows it. The club has ten coaches at most.

## G5. A snapshot from before the update says nobody is a coach

**Low · offline**

A phone opening a night offline from a snapshot saved before `379dea3`
has no `coaches` in it. The sheet then says "Nobody is marked as a coach yet.
That's done on the website…" (`CoachSheet.tsx:126`, fed by
`AttendanceView.tsx:1281`). That reads as a fact about the club, when it's
only the phone's copy. It's the same when the coach query fails online.
It lasts until the next online load.

**What to do:** treat `coaches === undefined` as "not known on this phone",
and say coaches can be added once there's signal.

**Decided against (2 December):** nothing is live yet, so no phone holds a
snapshot from before the update.

## G6. A newly marked coach can't be found until the night reloads

**Low · registrar app**

The catch-up (`AttendanceView.tsx:505`) refreshes tonight's coaches and
merges in their names, but not the list of every coach. An admin marking
somebody as a coach at the last minute (which nudges) doesn't make them
searchable on a phone that already has the night open. They appear only once
the other phone ticks them in, or the session is reopened.

**What to do:** add the active coaches to the catch-up. It's one small query,
or only refetch it on a nudge.

**Done (2 December):** the catch-up reads every active coach too. Checked
with a night open: a ZZ associate marked as a coach behind it appeared in the
sheet without reopening the night.

## G7. Guest contacts brought to a member can outlive their reason

**Low · privacy**

`link_guest_to_member` copies the guest's contact as a `guest` source when
Klubfunder has none (`0040`). The sync deletes it only for members it writes
a Klubfunder contact for (`lib/sync/emergency-contacts.ts:90`). A member
whose Klubfunder record never carries a parent's number keeps the contact
taken at the gate indefinitely. The same goes for `guest_contacts` itself,
which has no retention yet. Both belong with Phase 14's unticked privacy item.

**What to do:** decide the retention rule with the committee, as proposed (a
year after last seen). Also drop a `guest` contact once a safeguarding form
gives one.

**Done (2 December):** in the Klubfunder sync, as housekeeping
(`lib/sync/housekeeping.ts`), since it's the one job run every so often. It
anonymises a guest a year after they last came or were added (`0044`,
`0045`): contact deleted, name made *Anonymised Guest*, Under 18 cleared,
nights and cash kept, and left out of Members and the registrar app. Keeping
the guest and deleting only the contact was the first version, and was
dropped as a trap: an under-18 guest coming back would be ticked in with no
contact. Deleting the guest would have taken their sign-ins, and the cash on
them, out of old nights' figures. It also removes a member's `guest` contact
once a form or Klubfunder gives one. The same pass
now deletes lapsed safeguarding forms (the yearly button on Settings stays)
and reminds when the training times or the Microsoft secret are about to run
out. Against the live data on 2 December it had nothing to do. The privacy
notice still has to say a year, with Phase 14's item.

## G8. Members reads every guest sign-in ever

**Low · performance**

To work out "last seen" for the Guests section, `pages/admin/members.astro:156`
pages through every guest attendance row the club has recorded, on every
load of Members. That's small now, and grows by every guest every night for
good. The page also reads associates and coaches as two more sequential
round trips (`:140–141`).

**What to do:** a small view returning each guest's count and latest
`starts_at` (sized by guests, as `squad_regulars` is sized by membership).
Read associates and coaches in parallel with the other reads.

**Done (2 December):** migration `0043` adds `guests_seen`, one row per guest
with their count and last session, read only with the service role. Members'
seven independent reads now go together.

## G9. Associates taken off the list can't be found again

**Low · admin**

Members lists only active associates (`members.astro:140`), and nothing else
links to one taken off the list. Its page still has **Put back**, but only
somebody holding the address can reach it.

**What to do:** list them as inactive members are: muted, at the end of
Associates, or found only by a search (`data-search-only`).

**Done (2 December):** listed muted at the end of Associates, as inactive
members are, saying *off the list*, and carrying no filter tags.

## G10. Session coaches aren't checked against the session or the coach

**Low · data integrity**

The `session_coaches` INSERT policy (`0041:156`) checks who is recording
but not that the coach is active or the session isn't cancelled. Neither
screen offers either case, so this only catches a bug. Under the trust model,
that's what database checks are for.

**What to do:** optional. A `BEFORE INSERT` trigger refusing an inactive
coach or a cancelled session, with a sentence, like the guards in
`sign_in_member`.

**Decided against (2 December):** an admin may want to add a coach who has
since stopped to a past session, or a coach to a cancelled session that's
being put back on.

## G11. Wording and small inconsistencies

**Low · UI**

- A member's or associate's **Coach** row says "Coaches" as its value
  (`members/[id].astro:341`, `associates/[id].astro:184`), so it reads
  "Coach: Coaches". "Yes" or "Coaches sessions" would read better
- The Members filter labelled **What they can open** now includes
  **Coaches** (`members.astro:328`), which opens nothing. Relabel it, say
  "Roles", or move Coaches to a tile
- The **Coach** pill is green (`members.astro:358`, `:395`,
  `associates/[id].astro:164`), the same green as the **Active** and **Ran**
  status pills. A colour of its own would stop it reading as a status
- On a phone, past sessions on the Sessions list don't show their coaches,
  while upcoming ones do and desktop shows both (`sessions.astro:402`)
- Add account's name box isn't required once the associate dropdown is
  there. Left empty for somebody new, the error says "Display name is
  required." while the box is labelled "Their name"
- The go-live script's dry-run summary doesn't count session coaches, though
  it clears them (`clear-training-data.sql:30`)

**Done (2 December):**

- The Coach row says *Yes* or *No*
- The filter label was parked, then went with the rethink of the Members
  filters it pointed to: Coach is under a **Role** menu now, beside **Who**
  and **Status** (`f1be4b6`)
- The Coach pill is teal, a colour of its own (`Pill.astro`)
- Past sessions on a phone name their coaches, as upcoming ones do
- Add account's name box is required for somebody new, and not once an
  associate is chosen. The error says "Enter their name", or "Enter their
  name, or choose who it's for" when there are associates to choose
- The go-live script counts session coaches and guest contacts in what it
  clears, and associates and coaches in what it keeps

## G12. Rules living in the island, and small code quality points

**Low · code quality**

- `toggleCoach`'s state change, and `coachesOf` and `withCoaches`, live in
  `AttendanceView.tsx` (`:162`, `:170`, `:807`). The other optimistic changes
  are pure functions in `night.ts`, with tests. These have none, against "the
  island decides nothing"
- ~~The coach-name select string is written three times~~. Done with G1:
  one `COACH_NAMES` in `coaches.ts`
- `planCoach` takes a `name` both pages pass as `'They'`, and its `success`
  sentence is ignored, because the pages write their own
  (`members/[id].astro:98`, `associates/[id].astro:96`). Drop the parameter,
  or use the sentence
- `describeCoachChanges` says only "Coaches saved." or "No change"; a name
  in it would match other flashes
- `setCoach` inserts `{ [column]: id }` (`coach-page.ts:35`), which loses
  the insert's type checking
- In `sessions.astro`, the New session action builds `insertError` from a
  promise chain that's hard to follow. Two plain statements would read better
- `coachFrom` takes an associate's last word as their surname, the same rule
  as `surnameFirst` in `not-members.ts`. One shared helper would keep the two
  orders agreeing
- `GRANT SELECT ON public.coaches` (`0041:117`) grants whole rows, where the
  other tables a registrar reads grant named columns (0018's convention).
  Harmless today, since every column is fine to read

**Done (2 December), all but the grant:**

- The coach rules left the island for `coaches.ts`, with tests:
  `toggleCoachTonight` (the optimistic toggle and the write to queue),
  `tonightsCoachesFrom`, `everyCoachOnce` and `coachesNamed`
- `planCoach` takes no name and its sentence is the one the pages show
- `describeCoachChanges` names who coaches the session now: "Coached by
  Pat Doyle and Mary Kelly." or "No coaches recorded for this session now."
- `setCoach` inserts a typed row for a member or an associate
- New session's insert error is two plain steps, and a session created whose
  coaches failed says so rather than reporting the session's failure
- `splitName` in `names.ts` is the one last-word-is-the-surname rule, for
  `coachFrom` and `surnameFirst`
- The grant on `coaches` stays whole-row: every column is fine for a
  registrar to read, and a migration to name them would buy nothing

## G13. Test gaps

**Low · tests**

- The coach flow in the registrar app: the optimistic toggle, the merge on
  catch-up and the snapshot's new fields. See G12
- `associate-login.ts` (`addLogin`, `addAssociateLogin`, `setWhose`) and
  `coach-page.ts` reach the database and have no tests, as `access-page.ts`
  hasn't. The clean-up paths are the parts worth a test with a faked client:
  - deleting a login's auth user only when it was created
  - deleting a new account when its login fails
  - deleting a new associate only when it was added
- The CSS that shows and hides the associate choice in the account dialogs
  (`:has()`) is checked only by hand

**Done (2 December), but for the CSS:**

- The coach flow's rules are tested where they now live (G12)
- `lib/testing/fake-admin-client.ts` stands in for the service-role
  client, and `associate-login.test.ts` and `coach-page.test.ts` test what
  each writes and what it undoes. **It found a leak**: when adding a new
  associate failed, `addLogin` left behind the sign-in it had just made.
  Now it deletes it, as it already did when the login failed
- The `:has()` CSS stays checked by hand: there's no browser test harness,
  and one wouldn't be worth it for two dialogs. It was checked at 375 × 812
  and desktop on 1 December

## G14. One sign-in failed on a fresh dev server

**Low · observation**

The first sign-in after restarting the dev server returned a 500 from
`/signin/callback`: `whereToAfterSignIn` got "permission denied for table
logins". That's what the anonymous role gets, so the session hadn't reached
that query. Every retry worked, locally and against the live site (302 to
`/members`). An authenticated session reads `logins` normally after `0042`.

Not reproduced. Noted in case it shows up again, because a 500 there is
worse than a redirect to `/signin`.

**What to do:** nothing yet. If it recurs, have the callback treat "no
session after verify" as a failed link rather than throwing.

**Watching (2 December).** If it's seen again, do the above.

---

## Part 1, for the record

`0042` was applied on 2 December after confirming `379dea3` was live: the
deployed `RegistrarApp` bundle contains "Tonight's coaches", "Add coach" and
`coach_add`. It drops `logins.person_name` and its not-blank check, and
renames the three policies Postgres had cut short at 63 bytes. Types were
regenerated, the typecheck and all 1022 tests pass, and sign-in was checked
live afterwards. Committed as `6aa058e`, **not pushed**.
