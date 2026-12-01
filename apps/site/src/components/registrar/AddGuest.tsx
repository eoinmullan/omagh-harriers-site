import { useEffect, useRef, useState, type FormEvent } from 'react';
import { likelyAlready, planNewGuest, type Guest, type GuestCreation } from '../../lib/training/guests';
import { Note } from './ui';

// Adding somebody nobody has seen before — and, more importantly, not adding
// somebody who is already on file. A sheet over Guests, opened by its Add a
// new guest button, like the cash sheet: it used to be a form at the foot of
// the list, drawn in a different style from the rows above it.
//
// The table deliberately has no uniqueness on names, because two genuine Jack
// Kellys would collide and a constraint violation in front of a queue is the
// exact failure this phase exists to avoid. Keeping one person from becoming
// three spellings over a season is this sheet's job instead: anyone matching
// what is being typed is offered as a tap, before Add is ever reached.
//
// Once a name is typed it asks whether they're under 18, and for an
// emergency contact: a parent or guardian's, required for a child, and
// optional for an adult (migration 0040). Emergency contacts shows it while
// they're signed in.

export function AddGuestSheet({
  guests,
  onPick,
  onAdd,
  onClose,
  problem,
}: {
  guests: Guest[];
  /** Somebody already on file was tapped instead: sign them in. */
  onPick: (guest: Guest) => void;
  /** Resolves true once the guest is added, so a failure keeps what was typed. */
  onAdd: (args: Extract<GuestCreation, { args: unknown }>['args']) => Promise<boolean>;
  onClose: () => void;
  problem: string | null;
}) {
  const [firstName, setFirstName] = useState('');
  const [surname, setSurname] = useState('');
  const [under18, setUnder18] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [ownProblem, setOwnProblem] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const firstField = useRef<HTMLInputElement>(null);

  const already = likelyAlready(guests, firstName, surname);
  const ready = firstName.trim() !== '' && surname.trim() !== '';

  // A modal dialog, as the cash sheet is: focus moves in, stays in, Escape
  // closes it, and closing puts focus back on the button that opened it.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    firstField.current?.focus();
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

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || adding) return;
    const plan = planNewGuest({ firstName, surname, under18, contactName, contactPhone });
    if ('problem' in plan) {
      setOwnProblem(plan.problem);
      return;
    }
    setOwnProblem(null);
    setAdding(true);
    await onAdd(plan.args);
    setAdding(false);
  };

  const field = 'min-h-14 w-full rounded-xl border border-neutral-800 bg-neutral-900 px-4 text-lg text-white placeholder:text-neutral-400';
  const shownProblem = ownProblem ?? problem;

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-guest-title"
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70"
    >
      {/* Tapping away closes without adding anybody. */}
      <button type="button" aria-label="Close" onClick={onClose} className="min-h-12 flex-1 cursor-default" />

      <form
        onSubmit={(event) => void add(event)}
        className="max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-neutral-800 bg-black px-5 pt-5 pb-8"
      >
        <h2 id="add-guest-title" className="text-xl font-bold text-white">
          New guest
        </h2>
        <p className="mt-0.5 text-base text-neutral-400">They're signed in as soon as they're added.</p>

        <div className="mt-4 flex flex-col gap-3">
          <div className="flex gap-2">
            <input
              ref={firstField}
              type="text"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              placeholder="First name"
              autoComplete="off"
              autoCapitalize="words"
              aria-label="Guest first name"
              className={field}
            />
            <input
              type="text"
              value={surname}
              onChange={(event) => setSurname(event.target.value)}
              placeholder="Surname"
              autoComplete="off"
              autoCapitalize="words"
              aria-label="Guest surname"
              className={field}
            />
          </div>

          {already.length > 0 && (
            <Note>
              <p className="mb-2">Already on file — tap rather than add again:</p>
              <ul className="flex flex-col gap-2">
                {already.map((guest) => (
                  <li key={guest.id}>
                    <button
                      type="button"
                      onClick={() => onPick(guest)}
                      className="min-h-12 w-full rounded-lg border border-neutral-800 bg-black px-3 text-left text-lg text-neutral-100 active:bg-neutral-800"
                    >
                      {guest.firstName} {guest.surname}
                    </button>
                  </li>
                ))}
              </ul>
            </Note>
          )}

          <label className="flex min-h-14 items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900 px-4 text-lg text-white">
            <input
              type="checkbox"
              checked={under18}
              onChange={(event) => setUnder18(event.target.checked)}
              className="size-6 accent-amber"
            />
            Under 18
          </label>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-base text-neutral-300">
              {under18 ? (
                <>
                  Parent or guardian <span className="text-neutral-400">· needed for a child</span>
                </>
              ) : (
                <>
                  Emergency contact <span className="text-neutral-400">· optional</span>
                </>
              )}
            </legend>
            <input
              type="text"
              value={contactName}
              onChange={(event) => setContactName(event.target.value)}
              placeholder="Their name"
              autoComplete="off"
              autoCapitalize="words"
              aria-label="Emergency contact's name"
              className={field}
            />
            <input
              type="tel"
              inputMode="tel"
              value={contactPhone}
              onChange={(event) => setContactPhone(event.target.value)}
              placeholder="Their phone number"
              autoComplete="off"
              aria-label="Emergency contact's phone number"
              className={field}
            />
          </fieldset>

          {shownProblem && (
            <p role="alert" className="text-base text-red-300">
              {shownProblem}
            </p>
          )}
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-14 flex-1 rounded-xl border border-neutral-800 bg-neutral-900 text-lg font-semibold text-neutral-200 active:bg-neutral-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!ready || adding}
            className="min-h-14 flex-2 rounded-xl bg-neutral-100 text-lg font-semibold text-black active:bg-neutral-300 disabled:opacity-40"
          >
            {adding ? 'Adding…' : already.length > 0 ? 'Add anyway' : 'Add guest'}
          </button>
        </div>
      </form>
    </div>
  );
}
