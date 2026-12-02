import { useEffect, useRef, useState } from 'react';
import { coachesToOffer, fullName, type Coach } from '../../lib/training/coaches';
import { Note } from './ui';

// Who is coaching the session (migration 0041), opened from the coach line in
// the header. A sheet like the cash sheet: back closes it, Escape closes it,
// and focus comes back to the line that opened it. Each tick queues at once,
// like a sign-in, so there's nothing to save: Done only closes.
//
// Without a search it lists every coach, those who have coached this squad
// lately first, since the coaches sort among themselves who takes which
// night. The club has a handful, so a search is rarely needed. It doesn't focus the search on opening: the usual tap is a name
// already on the sheet, and a keyboard would cover it.

export function CoachSheet({
  coaches,
  tonight,
  recent,
  onToggle,
  onClose,
}: {
  coaches: readonly Coach[];
  tonight: ReadonlySet<string>;
  recent: readonly string[];
  onToggle: (coach: Coach) => void;
  onClose: () => void;
}) {
  const [term, setTerm] = useState('');
  const dialog = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    function keepFocusInside(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialog.current) return;

      const stops = [...dialog.current.querySelectorAll<HTMLElement>('input, button:not([disabled])')].filter(
        (stop) => stop.getAttribute('aria-label') !== 'Close',
      );
      const first = stops[0];
      const last = stops[stops.length - 1];
      const inside = dialog.current.contains(document.activeElement);

      if (!inside || (event.shiftKey && document.activeElement === first)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    document.addEventListener('keydown', keepFocusInside);
    return () => document.removeEventListener('keydown', keepFocusInside);
  }, [onClose]);

  const offer = coachesToOffer({ coaches, tonight, recent, term });
  const searching = term.trim() !== '';

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="coach-sheet-title"
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70"
    >
      {/* Tapping away closes it, as Done does. */}
      <button type="button" aria-label="Close" onClick={onClose} className="min-h-12 flex-1 cursor-default" />

      <div
        ref={panel}
        tabIndex={-1}
        className="max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-neutral-800 bg-black px-5 pt-5 pb-8 outline-none"
      >
        <h2 id="coach-sheet-title" className="text-xl font-bold text-white">
          Tonight's coaches
        </h2>

        {offer.tonight.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2">
            {offer.tonight.map((coach) => (
              <CoachChoice key={coach.id} coach={coach} chosen onToggle={onToggle} />
            ))}
          </ul>
        )}

        <input
          type="search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Find a coach"
          autoComplete="off"
          aria-label="Find a coach"
          className="mt-4 min-h-14 w-full rounded-xl border border-neutral-800 bg-neutral-900 px-4 text-lg text-white placeholder:text-neutral-400"
        />

        {offer.recent.length > 0 && <CoachList heading="Coached this squad lately" coaches={offer.recent} onToggle={onToggle} />}
        {offer.others.length > 0 && (
          <CoachList
            heading={offer.recent.length > 0 ? 'Other coaches' : undefined}
            coaches={offer.others}
            onToggle={onToggle}
          />
        )}
        {offer.recent.length === 0 && offer.others.length === 0 && (
          <div className="mt-4">
            <Note>
              {searching
                ? `No coach matches "${term}". Coaches are marked on the website, on their page under Members.`
                : coaches.length === 0
                  ? 'Nobody is marked as a coach yet. That’s done on the website, on their page under Members.'
                  : 'Every coach is ticked.'}
            </Note>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 min-h-14 w-full rounded-xl bg-neutral-100 text-lg font-semibold text-black active:bg-neutral-300"
        >
          Done
        </button>
      </div>
    </div>
  );
}

function CoachList({
  heading,
  coaches,
  onToggle,
}: {
  heading: string | undefined;
  coaches: readonly Coach[];
  onToggle: (coach: Coach) => void;
}) {
  return (
    <>
      {heading && <p className="mt-4 text-base text-neutral-400">{heading}</p>}
      <ul className="mt-2 flex flex-col gap-2">
        {coaches.map((coach) => (
          <CoachChoice key={coach.id} coach={coach} chosen={false} onToggle={onToggle} />
        ))}
      </ul>
    </>
  );
}

function CoachChoice({ coach, chosen, onToggle }: { coach: Coach; chosen: boolean; onToggle: (coach: Coach) => void }) {
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={chosen}
        onClick={() => onToggle(coach)}
        className={`flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 text-left text-lg active:bg-neutral-800 ${
          chosen ? 'border-amber/60 bg-amber/10 text-white' : 'border-neutral-800 bg-neutral-900 text-neutral-100'
        }`}
      >
        <span
          aria-hidden="true"
          className={`flex size-7 shrink-0 items-center justify-center rounded-md border-2 text-base font-black ${
            chosen ? 'border-amber bg-amber text-black' : 'border-neutral-600 text-transparent'
          }`}
        >
          ✓
        </span>
        <span className="min-w-0 truncate">{fullName(coach)}</span>
      </button>
    </li>
  );
}
