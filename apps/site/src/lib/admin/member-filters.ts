import type { Holds } from '../auth/roles';
import type { Standing } from '../membership/standing';

// The Members list's three filter menus (2 December 2026): Who somebody is,
// what Role they've been given, and their Status right now. Each menu is one
// choice at a time, and the three narrow the list together. A row carries a
// tag for everything it is, and a menu's choice is one of those tags
// (list-filter.ts). Status lists only the half of each fact worth finding,
// except membership, where who has paid for the season on sale is asked as
// often as who hasn't.

export interface MenuOption {
  tag: string;
  label: string;
  /** What the tile says once it's chosen, when the label is too long for a tile a third of a phone wide. */
  short?: string;
}

export interface FilterMenu {
  group: 'who' | 'role' | 'status';
  label: string;
  /** What the menu shows with nothing chosen. */
  anyLabel: string;
  options: MenuOption[];
}

export const WHO: FilterMenu = {
  group: 'who',
  label: 'Who',
  anyLabel: 'Everyone',
  options: [
    { tag: 'member', label: 'Members' },
    { tag: 'junior', label: 'Juniors' },
    { tag: 'adult', label: 'Adults' },
    { tag: 'associate', label: 'Associates' },
    { tag: 'guest', label: 'Guests' },
    { tag: 'left', label: 'Left the club' },
  ],
};

const ROLE_OPTIONS: MenuOption[] = [
  { tag: 'any-role', label: 'Any role' },
  { tag: 'coach', label: 'Coach' },
  { tag: 'registrar', label: 'Registration' },
  { tag: 'emergency', label: 'Emergency contacts', short: 'Emergency' },
  { tag: 'admin', label: 'Admin' },
  { tag: 'superuser', label: 'Superuser' },
  { tag: 'trains-free', label: 'Trains free' },
];

/** Superuser is listed only for a superuser, as everywhere else (shownRole). */
export function roleMenu(viewerIsSuperuser: boolean): FilterMenu {
  return {
    group: 'role',
    label: 'Role',
    anyLabel: 'Any',
    options: ROLE_OPTIONS.filter((option) => viewerIsSuperuser || option.tag !== 'superuser'),
  };
}

export const STATUS: FilterMenu = {
  group: 'status',
  label: 'Status',
  anyLabel: 'Any',
  options: [
    { tag: 'paid-up', label: 'Paid up' },
    { tag: 'renewal-due', label: 'Renewal due' },
    { tag: 'lapsed', label: 'Lapsed' },
    { tag: 'no-safeguarding-form', label: 'No safeguarding form', short: 'No form' },
    { tag: 'no-emergency-contact', label: 'No emergency contact', short: 'No contact' },
    { tag: 'in-squad', label: 'In a squad' },
    { tag: 'trained-recently', label: 'Trained lately' },
    { tag: 'new-this-season', label: 'New this season' },
  ],
};

/** The Role tags a login's access gives. An admin menu choice includes superusers. */
export function roleTagsOf(holds: Holds | null, coaches: boolean): string[] {
  const tags = [
    coaches && 'coach',
    holds?.registersRunners && 'registrar',
    holds?.opensEmergencyContacts && 'emergency',
    (holds?.role === 'admin' || holds?.role === 'superuser') && 'admin',
    holds?.role === 'superuser' && 'superuser',
  ].filter((tag): tag is string => Boolean(tag));
  return tags.length > 0 ? [...tags, 'any-role'] : [];
}

/** Whether somebody's first membership is the season on sale. */
export function isNewThisSeason(seasons: readonly number[], onSale: number): boolean {
  return seasons.length > 0 && seasons.every((season) => season >= onSale);
}

export function memberTags(member: {
  isActive: boolean;
  isJunior: boolean;
  standing: Standing;
  holds: Holds | null;
  coaches: boolean;
  trainsFree: boolean;
  inSquad: boolean;
  trainedRecently: boolean;
  needsAForm: boolean;
  hasEmergencyContact: boolean;
  newThisSeason: boolean;
}): string[] {
  // Somebody who has left is only that: no filter but Left the club turns
  // them up, so each figure counts only who is still here. The page lists
  // them only once searched for or once Left the club is chosen, so
  // Everyone is everyone still at the club (revealedBy in list-filter.ts).
  if (!member.isActive) return ['left'];
  return [
    'member',
    member.isJunior ? 'junior' : 'adult',
    ...roleTagsOf(member.holds, member.coaches),
    member.trainsFree && 'trains-free',
    member.standing.kind === 'member' && 'paid-up',
    member.standing.kind === 'due' && 'renewal-due',
    member.standing.kind === 'lapsed' && 'lapsed',
    member.needsAForm && 'no-safeguarding-form',
    !member.hasEmergencyContact && 'no-emergency-contact',
    member.inSquad && 'in-squad',
    member.trainedRecently && 'trained-recently',
    member.newThisSeason && 'new-this-season',
  ].filter((tag): tag is string => Boolean(tag));
}

export function associateTags(associate: { isActive: boolean; holds: Holds | null; coaches: boolean }): string[] {
  if (!associate.isActive) return ['left'];
  return ['associate', ...roleTagsOf(associate.holds, associate.coaches)];
}

export function guestTags(guest: { under18: boolean; hasEmergencyContact: boolean; trainedRecently: boolean }): string[] {
  return [
    'guest',
    guest.under18 ? 'junior' : 'adult',
    !guest.hasEmergencyContact && 'no-emergency-contact',
    guest.trainedRecently && 'trained-recently',
  ].filter((tag): tag is string => Boolean(tag));
}
