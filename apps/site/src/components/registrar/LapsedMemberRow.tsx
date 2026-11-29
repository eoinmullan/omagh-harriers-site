import { useId } from 'react';
import { cashLabel } from '../../lib/credits/cash-label';
import { formatBalance } from '../../lib/credits/money';
import type { Household } from '../../lib/training/night';
import { paysInCash, type RosterMember } from '../../lib/training/usuals';

// A lapsed member under Guests (Phase 13). They train as a guest does, on
// their own record: from the account's credit while it covers the session,
// so money they paid in isn't stranded, then in cash at the session price.
// The line under the name says which, before the tick, so the registrar knows
// whether to ask for money.

export function LapsedMemberRow({
  member,
  household,
  pricePence,
  isHere,
  cashPaidPence,
  onToggle,
}: {
  member: RosterMember;
  household: Household | undefined;
  pricePence: number;
  isHere: boolean;
  /** What they handed over tonight, if they paid in cash. */
  cashPaidPence: number | undefined;
  onToggle: () => void;
}) {
  const lineId = useId();
  const balance = household?.balancePence ?? 0;
  const howTheyPay = isHere
    ? cashPaidPence
      ? 'Paid cash'
      : pricePence > 0
        ? `Paid from credit · ${formatBalance(balance)} left`
        : 'Free session'
    : paysInCash(member, balance, pricePence)
      ? `Pays ${cashLabel(pricePence)} cash`
      : pricePence > 0
        ? `${formatBalance(balance)} credit pays tonight`
        : 'Free session';

  return (
    <li className={`flex items-stretch border-b border-neutral-800 ${isHere ? 'bg-emerald-950/60' : ''}`}>
      <button
        type="button"
        role="checkbox"
        aria-checked={isHere}
        aria-label={`${member.firstName} ${member.surname}, lapsed member`}
        aria-describedby={lineId}
        onClick={onToggle}
        className="flex min-h-[76px] min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left active:bg-neutral-800"
      >
        <span
          aria-hidden="true"
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg border-2 text-xl font-black ${
            isHere ? 'border-amber bg-amber text-black' : 'border-neutral-600 text-transparent'
          }`}
        >
          ✓
        </span>
        <span className="min-w-0">
          <span className="block truncate text-lg leading-tight">
            <span className="font-bold tracking-wide uppercase">{member.surname}</span>
            {', '}
            <span className="font-normal">{member.firstName}</span>
          </span>
          <span id={lineId} className="block truncate text-sm text-neutral-400">
            Lapsed member · {howTheyPay}
          </span>
        </span>
      </button>

      {/* Not a button: what was paid, as on a guest's row. */}
      <div
        className={`flex w-[72px] shrink-0 flex-col items-center justify-center border-l border-neutral-800 leading-none ${
          cashPaidPence ? 'bg-amber/10' : ''
        }`}
      >
        {cashPaidPence ? (
          <>
            <span className="text-base font-bold text-amber">{cashLabel(cashPaidPence)}</span>
            <span className="mt-1 block text-[11px] tracking-wider text-neutral-400 uppercase">paid</span>
          </>
        ) : null}
      </div>
    </li>
  );
}
