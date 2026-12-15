import { useEffect, useRef, useState, type FormEvent } from 'react';
import { formatClubTime } from '../../lib/training/club-time';
import type { SelectableSession } from '../../lib/training/tonight';
import {
  alreadyOnTonight,
  planTrackSquad,
  squadCalled,
  type SessionGroup,
} from '../../lib/training/track-session';
import { BigButton, Note } from './ui';
import { useHistoryLayer } from './useHistoryLayer';

// Starting a session at the track.
//
// It lives *under* tonight's list, never in place of it. A registrar who cannot
// see what is already on is a registrar who starts a second Endurance beside
// the one the other phone opened, and the evening ends up in two halves.

export function StartSession({
  groups,
  groupsUnseen,
  tonight,
  onStart,
  onStartNewSquad,
  onOpenExisting,
}: {
  groups: SessionGroup[];
  /** No signal, and this phone has never seen the squads. */
  groupsUnseen: boolean;
  tonight: SelectableSession[];
  onStart: (group: SessionGroup) => void;
  /** A squad named here, on the first night it trains (migration 0052). */
  onStartNewSquad: (squad: SessionGroup) => void;
  onOpenExisting: (session: SelectableSession) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [naming, setNaming] = useState(false);
  // The squad list is a layer the back gesture closes. Choosing from it opens a
  // session, which takes over the layer's history entry (onALayer in
  // SessionPicker), so back from that session goes straight to today's list.
  // Naming a new squad is a step inside the same layer, not a layer of its own,
  // so starting from it leaves no entry behind for back to spend.
  const closePicker = useHistoryLayer('registrarPicking', picking, () => {
    setPicking(false);
    setNaming(false);
  });

  if (groupsUnseen) {
    return <Note>A session can be started once this phone has had a signal and seen the squads.</Note>;
  }

  if (!picking) {
    return (
      <BigButton tone="outline" onClick={() => setPicking(true)}>
        Create a new session
      </BigButton>
    );
  }

  const startOrOpen = (group: SessionGroup) => {
    const alreadyOn = alreadyOnTonight(tonight, group.id)[0];
    if (alreadyOn) onOpenExisting(alreadyOn);
    else onStart(group);
  };

  if (naming || groups.length === 0) {
    return (
      <NewSquad
        groups={groups}
        tonight={tonight}
        onStartExisting={startOrOpen}
        onStartNew={onStartNewSquad}
        onBack={groups.length === 0 ? closePicker : () => setNaming(false)}
      />
    );
  }

  // A squad that's already on today says so on its own button and opens that
  // session, because the usual reason to look for it here is that the other
  // phone started it. It used to lead to a paragraph and an "Open" button for
  // a session that was already the first card on the screen. A second session
  // for the same squad is still possible, one deliberate tap further down.
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-neutral-800 bg-neutral-900/50 p-4">
      <p className="text-base font-semibold text-neutral-200">Which squad is training?</p>
      <ul className="flex flex-col gap-2">
        {groups.map((group) => {
          const alreadyOn = alreadyOnTonight(tonight, group.id)[0];
          return (
            <li key={group.id}>
              <button
                type="button"
                onClick={() => startOrOpen(group)}
                className="min-h-14 w-full rounded-xl border border-neutral-800 bg-black px-4 py-2 text-left active:bg-neutral-800"
              >
                <span className="block text-lg text-neutral-100">{group.name}</span>
                {alreadyOn && (
                  <span className="block text-sm text-amber">
                    On at {formatClubTime(alreadyOn.startsAt)} — open it
                  </span>
                )}
              </button>
              {alreadyOn && (
                <button
                  type="button"
                  onClick={() => onStart(group)}
                  className="mt-1 px-4 py-2 text-sm text-neutral-400 underline"
                >
                  Start another {group.name}
                </button>
              )}
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => setNaming(true)}
            className="min-h-14 w-full rounded-xl border border-dashed border-neutral-700 px-4 py-2 text-left text-lg text-neutral-200 active:bg-neutral-800"
          >
            A new squad…
          </button>
        </li>
      </ul>
      <BigButton tone="quiet" onClick={closePicker}>
        Cancel
      </BigButton>
    </div>
  );
}

// The first night a squad trains, before anybody has added it on the admin
// site. A name the phone already knows is offered as that squad instead, the
// way Add a new guest offers whoever is already on file.
function NewSquad({
  groups,
  tonight,
  onStartExisting,
  onStartNew,
  onBack,
}: {
  groups: SessionGroup[];
  tonight: SelectableSession[];
  onStartExisting: (group: SessionGroup) => void;
  onStartNew: (squad: SessionGroup) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    field.current?.focus();
  }, []);

  const match = squadCalled(name, groups);
  const matchOn = match && alreadyOnTonight(tonight, match.id)[0];

  const start = (event: FormEvent) => {
    event.preventDefault();
    const plan = planTrackSquad({ name, squads: groups, id: crypto.randomUUID() });
    if ('problem' in plan) {
      setProblem(plan.problem);
      return;
    }
    if ('existing' in plan) onStartExisting(plan.existing);
    else onStartNew(plan.newSquad);
  };

  const label = match
    ? matchOn
      ? `Open ${match.name}`
      : `Start ${match.name}`
    : name.trim()
      ? `Start ${name.trim().replace(/\s+/g, ' ')}`
      : 'Start the session';

  return (
    <form
      onSubmit={start}
      className="flex flex-col gap-3 rounded-xl border border-neutral-800 bg-neutral-900/50 p-4"
    >
      <label htmlFor="new-squad-name" className="text-base font-semibold text-neutral-200">
        What's the new squad called?
      </label>
      {groups.length === 0 && (
        <p className="text-base text-neutral-400">No squads have been set up yet. Name this one to start.</p>
      )}
      <input
        ref={field}
        id="new-squad-name"
        type="text"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          setProblem(null);
        }}
        placeholder="Squad name"
        autoComplete="off"
        autoCapitalize="words"
        enterKeyHint="go"
        className="min-h-14 w-full rounded-xl border border-neutral-800 bg-black px-4 text-lg text-white placeholder:text-neutral-400"
      />
      {match && (
        <p className="text-base text-amber">
          {match.name} is already a squad
          {matchOn ? `, on at ${formatClubTime(matchOn.startsAt)}` : ''}.
        </p>
      )}
      {!match && (
        <p className="text-base text-neutral-400">
          It starts now. An admin can rename it on the website.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-base text-red-300">
          {problem}
        </p>
      )}
      <BigButton submit>{label}</BigButton>
      <BigButton tone="quiet" onClick={onBack}>
        {groups.length === 0 ? 'Cancel' : 'Back to squads'}
      </BigButton>
    </form>
  );
}
