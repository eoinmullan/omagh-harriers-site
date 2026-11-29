// The membership seasons the club has sold, oldest first. The last is the
// one on sale: what Klubfunder's "paid" means at the next sync, and what the
// registration button on the home and About pages offers.
//
// It's stated rather than worked out from the date, because a season goes on
// sale when the secretary opens registration, not on a set day. Adding next
// year's season is one commit that moves the button and the sync together.
// Its grace period is set on /admin/membership.

export const SEASONS: readonly number[] = [2026, 2027];

export const MEMBERSHIP_URL = 'https://hub.klubfunder.com/OmaghHarriersAC/membership/membership-payment';

export function seasonOnSale(seasons: readonly number[] = SEASONS): number {
  return seasons[seasons.length - 1];
}
