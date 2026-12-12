import { useId } from 'react';
import { cashLabel } from '../../lib/credits/cash-label';
import { formatBalance } from '../../lib/credits/money';
import type { Household } from '../../lib/training/night';
import { balanceTone, householdNameToShow, safeguardingWords, toneWords, type RosterMember } from '../../lib/training/usuals';

// One runner, and the whole of their state is on the row being looked at.
//
// There is no undo button anywhere in this app. A floating undo is a second
// affordance with its own timeout, pointing at a row that has already scrolled
// away. The control that did the thing is the thing that shows it, and using it
// again reverses it.
//
// Two controls, side by side and never nested: the attendance half is a
// checkbox, and the cash cell is both control and display.

export function RunnerRow({
  member,
  household,
  pricePence,
  cashPence,
  cashNote,
  isHere,
  canTakeCash = true,
  onToggle,
  onCash,
}: {
  member: RosterMember;
  household: Household | undefined;
  pricePence: number;
  /** What this runner handed over tonight, which their cash cell shows. */
  cashPence: number;
  /**
   * Money a brother or sister on the account added today, or this runner at
   * another session (rowCashNote).
   */
  cashNote?: string;
  isHere: boolean;
  /** False for an account nobody on is a member of, which can't take credit (Phase 13). */
  canTakeCash?: boolean;
  onToggle: () => void;
  onCash: () => void;
}) {
  // Somebody who trains free has no balance to watch: ∞ stands in for it, with
  // no warning colour and no cash cell, so the registrar never asks them for
  // money. A screen reader hears "trains free" instead of the symbol.
  const tone = household && !member.trainsFree ? balanceTone(household.balancePence, pricePence) : 'credit';
  const spokenTone = toneWords(tone);
  const balanceId = useId();
  const noFormWords = safeguardingWords(member);
  const noFormId = useId();
  const dueId = useId();
  const cashNoteId = useId();
  const describedBy = [household && balanceId, cashNote && cashNoteId, noFormWords && noFormId, member.membershipDue && dueId]
    .filter(Boolean)
    .join(' ');
  const name = `${member.firstName} ${member.surname}`;

  // Colour carries the warning, not the wording. A line whose words change with
  // the number is a line the registrar has to read rather than glance at.
  const tones = {
    credit: 'text-neutral-400',
    low: 'text-amber',
    overdrawn: 'text-red-400',
  };

  return (
    <li
      className={`flex items-stretch border-b border-neutral-800 ${
        isHere ? 'bg-emerald-950/60' : ''
      }`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={isHere}
        aria-label={name}
        // The label is the name alone, and a label replaces the button's
        // contents. So the balance line and the safeguarding icon describe it,
        // or a screen reader would never hear the balance, the account or
        // either warning.
        aria-describedby={describedBy || undefined}
        onClick={onToggle}
        // min-w-0 or this never shrinks: a flex item defaults to
        // min-width:auto, so a long household name holds the button at its
        // content width and pushes the cash cell out past the row's edge.
        className={`flex min-h-[76px] min-w-0 flex-1 items-center gap-3 px-4 text-left active:bg-neutral-800 ${cashNote ? 'py-2' : 'py-3'}`}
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
          {/* The surname carries the weight: finding one name among three
              hundred is the job, so the half being scanned for is the half
              that stands out. */}
          <span className="flex items-center gap-2 text-lg leading-tight">
            <span className="min-w-0 truncate">
              <span className="font-bold tracking-wide uppercase">{member.surname}</span>
              {', '}
              <span className="font-normal">{member.firstName}</span>
            </span>
            {/* Under 18 with no safeguarding form, so the registrar can remind
                them or their parent. Beside the name rather than on the
                balance line, whose colour already means money. */}
            {noFormWords && (
              <span id={noFormId} className="shrink-0 text-amber">
                <NoFormIcon />
                <span className="sr-only">{noFormWords}</span>
              </span>
            )}
            {/* A member only because of the grace period, so the registrar can
                remind them to renew before it ends. */}
            {member.membershipDue && (
              <span id={dueId} className="shrink-0 rounded border border-amber px-1 text-[11px] font-semibold tracking-wider text-amber uppercase">
                Due<span className="sr-only">: membership due</span>
              </span>
            )}
          </span>
          {household && (
            <span id={balanceId} className={`block truncate text-sm ${cashNote ? 'leading-tight' : ''} ${tones[tone]}`}>
              {member.trainsFree ? (
                <>
                  <span aria-hidden="true" className="text-base font-semibold text-neutral-200">∞</span>
                  <span className="sr-only">trains free</span>
                </>
              ) : (
                formatBalance(household.balancePence)
              )}
              {spokenTone && <span className="sr-only"> {spokenTone}</span>}
              {householdNameToShow(member, household.name) && ` · ${household.name}`}
            </span>
          )}
          {/* A sibling's money, or this runner's at another session, said in
              words rather than in the cash cell, which is this runner's at
              this session. A line of its own, with the row's padding and line
              height tightened so the row keeps its 76px. */}
          {cashNote && (
            <span id={cashNoteId} className="block truncate text-sm leading-tight text-neutral-300">
              {cashNote}
            </span>
          )}
        </span>
      </button>

      {member.trainsFree || !canTakeCash ? (
        <span aria-hidden="true" className="w-[72px] shrink-0 border-l border-neutral-800" />
      ) : (
        <button
          type="button"
          onClick={onCash}
          aria-label={
            cashPence > 0 ? `Cash from ${name}: ${cashLabel(cashPence)}` : `Take cash from ${name}`
          }
          className={`flex w-[72px] shrink-0 flex-col items-center justify-center border-l border-neutral-800 leading-none active:bg-neutral-800 ${
            cashPence > 0 ? 'bg-amber/10' : ''
          }`}
        >
          {cashPence > 0 ? (
            <>
              <span className="text-base font-bold text-amber">{cashLabel(cashPence)}</span>
              <span className="mt-1 block text-[11px] tracking-wider text-neutral-400 uppercase">
                added
              </span>
            </>
          ) : (
            <span className="text-sm text-neutral-400">+&nbsp;£</span>
          )}
        </button>
      )}
    </li>
  );
}

/** A shield with an exclamation mark: the safeguarding form is missing. */
function NoFormIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.75 4.5 5.5v6c0 4.6 3.1 8.4 7.5 9.75 4.4-1.35 7.5-5.15 7.5-9.75v-6L12 2.75Z" />
      <path d="M12 8v4.5" />
      <path d="M12 16h.01" />
    </svg>
  );
}
