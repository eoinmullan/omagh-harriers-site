# Omagh Harriers AC — Website

[omaghharriers.com](https://omaghharriers.com) — the club website, the
members' area, the admin area and the registrar app used at training.

## Stack

- **Framework**: Astro 5, server-rendered (`@astrojs/cloudflare`), Tailwind v4
- **Hosting**: Cloudflare Pages; every push to `main` deploys
- **Auth & DB**: Supabase (Postgres with RLS, magic link, Google and Microsoft sign-in)
- **The club app, "Harriers"**: the same site installed from an icon, with four sections: Home and Admin (server-drawn), Registration and Emergency contacts (React islands that open offline, with a write queue and a service worker each)
- **Tests**: Vitest, beside the modules they test
- **Monorepo**: pnpm workspace with one app, `apps/site`

## Getting started

```sh
pnpm install
cp apps/site/.env.example apps/site/.env   # then fill in the Supabase keys
pnpm dev                                   # localhost:4321
```

Turnstile keys are optional in development; without them the sign-in check is skipped.

## Commands

Run from the repo root.

| Command | What it does |
| :--- | :--- |
| `pnpm dev` | Dev server at `localhost:4321` |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm typecheck` | `astro check`, including the hand-written database types against the schema |
| `pnpm build` | Production build |
| `pnpm sync-klubfunder <csv> [--apply]` | Reconcile members from a Klubfunder export (dry run without `--apply`) |
| `pnpm --filter @omagh/site supabase:types` | Regenerate `generated-types.ts` after a migration |

Don't run a build while the dev server is up: they share Vite's dependency
cache, and the dev server starts serving blank pages. Restart it if that
happens.

## Where things are

| Path | What |
| :--- | :--- |
| `apps/site/src/pages/` | Routes: the public site, `members/`, `admin/`, `registrar/`, `signin/` |
| `apps/site/src/lib/` | Every rule, unit tested without a database: `credits/`, `training/`, `membership/`, `safeguarding/`, `emergency/`, `app/`, `reports/`, `auth/`, `sync/`, `http/`, `supabase/`, `admin/`, `stripe/`, and `testing/` for a fake service-role client |
| `apps/site/src/layouts/` | `Layout.astro` for the site, members' area and admin; `OfflineSectionLayout.astro` for Registration and Emergency contacts; `AdminLayout.astro` |
| `apps/site/src/components/registrar/`, `emergency/` | The two offline sections' React islands |
| `apps/site/src/components/app/` | The section switcher, bar and sheet shared by all four sections |
| `apps/site/src/data/training-schedule.ts` | Published training times |
| `apps/site/public/app/` | The club app's manifest, icons and launch page worker |
| `apps/site/public/registrar/`, `emergency/` | Each offline section's service worker (and the registrar's old manifest, for icons installed before the club app) |
| `apps/site/scripts/` | The Klubfunder sync CLI, which also does the club's housekeeping (`lib/sync/housekeeping.ts`) |
| `supabase/migrations/` | The schema, as numbered migrations |
| `supabase/scripts/` | One-off SQL: removing test data, clearing it at go-live |
| `roadmap/` | The plan, and every review in `roadmap/reviews/` |

## Docs

- **`CLAUDE.md`** — why things are the way they are: the registrar app, the ledger, roles, RLS, and the traps
- **`OPERATIONS.md`** — every dashboard setting, applying a migration, what to do when a training night goes wrong
- **`roadmap/members_area_implementation_plan.md`** — what's built, phase by phase

## WIP feature flag

Anything marked `data-wip` (today the nav's About and Members' area links, and Home's Top up by card) is hidden in production while in progress, and visible in dev automatically.

To toggle in a production or staging environment, open the browser console and call:

```js
wipNav.enable()   // show work in progress (persists across reloads)
wipNav.disable()  // hide them
wipNav.reset()    // revert to the build-time default
```

The flag has no effect on the pages themselves — direct URLs always work regardless.
