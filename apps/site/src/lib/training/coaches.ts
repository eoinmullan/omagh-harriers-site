import { matchesName, type SearchableName } from './names';

// Coaches (migration 0041): members and associates marked as coaching, and
// who coached each session. The coaches sort among themselves who takes
// which night, so a session's coaches are recorded on the night, mostly by
// the registrar, and nothing is set in advance.

/** How far back a coach counts as one of a squad's recent coaches: the Usuals' window. */
export const RECENT_COACH_DAYS = 8 * 7;

export interface Coach extends SearchableName {
  id: string;
}

/** The select that reads a coach with the member or associate it names. */
export const COACH_NAMES = 'id, member:member_id(first_name, surname, is_active), associate:associate_id(name, is_active)' as const;

/** A coach row with the member or associate it names, as PostgREST embeds them. */
export interface CoachNamed {
  id: string;
  member: { first_name: string; surname: string; is_active: boolean } | null;
  associate: { name: string; is_active: boolean } | null;
}

/**
 * Whether a coach can still be chosen: a member the Klubfunder sync hasn't
 * deactivated, or an associate still on the list. The sync leaves coaching
 * alone, so a member who leaves keeps their coach row, and comes back to the
 * lists if they rejoin.
 */
export function isStillWithTheClub(row: CoachNamed): boolean {
  return row.member?.is_active ?? row.associate?.is_active ?? false;
}

/** Every coach who can be chosen, by surname. */
export function coachesToChoose(rows: readonly CoachNamed[]): Coach[] {
  return rows.filter(isStillWithTheClub).map(coachFrom).sort(bySurname);
}

/**
 * A coach with a first name and surname, so they sort and search as members
 * do. An associate's name is one line, so its last word is taken as the
 * surname.
 */
export function coachFrom(row: CoachNamed): Coach {
  if (row.member) return { id: row.id, firstName: row.member.first_name, surname: row.member.surname };
  const words = (row.associate?.name ?? '').trim().split(/\s+/);
  return { id: row.id, firstName: words.slice(0, -1).join(' '), surname: words.at(-1) ?? '' };
}

export function fullName(coach: SearchableName): string {
  return [coach.firstName, coach.surname].filter(Boolean).join(' ');
}

export function bySurname(a: SearchableName, b: SearchableName): number {
  return a.surname.localeCompare(b.surname, 'en-GB') || a.firstName.localeCompare(b.firstName, 'en-GB');
}

/**
 * A squad's recent coaches, most recent first, each once: who the sheet
 * offers before anybody searches.
 */
export function recentCoaches(rows: readonly { coachId: string; startsAt: string }[]): string[] {
  const latest = new Map<string, string>();
  for (const row of rows) {
    const seen = latest.get(row.coachId);
    if (!seen || row.startsAt > seen) latest.set(row.coachId, row.startsAt);
  }
  return [...latest.entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([id]) => id);
}

export interface CoachesToOffer {
  /** Ticked for this session, by surname. */
  tonight: Coach[];
  /** The squad's recent coaches not ticked, most recent first. Left out while searching. */
  recent: Coach[];
  /** Every other coach by surname, or, while searching, every coach the search matches. */
  others: Coach[];
}

/**
 * What the coach sheet lists. Tonight's coaches always stay in view, so one
 * can be unticked mid-search. Without a search, the squad's recent coaches
 * come first and every other coach follows: the club has a handful, so the
 * whole list stays short. A search narrows it to the coaches it matches.
 */
export function coachesToOffer(options: {
  coaches: readonly Coach[];
  tonight: ReadonlySet<string>;
  recent: readonly string[];
  term: string;
}): CoachesToOffer {
  const byId = new Map(options.coaches.map((coach) => [coach.id, coach]));
  const tonight = [...options.tonight].flatMap((id) => byId.get(id) ?? []).sort(bySurname);
  const untickedBySurname = options.coaches.filter((coach) => !options.tonight.has(coach.id)).sort(bySurname);

  if (options.term.trim()) {
    return { tonight, recent: [], others: untickedBySurname.filter((coach) => matchesName(coach, options.term)) };
  }

  const recent = options.recent.flatMap((id) => (options.tonight.has(id) ? [] : (byId.get(id) ?? [])));
  const recentIds = new Set(recent.map((coach) => coach.id));
  return { tonight, recent, others: untickedBySurname.filter((coach) => !recentIds.has(coach.id)) };
}

/**
 * The header's coach line: the one name, or the first and how many more,
 * since the line has one row's width. Undefined when nobody is recorded.
 */
export function describeCoaches(coaches: readonly SearchableName[]): string | undefined {
  const [first, ...rest] = [...coaches].sort(bySurname);
  if (!first) return undefined;
  return rest.length === 0 ? fullName(first) : `${fullName(first)} +${rest.length}`;
}

/** Every name, for a screen reader and for the admin screens. */
export function listCoaches(coaches: readonly SearchableName[]): string {
  const names = [...coaches].sort(bySurname).map(fullName);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export type CoachChoice = { isCoach: boolean; success: string } | { problem: string };

/** An admin marking somebody as a coach, or no longer one. */
export function planCoach(form: { coach: string; name: string }): CoachChoice {
  if (form.coach === 'yes') return { isCoach: true, success: `${form.name} is a coach.` };
  if (form.coach === 'no') return { isCoach: false, success: `${form.name} is no longer a coach.` };
  return { problem: 'Choose whether they coach.' };
}

export interface CoachChanges {
  add: string[];
  remove: string[];
}

/**
 * The rows to write when an admin sets a session's coaches: the ticked boxes
 * against what's recorded. Anything ticked that isn't a coach is ignored, as
 * a coach taken away while the form was open would be.
 */
export function sessionCoachChanges(options: {
  recorded: readonly string[];
  chosen: readonly string[];
  coaches: ReadonlySet<string>;
}): CoachChanges {
  const chosen = new Set(options.chosen.filter((id) => options.coaches.has(id)));
  const recorded = new Set(options.recorded);
  return {
    add: [...chosen].filter((id) => !recorded.has(id)),
    remove: [...recorded].filter((id) => !chosen.has(id)),
  };
}

/** What an admin is told once a session's coaches are saved. */
export function describeCoachChanges(changes: CoachChanges): string {
  if (changes.add.length === 0 && changes.remove.length === 0) return 'No change to the coaches.';
  return 'Coaches saved.';
}
