# Household pages: when a household is just one person

> **Decided and built, 28 November 2026: who pays is an account, and every
> account keeps its page.** The screens, routes (`/admin/accounts`, with 301s
> from `/admin/households`) and `CLAUDE.md` say account. The evaluation below
> also proposed showing a self-paying member's account on their member page
> instead of a page of its own. That isn't built: the new word was chosen so
> that an account of one reads as normal, keeping the money on one list and
> every account where an admin expects it.

Written 28 November 2026, to be weighed with fresh eyes. Nothing here is
built or decided. **Evaluate the options, add any that are missing, and
recommend one. Don't build anything yet.**

Background: `households-members-logins.md` (the Phase 12 model) and the
*Logins* and *The admin area* sections of `CLAUDE.md`. The names below are
made up; the shapes and the numbers are real.

## The problem

Since Phase 12 the model is sound: a **household** (`principals`) is who
pays, a **member** is somebody who trains, and a **login** is an email that
signs in to a household. The admin area has a page for each household and a
page for each member. For most of the club that reads well. For one shape of
household it doesn't.

| Household | Who's in it | Household page? | Member pages |
|---|---|---|---|
| Mary Kelly | Mary pays and isn't a member. Her children Ciara and Sean are | Makes sense | Ciara, Sean |
| Niall Byrne | Niall pays and isn't a member. His daughter Orla is | Makes sense | Orla |
| Pat Doyle | Pat pays and is a member, and so is Pat's son Cian | Makes sense | Pat, Cian |
| Seamus Quinn | Seamus pays and is a member, alone | **Doesn't make sense** | Seamus |

Seamus has a household page and a member page, both about him. The household
page reads as a group of one that repeats his member page.

**The pattern: a household page earns its place when the household holds
anybody other than the person it's named after.** It doesn't when it's one
member paying for themselves. The rule is about the household, not one
member: Pat is the person the household is named after, but Cian isn't, and
he's why Pat's household page is needed.

This can be read from the data with no model change. The sync links a
household's Klubfunder login to the member the household is named after
(`planOwnLogins` in `lib/sync/own-logins.ts`). A "Seamus" household is one
whose login is linked to a member who is its only active member. It isn't a
rule to enforce, just a fact that changes when the household changes.

Live data, 28 November 2026, 219 active households:

| Shape | Households |
|---|---|
| One member who pays for themselves (Seamus) | 93 |
| One member, somebody else pays (Niall) | 63 |
| Several members, the payer isn't one (Mary) | 36 |
| Named after a member, plus others (Pat) | 25 |
| No active members | 2 |

Points already accepted as fine:

- **It changes over time.** Seamus signs up a child and his household gains
  others; the child leaves and it's one person again. The household
  underneath is the same throughout, so its history continues
- **Seamus's household still exists** whatever the screens do. It holds his
  balance, his statement and the email he signs in with
- **It relies on the name match.** Where the match fails (two members with
  one name, a typo in Klubfunder), the household looks like Niall's. That
  errs toward showing a page, never hiding one
- **Two households fit none of the shapes**: no active members, so nobody to
  name them after, but possibly a balance

## What's on each page today

**Household page** (`/admin/households/[id]`): name and contact email, its
members, **Training credit** (balance, the cash, adjustment and transfer
forms, and the statement), and for the superuser its logins, rename and
deactivate.

**Member page** (`/admin/members/[id]`): details (date of birth, gender,
Athletics NI number, their own email if they have a login of their own,
household with a link to its statement, free training, emergency contact,
safeguarding form), Access, Squads, Training history, and the danger zone.

**Households list** (`/admin/households`): every household with its balance,
sortable, plus the **Club float** and **Overdrawn** figures and filter. This
is where an admin answers "who owes money?".

## Option A: no household page for somebody who pays for themselves

Seamus drops off Households. His member page carries everything from both
pages. Mary's, Niall's and Pat's pages are unchanged.

Pat's member page then stays as it is: details plus a Household row linking
to the household for the money. Showing Pat's balance on his member page too
was considered and rejected:

- it isn't Pat's alone: Cian's sessions are paid from it
- two pages with the same cash, adjustment and transfer forms invite "which
  one did I use?". The admin area already decided once that credit isn't a
  section, a household is
- the difference between Pat and Seamus is real, and the pages should show
  it. If Seamus adds a child, his household gains a page and the money moves
  onto it

**Where it falls short: the money question.** With 93 of 219 households off
the Households list, an overdrawn Seamus disappears from the Overdrawn filter
while the float and the overdrawn count still have to include him. Every link
that points at a household today (a transfer's other household, the
statement link on member pages, Home's Admin card) would need to go to a
member page for some households and a household page for others.

## Option B: call it an account

Rename the club's word for a household to **account**, everywhere the
screens say household. Every account keeps a page, and nothing is hidden.

The trouble in Option A is the word, not the data. "Household" promises a
group of people, so a household of one repeats its member. An account of one
person is normal, as most bank accounts are, so Seamus having an account page
and a member page no longer reads as a duplicate:

| | Account page | Member page(s) |
|---|---|---|
| Mary | Mary's account, which pays for Ciara and Sean | Ciara, Sean |
| Niall | Niall's account, which pays for Orla | Orla |
| Pat | Pat's account, which pays for Pat and Cian | Pat, Cian |
| Seamus | Seamus's account, which pays for Seamus | Seamus |

Every account stays on the Accounts list, so the balance column, Overdrawn
and the float keep working as they do. It's the same arrangement as
"squads" and "households" today: the club's word in the screens, and the
schema's (`groups`, `principals`) in Postgres. No migration.

Things to check:

- **"Account" already means signing in, in everyday speech.** One account
  with several logins (two parents) is how people already think of shared
  accounts, so it may hold. But admin's **Your own account →** link uses the
  word for somebody's own members' area, and that would clash
- **It's a wording change across the screens**: the lists, breadcrumbs, the
  members' area ("Your household"), the registrar app ("the household pot",
  a household's name on a runner's line, Paid listing households),
  `CLAUDE.md`, and the docs in `roadmap/`
- **Does it fix the feeling, or only the word?** Seamus still has two pages
  about himself. Weigh whether an admin looking him up would mind
- Klubfunder's own wording, if it has one for the person who pays

Names considered and set aside: **family** (Seamus isn't one), **membership**
(each member already has a membership status), **payer** (it names a person,
so Seamus's payer page is Seamus again), **pot** or **training account**
(they cover the money, not who's in it or who signs in).

## Other options to weigh

- **Leave it.** Seamus has two pages. Cheap, and maybe only odd to the person
  who designed it
- **A and B together**: call it an account, and still fold the account page
  into the member page for somebody who pays for themselves
- **A, with Seamus still on the money list**: his row on Households (or a
  money list by another name) opens his member page. Answers the money
  question, but a list of households with people in it who aren't one
- **Something else entirely**: the member page as the front door for
  everybody, with the account or household as a section of it

## What to come back with

- Each option judged on: what an admin sees for each of the four shapes, the
  money question (Overdrawn, float, sorting by balance), every link that
  points at a household today, the members' area and the registrar app, how
  it reads at 375 × 812, and how much it changes
- Anything missing from the options above
- A recommendation, and the reasoning

---

## Evaluation (28 November 2026)

Read against the code as it stands: the household, member and Households
list pages, `pages/members/index.astro`, the registrar's components, and
`lib/credits/history.ts`.

### The test

Real households, and which pages make sense:

| Case | Shape | A page for who pays | Member page |
|---|---|---|---|
| Claire O'Donnell | Pays, isn't a member; Éabha, Aimee, Ellen are | Yes | No (for Claire) |
| Aidan McElroy | Pays, isn't a member; one child is | Yes | No (for Aidan) |
| Éabha, Aimee, Ellen | The children | On Claire's | Yes |
| Eoin | Pays, is a member, and so are others | Yes | Yes |
| Lee Price | Pays, is a member, alone | **No** | Yes |

### Why the options above don't pass

- **Lee isn't a household.** "Household" promises somebody paying for
  somebody other than themselves. A Lee household page, a Lee row on a
  Households list and a "Your household" heading on Lee's Home all describe a
  thing that doesn't exist
- **Option A** removes Lee's page but keeps the word, so Lee has to come off
  the Households list, and the money question breaks
- **Option B** has the right word but gives every account its own page, so Lee
  still has two pages about one person. The word was never the problem; the
  second page was
- **Wording tweaks** (say the shape, keep both pages) leave Lee's second page
  in place

What passes is B's word with A's pages.

### Recommendation: who pays is an account

**The club's word for `principals` is account**, everywhere the screens say
household now. It holds in both senses the club needs. It's a money account:
it holds the balance and has a statement. And it's what you sign in to, as you
sign in to a Netflix or Spotify account: one account, one or more logins. The
members' area already uses it that way ("linked to your account", "opens
straight to your account"), and so does admin's **Your own account →**.

It covers all five cases with one word:

| Case | Account | Its page |
|---|---|---|
| Claire O'Donnell | Pays for Éabha, Aimee, Ellen | Account page |
| Aidan McElroy | Pays for the one child who's a member | Account page |
| Eoin | Pays for Eoin and others | Account page |
| Lee Price | Pays for Lee | **Lee's member page** |

Same arrangement as squads today: the club's word in the screens, the
schema's (`principals`) in Postgres. No migration.

### Lee's account lives on Lee's member page

The word pulls towards an account page for everybody, and that's B again.
The rule that keeps it out: **an account whose Klubfunder login is linked to
its only active member is shown on that member's page.** One function in
`lib/`, unit tested, reading the link `planOwnLogins` already makes. Where the
name match fails, and for the two accounts with no active members, it gives an
account page, so it errs towards showing a page, never hiding one.

Lee's member page then carries the account:

- **The header** adds the balance as a figure, with Record cash as its action
  and the figure jumping to `#credit`, as on an account page
- **Training credit**: Record cash, Adjust, Transfer and the statement. It
  replaces Training history, which would otherwise list every session twice.
  The admin statement already includes sessions that cost nothing
  (`householdHistory`). The statement goes last, as the one section with no
  end
- **The danger zone keeps one Deactivate.** Stopping Lee signing in is the
  login's own control already; two Deactivates on one page would mean two
  different things
- **For the superuser, logins** beyond Lee's own, in the rare case there are
  any

At 375 × 812 the page is about as long as today's, because the statement takes
Training history's place, and Record cash is in the header where a phone
reaches it first.

When Lee adds a child, the account gets a page of its own and the money moves
onto it with its history. Lee's member page keeps its address. When the child
leaves, it moves back. That move is the right signal, because the account has
really changed from paying for one person to paying for a group.

### What each part of the site sees

**Admin**

- **The Households tab becomes Accounts**, at `/admin/accounts`, with the same
  219 rows. Each row opens the account's page, or for Lee, Lee's member page,
  and its detail line says who it pays for ("Éabha, Aimee, Ellen"; Lee's says
  "Lee"). Balance column, sorting, Overdrawn, In credit and the Club float are
  unchanged, because the rows are unchanged
- **Old addresses answer with 301s**: `/admin/households` to
  `/admin/accounts`, and a household's page to its account page, or for Lee
  to the member page's `#credit`. The same treatment `/admin/credits` already
  gets, so no bookmark or link 404s
- **Account pages** (Claire, Aidan, Eoin) are today's household pages
  relabelled: "Deactivate this account", "Each email that signs in to this
  account", "This account is inactive and cannot sign in"
- **Children's member pages** show an **Account** row linking to Claire's
  account and its statement, where the Household row is now. "Paid from the
  household's credit" becomes "Paid from the account's credit"
- **The transfer picker** says "Choose an account…" and lists the same rows
- **Home's Admin card**: "3 accounts are overdrawn" (`adminLine`)

**Members' area**

- **Claire's Home** heads the account's members with **On your account**, where it says
  Your household now. **Lee's Home** has no such heading over one row: Lee's
  details show without one
- The safeguarding line becomes "each member on your account under 18"
- The statement already says "another account" for the other side of a
  transfer

**Registrar app**

- The cash sheet's title, "Lee Price household", becomes the name alone,
  which suits every account
- "Nobody from this household signed in" on Paid becomes "Nobody on this
  account signed in"; the fallbacks "A household" and "a household" in a lost
  write's sentence become "An account" and "an account"
- Runner lines already use the name alone, and `householdNameToShow` already
  leaves Lee's name off Lee's line

**Docs**: `CLAUDE.md` (*Logins*, *The admin area*, and the registrar's notes
about the household pot) and `roadmap/` say account, with
`households-members-logins.md` keeping its history and a note on the rename.
Code identifiers (`householdHistory`, `PaidHousehold`, `householdNameToShow`)
can follow in their own time. They're not on screen, and renaming them all in
one go is churn.

### The one place the word strains

**Somebody with their own login on somebody else's account**: a teenage
registrar signing in with their own email to a parent's account. "Signs in to
their household" reads naturally; "has a login to their parent's account" is
a little odd. It's rare, since Access goes only on a login that's one
person's, and it's how family accounts work elsewhere. Their member page
already says whose login it is.

### The options against the test

| | Lee has one page | Nothing called a Lee household | Money list works | Size |
|---|---|---|---|---|
| **A** as written | Yes | No: Lee is still a household, just hidden | No: Overdrawn loses 93 | Large |
| **A, Lee on the money list** | Yes | No | Yes | Medium |
| **B: account, a page each** | No | Yes | Yes | Wide |
| **Wording only** | No | No | Yes | Small |
| **Leave it** | No | No | Yes | None |
| **Balances list, household or member** | Yes | Yes | Yes | Medium, two words for one thing |
| **Account, Lee's on Lee's member page** (recommended) | Yes | Yes | Yes | Wide but shallow |

### What it costs

- The rule and its tests
- The Training credit section and its three forms made into one component
  with one shared handler, so the member page and the account page write the
  ledger the same way. `credits/ledger.ts`, `money.ts` and `transactions.ts`
  don't change
- `/admin/accounts` and its 301s
- The member page showing the account when it's Lee-shaped
- The wording above, across admin, the members' area, the registrar and the
  docs
