# Project notes for Claude Code

## Working in this repo

One app, `apps/site` (`@omagh/site`): the public website, the members' area,
the admin area and the registrar app, all one Astro 5 SSR deployment on
Cloudflare Pages, backed by one Supabase project. `README.md` has the commands
and the map; this file has the decisions.

- **Rules live in `src/lib/`, pages and the island decide nothing.** A page
  hands a form to a lib function and gets back rows to write or one sentence
  to show. Each module has a `*.test.ts` beside it (Vitest, Arrange/Act/Assert,
  no comments), run without a database. Keep new rules there
- **Check before pushing**: `pnpm --filter @omagh/site typecheck` and
  `pnpm --filter @omagh/site test`. Pages runs both before building, so a
  failure there keeps the last deployment live rather than shipping
- **A push to `main` deploys.** Work lands by fast-forwarding `main`; there
  are no long-lived branches
- **Schema changes are numbered migrations** in `supabase/migrations/`,
  applied with the Supabase CLI before the code that needs them is pushed
  (see *Applying a migration* in `OPERATIONS.md`), then
  `pnpm --filter @omagh/site supabase:types` and `astro check` (see
  *Database types* below)
- **Verify in the browser.** `.claude/launch.json` has the dev server
  (`localhost:4321`). Check every change at phone size (375 × 812) as well as
  desktop: see *Mobile is first-class* below. Test data in the live database
  is fine before go-live; it is
  cleared with `supabase/scripts/clear-training-data.sql`
- **Reviews are in `roadmap/reviews/`**, one file per review, findings
  numbered, with what was done about each

## Mobile is first-class

Many people use the site only on a phone: registrars at the track, admins
between jobs, and members checking their training credit (and, with Phase 4,
topping it up). **Every screen must be fully usable at 375 × 812, at least as
well as on desktop.** That covers the members' area and the admin area, not
just the registrar app. A change isn't done until it has been looked at on both.

- **No sideways page scroll.** Long values (emails, names, notes) wrap or
  truncate; nothing makes the page wider than the screen
- **Inputs are 16px or larger**, or iOS zooms the page when one is focused
- **Tap targets are at least 44px tall**, and nothing depends on hover
- **Lists are lists on a phone**, not tables to scroll sideways: the name, one
  line of detail, and the figure that matters on the right
- **Dialogs fit the screen**, with their buttons in reach

## Tooling

### `gh` CLI is scoped to this repo

This is a personal project, but `gh` is also used for work repos in other directories. To keep the two separate, this repo uses its own `gh` config dir at `./.gh/` (gitignored).

**Always invoke `gh` with the env var prefix, run from the repo root:**

```sh
GH_CONFIG_DIR="$(pwd)/.gh" gh <command>
```

(or `$(git rev-parse --show-toplevel)/.gh` if not at the root). The default `~/.config/gh` is reserved for work accounts — don't run bare `gh` in this repo, it'll either fail (no auth) or use the wrong account.

## Operations

**`OPERATIONS.md` holds everything that isn't in the code**: every Supabase and
Cloudflare dashboard setting the site depends on (there's no
`supabase/config.toml`), what to do when a training night goes wrong, the
one-click Cloudflare rollback, and how to renew the Microsoft secret. Change a
dashboard setting, change that file.

## Project management

The roadmap for the members area lives at `roadmap/members_area_implementation_plan.md` — phases are shipped independently and each one's checkboxes are ticked as they land.

## WIP feature flag

Anything marked `data-wip` is visible in dev and hidden in production
(`components/HeadMarks.astro`, in every layout's head, before the page
paints). Today that's the nav's About and Members' area links
(`components/SiteNav.astro`). React code asks
`wipIsShownHere()` (`lib/wip.ts`), the same rule. It hides, it doesn't
protect: a hidden page's address still works. See README for the browser
console toggle.

**The site nav shows its links from 768px**, closer together until 1024px,
and the ☰ menu below 768px. At 1024px's spacing the six links need 842px, and
between 768px and that three of them used to break onto two lines. A seventh
link means checking 768px again.

## Training times

Session times for the home page, the juniors page, the About page and
`/upcoming-training-times` come from
`apps/site/src/data/training-schedule.ts` — periods ordered oldest-first, each with an
explicit `start` and `end`. The site shows the period covering today; once every period has
lapsed it keeps showing the most recent one and adds a note saying the times may have been
updated since. **Extend or replace the last period before its `end` date to keep that note
away.** The Klubfunder sync's dry run reminds you two weeks before it runs
out (*Klubfunder sync*). A group with no sessions must explain itself with a `notice` (that's how "juniors
off in July" is expressed).

The `Summer 2026` style heading is derived from the current calendar season and is only a
freshness cue — it has nothing to do with which times are shown, or with the athletics
calendar.

All four are server-rendered (no `prerender` export) because they need the date at request
time, and cached for five minutes. **Don't hardcode a time on any page**: the About page
had its own copy, and it still said 6:30pm a month after training moved to 6:45pm. The
About page's fact tiles show no session count for that reason: a number derived from the
schedule was one more thing to explain when a period had no senior sessions.

`/admin/training-times` shows how the home page renders for every period in the file, plus the
stale and empty fallback states. It is a normal admin page — the middleware restricts `/admin`
to principals with role `admin` or `superuser`, so it needs no guard of its own.

`?date=YYYY-MM-DD` on any of them renders the page as of that date. Dev only, gated on
`import.meta.env.DEV` like the WIP flag.

Schedule invariants TypeScript can't express (real calendar dates, ordering, overlaps,
empty groups) are checked by `apps/site/src/lib/training/schedule.test.ts`. CI runs the
tests (`pnpm -r test`) on every push to `main` and every pull request, but run
`pnpm --filter @omagh/site test` before pushing anyway: a fast-forward to `main` is checked
only after it has landed.

## The club app, "Harriers"

One app on the home screen for everybody (Phase 10). It's the same site opened
from an icon, at the same addresses: **Home** (`/members`), **Registration**
(`/registrar/`), **Emergency contacts** (`/emergency/`) and **Admin**
(`/admin`), as what a person holds allows (`lib/app/sections.ts`). Desktop
browsers see the site as it always was, with the section bar under the nav.

- **Only the app's pages link its manifest**, `public/app/manifest-v2.webmanifest`
  (scope `/`, start `/app/`). Its icons are the site's runner
  (`favicon-v2.svg`), drawn at 192 and 512 and as a maskable 512 with the
  runner inside Android's safe circle, in `public/app/`; an iPhone uses the
  site's `apple-touch-icon.png`. The registrar's runner-and-clipboard icon
  was retired on 1 December 2026, since the app is four sections now. `Layout.astro` links it on a signed-in page under
  `/members` or `/admin`, and the registrar links it itself. Adding a public
  page to the home screen stays an ordinary bookmark
- **The icon opens `/app/`**, a prerendered launch page with its own worker. It
  sends the person to the section they used last, kept on the phone for good,
  or Home the first time. With no signal it sends a registrar to Registration,
  the one section that opens offline, and tells anybody else Home and Admin
  need a connection (`lib/app/launch.ts`). It checks for signal by fetching
  something small, because `navigator.onLine` says yes on a phone with bars
  and no data
- **One worker per offline section, never one for the site.** `/app/sw.js`
  covers only the launch page and `/registrar/sw.js` only the registrar. A
  worker at `/` would stand in front of the public pages, and only our own
  code would keep it from serving a stale homepage. The manifest's scope and a
  worker's scope are separate settings, so the app covers the site while each
  worker stays in its folder
- **Inside the app the public nav and footer are hidden.** Every layout marks
  the page `in-app` before it paints (`components/HeadMarks.astro`) (`display-mode: standalone`, or
  `navigator.standalone` on iOS), and `.app-only` / `.browser-only` in
  `global.css` do the rest. Their links are for visitors, and an iPhone
  home-screen app has no back button, so the logo leads Home instead
- **The section switcher** is the section's name in the header ("Admin ▾"),
  opening a sheet of Home and each tool held, to somebody with a tool. In a
  browser it's a light **section bar** under the site's nav instead
  (`components/app/SectionBar.astro`), never in the nav itself, whose links
  are the public site's: on a desktop each section is a link, on a phone it's
  the section's name with ▾, opening the same sheet. In a browser Home is
  called "Your account" (`browserLabel`), because the site has a Home of its
  own. On a phone the sheet rises from the bottom; wider, it drops down from
  the button (`components/app/open-switcher.ts`). `SectionSheet.astro` is
  drawn once per page for every button, outside the header and the bar,
  since a dialog inside a hidden element can't be shown.
  `components/app/SectionSwitcher.tsx` draws the switcher for Registration
  and Emergency contacts in the app, in their own header
- **In the app all four sections share one header** (1 December 2026): black,
  64px, the yellow logo leading Home, the section's name with ▾ at the right.
  `SiteNav.astro` draws it for Home and Admin, and `AppHeader` in
  `components/registrar/ui.tsx` draws the same for the offline sections'
  screens, measured to match, so change one, change the other. Every section
  says `black-translucent` for the iPhone status bar, and the header's black
  runs up under it. Registration's attendance list keeps its own compact
  header instead, for the rows
- **In a browser all four sections share one frame, at every width**
  (1 December 2026): the site's nav (`components/SiteNav.astro`) and the
  section bar, in the same place, so moving between them never moves the
  switcher. Registration and Emergency contacts get them from
  `layouts/OfflineSectionLayout.astro`, with the dark app below and their
  own header's logo and switcher hidden. Their pages are prerendered and
  can't know who holds what, so their bar lists every section and the island
  says on `<html>` which are held (`data-app-held`, `useMarkHeldSections`),
  as `Layout.astro` does from the server; `global.css` shows only those. Each
  link keeps room for its bold label, so the links don't shift as the
  current one changes. The bar is light over Home and Admin and dark over the two apps
  (`tone`). The change is a snap: a fade between sections (a view
  transition) was tried on 1 December 2026, of the whole page and then of
  the bar alone, and wasn't worth it
- **Inside the app, switching section replaces the page, never adds to
  history** (`lib/app/open-section.ts`), as switching tabs does in a native
  app. The launch page replaces itself too, so the app's history only ever
  holds the section on show, and back from its first screen closes the app
  on Android. In a browser a section's link is an ordinary link, and a page
  can't clear history, so back goes to whatever came before
- **Home's tool cards are for the browser only.** In the app the switcher
  already lists the tools, so the cards would say it twice. In a browser each
  says something (`lib/app/home-cards.ts`): today's sessions for Registration,
  how many accounts are overdrawn for Admin. Home offers
  to install the app on a phone (`lib/app/install.ts`), "Get the Harriers
  app": Share → Add to Home Screen on an iPhone, an **Install as an app**
  button where the browser has its own prompt. Once dismissed, or where the
  browser holds its prompt back, a quiet **Get the app** link at the foot of
  Home brings the card back, pointing to the browser's menu if there's no
  prompt to offer
- **The registrar's old manifest stays** (`public/registrar/manifest-v2.webmanifest`)
  for the icons already installed from it. They keep working, scoped to
  `/registrar/`, until they're replaced

## The registrar app (`/registrar`)

The sign-in PWA is a **prerendered route on this site**, not a separate app:
`src/pages/registrar/index.astro` serving a single React island from
`src/components/registrar/`. The club app's Registration section, reached
from the switcher or a **Registration** card on Home that only renders for a
registrar, admin or superuser.

**It shares the members' area session, and that is the reason it lives here.**
iOS gives a home screen web app its own cookie container, but since 17.2 copies
Safari's cookies in once, when the icon is created — and never copies
`localStorage`. A separate app persisting its session to local storage would
have to be signed into again on every phone; the site's cookie session is the
one iOS carries over. Sign in, tap the card, add to home screen: it opens
already signed in, and the sequencing needs no explaining because the card is
unreachable until you've signed in.

**The route is prerendered on purpose.** A server round trip is a blank screen at
a track with no signal, and a cached server-rendered page would be one
registrar's HTML waiting for the next. So **nothing gates `/registrar` and
nothing can** — middleware doesn't run for a static asset. That's correct, not a
gap: the shell is empty, RLS gates every read and write, and
`lib/training/registrar.ts` reads the **`app_role`** and **`registrar`** claims
off the token (`holdsFromAccessToken`) to decide only what gets drawn. Don't "fix" it with a middleware rule; it would buy
nothing and break opening the app offline.

**No role in the token is a broken hook, not a member.** The access-token hook
writes `app_role` (`member`, or `none` for a login with no account), so a token
with no `app_role` at all means the hook isn't running. `roleClaimIsMissing`
tells the two apart, and the app shows *"Club roles aren't reaching this app"*,
with paper as tonight's fallback and the setting to fix, instead of telling a
real registrar they're only a member.

Rules live in `lib/training/{registrar,tonight}.ts` and are unit tested without a
database, like everything else. The island decides nothing. It doesn't use
`Layout.astro` but `OfflineSectionLayout.astro`, prerendered with no server
data: in the app the site nav's links are hidden, since they're for visitors
and would turn the app into a browser; in a browser it has the nav and the
section bar, as every other section does.

**`@astrojs/react` is pinned to 4.4.x.** The 6.x line depends on Vite 8 and drags
rolldown in beside Astro 5's Vite 6; it builds, then fails the dev server with
`Missing field moduleType`. React ships on this route only — every other page
still sends no JavaScript.

**The look is the prototype's, deliberately.** `prototype/registrar-screen`
settled what the screen is; it also settled how it looks, and the built screen
matches it: black ground, the club's **amber** as the only accent, Tailwind's
neutrals for everything else.

- **The surname is bold and upper-case, the first name is not.** Finding one
  name among three hundred is the job, so the half being scanned for is the half
  that carries the weight
- **Rows are a hairline-separated list, not a stack of cards** — more names on a
  phone, and it reads as one thing to run a finger down. 76px rows, a 36px
  checkbox, a 72px cash cell
- **The cash cell has two lines**: the figure in amber, then a small upper-case
  *added* (member) or *paid* (guest), so it explains itself without a legend
- **Cash shows on the row of the runner who handed it over** (12 December
  2026, migration `0051`). It still goes into the account's one pot, but the
  ledger row names the runner whose cash cell was tapped, and a CHECK
  requires that of cash at a session. A registrar reconciles the tin in their
  head as "Aoife gave me £10", not "the Kellys did", so the screen matches
  what happened. It used to show the account's cash on every sibling's row,
  which read as £20, and before that "For both", which read as if it covered
  a non-running parent. The 0051 backfill gave existing cash to whoever on
  the account was signed in to that session
- **A sibling's row says so in words**: "Aoife added £10" on its own line
  under Brian's name, and "Aoife added £10 at Juniors" for another of the
  day's sessions, since siblings often train in different squads on the same
  night. A runner who trains twice in a day gets "£5 added at Juniors" for
  their own money from the other session (`rowCashNote` in `cash-today.ts`).
  Not in the cash cell, which is the runner's own money at this session, so
  it never looks as if Brian handed Aoife's over. The row keeps its 76px:
  with a note, its padding and line height tighten, and a long note is cut
  off rather than wrapping (tried and turned down, 12 December 2026). Money from another
  session's phone arrives on the minute poll, since nudges are per session,
  so a missing note doesn't mean the family hasn't paid. Registrars are told
  that
- **The cash sheet says what's been added today in one line**, as it stands
  (`sheetCashLine`): "Nothing added tonight", "£5 added tonight", "Alice
  added £5 tonight", "£2 added tonight, Alice added £5". Only what isn't
  implied is said: the runner whose sheet it is isn't named, and the squad
  only for another session. No "yet" or "so far", which promise something
  that may not happen. A note about siblings beside a line about the runner
  alone ("Nothing recorded yet tonight") read as a contradiction
- **Paid lists the runners who handed money over**, plus a row per guest and
  lapsed member who paid, so its rows add up to its header
  (`runnersWhoPaid` in `cash.ts`). Listing every sibling once repeated each
  account's figure, and a £60 night added up to £115
- **The way back is a ‹ at the top left of the header**, always in reach. An
  iPhone home-screen app has no back button, and a Done at the foot of the
  list was under 313 names on Everyone. A Done still ends the page, for a short
  list. The header is the squad on the first line, then the time (or date and
  time) with the save indicator right-aligned beside it
- **Back and forward behave as in a native app.** Each screen past today's
  list is a history entry (`AsHistoryEntry` in `SessionPicker.tsx`), so back
  steps out and **forward goes back in**: the picker remembers every session
  it has opened. The cash sheet, the new-guest sheet and the squad picker
  are **layers**
  (`useHistoryLayer`): back closes them rather than leaving the screen
  beneath, and closing them any other way steps over their own entry, so no
  back press is ever spent doing nothing. A session opened from the squad
  picker takes over the picker's entry. After a reload the app reopens the
  session its history entry names, if it's today's. The five views are not
  history, for the same reason tabs in a native app aren't
- **Back from today's list goes to whatever is behind it**: Home or Admin
  in the app, the members' area in a browser, or out of the app if it was
  opened from its icon. There used to be a guard (`useStayInTheApp`) that
  kept back from leaving for "the website", but since the club app made Home
  and Admin sections of the same app it only made back do nothing
- **The header's figures are all about tonight**: Usuals, tonight's guests,
  signed in, paid, coaches. Everyone shows a search glyph rather than the
  size of the club. The six are one size, two rows of three
- **Coaches is a sixth view, ticked in as runners are** (Phase 15,
  migration `0041`; 12 December 2026). Its figure sits beside Signed in and
  Paid, "0 coaches", "1 coach", and tapping it lists every coach by surname
  (`coachList` in `lib/training/coaches.ts`), in one list with no headings
  or search, since the club has ten at most. A tick doesn't move anybody. A
  coach's row is 60px, as it has one line to a runner's two. It was a pill under the
  session's time opening a sheet, then a button opening the sheet; the
  same paradigm as the runners needs no explaining. Each tick
  queues at once (`coach_add`, `coach_remove`), keyed on the session and the
  coach rather than an id minted on the phone: two phones adding the same
  coach is one fact. A tick and its untick inside the two seconds cancel.
  There are no coaches per squad, because they change too often. Putting it
  on today's session list was turned down: several sessions meant several
  links
- **A runner's line leaves the account's name off when the runner is the
  account's contact** (`householdNameToShow`), rather than saying their own
  name twice
- **Round amounts drop their pence.** `credits/cash-label.ts` — "£10", not
  "£10.00", which is how money is spoken at a gate. Balances keep their pence,
  because a balance is a statement figure rather than a handful of notes
- **The header figures carry a ▾**, because they are filters and nothing else
  would say so

- **The search box appears only on Everyone and Guests**, and hides while
  either header filter is on. The Usuals are short enough to read, and a filter
  has already narrowed the night to an answer. Switching tab or turning a filter on
  clears the term, so a search can never go on filtering a list that no longer
  shows the box

**The attendance view is the screen.** `components/registrar/AttendanceView.tsx`
draws it; every decision about which rows appear is in
`lib/training/usuals.ts` and every optimistic state change is in
`lib/training/night.ts`, both unit tested without a database.

- **The Usuals are a squad's members, its recent regulars, and tonight.**
  Members are `member_groups`, set on `/admin/squads/[id]`, and stay on the
  list for good. Regulars come from the `squad_regulars` view (migration
  `0024`): anyone who has trained with the squad in the last eight weeks, once
  each, with how often and when they last came. They drop off eight weeks
  after they stop coming. Anyone ticked tonight is on the list by definition,
  which is how "the registrar can add somebody by hand" works without a second
  control. The view is sized by membership, not history, so it never meets
  PostgREST's row limit, and the window lives only in the view, so the
  registrar's list and the admin page can't disagree
- **A squad's page offers its regulars for promotion.** "Trained here
  recently" lists who has been coming without being a member, most frequent
  first, each with an **Add to squad** button, and the full list notes each
  regular's attendance beside their tick box (`regularsToPromote` and
  `describeRegular` in `groups.ts`)
- **Surname decides the order, and frequency plays no part in it.** The plan
  once asked for frequency as the ordering, but siblings arrive together, so
  they must be adjacent
- **Typing searches the whole club whichever toggle is showing.** Somebody
  typing a name has already decided the Usuals do not hold who they want.
  On Everyone that includes lapsed members and guests, beneath the members,
  tickable there as on Guests, a guest marked *Previous guest*
  (`lapsedMatches` in `usuals.ts`, `guestsFound` in `guests.ts`). A lapsed
  member used to be a row pointing to Guests instead
- **Signed in lists everybody its figure counts**: the members, then
  tonight's guests and lapsed members (`guestsTab`'s `tonight`)
- **The tick is optimistic and so is the pot.** The row flips and the account
  balance moves before the write lands, and `night.ts` takes both back exactly if
  it fails. A row mid-flight carries a `PENDING` id and cannot be unticked —
  there is nothing to undo yet
- **Balance colour carries the warning, never the wording**: neutral in credit,
  amber below the price of a session, red overdrawn. Exactly the price is still
  credit, because it covers tonight. **That's for the eye only.** A row's
  `aria-label` is just the runner's name, and a label replaces the button's
  contents, so the balance line is attached as its `aria-describedby`, with a
  visually hidden tone word from `toneWords()` (*"won't cover tonight"*,
  *"overdrawn"*). A screen reader hears the balance, the account and the
  warning, and the screen is unchanged
- **The cash sheet behaves as a modal dialog**: opening it focuses the first
  amount, Tab stays inside, Escape closes it like Cancel, and closing returns
  focus to the cash cell that opened it
- **Small text stays at `neutral-400` or lighter on black.** `neutral-500` and
  `neutral-600` fail AA contrast at these sizes. The empty cash cell's "+ £"
  was 2.69:1, and it's the only cue that the cell can be tapped
- **The headcount and Money collected are both filters**, and tapping either
  clears the other. Both answer for the whole night, not just the list that
  happens to be open — otherwise the number would describe people the registrar
  cannot see

**A registrar can start a session at the track.** `lib/training/track-session.ts`
and `components/registrar/StartSession.tsx`. Spond makes an admin create every
session in advance; this does not copy that.

- **The id is minted on the phone**, so the session can be started with no
  signal and ticked into immediately. The write queues like any other and the
  queue is strictly FIFO, which matters here more than anywhere:
  `attendance.session_id` is a RESTRICT reference, so an attendance row that
  reached Postgres before its session would be refused
- **It can be started with no signal from the squads the phone last saw.**
  The squads and the login's id are kept on the phone. A session the phone
  has never opened starts from the last night it saw for that squad, or for
  any squad, with nobody here and no money taken (`newSessionParts` in
  `snapshot.ts`): the names, balances and guests are the club's, not the
  session's. Offline with nothing saved for today, the list says it hasn't
  seen today's sessions and to check with the other registrar first
- **It is named after the group and starts now.** A registrar cannot rename or
  re-price a session afterwards, so offering a text box would be offering
  something the app cannot keep
- **The control sits under tonight's list, never in place of it.** A registrar
  who cannot see what is already running starts a second Endurance beside the
  one the other phone opened, and the evening ends up in two halves
- **A squad that's already on today says so in the squad list, and opens that
  session** ("On at 08:42 — open it"), because the usual reason to look for it
  there is that the other phone started it. It doesn't refuse a second one:
  "Start another Middle Distance" is a smaller link underneath. The schema
  deliberately lets a group train twice in a day, and the person holding the
  phone is the one who can see the track
- **A registrar can name a new squad there, for its first night**
  (15 December 2026, migration `0052`). **A new squad…** at the foot of the
  squad list asks for a name and starts the session, offering a squad the
  phone already knows by that name instead (`planTrackSquad`, matched with
  `normaliseForSearch`). The squad's id is minted on the phone too, and the
  squad and its session are **one write**, `start_session_with_new_squad`
  (`newSquad` on `create_session`): two phones offline can each name
  "Sprints", and a second squad insert refused by the unique name would
  have left its session with nothing to point at, stopping the queue with
  the night behind it. The function matches on `lower(name)` and uses the
  squad already there, bringing a retired one back, so it's SECURITY
  DEFINER: registrars still can't rename or retire a squad. A closer
  near-miss ("Sprint", "Sprints") is the admin's to tidy, with **Change
  squad** on the session's page and then retiring the spare. A squad named
  this way has no special status. Until it lands it stays on the phone's
  list from the outbox (`squadsIncludingQueued`)

**Guests are a third list, not a third filter.** `lib/training/guests.ts` holds
the rules; `components/registrar/{GuestRow,AddGuest}.tsx` draw them.

- **Guests has three sections** (`guestsTab`): **Tonight**, **Lapsed
  members** and **Recent guests**. Without a search it stays short, and
  lapsed members are treated as guests are: those who've trained with any
  squad in the last eight weeks (lapsed members from `squad_regulars`
  across every squad). A search reaches every guest and lapsed member,
  except a guest anonymised a year after they last came (see *Guests in the
  admin area*). The header's Guests figure counts lapsed members signed in
  too
- **A lapsed member trains as a guest, on their own record** (Phase 13,
  `LapsedMemberRow.tsx`). After grace they leave Usuals and Everyone for Guests, and are listed
  beneath the members on Signed in. A search on Everyone finds them too, beneath the
  members, and they can be ticked there. They pay from the account's credit while it covers the session,
  and in cash once it doesn't (`paysInCash` in `usuals.ts`); the line under
  the name says which before the tick. Cash goes on their attendance row, as
  a guest's does, with `p_paid_cash` on `sign_in_member`, which refuses a
  credit charge that would leave a lapsed account owing
- **An account nobody on is a member of loses the cash cell**, since it can't
  take credit. A trigger on `credit_transactions` refuses its top-ups too

- **A guest under 18 needs a parent or guardian's name and number**
  (Phase 14, migration `0040`). **Add a new guest**, at the foot of Guests,
  opens a sheet (`AddGuest.tsx`) that behaves as the cash sheet does: the
  names, anybody already on file to tap instead, Under 18, and a contact,
  required for a child and optional for an adult (`planNewGuest`). It was a
  form at the foot of the list, in a different style from the rows above. It's written with the guest by `add_guest`, in one
  transaction, and the two hold the same rules. The contact lives in
  `guest_contacts`, which a registrar can write and only an Emergency contacts
  flag holder can read: every registrar reads every guest, so a number on
  `guests` would be on every registrar's phone

- **A guest's row carries no money control.** Ticking them in takes the session
  price and that is the whole transaction — they hold no credit to add to. The
  figure beside the name states what they paid and cannot be edited
- **Their cash lives on the attendance row**, not the ledger, so unticking
  deletes the row and takes the money with it. Safe only because attendance is
  not append-only; the ledger is
- **A free session records `amount_paid_pence` NULL, not 0** — the column is
  checked `> 0`, so a zero is refused where an absent figure is fine
- **A repeated name is never refused.** The table has no uniqueness on names on
  purpose, because two genuine Jack Kellys would collide and a constraint
  violation in front of a queue is the failure this phase exists to avoid.
  `likelyAlready` offers whoever is already on file before Add is reached, and
  the button then reads "Add anyway"
- **Money collected has two halves**: `top_up_cash` less `refund` from the
  ledger, **plus** `amount_paid_pence` on the session's guest rows. Leaving the
  guest half out under-reports the tin, which is a bug I shipped and the browser
  caught. `session-cash.ts` computes the same figure for the admin screen and
  the two must keep agreeing

**Every write goes through a queue**, in `lib/training/queue.ts` (rules),
`queue-store.ts` (IndexedDB) and `queue-sender.ts` (the calls), driven by
`components/registrar/useWriteQueue.ts`.

- **A tap is held for two seconds before it is sent.** A tick and its own untick
  inside that window cancel each other and the database never hears about
  either — a mis-tap should not leave a charge and a compensating adjustment on
  a member's statement for something that never happened. Once a write has left,
  the untick is a real reversal. That is the difference between this and an undo
  button
- **The attendance row's id is minted at tick time, not by Postgres**, which is
  what lets an untick name the row it reverses while that row is still only a
  promise in the queue. `sign_in_member` takes it as `p_attendance_id`
- **Cash is never coalesced.** Each entry is a difference from the figure that
  was on screen when it was made, so dropping one silently changes what the
  others mean
- **Retry forever on a dropped connection; give up on a refusal.** Abandoning a
  sign-in because a leisure centre's wifi blinked is how somebody ends up
  unrecorded; retrying a Postgres refusal just hides the bug until the end of
  the night. A refusal reloads the list, because the screen is then wrong and
  guessing which optimistic change to unpick is worse than asking the database.
  **The decision uses the status the server actually sent**, carried through
  by `failureFrom` in `queue.ts`, plus the SQLSTATEs that mean "try again"
  whatever their status: timeouts, deadlocks, serialization failures,
  connection errors, and PostgREST's `PGRST000`–`003` for not reaching the
  database. The sender used to guess a status from the code and map every
  `PGRST…` code to 400, so a Supabase database outage dropped every tick
  queued during it. Keep the decision in `queue.ts`, where it's tested.
  A 401 *"JWT expired"* is retried too, because supabase-js refreshes the
  token before the next attempt. It's matched on the message, because
  PostgREST has moved its code between versions. A token that's wrong rather
  than expired is still a refusal.
  **The registrar is told what was lost, in words they can act on.**
  `training/lost-write.ts` builds the sentence from the write itself (*"£10
  from the Kellys wasn't recorded. Note it on paper."*), with Postgres's text
  underneath for whoever investigates. Every refusal stays on screen until
  it's dismissed. A new tap doesn't clear one, because a lost cash entry
  must not be pushed off the screen by the next tick
- **A save indicator in the header says whether writes have landed**:
  *Saved*, *Saving* or *Offline*, with an icon, in a slot of fixed width next
  to the session time (`components/registrar/SyncStatus.tsx`, `syncStatus` in
  `queue.ts`). It's the Google Docs pattern. Writes go out on nearly every
  tap, and the line that used to say "2 changes still sending" came and went
  with them and moved the whole list. A screen reader hears the full sentence
- **Today's list shows the same indicator**, beside its title, since the
  outbox is the phone's, not the session's
- **Offline, Money collected still gets an amber line** under the header,
  because the indicator's one word can't say that another phone's takings may
  be missing. That changes rarely, not on every tap
- **One outbox for the phone, not one per screen.** Mounted at the island root,
  so a tick owed for Monday's session keeps being retried while the registrar
  is on the picker or in another session. A queued write names its own author;
  nothing is resolved at send time that could be resolved at tap time
- **The screen catches up when a restored backlog clears.** A queue loaded from
  storage lands after the view has already loaded, so the database has moved
  and the view cannot know. Reloading after every tap would be a round trip per
  tick, and the optimistic state is already right in that case
- **The other phone nudges; it doesn't send data.** When this phone's writes
  land, it sends an empty "changed" message on a Supabase Realtime
  **Broadcast** channel, one per session (`session-<id>`) and one per day for
  the session list (`sessions-<day>`). The phone that hears it refreshes
  through the existing rule in `lib/training/watching.ts`: only when it owes
  nothing, has no sheet open and is on screen, so a nudge that arrives mid-tap
  waits for this phone's own writes. About a second behind, with nothing to
  merge (`lib/training/nudge.ts`, `components/registrar/nudges.ts`)
- **Broadcast, not table changes, on purpose.** Broadcast needs no migration
  and no table in Realtime's publication, and carries no rows for RLS to
  check. The channels aren't private: anybody holding the public key and a
  channel name could send a nudge, but it carries nothing and only makes a
  phone refresh, and session ids are random UUIDs. Both sides send over HTTP
  (`httpSend`), so neither has to hold a connection open to send
- **The admin site nudges too**, so an admin setting things up at the last
  minute reaches the phones within a second. Every admin form that succeeds
  calls `nudgeTheRegistrarApp` (`lib/training/admin-nudge.ts`) before its
  redirect, because every one of them changes something the app shows. It
  nudges today's session list and every session on today, plus the session
  it changed and that session's day (`channelsForAdminChange`). It waits at
  most two seconds, since a Worker drops unfinished work once it has
  responded, and a failure never fails the form. **A new admin form that
  writes should call it too**
- **The poll is the safety net under the nudges**: every minute, and on
  coming back to the app. It catches a missed nudge and anything sent while a
  phone had no signal
- **The session list refreshes itself the same way**, so a session the other
  phone has just started appears without anybody pressing anything. It
  refreshes quietly: the list stays until a new one arrives, and a failed
  refresh leaves it alone. There used to be a **Check again** button for this
- **Adding a guest is the one write that cannot be queued**: the rest of the
  night needs the id Postgres gives back. Offline, the registrar is told to take
  their name and contact on paper

**The service worker lets the app be opened with no signal at all**, which the
queue cannot do on its own. `public/registrar/sw.js`, registered by
`useServiceWorker.ts` from inside the island.

**It is served from `/registrar/` on purpose, and must stay there.** The one
real hazard of sharing an origin with the public site is a worker that starts
answering for the marketing pages, and a stale homepage served to the public is
a worse failure than the one this solves. Two things prevent it: a worker
cannot claim a scope above its own directory, so `/registrar/` is a ceiling the
browser enforces; and a worker only sees requests from pages inside its scope,
so marketing requests never reach the code. **Do not move the file up a
directory and do not add a `Service-Worker-Allowed` header to widen it.** It is
registered from the island rather than `Layout.astro` for the same reason —
every other page on this origin is public.

That is also why the app is canonically **`/registrar/` with the trailing
slash**: a worker at `/registrar/sw.js` tops out at scope `/registrar/`, which
does not cover a bare `/registrar`. The old manifest's `start_url` and `scope`,
the club app's sections list and the Home card all use the slash.

Navigations are network-first so a deploy lands the moment there is signal, with
the cached shell as the fallback. Hashed `/_astro/` assets are cache-first,
because the hash *is* the version. The app's other files (manifest, icons,
logo) are network-first too, with the cache as the offline fallback: their
names don't change with their contents, and serving them cache-first kept the
old manifest, and so the old icon, on phones that had opened the app before.
**Cross-origin requests are never touched** —
caching a Supabase read would mean showing last week's balances as tonight's.
There is no `skipWaiting()`: a new version waits rather than swapping assets
under a registrar mid-session.

**Reads are cached too**, in `lib/training/snapshot.ts` over the shared
`idb.ts`. Two snapshots: tonight's session list, keyed by Omagh's day, and the
night's data, keyed by session. The picker fails before the attendance view is
ever reached, so caching only the latter would never be seen.

**The phone keeps two days of them** (4 December 2026, round 1 privacy, P3).
A night's data is most of the club: every name, account and balance. So each
night's copy and each day's list go two days after they were last saved
(`staleSnapshots`, run when the app opens), as the privacy notice's "a copy
of a night's list" says. The last night seen for each squad, and for any
squad, stays however old, at most one each and replaced every time, because
a session started with no signal starts from it. A login that no longer
holds Registration loses every registrar copy (`forgetRegistrarSnapshots`),
as Emergency contacts forgets its own; a token with no club claims, a broken
hook, doesn't. The outbox is never cleared, since a queued write is owed
money. The keys are all in `snapshot.ts`, so a new one is either kept two
days or said not to be.

**The snapshot is taken on every change the registrar sees, not on a successful
load.** A tick made offline is part of what this phone believes even though the
write is still queued, and a registrar who closes the app and opens it again
two minutes later must see the screen they left. The queue replays the writes
separately and every one is idempotent, so a write already reflected in the
snapshot lands harmlessly.

A screen restored from a snapshot doesn't say so: the header's *Offline* and
the amber Money collected line already do, and a third notice was clutter.
Coming back online reloads rather than leaving the registrar on a stale screen.

**With no network at all, the app doesn't ask.** When `navigator.onLine` is
false the picker and the night go straight to the phone's copy, and nudges
aren't listened for. It still can't be trusted the other way: online by that
measure may be a captive portal, which is why the loads keep their deadline.

A sign-in link tapped in Mail opens Safari rather than the installed iOS app,
so **a lapsed session is recovered inside the app, with the code from the
sign-in email** (`SignedOut.tsx`, see *Sign-in flow*). The app sends the
email itself and verifies the code through the browser client, so the
session lands in the app's own cookies and nothing navigates out of
`/registrar/`. Safari has no install prompt, so iOS gets a written hint where
Chrome gets `beforeinstallprompt`.

## Emergency contacts (`/emergency/`)

The club app's third offline section (Phase 8): a member's emergency contact
in somebody's hand when something happens at training. Built the way the
registrar app is, a prerendered React island with its own worker in its own
folder (`public/emergency/sw.js`), sharing the site's session and the phone's
one outbox. Migration `0026`.

- **Access is a flag, not a role.** `logins.opens_emergency_contacts`,
  carried in the token as `emergency_contacts` beside `app_role`, and read by
  RLS through `opens_emergency_contacts()`. Nobody holds it by being a coach,
  registrar or admin, so the list of who can see the details is the list of
  logins with the flag. Any admin gives it on a member's page, to their own
  login (see *Logins*), with a short reason ("Coach,
  Juniors", "Safeguarding officer") so that list explains itself
  (`emergency_contacts_reason`, migration `0027`). Required when it's given,
  cleared when it's taken away, as `trains_free_reason` is. It shows as a red
  **Emergency** badge. **The chair approves each change** (proposed for the
  committee, 16 December 2026), so the list can change between meetings.
  That's the club's rule, not the app's: admins are trusted (see *Roles*),
  so nothing checks for the chair's approval
- **Flag holders read the whole club**: every member's contact, today's
  sessions, who's signed in, guests. Restricting it to a holder's squads
  would fail at the incident. The flag is the restriction
- **The contacts come from the safeguarding form and from Klubfunder**: up
  to two from the form and one from Klubfunder, in `emergency_contacts` keyed
  by member, `source` and `position` (migrations `0031`, `0036`). A form
  contact's position is its order on the form, 1 or 2; Klubfunder's is
  always 1. A form contact carries `contact_relationship` ("Mother"), shown
  under the name. The sync writes and clears only Klubfunder's: the
  export's parent or guardian name and number
  (`lib/sync/emergency-contacts.ts`). A member missing from the export keeps
  theirs; retention is Phase 8's question. Medical details are not imported
- **Klubfunder asks for a mobile, not an emergency contact** (9 December
  2026, migration `0050`). An adult who names no parent or guardian has
  given their own number, which the sync stores as source `own`
  (`sourceOfKlubfunderNumber`), moving it between the two as that changes.
  It's never counted or shown as a contact (`isShownContact`), so Home,
  the No emergency contact filter and a member's admin page say there's
  none. The app shows it apart, under the contacts, as **Their own mobile**
  (`ownMobile`). It doesn't replace a contact given at the gate
- **The form's contacts are shown first**, in the form's order, then
  Klubfunder's unless it repeats a number (`whoToCall` in
  `lib/emergency/copy.ts`): the form is what the account told the club most
  recently, and a second number is worth having at an incident. Saving a
  form replaces its contacts in the same transaction
  (`save_safeguarding_form`, the service role's alone, given the list from
  `emergencyContactsFrom`). A form contact carries
  the questions' version and is left out once the questions change, as the
  form is. A phone's copy saved before `0031` held one contact per person, and
  `upgradeCopy` reads it rather than throwing it away
- **What to know at an incident is shown with the contacts** (migration
  `0038`): medical conditions, medication and support needs from the
  safeguarding form under the contacts, and a red **No consent for first
  aid** above them when the parent said no. Copied into `emergency_details`
  when the form is saved (`emergencyDetailsFrom`, keys in
  `EMERGENCY_DETAILS`), so a flag holder reads those columns and nothing
  else of the form. A "no" to photos is left out on purpose: it isn't for an
  incident, and it's more common than a no to first aid, so it would be
  noise. Left out, like a form contact, once the questions change
- **Each of today's sessions says who's coaching** (Phase 15), from
  `session_coaches`
- **Tonight's guests are listed under their session, with the contact they
  gave** (Phase 14), and nowhere else: search covers members only, and the
  phone's copy holds only today's guests' contacts. An opening of a guest's
  is recorded with `guest_id` in place of `member_id`
- **Every opening is recorded**, in `emergency_contact_openings`: who, which
  member, when. It's queued (`emergency_opening` in `queue.ts`) so an opening
  with no signal lands later, keyed on an id minted at the tap. The table is
  **append-only** like the ledger (UPDATE, DELETE and TRUNCATE refused,
  service role included), has **no foreign keys** because a log must outlive
  what it names, and **has no SELECT policy**: nothing reads it through the
  API. A login can only record openings in its own name
- **The phone keeps a copy** (`lib/emergency/copy.ts`, in the registrar's
  IndexedDB snapshots store) so the section opens with no signal. Refreshed
  on every online open and every minute while open; deleted after a year
  without a refresh, and as soon as a token says the login doesn't hold the
  flag. Signing out leaves it. A token with no club claims at all is a broken
  hook, not a decision, so it doesn't delete the copy
- **Offline, the launch page asks** when somebody holds both Registration and
  Emergency contacts, Emergency contacts first (`whereToLaunch`). The shared
  switcher (`components/app/SectionSwitcher.tsx`) marks Home and Admin *needs
  signal* when offline, and says "Emergency ▾" below 360px
- **Test data**: `remove-zz-test-data.sql` removes openings of ZZ members,
  of ZZ guests and by ZZ logins too, and ZZ associates (named "ZZ …" or with
  a "ZZ-" surname), their coaching and who coached ZZ sessions. Nothing else can, since the log refuses
  DELETE. `clear-training-data.sql`, at go-live, clears every guest with
  their contact, and any contact a linked guest brought to a member

## Safeguarding form (`/members/safeguarding`)

Phase 8's form, one per member under 18, filled in and changed by whoever signs
in to their account. **The questions are the club's 2027 Junior Academy
registration form** (`questions.ts`, version 2, 30 November 2026), with the
decisions behind them in `roadmap/safeguarding-form.md`. Its own WIP flags
came off on 1 December 2026, while the members' area was still known only
to the superuser, the chair and the vice chair, so the form is on in
production wherever the members' area is. What's left before parents see
it (the committee, the privacy notice, the DPIA, clearing test answers) is
in that file's go-live list.

- **The questions are data** (`lib/safeguarding/questions.ts`), and the rules
  are in `forms.ts`. The page draws whatever the list holds, and the answers
  are stored as JSON keyed by question (`safeguarding_forms`, migration
  `0030`), so the real questions are a change to that file, not a migration
- **Questions come in sections, in kinds**: `yes-no`, `line`, `text`,
  `email`, `phone`, `choice` (from its `options`) and `agreement` (a box that
  must be ticked). A question with `shownAfter` is asked only once an earlier
  answer is Yes (`yesTo`) or given at all (`anyAnswerTo`); when it isn't
  asked, anything typed in it is dropped, and when it is, it's required
  unless marked optional. A trigger must name an earlier question, which a
  test checks
- **Follow-ups appear without JavaScript.** `revealRules` writes one CSS
  rule per follow-up, hiding `#question-<key>` until the form `:has()` a
  checked Yes or a filled-in box (each free-text box has a placeholder of
  one space, so `:placeholder-shown` means empty). The page sends no
  script. Keys are lower case, digits and underscores so they're safe in a
  selector, which a test checks
- **The form says the child's name and the season.** Titles, intros,
  labels, hints and statements may say `{name}` and `{season}`, filled in by
  `sectionsFor`, so the wording needs no change each year. The child's name,
  date of birth, age and gender are shown from their record at the top,
  never asked
- **A form is for a season** (migration `0037`): the season on sale when it
  was saved. It counts by membership's rule, `standingOf`, so a form and a
  membership lapse on the same day (`formStandingOf`): *current* for the
  season on sale, *due* for last season's while it still counts (Home asks
  for the new one, the registrar isn't warned), *missing* otherwise. Last
  season's answers fill in the new form, so renewing is mostly a check,
  except every agreement and any question marked `freshEachSeason` (the
  school year, first aid, photos): a pre-ticked consent isn't consent
  (Phase 8 review, D8-1). The
  registrar's check is the same rule in SQL, `season_still_counts`, and the
  two must agree
- **A lapsed season's forms are deleted by the Klubfunder sync**, or a
  button on `/admin/settings` (`formsToDelete`, `delete_safeguarding_forms`),
  with the emergency contacts and details they gave. The function itself
  refuses a form whose season still counts, whatever it's asked (`0039`). A
  nightly job wasn't realistic, so the sync does it as housekeeping (see
  *Klubfunder sync*), and the button is there for doing it at once. A form whose season still counts is
  kept even after the questions change: filling it in again replaces it
- **Changing the questions means raising `QUESTIONS_VERSION`.** A form
  answering older questions no longer counts as on file (`isOnFile`), so
  every account is asked again and no placeholder answer stands in for a
  real form
- **Klubfunder's sign-up takes the codes of conduct, so the form doesn't.**
  Athletics NI's club safeguarding code says online membership must include
  reading and agreeing to the codes of conduct, for parents and athletes.
  Checked on 4 December 2026 against Athletics NI's template consent form
  and codes (athleticsni.org/Safeguarding). **If membership ever moves from
  Klubfunder to this site, check Athletics NI's latest safeguarding
  guidance** for what sign-up must ask, codes of conduct included
- **No login reads the table.** The members' pages and admin read and write
  it with the service role, scoped to the account (`whyNotThisChild`) or an
  admin's request
- **The registrar app marks a child with no form**: a shield in amber beside
  the name, and *"no safeguarding form"* for a screen reader, attached as
  the row's `aria-describedby` like the balance tone words. Registrars are
  told what it means, as they are for "£10 added". It asks
  `members_with_no_safeguarding_form(version)` (migration `0032`), which
  returns ids and nothing else. It's SECURITY DEFINER because the caller
  can't read a date of birth or a form, and it asks `can_run_a_session()`
  rather than restating who may. A column grant on the forms was the plan,
  but without a date of birth it can't tell a child with no form from an
  adult who needs none. Under 18 is worked out in SQL there and in
  `isJunior`, and the two must agree. A failed answer leaves the night
  without warnings rather than failing it
- **Brothers and sisters can share parent or guardian details** (9
  December 2026, `lib/safeguarding/siblings.ts`, migration `0050`). With a
  sibling's form on the account, the section is drawn one of three ways
  (`parentDetailsView`). A new form asks, with nothing chosen, for the same
  details as Páidí's or different ones (a `pick` question; a `choiceOf`
  trigger reveals the boxes); a default was turned down for the reason a
  consent isn't pre-ticked. A form whose details are shared shows the
  boxes, naming the forms a change also changes, with **Change these for
  Páidí only** (a `tick`). A form with details of its own has "Keep Páidí's
  own details" chosen, beside the sibling's. Forms share when their details
  match and either chose to (`parent_details_shared`); details merely typed
  twice don't, as the parent never said so (turned down 9 December 2026).
  The details are copied into each form, so contacts are stored per child
  as before. A change to shared details changes them on the forms sharing
  them (`followers`), in one transaction
  (`save_safeguarding_form_and_followers`), keeping their season
- **A first form offers the account holder as the first adult** (9
  December 2026, `lib/safeguarding/account-holder.ts`). Klubfunder's parent
  or guardian is who the account is named after for 169 of 175 juniors, so
  with no contacts yet and no sibling's details to share, the form asks
  *Who's the first adult?*: them, named with Klubfunder's number and the
  account's email, or Someone else, with nothing chosen. Choosing them asks
  only the relationship and stores their details as the first adult's
  answers, so they're ordinary form contacts after that. It names them
  rather than saying "you", since a second parent may have their own login.
  The choice sits under the First adult heading, and each adult is drawn
  as a panel of its own
- **The form names its emergency contacts** (`EMERGENCY_CONTACTS` in
  `questions.ts`, at most two), which Emergency contacts shows first. See *Emergency
  contacts*
- **Every problem is said at once, beside its question** (1 December
  2026). `planSafeguardingForm` returns all the problems, each a short
  message ("Choose Yes or No") drawn above the answer with a red bar, and a
  list at the top links to them. That much is the server's and works without
  JavaScript. `FormFields`' script runs the same rules before sending, takes
  the parent to the first problem, clears each as it's fixed
  (`problemsStillShown`: a new one waits for the next Save), checks an email
  or phone number on leaving the box (`problemOnLeaving`), and warns before
  leaving with changes unsaved. One page, not steps: renewing is mostly
  checking, and steps would mean keeping a child's medical answers as a draft
- **A sent form opens as a summary** (`formMode`): its answers under their
  questions (`AnsweredForm`, the admin's view too), with a Change on each
  section opening the form there (`?change`), whose button says **Save
  changes**. Saving with nothing changed writes nothing (`isUnchanged`), so
  the date it was sent stays true. Last season's opens filled in to renew,
  with the questions asked each year tagged; otherwise the button says
  **Send Alex's form**. Save is never disabled: a renewal with nothing to
  change still has to be sent
- **Each adult's details are a group** (`group` on a question), drawn under
  "First adult" with short labels and read elsewhere as "First adult's
  name" (`fullLabel`). Only the first adult's boxes let the browser fill in
  the parent's own name, phone and email
- **An admin can preview the form** at `/admin/safeguarding-form`, linked
  from Settings: the same components as the parent's page
  (`FormFields`, `WhoseForm`) for a sample child, Alex, so the preview
  can't drift from the real thing. **Check answers** runs
  `planSafeguardingForm` and shows what Emergency contacts would get, and
  writes nothing: the page makes no database call
- **An admin can read a form, and every view is recorded** (30 November
  2026, migration `0038`). A member's page says whether a form is on file;
  **View answers** opens `/admin/members/[id]/safeguarding`, which writes to
  `safeguarding_form_views` before it shows anything and shows nothing if
  it can't. It and the parent's form page send `Cache-Control: no-store`
  (S8-1). The log is append-only with no foreign keys and nothing reads it
  through the API, like `emergency_contact_openings`. `answeredSections`
  lays the answers out under their questions

## The paper fallback

`/admin/sessions/[id]/sheet` prints the night: who's coaching (or a line to
write them on), the session's Usuals ordered by
surname, a tick box, each account's credit so the registrar knows who needs
asking, a column to write cash in, and spare lines for whoever turns up who is
not on the list.

It is an **admin** page on purpose. Printing happens sitting down — before the
night, or from somebody else's laptop once a phone has already gone — and a
registrar standing at a track with a dead phone is not printing anything.

Black on white with its own `@media print` rules, no site chrome, rows that do
not break across pages and a header that repeats. The on-screen note says the
thing that matters: **paper is the fallback, not the record.** Whatever is
written on it still has to be entered in the app afterwards, or the ledger
never hears about the night.

## Changing an image means changing its name

`public/_headers` caches every `.png`, `.jpg` and `.svg` for a year, and
Cloudflare's edge and every browser hold them to it. New artwork saved over an
old file name is never seen: the first icon change kept its names, and the live
site went on serving the old icons from the edge. Give a changed image a new
name (`icon-192-v2.png`, `favicon-v2.svg`) and update what links to it. HTML
and the manifest aren't long-cached, so they pick up a new name at once.

For the club app, rename the manifest too (`manifest-v2.webmanifest` in
`public/app/`) and update every page that links it, and bump the three
workers' `VERSION`. A phone keeps running its old worker until every
tab with the app is closed, and a worker older than `registrar-v3` serves the
manifest from its cache.

## Don't run a build while the dev server is up

`astro build` and `astro dev` share `apps/site/node_modules/.vite`. Running
`pnpm --filter @omagh/site build` while the dev server is running rewrites the
optimized-dep cache and its `browserHash`, and the dev server carries on serving
pages that reference the old hash. Every module request then 504s with **Outdated
Optimize Dep** and the page renders blank — which looks exactly like a syntax
error in whatever you last touched, and is not.

The fix is to restart the dev server. Check the hash before blaming your code:

```sh
curl -s localhost:4321/registrar | grep -o 'deps/react.js?v=[a-z0-9]*'
python3 -c "import json;print(json.load(open('apps/site/node_modules/.vite/deps/_metadata.json'))['browserHash'])"
```

Two different values is this, not you.

**`astro build` isn't the only thing that does it.** The cache was rewritten
twice during the Round 2 reviews with no build running, both times to the
same hash (`5a04923f`), and both within a minute of running `pnpm test` and
`astro check` together. The second time, `package.json` had also just
changed, and Astro restarts the dev server when that file changes. Which of
these is responsible isn't pinned down yet. If the registrar island goes
blank after either, check the hash before anything else.

## Klubfunder sync

The membership data in `principals` and `members` is reconciled from a Klubfunder CSV export by `apps/site/scripts/sync-klubfunder.ts`. Run it from the repo root.

```sh
# Dry run — prints the plan, no mutations.
pnpm sync-klubfunder <path-to-csv>

# Apply — creates/updates auth users and DB rows.
pnpm sync-klubfunder <path-to-csv> --apply
```

Run the dry run first and review the plan. The plan is grouped by action:

| Action | Meaning |
|---|---|
| **Add** principal | New email in the export → create auth user + principals row |
| **Reactivate** principal | Email reappears after being lapsed → unban auth user, set `is_active=true` |
| **Update** principal | `display_name` changed (e.g. parent of record updated) |
| **Stop** principal | Klubfunder-sourced principal whose email is no longer in the export → ban auth user, `is_active=false` |
| **Add** member | Name+DOB not seen before → insert |
| **Move** member | Same name+DOB now under a different contact email → re-point `principal_id` |
| **Reactivate** member | Was lapsed, now back in the export |
| **Update** member | name, `gender`, or `athletic_association_number` changed |
| **Deactivate** member | Klubfunder-sourced member absent from the current export → `is_active=false`. Not the same as a lapsed membership |

**Paid records a membership; nothing removes one** (Phase 13). After the plan
above, the sync records a season for every member whose row says Paid: the
season on sale in `lib/membership/seasons.ts` (`lib/sync/memberships.ts`).
Lapsed records nothing. The dry run lists who it would record, marks anybody
with no membership the season before, and warns when most of last season's
members renew at once, which usually means an export taken before the new
season went on sale, whose "paid" meant last season. Don't apply that one.
Members have no `status` column any more (migration `0034`). The export's
Status lives only on the parsed row, as `KlubfunderStatus`.

**The sync does the club's housekeeping too** (2 December 2026,
`lib/sync/housekeeping.ts`). Nothing on the site runs on a schedule, and the
sync is the one job somebody runs every so often, so anything periodic goes
there: the dry run lists it with the plan, and `--apply` carries it out.
Each step is safe to repeat and safe to miss for a while. Today it:

- anonymises a guest a year after they last came, or were added
  (`GUEST_KEPT_MONTHS`; see *Guests in the admin area*)
- removes a contact a member gave at the gate as a guest once a
  safeguarding form or Klubfunder gives one
- deletes safeguarding forms from lapsed seasons, as the button on
  `/admin/settings` does, with the same `formsToDelete` and
  `delete_safeguarding_forms`
- anonymises a member two years after they were last involved, and an
  account once every member on it is (see *Removing a member's details*)
- reminds, without doing anything, when the training times in
  `training-schedule.ts` run out within two weeks, and when Microsoft
  sign-in's secret is within 60 days of expiring

**Something new that has to happen every so often goes there**, with a line
in the dry run, rather than in a step somebody has to remember.

### Member identity

Members are matched on Klubfunder's own `MemberId`, not on their name. Name and
date of birth are ordinary editable fields — correcting a typo at the source is
an **Update**, not a departure and a new arrival. A member with no id yet falls
back to first name + surname + date of birth for one sync, which attaches the id;
after that the name is free to change. An export with no `MemberId` column still
works and says so in the warnings, on the old fragile terms.

**One person can have more than one Klubfunder id** (7 December 2026,
migration `0048`). Somebody who registers again instead of renewing gets a
new `MemberId`, Klubfunder can't merge the two, and both stay in every
export. Klubfunder is left as it is; the sync merges them here:

- **The same email, name and date of birth is one person**, since twins
  don't share a first name. `onePerPerson` turns their rows into one, with
  the newest id's details, paid if either row is, and the sync records the
  other id in `members.extra_klubfunder_member_ids`, shown in the dry run as
  *the same person as Klubfunder …*. Either id finds the member after that
  (`memberFinder`), so memberships and contacts read one row per person too
- **Anything less certain is a warning, never a merge**: the same name and
  date of birth under another email, or already two members, and a member
  added to an account where somebody shares their birthday (a typed-wrong
  name, or twins, said once when they're added). Folding two members who
  already exist is done by hand, as `0048` did for Imelda Hackett, and only
  while one has no sign-ins or charges: attendance and the ledger refuse the
  delete

The script always uses `source='klubfunder'` for the rows it creates and **never touches** rows tagged `source='manual'` (admin-added principals/members are immune from lapsing).

That includes adding a member to a hand-added account or moving one there.
When a row's email belongs to one, the dry run warns and skips it: change
the email in Klubfunder, or make that account a Klubfunder one (its
`principals.source` and its login's `source`), as was done for the
superuser's own account on 29 November 2026. Before this, the plan listed
the move and the apply failed on it.

No emails are sent: auth users are created with `email_confirm: true`, which skips Supabase's confirmation-email step.

**An interrupted Add recovers on the next run.** Adding a principal takes two
writes that nothing makes atomic: the login, then the `principals` row. If the
row fails, the login is left with no account. `loginFor` treats a refusal
for an already-registered address as the trace of that earlier run, finds the
login and links it, rather than failing on every later run. Any other refusal
still fails the action.

`loginFor` lives in `lib/auth/logins.ts` and `/admin/accounts` uses it too.
It returns whether it **created** the login or **found** it. Anything that
deletes a login when its own insert fails must only delete one it created: a
found login belongs to an earlier attempt, or to an account that already
exists. That's why the admin page refuses an email that already belongs to a
account before it touches logins at all.

## Removing a member's details

**Two years after a membership lapses, or sooner on request, a member's
details are removed** (4 December 2026, round 1 privacy, P4, migrations
`0046` and `0047`), as the privacy notice promises. Nothing is deleted: the
ledger, attendance, coaching and the logs point at the rows, and old nights'
takings have to keep adding up. So the member is anonymised, as a guest is:
named *Anonymised Member*, the date of birth (nullable only then), gender,
Athletics NI number, Klubfunder id and trains-free reason cleared, their
emergency contacts, emergency details, safeguarding form and squads deleted,
a coach row made inactive, and their own login's email replaced with
`anonymised-<id>@invalid`. Seasons, nights and ledger lines stay. Rules in
`lib/membership/retention.ts`, the calls in `remove-details.ts`.

- **The account's own login stays with the account** (8 December 2026,
  migration `0049`). It's the login under the account's id, and the sync
  links it to the member the account is named after, so anonymising a
  parent used to take their children's only sign-in, and the next sync then
  added the email as a new account. It's unlinked instead, its role and
  flags cleared, and goes when the account does. A login that's one
  person's own, added on somebody else's account, goes with them. The
  parent's email and name stay as the account's contact while it has
  members: to remove those too, the account's email changes in Klubfunder
  first

- **Two years from when they were last involved** (`lastInvolvedOn`): the
  day their last season stopped counting (after the next season's grace
  period), or the last night they trained, whichever is later, so a lapsed
  member who still trains is kept. `member_last_involved_on` is the same
  rule in SQL, and the two must agree
- **Kept regardless**: anybody in good standing, a coach, somebody who
  trains free, a login with a role or a flag, and a member added by hand
  who never held a season, since they were added for a reason the seasons
  don't know
- **Kept while Klubfunder still lists them** (`0049`): a Klubfunder member
  the last export still had, since the next sync would add them back as
  somebody new. The dry run names them under *Kept because Klubfunder still
  lists them*. When Klubfunder drops lapsed members isn't known: the export
  before 2027 went on sale held 312 Paid and 1 Lapsed
- **An account goes once every member on it has**, with every login to it
  and the sign-ins behind them, but only with nothing on it and no
  associate's login (`accountsDueForRemoval`, `anonymise_accounts`). One
  with money on it is listed in the dry run instead, to hand back or write
  off
- **The database keeps who the rules keep, whatever it's asked**:
  `anonymise_members` never touches somebody in good standing, and never
  somebody involved in the last two years or still listed by Klubfunder
  unless `p_on_request`
- **On request**, the superuser presses **Remove personal details** on a
  member's page. Somebody still in good standing is refused with a sentence
  (`whyNotRemoveDetails`). Taking them out of Klubfunder comes first, or the
  next sync adds them back as somebody new
- **The sign-ins are the Admin API's**, so `deleteAnonymisedSignIns` deletes
  every one behind an anonymised login after the database has done its part.
  It runs on every sync, so one that failed is picked up next time
- **An anonymised row is left out of every list and search**: the sync's
  `loadExistingState`, the Members list (`hasDateOfBirth`), and everything
  that reads only active members. A member's page says when their details
  were removed and offers no changes
- **What can't be reached**: anything an admin typed into a ledger note,
  which is append-only. Notes were never to hold names

## Membership by season

**A membership belongs to a season and is never taken away** (Phase 13,
migration `0033`). `memberships` has a row per member per season they paid
for, written by the sync or by the superuser on a member's page. A 2026
member stays a 2026 member. `members.status`, which every sync used to
overwrite, was dropped in `0034`.

- **The season on sale is stated, not worked out from the date.** It's the
  last of `SEASONS` in `lib/membership/seasons.ts`, because a season goes on
  sale when the secretary opens registration, not on a set day. The home and
  About pages' registration button and the sync both read it, so one commit
  moves both. The yearly steps are in `OPERATIONS.md`
- **Standing is worked out, not stored** (`standingOf` in `standing.ts`): in
  good standing if they hold this calendar year's season or a later one, or
  last year's while this year's grace period lasts. `due` is in good standing
  without the season on sale, `inGrace` once only the grace period keeps
  them. The same rule is `member_in_good_standing` in SQL, and the two must
  agree, like `isJunior`
- **The grace period is the superuser's**, per season, on
  `/admin/settings` (`membership_seasons`). No row means no grace: last
  season's members lapse on 1 January
- **After grace a lapsed member trains as a guest and their account can't
  take credit.** They still sign in and see their history. See *Guests are a
  third list* for the registrar app. Home says whose season is due, with the
  date grace ends, and that a membership has lapsed, each linking to
  Klubfunder (`lib/membership/prompts.ts`). An account with credit and nobody
  in good standing is told it still pays for sessions, or the committee
  refunds it
- **The registrar app marks a member in grace with Due**, beside the name,
  as it marks a child with no safeguarding form
- **Admin shows standing, not status**: a Membership column and Renewal
  due and Lapsed under Members' Status menu, the seasons on a member's page, where the
  superuser records one by hand or takes away one recorded by hand. One from
  Klubfunder stays. Adding a member by hand records no season unless one is
  chosen
- **Associates** are people who aren't members: a parent who coaches or
  registers, a paid coach. Since `0041` an associate is a person in
  `associates`, not a login, because a coach may never sign in: any admin
  adds one by name alone (**Add associate** on Members), and a login may
  belong to one as a login may belong to a member. Listed after the members
  on Members, those taken off the list last and muted, with a page at `/admin/associates/[id]`; the old
  `/admin/volunteers/[id]` redirects, since each named login became an
  associate under its own id. "Volunteer" was dropped because some are
  paid. On a parent's account (a shared Klubfunder login, an account name
  that isn't one of its members) the superuser gets **Make Mary Kelly an
  associate** (`associateToOffer` in `whose.ts`), which warns that it's only
  for an email that's theirs alone. An associate already on file by that
  name with no login, such as one added as a coach, is linked rather than
  added twice

## Training credits

An account's balance is never stored — it is the sum of `credit_transactions`,
exposed by the `principal_balances` view. The ledger is append-only: a trigger
refuses UPDATE and DELETE outright, service-role key included, so a mistake is
corrected with a compensating row (`manual_adjustment`) rather than an edit.

A CHECK constraint ties the sign of `amount_pence` to the `type` — top-ups and
`transfer_in` must be positive, sessions, refunds and `transfer_out` negative.
Only `manual_adjustment` may go either way, which is the point of it.

Every write carries an `idempotency_key`. That is what lets the Phase 5 sign-in
PWA retry safely on leisure-centre wifi without charging anyone twice.

Member-facing wording lives in `apps/site/src/lib/credits/transactions.ts`, not
in the page — a transaction has to read as a sentence a parent can check against
their own memory ("£10.00 added — paid by cash at training, recorded by ...").
`money.ts` is the only place pounds and pence meet: admins type pounds, the app
stores pence, and a minus sign is never typed — direction is a control.

**The screens that edit people follow the same contract.** `lib/people.ts`
(`planHousehold`, `planMember`, `planMemberEdit`, `planDisplayName`) turns
those forms into a row or a sentence, and rejects a date of birth in the
future or before 1900, a date that doesn't exist, and a membership status
other than paid or lapsed. Those checks used to live in the pages, untested.

Every rule about what may be written lives in `credits/ledger.ts`, which turns a
form into rows or into one sentence for the admin. The admin pages decide
nothing, so the rules are unit tested without a database. A transfer returns
**both** rows for a single multi-row insert: one statement, so Postgres applies
both sides or neither. Two separate inserts could strand money in nobody's
account with no way to take it back.

**The ledger holds ids, never names.** It is append-only, so a name written into
`notes` would be there for good, and no erasure request or anonymisation could
reach it. A transfer records the other account as `counterparty_principal_id`,
and a CHECK requires it on every transfer and forbids it on everything else. The
untick's note names the squad, and `member_id` names the runner.
`credits/transactions.ts` turns those ids into names when a statement is read, so
anonymising an account or a member reaches every line that mentions them. A
member's own statement doesn't join the counterparty and says "another account"
instead of naming somebody else's account. The admin statement names it.
`notes` holds only what an admin typed, and **nothing the code writes there
should ever contain a person's name.** Migration `0017`.

`DEFAULT_SESSION_DOYLE_PENCE` in `ledger.ts` is the £2 a session has cost for
years. It is a constant on purpose — a settings table and an admin screen would
be machinery for a change that happens once a decade. A session debit copies the
amount into the ledger row, so changing the constant never rewrites history.

Admin forms carry an `idempotency_key` minted per render. A refresh, a double
click or the back button resends the same key, the unique index refuses it, and
the admin is told it was already recorded rather than shown an error.

**An account's history is one page.** `/members/credits` lists sessions,
payments and corrections together, newest first (`lib/credits/history.ts`).
Every paid session is already a ledger line, so a separate training history
page repeated it; what that page had and the statement didn't, sessions that
cost nothing, are added from attendance as lines of their own. Session lines
name the squad, on the admin statement too. A filter by member appears only
when two or more members have lines, and the wording assumes neither one
member nor several. `/members/training` redirects there. An admin sees a
member's 20 most recent sessions on `/admin/members/[id]`
(`training/history.ts`).

`/members/credits` reads the ledger with the service-role client, scoped to the
signed-in principal. That is deliberate: a line names the admin who recorded it,
and RLS rightly hides every principal row but the member's own.

### Card top-ups

Phase 4: `/members/topup` opens Stripe Checkout for £10, £20 or £40, and
`/api/stripe/webhook` writes the `top_up_stripe` row. Rules in
`lib/credits/top-up.ts`, the signature check in `lib/stripe/signature.ts`.
Dashboard steps are under *Card top-ups* in `OPERATIONS.md`.

- **No Stripe SDK.** One `fetch` to create a Checkout session and an HMAC with
  SubtleCrypto for the signature, both of which a Worker has. The SDK would be
  a dependency to keep running on Workers for very little
- **The webhook is the only writer.** The success page reads the row, and says
  it's on its way if the webhook hasn't landed yet. Scoped to the signed-in
  account, so another account's session id finds nothing
- **Keyed on the Checkout session** (`stripe:cs_…`), not the event: one
  payment can arrive as more than one event, and a resent event is the same
  payment. A unique violation answers 200; any other failure answers 500 so
  Stripe retries
- **A paid Checkout is always recorded**, even for an account that lapsed
  while it was open, because the money has been taken. The page refuses to
  open Checkout for an account nobody on is a member of; the ledger trigger
  refuses only cash (migration `0035`)
- **A recorded top-up nudges the registrar app** (`nudgeTheRegistrarApp`),
  so a parent paying at the gate shows on the phones within a second. There's
  no "pending" state: an account may sit in the red until the parent tops up
- **The key is the switch** (17 December 2026). The club starts cash
  only, so Pages holds no `STRIPE_SECRET_KEY`, and without one Home shows
  no Top up by card button (`offersCardTopUp`) and `/members/topup` says
  card payments aren't switched on. To roll card top-ups out, Pages gets a
  live restricted key and a live webhook endpoint's secret, and a redeploy.
  The sandbox's test keys were in production for the committee's beta (3
  to 17 December 2026), when card 4242 4242 4242 4242 added real credit,
  so test keys never go back in once members can sign in

## Training sessions and attendance

**A session has no name and no location — it is a squad and a time.** Both
columns were drawn into the schema before anything used them and neither earned
its place: the registrar app named a session after its own group, and the one
session created by hand was called "Wed", which says less than the start time
already does. `groups.name` is the label everywhere now, and the untick's ledger
note names the squad and no one else: *"Middle Distance sign-in corrected"*. The
statement adds *"for Jack Kelly"* from the row's `member_id` (see "The ledger
holds ids, never names" above).

`note` replaces both. One optional free line, null on almost every session,
covering what `location` was reaching for ("top car park") and the things it
never could ("juniors only", "coaches away, easy run"). It shows on the session
picker, on the admin screens and on the printed sheet. Migration `0014`.

A training session is a row somebody created, never something derived from the
published timetable in `training-schedule.ts` — publishing the timetable and
running training are two different jobs in the club, and the schema keeps them
apart. A session copies the £2 price into `price_pence` at creation, so changing
the constant never rewrites a session that has already run.

`attendance` is one row per runner per session, member or guest, never both — a
CHECK enforces the exclusive-or. Uniqueness is `(member_id, session_id)`, not
`(member_id, date)`: a member can legitimately train twice in a day. Only a
guest's row carries `amount_paid_pence`; a member's £2 comes out of the
account's pot and so lives in `credit_transactions` instead.

Unlike the ledger, **attendance is not append-only** — unticking somebody
removes the row. There is deliberately no UPDATE policy on it.

**A charged sign-in can't leave without its money.** A `BEFORE DELETE` trigger,
`attendance_keeps_its_money`, refuses to delete a member's attendance row while
its `session:{id}` debit has no `untick:{id}` refund. So the RLS delete
policy can't be used to remove a sign-in and keep the £2. The untick writes the
refund first and deletes second, which is how it passes. Guest rows and
uncharged member rows (a free session) carry no money and delete freely.
**Anything new that removes attendance has to give the money back first**, or
the trigger refuses it.

**An untick follows its alias.** A phone mints the attendance id at tick time.
If the other phone at the gate already signed that runner in, `sign_in_member`
returns the other row and records the phone's id in `attendance_aliases`
(alias -> real row), and `undo_member_sign_in` follows it. The alias cascades
with the row. That is what makes a replayed untick safe: once the row is gone,
the alias is gone too, so a retry that lands after somebody re-ticks the runner
finds nothing, instead of deleting the new sign-in. Don't replace it with a
(member, session) fallback, because that version deletes the re-tick. Every key
derives from the real row's id, so two phones unticking the same runner still
refund once. Migration `0019`.

That is why `credit_transactions` has **no `attendance_id`**, despite the plan
once asking for one: a foreign key to `attendance` is a RESTRICT reference
pinning the row the untick has to delete, and `ON DELETE SET NULL` is refused by
the append-only trigger. A session debit is found through
`(member_id, session_id)` instead, and is keyed `session:{attendance_id}` so
that a re-tick after an untick is a new charge rather than a key the unique
index silently swallows.

**A tick is two rows in two tables, so it goes through an RPC.** PostgREST
cannot span `attendance` and `credit_transactions` in one statement, and a phone
on leisure-centre wifi that managed only one of them would leave a runner
present and uncharged, or charged and absent. `public.sign_in_member(member,
session [, attendance_id])` writes both in one transaction and returns the
attendance id; `public.undo_member_sign_in(attendance_id)` deletes the row and
gives the money back. Both are in migration `0011`.

**The untick reads the charge it is reversing**, rather than rebuilding it from
the member's account and the session's price as those stand today. Both can
have moved: the Klubfunder sync re-points `members.principal_id` when a member
changes account and rightly leaves the ledger with the account that paid, so
reading the member's current account credited the wrong pot — the payer stayed
down and somebody else went up. The amount and the `principal_id` now come off
the row keyed `session:{attendance_id}`, which the function had to find anyway to
know whether anything was taken. A NULL there means nothing was, which covers a
free session and a tick whose charge never landed. Migration `0015`.

They are **SECURITY INVOKER** on purpose. RLS already says who may write what,
and a definer function would restate that rule and then be where it goes stale.
The role check at the top of each only turns a silent RLS denial into a sentence.

Every insert is `ON CONFLICT DO NOTHING`, untargeted, because a retry could trip
either the unique `idempotency_key` or the unique `(member_id, session_id)`.
CHECK violations still raise — a malformed row is a bug, not a retry. A repeated
tick returns the attendance row that is already there and writes no second
charge; a repeated untick credits once; a re-tick after an untick mints a fresh
attendance id and so correctly charges again.

**A role guard writes `IS NOT TRUE`, never `NOT`.** `current_app_role()` is NULL
for a token carrying no `app_role` claim, so `can_run_a_session()` is NULL, and
`NOT NULL` is NULL rather than true — an `IF NOT ...` guard silently does not
fire and execution falls through. `0011` had this and `0013` fixed it. RLS was
never fooled (its policies refuse a NULL just as firmly), but the function's own
guard did nothing. Copy the `IS NOT TRUE` form into anything new.

**A read rule works out the role once per query.** Every RLS policy wraps
its role or identity call as `(select public.can_run_a_session())` or
`(select auth.uid())`. Postgres then evaluates it once per query as an
InitPlan, not once for every row it checks. Unwrapped, the registrar's
balances read re-parsed the JWT claims for every ledger row, on every
refresh. Migration `0022`. Copy the wrapped form into any new
policy.

**Every function pins its search path** (`SET search_path = public, pg_temp`).
The seven older functions that didn't were fixed in `0021`. Copy that into
anything new, along with `IS NOT TRUE`.

**A guest has functions of their own, for the same reason as the alias.**
`sign_in_guest` and `undo_guest_sign_in` (migration `0023`). Their cash lives
on the attendance row, so a tick is one table, but the untick used to delete
by (guest, session), and a replayed untick then deleted the guest's re-tick
and the £2 on it. Now the phone mints the row id, the tick records an alias
when the other phone got there first, and the untick deletes by id or alias.
What the guest paid comes from the session's price on the server. Each
member function refuses a guest's row and each guest function refuses a
member's, with a sentence saying which to use. A guest untick queued by an
older app with no id is still sent the old way, so it isn't lost.

**A free session is attendance and nothing else** (`price_pence = 0`, allowed
since `0012`). `credit_transactions` is `CHECK (amount_pence <> 0)`, so a zero
debit cannot be written whatever anybody decides — which is why `sign_in_member`
branches on the price rather than inserting the pair unconditionally. Nothing was
taken, so an untick gives nothing back. A guest at a free session has
`amount_paid_pence` NULL, not 0.

**A member who trains free is the same, for one runner** (`members.trains_free`,
migration `0025`). Coaches, life members, whoever the committee decides. It's a
setting on the member, not the account, because siblings can differ, and it
carries a short reason (`trains_free_reason`, allowed only while it's on).
`sign_in_member` writes the attendance and no debit, so the untick and the
`attendance_keeps_its_money` trigger need nothing new. Turning it off charges
from the next sign-in. Any admin sets it on `/admin/members/[id]`
(`planFreeTraining` in `people.ts`): it's a money decision like the ledger
forms, not an identity edit. The registrar app shows **∞** where the balance
would be, with no warning colour and no cash cell, and prices the tap at 0
(`priceFor` in `usuals.ts`) so the account's balance doesn't move. The
printed sheet shows ∞ too. A member's training history reads what each
sign-in actually cost from its debit (`chargesBySignIn`), not the session's
price.

`groups` are the squads the club trains in, and `member_groups` is what makes
the registrar's Usuals list useful before any attendance history exists.
Retiring a group is `is_active = false`; nothing is ever deleted.

## The admin area

`/admin` is an **area**, not a corner of somebody's members' page, and
`src/layouts/AdminLayout.astro` is what makes it one. Every admin screen used to
breadcrumb back to "Members' area", which said two untrue things: that squads
live inside your personal account, and that the way from squads to accounts is
out and back in again. An admin doing three jobs went past their own balance
three times.

A page hands the layout a `section` (which tab is open), a `title`, an optional
`breadcrumb` rooted inside the area, and `wide` for the one page that mirrors the
public home page. The layout draws the section nav; the way out is the
section switcher: in the app's header, or the section bar in a browser.
Home offers one door in reply, a single **Admin** card, rather than five links
into the deep end.

`/admin` redirects to `/admin/sessions`. **There is no dashboard on purpose** —
the first screen is the job that actually recurs, not a page of figures standing
between an admin and it.

**A successful form redirects; a reload is a GET.** Every admin page calls
`redirectAfterPost` (`lib/http/after-post.ts`) once its form succeeds: a 303
back to itself, with the confirmation in a one-minute cookie that's read
once. The cookie keeps "James Conway added." out of URLs and logs. Before
this, reloading resubmitted the form, and creating a session that way made a
second identical one, which splits a night between two registrars. A failed
form still renders its own result, keeping what was typed. **A form that
creates a row also carries an id minted when it's drawn** (`lib/http/form-id.ts`).
The page inserts under that id and ignores a conflict, so a double click
writes once. Copy both into any new admin form.

**A page asks the middleware who's signed in, not Supabase Auth.** The
middleware already calls `auth.getUser()` and reads the login, with its
account, for every `/members` and `/admin` request, and it puts them on
`Astro.locals`: `login` is who did something and what they hold, `household`
is whose balance and children the page shows. Pages
read them with `whoIsSignedIn(Astro.locals)` (`lib/auth/signed-in.ts`). Each
page used to repeat both lookups: four round trips before its own data, now
two. `/members` went from 430 ms to 213 ms. Don't call `getUser()` in a
gated page.

**`astro check` reports a page's `redirectAfterPost` import as unused.** It
doesn't count a use inside a top-level frontmatter `return`, the same reason
`callback.astro`'s `redirectForUser` has always shown as a hint. Those hints
are expected. Don't remove the imports.

**A page read that fails fails the page.** Every server read goes through
`orThrow` (`lib/supabase/or-throw.ts`), and so does the middleware's. A
Supabase blip used to render as an empty club: no accounts, a £0.00
float, a statement with no lines. In the middleware it signed the user out
as "not registered". Now it reaches `pages/500.astro`, which says the
records couldn't be reached and shows nothing about the error. Never
destructure only `data` from a query.

**Squads and Accounts are the club's words; `groups` and `principals` are
Postgres's.** The routes and every label say squad and account; the tables,
columns, RLS policies and `lib/training/groups.ts` still say group and principal,
and should. Renaming a schema to match a vocabulary is a migration that buys
nothing, but an admin screen that says "Principals" is asking a volunteer to
learn the schema.

**Who pays is an account, not a household** (28 November 2026). "Household"
promised a group of people, so a member who pays for themselves, the most
common shape (93 of 219), had a household page that was a group of one
repeating their member page. An account of one person is normal, as most bank
accounts are, so every account keeps its page and its row on the Accounts
list, and the money (balance, Overdrawn, the float) stays in one list. Older
code and docs still say household (`householdHistory`, `PaidHousehold`,
`current_household_id()`, `whoIsSignedIn`'s `household`); they mean the
account, and are renamed only as they're touched. `/admin/households` and a
household's page answer with 301s to `/admin/accounts`. The privacy notice
and the terms still say household until the committee's next revision.

**The middleware gates on `pathname.startsWith('/admin')`**, so a future route
called `/admin-anything` is gated too, whether or not that was intended. Worth
knowing before naming one.

**Credit is not a section — an account is.** There used to be six sections, and
two of them were the same 220 rows listed twice with different columns, with a
detail page each: one held an account's name, email, role and members, the
other held its balance, statement and the forms that write to the ledger. An
admin asked "has Jack Kelly's mum paid?" found the money on one screen and the
email to chase her on the other. An account has a name, the people in it and
a balance, and that is one thing somebody holds in their head.

So `/admin/accounts/[id]` carries both halves — who the account is, with
its contact email, then its members, then **Training credit**: the balance,
the three ledger forms (cash, an adjustment, a transfer) and the statement,
under an anchor so the balance in the header can point down at it. What
somebody can open is not here: it's on their own page (see *Logins*). The
superuser alone sees a **Logins** section, and renaming or deactivating.

**There's no admin form to charge a session.** A session is charged when a
registrar signs a runner in, and a missed night is put right from the
registrar app's Past sessions, which records the attendance with it. An admin
charge had no session behind it, so it had no squad on the statement and
never counted as attendance. Money outside that fortnight is an adjustment.

**The admin lists show the club, not the database.** Accounts and Members
have no Source column, and an account's role shows only as a badge beside
the name when it isn't "member", so the volunteers stand out. Both are on the
detail pages.
The balance is a column on the Accounts list, sortable by one click because
who owes money is the question that column exists to answer, and the Club float
and Overdrawn figures came across with it.

**Nothing about the ledger moved.** `credits/ledger.ts`, `money.ts` and
`transactions.ts` are untouched: the page still hands a form over and gets back
either rows to insert or one sentence, and the per-render `idempotency_key` still
means a refresh or a double click resends the same key for the unique index to
refuse. What the move did add is one guard — the identity actions are
superuser-only and the ledger actions are not, so they are told apart by name
before either runs.

`/admin/credits` and `/admin/credits/[id]` survive as **301s** to the account
and to its `#credit` anchor. They are two frontmatter-only files rather than
deletions, because the club has been using those URLs since Phase 4 and a
bookmark should not 404 to prove a point.

## Guests in the admin area

Phase 14. Guests are listed on Members after the associates, and each has a
page, `/admin/guests/[id]`. Rules in `lib/training/guest-records.ts`.

- **The list shows guests seen or added in the last twelve months**; older
  ones are rows marked `data-search-only`, found by a search but not listed
  (`isShown` and `rowsInList` in `lib/admin/list-filter.ts`). When each was
  last seen comes from the `guests_seen` view (migration `0043`), one row
  per guest, rather than every guest sign-in ever
- **A guest is anonymised a year after they last came, or were added**, by
  the Klubfunder sync's housekeeping (`anonymise_guests`, migrations `0044`
  and `0045`): the contact deleted, the name made *Anonymised Guest*, Under
  18 cleared, `anonymised_at` set. Their nights and cash stay, so old
  sessions' Money collected still adds up. Deleting them would have meant
  deleting their sign-ins. Only keeping the guest and deleting the contact
  was turned down: an under-18 guest coming back would be found by name and
  ticked in with no contact, since only adding a guest asks for one. An
  anonymised guest is left out of Members and the registrar app, so one who
  comes back is added again, contact and all. Their page says so and offers
  no changes. The function keeps any guest seen within the year whatever
  it's asked, the same rule as `seenOrAddedWithin`, and the two must agree
- **Any admin edits a guest**: name, under 18 (only with a contact on file),
  and the contact, which is replaced, never shown, as a member's number isn't
- **Linking a guest to the member they became** is `link_guest_to_member`,
  the service role's alone: their attendance moves to the member with its
  cash, their contact becomes a `guest` source in `emergency_contacts` unless
  Klubfunder has given one, `members.was_a_guest_until` records when, and the
  guest is deleted. Past reports then count those nights as the member's,
  which is accepted. A night both were signed in to is refused with its date.
  A moved row keeps its `attendance:guest:` key, which is how the member's
  page tags it *As a guest* (`wasSignedInAsGuest`)
- **The sync removes the `guest` contact** when it writes Klubfunder's

## Coaches in the admin area

Phase 15, migration `0041`. Rules in `lib/training/coaches.ts`, the reads and
writes in `lib/training/coach-page.ts`.

- **A coach is a member or an associate marked as one** (`coaches`, one row
  each), by any admin, on their page: a Coach pill, a Coach row with Change,
  and *Sessions coached*. Taking it away clears `is_active`, so the sessions
  they coached keep their name. Members' Role menu has *Coach*. Being a coach
  opens nothing: Registration and Emergency contacts are flags of their own
- **A member who leaves stops being offered as a coach**, without the sync
  touching coaching: every list of coaches leaves out a coach whose member
  is inactive or whose associate is off the list (`coachesToChoose`,
  `isStillWithTheClub`), so one who rejoins is offered again. Every read
  names a coach through `COACH_NAMES`
- **A session's coaches** (`session_coaches`, keyed on the pair) are usually
  recorded by the registrar on the night. An admin can tick them in New
  session, under *Coaches (optional)*, and change them on the session's page,
  which says *Coached by* in its header. The Sessions list shows them beside
  the time
- **Taking an associate off the list** takes them off the coaches the
  registrar is offered too. One who still signs in can't be: their login is
  stopped on its account first

## Admin session management

**`/admin/sessions` shows the past twelve weeks at a time.** `pastWindow` in
`training/sessions.ts` picks the window, which starts and ends on UTC
midnights so paging back never skips a session. The page reads attendance and
ledger rows only for the sessions in it. Upcoming sessions and the total count
are always shown, with a link to the twelve weeks before. Listing every
session ever meant reading every row ever written, about 44 sequential
requests after three seasons.

Four screens, and between them they make the Phase 5 schema usable: `/admin/squads`
(add, rename, retire), `/admin/squads/[id]` (who trains with a squad: its
members, each with Remove; who has been coming without being one, with Add to
squad; and a search to add anybody else, one member at a time),
`/admin/sessions` (list and create) and `/admin/sessions/[id]` (edit, cancel, and
what the night came to).

Every rule they obey lives in `src/lib/training/` and is unit tested without a
database, the way `credits/ledger.ts` is: `groups.ts`, `sessions.ts`,
`session-cash.ts`, `names.ts`, `club-time.ts`. A page hands over a form and gets
back either a row to write or one sentence to show the admin.

- **Group names are checked more strictly than the database checks them.** The index
  is on `lower(name)`, so "Middle Distance" and "Middle-Distance" could both exist.
  `normaliseForSearch` folds case, whitespace, apostrophes, hyphens and accents, and
  the second one is refused with a sentence naming the first. A registrar picking from
  a list cannot tell those apart
- **A session's price is set from `DEFAULT_SESSION_DOYLE_PENCE` at creation and the
  session keeps its own copy.** Once anybody has signed in, the price field disables
  itself: each sign-in put a debit in the append-only ledger at that figure, and a new
  one here would contradict it. Name and location stay editable. Cancelling is
  `is_cancelled = true`
- **A session can move to another squad** (**Change squad**, `planSquadChange`),
  for a squad a registrar named at the track that was really another one. Its
  attendance and money go with it, and the squads' regulars follow, since
  `squad_regulars` is a view over the sessions. An untick's ledger note keeps
  the old squad's name, being append-only
- **Retiring a group and cancelling a session are both soft.** The sessions and the
  attendance behind them have to keep meaning something years later
- **Money collected is `top_up_cash` plus `refund` rows carrying the `session_id`,
  plus `amount_paid_pence` on the session's guest attendance.** Session debits are
  excluded — they move credit out of an account's pot rather than money into the tin.
  Grouping by who recorded each entry is the figure that matters when two phones were
  open, and it only appears on screen when more than one person recorded something
- **A member's charge is found through `(member_id, session_id)`**, which is the join
  that stands in for the foreign key the schema deliberately does without
- **A read that grows with the club's history goes through `everyRow`**
  (`lib/supabase/every-row.ts`). PostgREST stops at 1000 rows on hosted Supabase
  without raising an error, so a total added up from that read is quietly
  wrong. That had already happened to money collected on `/admin/sessions`.
  `everyRow` pages until an empty page comes back, and throws rather than
  returning part of the rows. Order the query by a unique column. Where the
  answer is naturally small, a view that returns that small answer is better,
  as with `squad_regulars`. Don't move a money rule into SQL to make a read
  smaller: `session-cash.ts` and `cash.ts` must agree, and a third copy in SQL
  would drift
- **`training/names.ts` is shared with the browser.** The member-assignment filter
  imports it from the page's `<script>`, so what the admin screen matches and what
  the registrar app will match cannot drift apart
- **`training/club-time.ts` reads a typed time as Omagh's clock, not the Worker's.**
  A `datetime-local` of `19:00` on a July evening is 18:00 UTC; storing it as 19:00Z
  would put every screen an hour out of step with the people on the track

## Reports

**A proof of concept**, with no requirements behind it yet; it may grow or go.
Two reports, attendance by week and money over a date range, with a switch
between them, and the Reports tab opens on the first. Each is a GET form, so
a report is a URL that can be bookmarked or sent, and `?format=csv` on the
same URL downloads it. One session's figures, a day's and every account's
balance are already on the Sessions and Accounts screens, so the reports
don't repeat them. There was a day report; the Sessions list is grouped by day
instead, with a total for a day that ran more than one session
(`byClubDay` in `sessions.ts`, `rollUpSessions` in `session-cash.ts`).

The rules are in `lib/reports/` and unit tested, like everything else.

- **A range is whole days on Omagh's calendar** (`range.ts`). A week starts on
  Monday
- **Money uses `session-cash.ts`'s rule**: cash top-ups, less refunds, plus
  what guests paid. Money taken at a session is dated by the session, so a
  night put right from Past sessions lands on the night. Money an admin
  recorded away from training is dated when it was recorded
- **A long range is filtered through the join**
  (`session:session_id!inner(starts_at)` with `.gte('session.starts_at', …)`),
  not an `.in()` list of session ids, which would outgrow the URL
- **A CSV text cell starting with `=`, `+`, `-` or `@` gets an apostrophe**,
  so a typed name can't run as a spreadsheet formula. Amounts go through
  `poundsCell`, which keeps them as numbers
- **`astro check` reports the CSV imports as unused**, for the same reason it
  flags `redirectAfterPost`: the CSV is returned from inside the frontmatter.
  Don't remove them

## Roles

**The trust model: registrars and admins are trusted volunteers.** A registrar
takes cash at the gate, so a dishonest one could simply pocket it, and no
database rule could stop that. Registrars aren't technical either: what the UI
doesn't offer, they won't do. So the system is built to stop **honest mistakes
and our own bugs**, not to defend against the people the club has chosen to
trust. A volunteer bypassing the app to misuse their own access is not a
finding (Round 2 backend, B1). These still count, whatever the role:

- anything the UI lets a well-meaning volunteer get wrong
- database checks that catch malformed rows, because they catch our bugs too
- privacy, because keeping data to what's needed is about the data, not the
  person
- outsiders: a lost phone, a stolen login, the public site

A login has one role, `member`, `admin` or `superuser`, and two flags beside
it, **Registration** (`registers_runners`) and **Emergency contacts**
(`opens_emergency_contacts`). Registrar was a role until Phase 12 (migration
`0028`). An admin runs sessions without the flag, to put a missed night right
(`runsSessions`). The rules are in `src/lib/auth/roles.ts` and
`access-change.ts`; the screen is the Access section on a member's page, or on
`/admin/volunteers/[id]` for somebody who isn't a member
(`components/admin/AccessSection.astro`). **Admin means club admin**: any
admin gives either flag. Making somebody an admin is the superuser's, who is
the site admin. A superuser cannot change their own role — it would lock them
out of the only screen that could put it back.

### Logins

**An account is who pays; a login is an email that signs into one.** Since
`0028` they're separate tables, `principals` and `logins`. The sync creates one
account and one login for each Klubfunder email, under the same id, so for
nearly every account they're 1:1. The superuser adds more on an account's
page, for a volunteer who shares a family email, or a second parent.

- **A login is shared unless it's one person's**: it names a member
  (`member_id`) or an associate (`associate_id`, 0041) for somebody who
  isn't one. `whoseLogin` in `lib/auth/whose.ts`. Saying a login is an
  associate's offers those on file with no login yet, or somebody new by
  name (`AssociatePicker.astro`, `setWhose` and `addLogin` in
  `lib/auth/associate-login.ts`), so an associate a coach was added as
  isn't added twice. A superuser can also add a login from an associate's
  own page, **Add a login**, on an account on file (a parent's) or on a new
  one of their own named after them (`planAssociateLogin`,
  `addAssociateLogin`), and **Add account** on Accounts offers associates
  with no login too, naming the account after the one chosen
  (`planHousehold`). Adding an associate is any admin's, since a name
  alone opens nothing; adding a login, which makes a sign-in, stays the
  superuser's. Renaming an associate is on their page. `logins.person_name`, which named
  them before `0041`, was dropped in `0042` once that code was live
- **A Klubfunder login is the member's own when the account is named after
  them.** Klubfunder names an account after whoever signed up with its email,
  so Pat Doyle's account, named Pat Doyle, has Pat's email, and the sync
  links the login to them (`planOwnLogins` in `lib/sync/own-logins.ts`). A
  parent who isn't a member names an account with a shared login. A member's
  page shows their email only from a login of their own, never the
  account's
- **Access only goes on a login that's one person's.** The database refuses it
  on a shared login (`logins_access_only_on_ones_own`). A member who signs in
  with a shared email is told so on their page, with the superusers named
  (`needsALoginOfTheirOwn`): the word superuser never reaches the committee
- **"Who did it" names the login**, so it names the person. The ledger's,
  sessions', guests' and attendance's actor columns point at `logins`;
  `loginName` turns one into a name (the person, or the account for a
  shared login). The sign-in functions record `current_login_id()`
- **"My account" is the login's** (`current_household_id()`), for every RLS
  policy that reads a member's own rows
- **People who aren't members** are listed after the members on Members,
  under *Associates*, never counted as members (`peopleWhoAreNotMembers`),
  with a login or without
- **The sync** lapses every login with its account, moves a member's own
  hand-added login with them, and lapses it when they leave. Reactivating a
  account opens only its Klubfunder login
- The reasoning is in `roadmap/households-members-logins.md`

**That gate is the UI's, and the database now refuses to take anyone's word for
it a second way.** `principals` and `members` have no anon-key INSERT or UPDATE
policy at all: every admin write goes through the service-role client, which
bypasses RLS, so the policies were unused — and while they existed, an admin
holding an ordinary anon-key session could PATCH their own `role` to `superuser`
directly, because an RLS policy checks the actor's claim and cannot see which
column is changing. Migration `0016` dropped them. A member reads their own
account and a registrar reads the club through SELECT policies that remain; if
some later phase needs an admin to write these tables on the anon key, the `role`
column wants a `SECURITY DEFINER` RPC or a `BEFORE UPDATE` trigger that checks for
superuser, never a blanket policy.

A registrar is a volunteer with a
borrowed phone: they read the whole club — every principal, member and ledger
row, because an account balance beside a name is the sum of that ledger and the
sign-in app holds no service-role key — and they write only the night's
sessions, attendance, guests and cash, and name a new squad at the track
(`0052`). They cannot edit a member, change a role, rename or retire a group,
or re-price a session.

**A login reads columns, not rows.** RLS decides which rows; column privileges
decide which columns, for every login alike. Through anything but the service
role, `logins` exposes only `id, principal_id, auth_user_id, member_id,
associate_id, role, registers_runners, opens_emergency_contacts, is_active,
terms_accepted_at` (never the email), `associates` only `id, name,
is_active`, `principals` only its account
columns, and `members` only `id, principal_id, first_name, surname, is_active,
trains_free`. A registrar can read every name in the club
and no date of birth, gender, Athletics NI number or email. A page that needs a
hidden column reads it with the service role, scoped to the signed-in
principal; `members/index.astro` does this for a member's own children.
**Adding a column the registrar app or middleware reads means adding it to
the grant in a migration**, or the query fails with `42501`. A
`GRANT SELECT ON ALL TABLES` would quietly hand back whole rows. Migration
`0018`.

RLS gates on the **`app_role`** JWT claim, never `role`. PostgREST reserves
`role` for the PostgreSQL session role, which is why `0004` moved it. `0008`
was written against the old name and so never matched anybody; `0010` repairs
it. Phase 4 didn't notice because its admin pages use the service-role client,
which bypasses RLS entirely — if a page reads the ledger with the anon key,
check the claim name first.

## Database types

`lib/supabase/types.ts` is **hand-written, on purpose**. It narrows text
columns to the values their CHECKs allow (`PrincipalRole`,
`CreditTransactionType`), and it knows a view column is never null, which the
generator can't. `types-match-schema.ts` compares it with the live schema **at
compile time**: same tables, same columns, same nullability. After a
migration, run `pnpm supabase:types` (it writes `generated-types.ts` and never
touches `types.ts`), then `astro check`. A drifted table fails there and in
CI.

**Don't cast a query result through `unknown`.** Write the expected row shape
with `satisfies`, so TypeScript compares it with what the select string
actually fetches. The session picker once shipped asking for two dropped
columns because a cast hid exactly that. When a table points at another table
in more than one way, as `credit_transactions` does at `principals`, embed with
the explicit hint, `recorder:principals!created_by(display_name)`. PostgREST
resolves both forms the same way at runtime, but only this one gets a type.

## Members area layout

Every signed-in page frames itself with `apps/site/src/components/PageContainer.astro`
rather than its own `max-w-* mx-auto` div, so the gutters line up with the nav and
footer and the page doesn't resize as you click around. One width throughout, which
is the default; `width="form"` narrows the sign-in card, and nothing else should need
to ask. `/admin/training-times` is the exception — it mirrors the public home page, so
it keeps that page's own full-width container.

## Sign-in flow

`/signin` asks for the membership email first, checks it against `principals`, then
offers only what that address can actually use — Google for Gmail, Microsoft for
Outlook and friends (`apps/site/src/lib/auth/oauth-providers.ts`), with an email
link always available. Nobody is shown three buttons when they only have one.

The entered address is kept in a short-lived httpOnly cookie across the OAuth
round trip. `/signin/callback` refuses the sign-in if the provider returns a
different address, which is what happens when a member's Klubfunder email is a
secondary alias on their Microsoft account. Without that check they are quietly
signed in as whichever principal owns the primary address.

**The sign-in email carries a code as well as the link** (Phase 9). Either
signs the person in. The code is for anybody reading their email somewhere
else, and above all for an iPhone home-screen app, which the link can't reach.
`/signin` shows a box for it once the email is sent, and the registrar app
asks for it on its signed-out screen. The rules are in
`lib/auth/sign-in-code.ts` and `lib/auth/sign-in-email.ts`. `POST
/signin/send-email` is the app's way to send the email, behind the same checks
as the page.

- **The link and the code are one token.** Using either spends both, and
  Supabase answers a spent code, a wrong one and an expired one with the
  same `otp_expired`. So one refusal sentence covers all three: check it
  again, and if you tapped the link, press Send another
- **`SIGN_IN_CODE_LENGTH` must match the dashboard's Email OTP Length**
  (6). The screens say how many digits to type and refuse any other length
- **The Magic Link template must show `{{ .Token }}`.** It's a dashboard
  setting, recorded in `OPERATIONS.md`. Without it both screens ask for a
  code the email doesn't contain
- **A limit on guesses of our own would stop nothing.** Supabase's
  `/verify` takes a code from anyone with the public key, so a guesser goes
  round the site. The code's length, its lifetime and Supabase's per-IP rate
  limit are what protect it (`OPERATIONS.md`)
- **A Turnstile token is good once.** `whyNotThisMember` is the only place
  that checks it; `/signin` calls it before choosing between a provider and
  the email, so the email isn't allowed a second check
- **The security check fails closed** (`judgeCaptcha`). A missing secret, or
  Cloudflare not answering, refuses the request with a sentence. The secret
  is read from `locals.runtime.env`, as the service-role key is: Cloudflare
  puts secrets there, not in `import.meta.env`. Reading only the latter, with
  a fail-open behind it, meant the live site skipped the check entirely until
  the Phase 9 security review (S9-1)
- **A typed code is checked by the browser, never our server.** Supabase
  limits guesses per address, and a check from the server counts a Cloudflare
  address instead of the guesser's (S9-2). `/signin` and the registrar app
  both call `verifyOtp` through the browser client, which writes the session
  to the site's cookies. `/signin` then goes to `/members`, and the middleware
  takes anybody without accepted terms to `/signin/terms`
- **The code screen notices a sign-in from another tab.** Clicking the
  email's link in a second tab signs the browser in, and the first tab used
  to go on asking for the code. When the tab is shown or focused again it
  looks for a session in the cookies and goes to `/members`. A link,
  *"Clicked the link in another tab?"*, does the same by hand

## Microsoft sign-in expiry

Azure caps an OAuth client secret at 24 months, and when it lapses Microsoft
sign-in breaks for every member at once. The button withdraws itself on the date
in `apps/site/src/lib/auth/microsoft-oauth.ts` rather than failing in the
member's face — magic link and Google carry on regardless.

**Renewing the secret in Azure means moving that date to match**, otherwise the
button stays hidden. Deleting the constant is the way to retire Microsoft
sign-in for good. **A test starts failing 60 days before the date**
(`microsoft-oauth.test.ts`) and CI runs it on every push, so the reminder
comes on its own. Its failure message carries the renewal steps, which are
also in `OPERATIONS.md`.

## Admin UI patterns

Every admin tab is a **list page** and a **detail page**, built from
`src/components/admin/`, with styles in `global.css` (`.btn`, `.field`,
`.admin-table`) and behaviour in `AdminLayout`'s one shared script.

- **List page**: `PageHeader` (one primary action, top right, opening a
  `FormDialog`), `StatTiles` (a tile is a plain figure, a filter with `filter`,
  or a link with `href`), `ListToolbar`, `ResourceTable`. Rows carry
  `data-href` and open anywhere on click; the name cell holds the real link.
  Searchable rows carry `data-search` and `data-tags`; `?filter=<tag>` starts
  a list filtered. **Nothing is edited on a list page.**
- **Members filters with three menu tiles** (2 December 2026), `MenuTile`:
  **Who** (Members, Juniors, Adults, Associates, Guests, Left the club),
  **Role** (Any role, Coach, Registration, Emergency contacts, Admin, which
  includes superusers, Superuser for a superuser, Trains free) and
  **Status** (Paid up, Renewal due, Lapsed, No safeguarding form, No emergency
  contact, In a squad, Trained lately, New this season). Each tile opens a
  sheet on a phone, a menu dropping from the tile wider
  (`components/admin/open-menu.ts`), listing every choice with how many rows
  it would show given the other two (`choiceCounts` in
  `lib/admin/list-filter.ts`). One choice per menu, applied on tap, and the
  three narrow the list together. Ticking several was turned down: it
  suggests OR, while every useful pairing is an AND, and stepping through
  one status after another covers most of it. Status lists only the half of
  each fact worth finding (who's in a squad, not who isn't). The menus and
  each row's tags are `lib/admin/member-filters.ts`; somebody who has left
  carries only `left`, so no other choice turns them up. **Everyone means
  everyone still at the club**: members, associates and recent guests.
  Somebody who has left is out of the list until searched for, when they
  show muted, or until Left the club is chosen (`revealedBy` in
  `list-filter.ts`), and the subtitle counts only who's at the club. They
  sit in a section of their own at the foot of the list, members and
  associates together by surname, under a *Left the club* heading as
  Associates and Guests have, so a search's matches among them come after
  everybody at the club (`components/admin/members/`).
  Defaulting to Members instead was turned down: Role would then quietly
  leave out every associate who coaches or holds access. A long choice has a
  `short` name for its tile, a third of a phone wide. Overdrawn stays on
  Accounts. The six tiles and the "What they can open" dropdown went with
  this, so no filter is hidden on a phone any more
- **Detail page**: `RecordHeader` (pills, key `Figure`s), a Details
  `SummaryList` whose rows each have their own Change, related lists as
  `ResourceTable`s inside `Section`s, and `DangerZone` at the bottom for
  retire, cancel and deactivate.
- **On a phone** (below Tailwind's `sm`) the same pages change shape:
  - a black **tab bar** along the bottom (Sessions, Squads, Accounts,
    Members, More) replaces the tabs, and a detail page leads with
    **‹ its list** instead of a breadcrumb
  - every `ResourceTable` is a **list**: cells marked `cell-primary`,
    `cell-secondary` and `cell-trailing` make a two-line row with the figure
    on the right; other cells are desktop-only, and `mobile-only` cells are
    composed for the phone. Rows run edge to edge, and day or month headings
    stick to the top
  - the page's `primary` action (a `PageHeader` prop) floats above the tab
    bar in amber; the search bar sticks to the top with a clearable chip for
    the filter that's on; KPI tiles go compact and lose their hints
  - every `FormDialog` is a **sheet** from the bottom, closed by tapping
    outside it; `SummaryRow` puts the label above the value
- **Settings** (`/admin/settings`, the last tab, under More on a phone)
  holds what the club sets once a year or so, grouped under headings
  (Membership, Safeguarding form), with each group's sections as `Section
  level={3}`. Something new that's set rather than run goes there as a group,
  not as a tab of its own. `/admin/membership`, its old address under
  Members, answers with a 301
- **Statements** (an account's credit history, for the member and the
  admin alike) use `components/Statement.astro`: month headings, a short
  title and detail, and the signed amount on the right (`summariseEntry`)
- **Access** is shown only through `AccessPills`, which reads `accessOf` in
  `lib/auth/roles.ts`, from a login's role and flags (`Holds`). A change to
  what can be held changes those two, not the pages.
- **Superuser is a developer's convenience, never shown to the committee.** To
  anybody but another superuser a superuser appears as an admin (`shownRole`),
  and no screen an admin can reach mentions the word, so nobody wonders
  whether the chair should have it. Admin is everything a committee member
  needs
