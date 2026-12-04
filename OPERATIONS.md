# Operations

What isn't in the code: every setting that lives only in a dashboard, and what
to do when a training night goes wrong. If the Supabase project or the
Cloudflare Pages project ever had to be rebuilt, this is the list to work
through. Round 3's operational resilience review (OR3) found that none of it
was written down.

Items marked **to confirm** weren't visible from the code or the public
endpoints. Fill them in from the dashboard.

---

## When a training night goes wrong

Work down this list. The first match is almost always the cause.

| What the registrar sees | Cause | Fix |
|---|---|---|
| *"Club roles aren't reaching this app"* | The access-token hook isn't running | Supabase → Authentication → Hooks → re-enable **Customize Access Token** with `public.custom_access_token_hook`. Registrars must sign out and in again, or wait up to an hour for their token to refresh. |
| The app is blank or broken for everyone, and it worked yesterday | A bad deploy | Cloudflare → Workers & Pages → the site → **Deployments** → the last good deployment → **Rollback to this deployment**. Instant, no rebuild. Then find the bad commit. |
| *"…wasn't saved"* notices piling up, or nothing loads but the internet works | Supabase is down, or the project is **paused** | Check supabase.com/dashboard. A paused Free-plan project shows a *Restore* button. Meanwhile take the night on paper (`/admin/sessions/[id]/sheet`, printed beforehand). |
| Members say their sign-in link never arrives | Email sending (see SMTP below) | Check Supabase → Authentication → Emails → SMTP, and the email rate limit. |
| *"Sign-in can't run its security check right now"* on `/signin` | `TURNSTILE_SECRET_KEY` is missing from the Pages project, or Cloudflare's Turnstile is down | Pages → Settings → Variables and Secrets: set it for Production, then redeploy. Members already signed in aren't affected. |
| The Microsoft button has gone from the sign-in page | Its client secret's date has passed | See *Microsoft sign-in* below. Email links and Google keep working. |

**Paper is the fallback, not the record.** Whatever's written on the sheet has
to be entered in the app afterwards, or the ledger never hears about the night.

---

## Supabase dashboard

Project ref `jwjkyiushsrtuvqdtwsx`, **West EU (Ireland)**, on the **Free plan**.
There is no `supabase/config.toml`, so none of this is in the repo.

| Setting | Where | Value |
|---|---|---|
| **Access-token hook** | Authentication → Hooks → Customize Access Token (JWT) Claims | **Enabled**, Postgres function `public.custom_access_token_hook`. Defined in migrations `0003` and `0004`; registering it is manual. Without it no token carries `app_role`, RLS refuses every registrar write, and the registrar app shows *"Club roles aren't reaching this app"*. Since `0026` it also adds `emergency_contacts`, which gates the Emergency contacts section; without the hook nobody can open it, and phones keep their copy rather than deleting it. Since `0028` it reads `logins`, not `principals`, and adds `registrar`, the Registration flag. |
| **New sign-ups** | Authentication → Sign In / Providers | **Off**. Confirmed: `disable_signup: true`. Only the Klubfunder sync and the admin area create logins. |
| **Email provider** | Authentication → Sign In / Providers → Email | **On** (magic links). Confirmed. |
| **Magic link email template** | Authentication → Emails → Templates → Magic Link | **Set** on 27 November 2026. It must show the code, `{{ .Token }}`, as well as the link. `/signin` and the registrar app both ask for the code, so without it they ask for something the email doesn't contain. The template is `supabase/templates/magic-link.html`; see *The sign-in email* below. |
| **Email OTP length** | Authentication → Sign In / Providers → Email | **6.** Set on 27 November 2026; it was 8 before. `SIGN_IN_CODE_LENGTH` in `lib/auth/sign-in-code.ts` must match it, because the screens say how many digits to type and refuse any other length. |
| **Email OTP expiration** | Authentication → Sign In / Providers → Email | **3600 seconds.** Confirmed 4 December 2026. It covers the link and the code alike, and the email says *60 minutes*. Don't raise it: the longer a code lives, the longer it can be guessed at. |
| **Token verification rate limit** | Authentication → Rate Limits | **Checked** on 4 December 2026: at the default or lower. It limits how many codes one IP address can try. Leave it at the default or lower. See *The sign-in email* below for why this matters. |
| **SMTP** | Authentication → Emails → SMTP Settings | **Resend.** Confirmed by the user on 20 November 2026. Supabase's built-in sender only delivers to the project's team members, a few an hour, so a custom provider is required (OR1). |
| **Email rate limit** | Authentication → Rate Limits | **To confirm.** Raise it to match the SMTP provider once one is set. |
| **Site URL** | Authentication → URL Configuration | **To confirm.** Should be `https://omaghharriers.com`. |
| **Redirect URLs** | Authentication → URL Configuration | **To confirm.** Must allow `https://omaghharriers.com/signin/callback` and, for local development, `http://localhost:4321/signin/callback`. Both sign-in paths in `signin.astro` return there. |
| **Google** | Authentication → Sign In / Providers → Google | **On**. Confirmed. The client ID and secret come from the Google Cloud console. |
| **Microsoft (Azure)** | Authentication → Sign In / Providers → Azure | **On**. Confirmed. The client ID and secret come from the Azure portal. The secret expires; see below. |
| **Token lifetime** | Authentication → Sessions / JWT | **To confirm.** The app assumes the default, one hour, refreshed automatically. |
| **Realtime** | Project Settings → Realtime | **On**, the default. The registrar app and the admin site send an empty "something changed" message on a Broadcast channel when a change lands, so the phones refresh within about a second. No table needs adding to the Realtime publication. If Realtime is off, nothing breaks: phones fall back to their once-a-minute refresh. |

**The Free plan pauses a project after a week without activity**, and doesn't
include the backups a paid plan does. That's accepted for now (OR5): while
the club trains, there's activity every week. **Reconsider before a long
quiet spell, such as the summer**, or add a weekly keep-alive request. An
occasional CSV export of `credit_transactions`, kept by the treasurer, is the
backup that doesn't depend on the plan.

### The sign-in email

One email carries both the link and the code. The link is for whoever is
reading their email on the device they're signing in on. The code is for
everybody else, and above all for an iPhone home-screen app, which the link
can't reach because it opens Safari. Supabase issues one token per email,
so **using either spends both**. The email doesn't explain that. The app's
refusal does.

The template is kept in the repo, `supabase/templates/magic-link.html`:
the club's existing design, with the code under the button. Paste the
whole file as the Magic Link template's body. The subject can stay as it is.
**Change the file first and paste it again**, so the repo and the dashboard
don't drift. The email says both expire in 60 minutes, so a change to the
OTP expiration means a change to the file as well.

**Guessing a code.** Showing the code adds no exposure. Every
magic link email already has a code behind it, whether the template shows it or
not, and Supabase's `/verify` endpoint accepts it from anyone holding the
public key. So a limit of our own in the site would stop nothing: a guesser
calls Supabase directly. What protects a code is Supabase's: 6 digits (a
million codes), its lifetime, a new email replacing the last code, and the
per-IP token verification rate limit. With 6 digits those last two carry the
weight, so don't lengthen the lifetime or raise that limit.

---

## Cloudflare Pages

| Setting | Value |
|---|---|
| **Production branch** | `main`. Every push to `main` deploys. |
| **Build command** | `pnpm build:deploy`. It runs the typecheck and the tests before the build, the same checks as CI, so a failing check fails the Pages build and the previous deployment stays live (OR4). The steps are in `apps/site/package.json`, so changing them is a commit, not a dashboard edit. |
| **Root directory** | `apps/site`. The build command runs there, so the script has to live in the site's `package.json`, not the workspace root's. |
| **Environment variables** | `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (see *Card top-ups*). The secret key is the service role's. If it's ever rotated in Supabase, update it here and redeploy. **`TURNSTILE_SECRET_KEY` must be set as an encrypted variable for Production.** Since the Phase 9 security review (S9-1) sign-in refuses every request without it: *"Sign-in can't run its security check right now"*, and `[signin] TURNSTILE_SECRET_KEY is not set` in the Pages function logs. Before that fix the live site had been skipping the check. |

**Rollback:** Deployments → a previous deployment → *Rollback to this
deployment*. Every deployment is kept, so it's immediate. Use it before
debugging.

The registrar app at `/registrar/` is part of the same deployment as the
website, so **any deploy, including a change to training times, redeploys
it.** Its service worker fetches pages from the network first, so a bad
deploy reaches every phone that's online straight away. A rollback reaches
them the same way.

---

## Card top-ups (Stripe)

Members top up training credit by card on `/members/topup`, through Stripe
Checkout. The site only asks Stripe for a Checkout page and listens for its
webhook; the card details never reach it.

- **The account is shared with Klubfunder.** The club's Stripe account is the
  Standard account Klubfunder takes membership payments through
  (`acct_1Fk5E3KoJr6vuBOT`, under Stripe Account in Klubfunder). Top-ups and
  membership fees land in one balance and one payout; the treasurer tells them
  apart by the top-up's metadata (`principal_id`). **Never change or remove
  Klubfunder's keys, webhooks or connection**, or membership payments break.
  Only add our own
- **Access.** Each person gets their own login: the owner or an administrator
  adds them under Settings → Team and security. Developer is enough to manage
  the key and the webhook. Never share a login
- **Keys.** `STRIPE_SECRET_KEY` (a restricted key with write access to
  Checkout Sessions, not the full secret key, since the account holds
  membership money too) and `STRIPE_WEBHOOK_SECRET`, both as
  encrypted Production variables in Pages. Without the first the page says card
  payments aren't switched on. Without the second the webhook answers 500 and
  Stripe keeps retrying for three days, so setting it late loses nothing
- **Webhook.** Stripe dashboard → Developers → Webhooks: endpoint
  `https://<site>/api/stripe/webhook`, events `checkout.session.completed` and
  `checkout.session.async_payment_succeeded`. Its signing secret is
  `STRIPE_WEBHOOK_SECRET`
- **A payment that isn't on somebody's balance.** Find it in Stripe → Payments;
  its metadata names the account (`principal_id`). Then Developers → Webhooks →
  the endpoint's failed deliveries: resend it. A resend can't record a payment
  twice (the ledger key is the Checkout session). A payment with no account in
  its metadata wasn't made on the site (a Klubfunder membership, or one made in
  the dashboard) and is ignored: the webhook answers `Ignored: no account in
  metadata`
- **Testing.** Any Stripe account's test keys work in `apps/site/.env`. Run
  `stripe listen --forward-to localhost:4321/api/stripe/webhook` and use the
  `whsec_` it prints. Card `4242 4242 4242 4242`, any future date and CVC.
  Test-mode top-ups land in whichever database `.env` points at, so use a ZZ
  test account

## Applying a migration

Migrations in `supabase/migrations/` are applied to the live project with the
Supabase CLI, **before the code that needs them is pushed**. A push deploys
straight away, and code that calls a function or column the database doesn't
have yet has its writes refused.

```sh
supabase link --project-ref jwjkyiushsrtuvqdtwsx   # once per machine; state in supabase/.temp/
supabase db push --linked --dry-run                # lists what would be applied
supabase db push --linked
pnpm --filter @omagh/site supabase:types
pnpm --filter @omagh/site typecheck
```

`db push` applies whatever isn't in the project's migration history. A
migration run by hand in the SQL Editor isn't recorded there, and the next
push tries it again. Record it instead:
`supabase migration repair --status applied <number>`. `0023` was run that
way and repaired; the history matches the folder through `0024`.

---

## Test data, and clearing it before go-live

Three SQL scripts in `supabase/scripts/`, run in the Supabase **SQL Editor**.
They aren't migrations, because they must never run against a fresh database.
Nothing else can run them: the ledger's append-only trigger refuses every
DELETE, the service-role key included.

| Script | What it does |
|---|---|
| `remove-zz-test-data.sql` | Removes the ZZ test records (squads, sessions, an account and its member and login, guests whose surname starts `ZZ-` with their contacts, associates named "ZZ …" or with a `ZZ-` surname with their coaching) and every sign-in, ledger row, Emergency contacts opening and session coach that hangs off them. Switches the two guarding triggers off inside its own transaction and back on before it ends. |
| `clear-training-data.sql` | **Once, at go-live.** Clears every session, sign-in, guest and ledger row, so every balance starts at £0.00. With the guests go their contacts, any contact a linked guest brought to a member, and the *Was a guest* date on members; with the sessions, who coached them. Also removes whoever Klubfunder no longer lists: accounts the sync has stopped, members it has deactivated, and their stopped logins and sign-ins, with each member's form, contacts and seasons. Keeps everything else: accounts, members, associates, coaches, logins, roles, squads and squad places. Irreversible once committed, short of restoring a backup. |
| `clear-safeguarding-test-data.sql` | **Once, just before the safeguarding form goes live.** Clears every safeguarding form with the contacts and details it gave, every Emergency contacts opening and every admin view of a form, all of which are test data until then. Keeps Klubfunder's contacts. Never run it after go-live: the forms are then real and the logs are what makes looking at them accountable. |

All are dry runs as written: they make every change, then stop with an error
listing what they changed, and the error undoes it all. The SQL Editor shows
only the last result, which is why the counts come back as an error. To run
one for real, uncomment its `SET LOCAL omagh.confirm` line.

Each was tested against a local copy of the schema, built from the
migrations, before it was run live.

---

## Membership seasons, once a year

A membership belongs to a season (`CLAUDE.md`, *Membership by season*). When
the secretary opens next year's registration on Klubfunder:

1. Add the new season to `SEASONS` in `apps/site/src/lib/membership/seasons.ts`
   and push. The registration button on the home and About pages moves to it,
   and from then on the sync records Paid rows for it.
2. On `/admin/settings`, under *Membership*, set its grace period: the last day last season's
   members stay members.
3. Export from Klubfunder **after** step 1 and run the sync, dry run first. An
   export taken before the new season went on sale says Paid for last season,
   and the dry run warns when it looks like one.

Members who haven't renewed see the new season as due on Home until grace
ends, and are lapsed the day after.

Safeguarding forms follow the same seasons. From step 1, Home asks each
account for the new season's form; last season's still counts until grace
ends. Then:

4. **After the grace period ends**, the next Klubfunder sync deletes every
   form whose season is over, with the emergency contacts those forms gave
   (Klubfunder's stay). Its dry run says how many. This is the club's
   retention rule for the forms: a child who doesn't re-register has their
   form deleted. To do it at once, open `/admin/settings` and, under
   *Safeguarding form*, *Forms from lapsed seasons*, press **Delete**. The
   count there says how many are waiting.

---

## Housekeeping, every sync

Nothing on the site runs on a schedule, so the Klubfunder sync does what has
to happen every so often (`CLAUDE.md`, *Klubfunder sync*). Run it every few
weeks, even with no change in Klubfunder, and read the dry run's
**Housekeeping** and **Reminders** lines:

- guests not seen for a year, anonymised: the contact deleted and the name
  replaced, their nights and cash kept
- a contact a member gave at the gate, removed once a form or Klubfunder
  gives one
- safeguarding forms from lapsed seasons, deleted (step 4 above)
- members two years past their membership, anonymised, and accounts once
  every member on them is, with their sign-ins deleted. An account with money
  on it is listed under **Kept for the money on them**: hand the credit back
  or write the debt off with an adjustment, and the next sync removes it
- a reminder when the training times run out within two weeks, and when
  Microsoft sign-in's secret is within 60 days of expiring

### A request to delete somebody's information

The privacy notice promises a reply within a month.

1. Take them out of Klubfunder, or the next sync adds them back as somebody
   new. A season paid in Klubfunder can't be taken away here, so somebody
   still in good standing can't be removed until it lapses
2. If anybody else on their account is staying, nothing more is needed for
   the account. If not, settle its balance first: credit handed back, or a
   debt written off with an adjustment
3. On their page in admin, **Remove personal details** (superuser). The
   account goes with them if nobody else is on it and nothing's owed
4. Reply to say it's done. Their nights and payments are kept without their
   name, as the notice says

---

## Microsoft sign-in

Azure caps an OAuth client secret at 24 months. The date it expires is
`MICROSOFT_CLIENT_SECRET_EXPIRES_ON` in
`apps/site/src/lib/auth/microsoft-oauth.ts`: currently **16 November 2028**.
On that date the button withdraws itself, so nobody is locked out.

**A test starts failing 60 days before.** `microsoft-oauth.test.ts` checks
how long is left, so the first push or CI run in that window fails with
these steps:

1. Azure portal → App registrations → the club's app → Certificates & secrets
   → **New client secret**.
2. Supabase → Authentication → Sign In / Providers → Azure → paste the new
   secret.
3. Move `MICROSOFT_CLIENT_SECRET_EXPIRES_ON` to the new secret's expiry date,
   and push.
