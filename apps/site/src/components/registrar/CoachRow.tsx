import type { Coach } from '../../lib/training/coaches';

// One coach on the Coaches list, ticked in as a runner is (migration 0041).
// The whole row is the tick: there's no money for a coach, so no cash cell
// and no balance line. One line in a runner's 76px looked bigger than a
// runner's two, so the row is shorter.
// Each tick queues at once, keyed on the session and the coach, so two
// phones ticking the same coach is one fact.

export function CoachRow({ coach, isCoaching, onToggle }: { coach: Coach; isCoaching: boolean; onToggle: () => void }) {
  return (
    <li className={`border-b border-neutral-800 ${isCoaching ? 'bg-emerald-950/60' : ''}`}>
      <button
        type="button"
        role="checkbox"
        aria-checked={isCoaching}
        aria-label={`${coach.firstName} ${coach.surname}`.trim()}
        onClick={onToggle}
        className="flex min-h-[60px] w-full min-w-0 items-center gap-3 px-4 py-2 text-left active:bg-neutral-800"
      >
        <span
          aria-hidden="true"
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg border-2 text-xl font-black ${
            isCoaching ? 'border-amber bg-amber text-black' : 'border-neutral-600 text-transparent'
          }`}
        >
          ✓
        </span>
        <span className="min-w-0 truncate text-lg leading-tight">
          <span className="font-bold tracking-wide uppercase">{coach.surname}</span>
          {coach.firstName && (
            <>
              {', '}
              <span className="font-normal">{coach.firstName}</span>
            </>
          )}
        </span>
      </button>
    </li>
  );
}
