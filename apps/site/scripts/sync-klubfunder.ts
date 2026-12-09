// CLI wrapper around the Klubfunder sync core. Run from the repo root with:
//   pnpm sync-klubfunder <csv-path>          # dry run, prints the plan
//   pnpm sync-klubfunder <csv-path> --apply  # executes the plan

import { config as loadEnv } from 'dotenv';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const siteRoot = resolve(scriptDir, '..');
loadEnv({ path: resolve(siteRoot, '.env') });

import { createSupabaseAdminClient } from '../src/lib/supabase/admin';
import {
  applyPlan,
  computePlan,
  describeApplyResult,
  describePlan,
  loadExistingState,
  parseKlubfunderCSV,
  planIsEmpty,
} from '../src/lib/sync/klubfunder';
import {
  applyEmergencyContactPlan,
  describeAppliedEmergencyContacts,
  describeEmergencyContactPlan,
  loadStoredContacts,
  planEmergencyContacts,
} from '../src/lib/sync/emergency-contacts';
import { applyOwnLoginPlan, describeOwnLoginPlan, planOwnLogins } from '../src/lib/sync/own-logins';
import {
  applyMembershipPlan,
  describeMembershipPlan,
  loadHeldSeasons,
  planMemberships,
} from '../src/lib/sync/memberships';
import { seasonOnSale } from '../src/lib/membership/seasons';
import {
  applyHousekeeping,
  describeHousekeeping,
  housekeepingIsEmpty,
  loadHousekeepingFacts,
  loadLapsedFormMembers,
  planHousekeeping,
  type HousekeepingPlan,
} from '../src/lib/sync/housekeeping';
import { formsToDelete } from '../src/lib/safeguarding/forms';
import { seasonsNow } from '../src/lib/safeguarding/seasons-now';
import { trainingSchedule } from '../src/data/training-schedule';
import { todayInOmagh } from '../src/lib/training/schedule';
import type { SupabaseAdminClient } from '../src/lib/supabase/admin';

// What the club keeps only for a while, and reminders (lib/sync/housekeeping.ts).
async function housekeepingFor(supabase: SupabaseAdminClient): Promise<HousekeepingPlan> {
  const now = new Date();
  const [facts, forms, seasons] = await Promise.all([
    loadHousekeepingFacts(supabase),
    loadLapsedFormMembers(supabase),
    seasonsNow(supabase, now),
  ]);
  return planHousekeeping({
    ...facts,
    lapsedForms: formsToDelete(forms, seasons),
    grace: seasons.grace,
    scheduleEnds: trainingSchedule.at(-1)!.end,
    today: todayInOmagh(now),
    now,
  });
}

interface CliArgs {
  csvPath: string;
  apply: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args = argv.slice(2);
  if (args.length === 0) {
    fail('Usage: pnpm sync-klubfunder <csv-path> [--apply]');
  }
  let csvPath: string | undefined;
  let apply = false;
  for (const a of args) {
    if (a === '--apply') apply = true;
    else if (a.startsWith('-')) fail(`Unknown flag: ${a}`);
    else if (!csvPath) csvPath = a;
    else fail(`Unexpected argument: ${a}`);
  }
  if (!csvPath) fail('Missing CSV path');
  return { csvPath: csvPath as string, apply };
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) fail(`Missing required env var: ${name} (expected in apps/site/.env)`);
  return v;
}

async function main() {
  const { csvPath, apply } = parseArgs(process.argv);

  const url = requireEnv('PUBLIC_SUPABASE_URL');
  const secretKey = requireEnv('SUPABASE_SECRET_KEY');

  // Resolve the CSV path against the directory the user invoked pnpm from
  // (pnpm sets INIT_CWD), not against this script's cwd.
  const userCwd = process.env.INIT_CWD ?? process.cwd();
  const absCsvPath = resolve(userCwd, csvPath);
  const csv = readFileSync(absCsvPath, 'utf8');
  const today = todayInOmagh(new Date());

  const supabase = createSupabaseAdminClient(url, secretKey);

  const { rows, warnings: parseWarnings } = parseKlubfunderCSV(csv);
  console.log(`Parsed ${rows.length} rows from ${absCsvPath}`);
  if (parseWarnings.length > 0) {
    console.log(`Parser warnings (${parseWarnings.length}):`);
    for (const w of parseWarnings) console.log(`  ! ${w}`);
    console.log('');
  }

  console.log('Loading existing principals and members...');
  const existing = await loadExistingState(supabase);
  console.log(
    `Existing state: ${existing.principals.length} principals, ${existing.members.length} members`,
  );
  console.log('');

  const plan = computePlan(rows, existing);
  // Surface parse warnings alongside plan warnings.
  plan.warnings = [...parseWarnings, ...plan.warnings];

  console.log(describePlan(plan));

  // Members the plan adds have no id yet, so a dry run counts contacts only
  // for members already in the database. The real run plans them again
  // after applying.
  const contactsBefore = planEmergencyContacts(rows, existing.members, await loadStoredContacts(supabase), today);
  console.log('');
  console.log(describeEmergencyContactPlan(contactsBefore));
  if (!planIsEmpty(plan)) console.log('  (plus contacts for any members added above, set once they exist)');

  // Likewise for linking a household's login to the member it's named after:
  // a household added above is linked once its members exist.
  const linksBefore = planOwnLogins(existing);
  console.log('');
  console.log(describeOwnLoginPlan(linksBefore));
  if (!planIsEmpty(plan)) console.log('  (plus any household added above that is named after one of its members)');

  // "Paid" in the export means the season on sale, stated in
  // lib/membership/seasons.ts. Moving it to a new season moves this too.
  const season = seasonOnSale();
  const membershipsBefore = planMemberships(rows, existing.members, await loadHeldSeasons(supabase), season);
  console.log('');
  console.log(describeMembershipPlan(membershipsBefore));
  if (!planIsEmpty(plan)) console.log('  (plus any members added above who have paid)');

  const housekeepingBefore = await housekeepingFor(supabase);
  console.log('');
  console.log(describeHousekeeping(housekeepingBefore));

  const contactsChange = contactsBefore.set.length > 0 || contactsBefore.clear.length > 0;
  if (
    planIsEmpty(plan) &&
    !contactsChange &&
    linksBefore.length === 0 &&
    membershipsBefore.record.length === 0 &&
    housekeepingIsEmpty(housekeepingBefore)
  ) {
    console.log('');
    console.log('Plan is empty — nothing to apply.');
    return;
  }

  if (!apply) {
    console.log('');
    console.log('Dry run. Re-run with --apply to execute the plan.');
    return;
  }

  console.log('');
  console.log('Applying...');
  const result = planIsEmpty(plan) ? undefined : await applyPlan(plan, supabase);
  if (result) {
    console.log('');
    console.log(describeApplyResult(result));
  }

  const stateNow = await loadExistingState(supabase);
  const contacts = planEmergencyContacts(rows, stateNow.members, await loadStoredContacts(supabase), today);
  const contactErrors = await applyEmergencyContactPlan(contacts, supabase);
  console.log('');
  console.log(describeAppliedEmergencyContacts(contacts));
  for (const error of contactErrors) console.log(`  ✗ ${error}`);

  const memberships = planMemberships(rows, stateNow.members, await loadHeldSeasons(supabase), season);
  const membershipErrors = await applyMembershipPlan(memberships, supabase);
  console.log('');
  console.log(`Memberships for ${season}: recorded ${membershipErrors.length > 0 ? 0 : memberships.record.length}`);
  for (const error of membershipErrors) console.log(`  ✗ ${error}`);

  const links = planOwnLogins(stateNow);
  const linkErrors = await applyOwnLoginPlan(links, supabase);
  console.log('');
  console.log(`Own logins: linked ${links.length - linkErrors.length}`);
  for (const error of linkErrors) console.log(`  ✗ ${error}`);

  // Planned again now Klubfunder's contacts are written, since writing one
  // removes a contact given at the gate already.
  const housekeeping = await housekeepingFor(supabase);
  const housekeepingErrors = await applyHousekeeping({ ...housekeeping, reminders: [] }, supabase);
  console.log('');
  console.log(describeHousekeeping({ ...housekeeping, reminders: [] }, true));
  for (const error of housekeepingErrors) console.log(`  ✗ ${error}`);

  if (
    (result && result.errors.length > 0) ||
    contactErrors.length > 0 ||
    linkErrors.length > 0 ||
    membershipErrors.length > 0 ||
    housekeepingErrors.length > 0
  ) {
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
