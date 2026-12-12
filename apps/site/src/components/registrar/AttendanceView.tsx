import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cashLabel } from '../../lib/credits/cash-label';
import { clubDayKey, formatClubDate, formatClubTime } from '../../lib/training/club-time';
import {
  cashTonight,
  moneyCollected,
  planCashChange,
  runnersWhoPaid,
  type CashRow,
} from '../../lib/training/cash';
import { siblingCashNote, type CashElsewhere } from '../../lib/training/sibling-cash';
import {
  householdNameToShow,
  lapsedMatches,
  paysInCash,
  priceFor,
  rosterToShow,
  usualsFor,
  type RosterMember,
  type NightView,
} from '../../lib/training/usuals';
import { describeLostWrite, type Names } from '../../lib/training/lost-write';
import { createSupabaseBrowserClient } from '../../lib/supabase/browser';
import { everyRow } from '../../lib/supabase/every-row';
import type { Database } from '../../lib/supabase/types';
import { QUESTIONS_VERSION } from '../../lib/safeguarding/questions';
import { moneyCaveat, syncStatus } from '../../lib/training/queue';
import { safeToRefresh, WATCH_INTERVAL_MS } from '../../lib/training/watching';
import { sessionChannel } from '../../lib/training/nudge';
import { listenForNudges } from './nudges';
import { LATEST_NIGHT_KEY, loadSnapshot, newSessionParts, nightKey, saveSnapshot, squadNightKey } from '../../lib/training/snapshot';
import { standingsOf, NEVER_A_MEMBER } from '../../lib/membership/read';
import type { Standing } from '../../lib/membership/standing';
import type { Outbox } from './useWriteQueue';
import {
  flip,
  headcount as countHere,
  type Household,
  type NightState,
} from '../../lib/training/night';
import { guestsFound, guestsTab, guestsToShow, type Guest } from '../../lib/training/guests';
import { clubDayWindow, type SelectableSession } from '../../lib/training/tonight';
import {
  COACH_NAMES,
  coachesNamed,
  coachesToChoose,
  describeCoaches,
  everyCoachOnce,
  listCoaches,
  recentCoaches,
  RECENT_COACH_DAYS,
  toggleCoachTonight,
  tonightsCoachesFrom,
  type Coach,
} from '../../lib/training/coaches';
import { AddGuestSheet } from './AddGuest';
import { CoachSheet } from './CoachSheet';
import { CashSheet } from './CashSheet';
import { GuestRow } from './GuestRow';
import { LapsedMemberRow } from './LapsedMemberRow';
import { RunnerRow } from './RunnerRow';
import { SyncStatus } from './SyncStatus';
import { useHistoryLayer } from './useHistoryLayer';
import { BigButton, Note, Problem, Screen } from './ui';

// The night itself: who is expected, who is here, and what each tick costs.
//
// Every decision about which rows to draw lives in `lib/training/usuals.ts`.
// What is left here is loading, the tick, and keeping the screen honest while a
// write is in flight.

interface Loaded extends NightState {
  members: RosterMember[];
  inGroup: string[];
  attendedBefore: string[];
  /** Every cash row against this session, which is what each cell reads. */
  cash: CashRow[];
  /**
   * Cash taken at the day's other sessions, so a sibling's row can say it
   * (0051). Optional, like the rest of what came after: a snapshot taken
   * before has none.
   */
  cashElsewhereToday?: CashElsewhere[];
  actorId: string;
  guests: Guest[];
  /** guest id → the attendance row's id, which is what an untick deletes. */
  guestsHere: Map<string, string>;
  /** What tonight's guests handed over, which never reaches the ledger. */
  guestPayments: (number | null)[];
  /**
   * member id → what a lapsed member handed over tonight, as a guest does
   * (Phase 13). Optional: a snapshot taken before it existed has none.
   */
  memberCash?: Map<string, number>;
  /** Guests seen in the last eight weeks, who show under Guests without a search. */
  recentGuests?: string[];
  /**
   * Members who've trained with any squad in the last eight weeks, so a
   * lapsed one shows under Guests without a search, as a recent guest does.
   */
  recentMembers?: string[];
  /**
   * Every coach, and anybody coaching tonight who has since stopped (0041).
   * Optional, like the rest of what came after: a snapshot taken before has
   * none.
   */
  coaches?: Coach[];
  /** The session's coaches, by coach id. */
  coachesTonight?: string[];
  /** Who has coached this squad lately, most recent first. */
  recentCoaches?: string[];
}

type State =
  { phase: 'loading' } | { phase: 'failed'; problem: string } | { phase: 'ready'; data: Loaded };

/**
 * How long the night's data gets before the screen gives up on it.
 *
 * Not a nicety. A dead network does not always fail: the Supabase client checks
 * the session before every request and, when a token refresh cannot complete,
 * waits on its own lock rather than erroring. The request never settles, so
 * nothing throws, nothing returns, and the screen sits on "Getting tonight's
 * list…" until somebody gives up — at a track, in the rain.
 *
 * A registrar would rather see last night's list in eight seconds than a
 * perfect one never.
 */
const LOAD_DEADLINE_MS = 8_000;

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Timed out waiting for the network.')), ms),
    ),
  ]);
}

/** How far back a guest counts as recent, the Usuals' window. */
const RECENT_GUEST_DAYS = 8 * 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Who tonight's attendance rows say is here, and what they paid in cash. */
function whoIsHere(
  rows: readonly { id: string; member_id: string | null; guest_id: string | null; amount_paid_pence: number | null }[],
) {
  const here = new Map<string, string>();
  const guestsHere = new Map<string, string>();
  const guestPayments: (number | null)[] = [];
  const memberCash = new Map<string, number>();
  for (const row of rows) {
    if (row.member_id) {
      here.set(row.member_id, row.id);
      if (row.amount_paid_pence) memberCash.set(row.member_id, row.amount_paid_pence);
    }
    if (row.guest_id) {
      guestsHere.set(row.guest_id, row.id);
      guestPayments.push(row.amount_paid_pence);
    }
  }
  return { here, guestsHere, guestPayments, memberCash };
}

type Supabase = ReturnType<typeof createSupabaseBrowserClient>;

/**
 * Cash taken at the session's other sessions that day, for the line under a
 * sibling's name. Brothers and sisters often train in different squads on the
 * same night, and the family shouldn't be asked twice.
 */
function cashElsewhereToday(supabase: Supabase, session: Pick<SelectableSession, 'id' | 'startsAt'>) {
  const { from, until } = clubDayWindow(new Date(session.startsAt));
  return supabase
    .from('credit_transactions')
    .select('principal_id, member_id, type, amount_pence, session_id, session:session_id!inner(starts_at, group:group_id(name))')
    .in('type', ['top_up_cash', 'refund'])
    .neq('session_id', session.id)
    .gte('session.starts_at', from)
    .lt('session.starts_at', until)
    .order('created_at');
}

function cashElsewhereFrom(
  rows: readonly {
    principal_id: string;
    member_id: string | null;
    type: CashRow['type'];
    amount_pence: number;
    session_id: string | null;
    session: { group: { name: string } | null } | null;
  }[],
): CashElsewhere[] {
  return rows.flatMap((row) =>
    row.session_id
      ? [
          {
            principalId: row.principal_id,
            memberId: row.member_id,
            type: row.type,
            amountPence: row.amount_pence,
            sessionId: row.session_id,
            squad: row.session?.group?.name ?? 'another session',
          },
        ]
      : [],
  );
}

function cashRowsFrom(
  rows: readonly { principal_id: string; member_id: string | null; type: CashRow['type']; amount_pence: number }[],
): CashRow[] {
  return rows.map((row) => ({
    principalId: row.principal_id,
    memberId: row.member_id,
    type: row.type,
    amountPence: row.amount_pence,
  }));
}

function isRenewingInGrace(standing: Standing | undefined): boolean {
  return standing?.kind === 'due' && standing.inGrace;
}


export function AttendanceView({
  authUserId,
  outbox,
  session,
  onBack,
}: {
  /** Passed in rather than fetched — see the note in `load`. */
  authUserId: string;
  /** The phone's one outbox, mounted at the island root. */
  outbox: Outbox;
  session: SelectableSession;
  onBack?: () => void;
}) {
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [view, setView] = useState<NightView>('usuals');
  const [term, setTerm] = useState('');
  const [cashFor, setCashFor] = useState<RosterMember | undefined>();
  // The cash sheet is a layer the back gesture closes, rather than leaving the
  // session from underneath it.
  const closeSheet = useHistoryLayer('registrarSheet', cashFor !== undefined, () => setCashFor(undefined));
  // The new-guest sheet shares the cash sheet's history key: only one is ever
  // open, and the session picker already knows to step over that entry.
  const [addingGuest, setAddingGuest] = useState(false);
  const closeAddGuest = useHistoryLayer('registrarSheet', addingGuest, () => setAddingGuest(false));
  const [guestProblem, setGuestProblem] = useState<string | null>(null);
  // The coach sheet shares the same history key: one sheet at a time.
  const [choosingCoaches, setChoosingCoaches] = useState(false);
  const closeCoaches = useHistoryLayer('registrarSheet', choosingCoaches, () => setChoosingCoaches(false));
  const [showingSnapshotFrom, setShowingSnapshotFrom] = useState<number | null>(null);

  const [problem, setProblem] = useState<string | null>(null);

  // What this phone last believed: the session's own snapshot, or for a
  // session it has never opened, a new night from the last one it saw
  // (newSessionParts).
  const fromThisPhone = useCallback(
    async (problem: string) => {
      const own = await loadSnapshot<Loaded>(nightKey(session.id));
      if (own) {
        setShowingSnapshotFrom(own.savedAt);
        setState({ phase: 'ready', data: own.data });
        return;
      }
      const sameSquad = await loadSnapshot<Loaded>(squadNightKey(session.groupId));
      const last = sameSquad ?? (await loadSnapshot<Loaded>(LATEST_NIGHT_KEY));
      if (last) {
        setShowingSnapshotFrom(last.savedAt);
        setState({
          phase: 'ready',
          data: { ...last.data, ...newSessionParts(last.data, sameSquad !== undefined) },
        });
        return;
      }
      setState({ phase: 'failed', problem });
    },
    [session.id, session.groupId],
  );

  const load = useCallback(async () => {
    setState({ phase: 'loading' });

    // With no network at all, asking only makes the registrar wait.
    if (!navigator.onLine) {
      await fromThisPhone('No signal, and nothing saved on this phone yet.');
      return;
    }

    try {
      const supabase = createSupabaseBrowserClient();

      const [
        members,
        balances,
        groupRows,
        attendanceRows,
        historyRows,
        cashRows,
        guestRows,
        noFormRows,
        standings,
        recentGuestRows,
        recentMemberRows,
        coachRows,
        tonightCoachRows,
        recentCoachRows,
        elsewhereRows,
      ] =
        await within(
          LOAD_DEADLINE_MS,
          Promise.all([
            supabase
              .from('members')
              .select('id, first_name, surname, principal_id, trains_free, principal:principal_id(display_name)')
              .eq('is_active', true),
            supabase.from('principal_balances').select('principal_id, balance_pence'),
            supabase.from('member_groups').select('member_id').eq('group_id', session.groupId),
            supabase
              .from('attendance')
              .select('id, member_id, guest_id, amount_paid_pence')
              .eq('session_id', session.id),
            // Who has turned up to this squad before, which is how the Usuals
            // learn. Each of them once (migration 0020), so the answer is sized by
            // the membership rather than the history. Fetching the raw attendance
            // used to run past PostgREST's 1000-row limit within a season, and
            // the list then learned from whatever happened to come back.
            supabase
              .from('squad_regulars')
              .select('member_id')
              .eq('group_id', session.groupId),
            supabase
              .from('credit_transactions')
              .select('principal_id, member_id, type, amount_pence')
              .eq('session_id', session.id),
            // Not those anonymised a year after they last came (0044): a guest
            // who comes back is added again, with a contact.
            supabase.from('guests').select('id, first_name, surname').is('anonymised_at', null),
            // Which children have no safeguarding form, as ids and nothing
            // else (migration 0032).
            supabase.rpc('members_with_no_safeguarding_form', { p_questions_version: QUESTIONS_VERSION }),
            // Who is lapsed, and who is a member only through the grace
            // period (Phase 13). A failure reads as everybody a member, as
            // before seasons existed, rather than failing the night.
            standingsOf(supabase, 'everybody').then(
              (standings) => ({ data: standings, error: null }),
              (error: Error) => ({ data: undefined, error }),
            ),
            supabase
              .from('attendance')
              .select('guest_id, session:session_id!inner(starts_at)')
              .not('guest_id', 'is', null)
              .gte('session.starts_at', new Date(Date.now() - RECENT_GUEST_DAYS * DAY_MS).toISOString()),
            // Who has trained with any squad in the same eight weeks, from the
            // view that already holds it, sized by membership (migration 0024).
            everyRow((from, to) =>
              supabase.from('squad_regulars').select('member_id, group_id').order('member_id').order('group_id').range(from, to),
            ).then(
              (rows) => ({ data: rows, error: null }),
              (error: Error) => ({ data: undefined, error }),
            ),
            // Coaches (0041): every one, tonight's, and who has coached this
            // squad in the Usuals' window. A failure leaves the night without
            // them rather than failing it.
            supabase.from('coaches').select(COACH_NAMES).eq('is_active', true),
            supabase.from('session_coaches').select(`coach_id, coach:coach_id(${COACH_NAMES})`).eq('session_id', session.id),
            supabase
              .from('session_coaches')
              .select('coach_id, session:session_id!inner(starts_at, group_id)')
              .eq('session.group_id', session.groupId)
              .gte('session.starts_at', new Date(Date.now() - RECENT_COACH_DAYS * DAY_MS).toISOString()),
            // A failure leaves siblings' rows without the note rather than
            // failing the night.
            cashElsewhereToday(supabase, { id: session.id, startsAt: session.startsAt }),
          ]),
        );

      const failure = [members, balances, groupRows, attendanceRows, historyRows, cashRows].find(
        (result) => result.error,
      );
      if (failure?.error) {
        // No signal, most likely. The shell opened from the cache; put back what
        // this phone last believed rather than an error and an empty list.
        await fromThisPhone(failure.error.message);
        return;
      }

      setShowingSnapshotFrom(null);

      type MemberRow = {
        id: string;
        first_name: string;
        surname: string;
        principal_id: string;
        trains_free: boolean;
        principal: { display_name: string } | null;
      };

      const households = new Map<string, Household>();
      const balanceOf = new Map<string, number>();
      for (const row of (balances.data ?? []) as {
        principal_id: string;
        balance_pence: number;
      }[]) {
        balanceOf.set(row.principal_id, row.balance_pence);
      }

      // A failed answer here isn't a reason to fail the night: the list
      // goes on without its warnings rather than falling back to a snapshot.
      const withNoForm = new Set(noFormRows.error ? [] : (noFormRows.data ?? []));
      const standingOfMember = (id: string) => standings.data?.get(id) ?? (standings.data ? NEVER_A_MEMBER : undefined);

      const roster: RosterMember[] = [];
      for (const row of (members.data ?? []) satisfies MemberRow[]) {
        roster.push({
          id: row.id,
          firstName: row.first_name,
          surname: row.surname,
          principalId: row.principal_id,
          trainsFree: row.trains_free,
          hasNoSafeguardingForm: withNoForm.has(row.id),
          lapsed: standingOfMember(row.id)?.kind === 'lapsed',
          membershipDue: isRenewingInGrace(standingOfMember(row.id)),
        });
        if (!households.has(row.principal_id)) {
          households.set(row.principal_id, {
            name: row.principal?.display_name ?? 'Account',
            balancePence: balanceOf.get(row.principal_id) ?? 0,
          });
        }
      }

      const { here, guestsHere, guestPayments, memberCash } = whoIsHere(attendanceRows.data ?? []);

      const attendedBefore = ((historyRows.data ?? []) as { member_id: string | null }[])
        .map((row) => row.member_id)
        .filter((id): id is string => id !== null);

      // Whose principal row records the cash, which is how the night is later
      // split by who took it.
      // No auth call anywhere in this function. The auth client refreshes an
      // expired token over the network and, when that network is dead, hangs on
      // its own lock rather than failing — which leaves this screen on "Getting
      // tonight's list…" for ever instead of falling back to the snapshot.
      const actor =
        (
          await supabase
            .from('logins')
            .select('id')
            .eq('auth_user_id', authUserId)
            .maybeSingle()
        ).data?.id ?? '';

      const tonightsCoaches = tonightCoachRows.error ? undefined : tonightsCoachesFrom(tonightCoachRows.data ?? []);

      setState({
        phase: 'ready',
        data: {
          coaches: coachRows.error ? undefined : everyCoachOnce(coachesToChoose(coachRows.data ?? []), tonightsCoaches?.named ?? []),
          coachesTonight: tonightsCoaches?.ids,
          recentCoaches: recentCoachRows.error
            ? undefined
            : recentCoaches(
                (recentCoachRows.data ?? []).flatMap((row) =>
                  row.session ? [{ coachId: row.coach_id, startsAt: row.session.starts_at }] : [],
                ),
              ),
          cash: cashRowsFrom(cashRows.data ?? []),
          cashElsewhereToday: elsewhereRows.error ? undefined : cashElsewhereFrom(elsewhereRows.data ?? []),
          actorId: actor,
          guests: (
            (guestRows.data ?? []) as {
              id: string;
              first_name: string;
              surname: string;
            }[]
          ).map((row): Guest => ({
            id: row.id,
            firstName: row.first_name,
            surname: row.surname,
          })),
          guestsHere,
          guestPayments,
          memberCash,
          recentGuests: recentGuestRows.error
            ? undefined
            : [...new Set((recentGuestRows.data ?? []).flatMap((row) => (row.guest_id ? [row.guest_id] : [])))],
          recentMembers: recentMemberRows.error ? undefined : [...new Set((recentMemberRows.data ?? []).map((row) => row.member_id))],
          members: roster,
          households,
          inGroup: ((groupRows.data ?? []) as { member_id: string }[]).map((r) => r.member_id),
          attendedBefore,
          here,
        },
      });
    } catch {
      // Supabase throws rather than returns when the request never
      // leaves the phone, and an uncaught throw here leaves the screen on
      // "Getting the list…" for ever — which is precisely the
      // moment this cache exists for.
      await fromThisPhone('No signal, and nothing saved on this phone yet.');
    }
  }, [session.id, session.groupId, session.startsAt, authUserId, fromThisPhone]);

  useEffect(() => {
    void load();
  }, [load]);

  // Keep the snapshot level with the screen. Every optimistic change counts:
  // the registrar who closes the app and opens it again two minutes later must
  // see what they left, not what the network last confirmed.
  useEffect(() => {
    if (state.phase !== 'ready') return;

    const data = state.data;
    const save = setTimeout(() => {
      void saveSnapshot(nightKey(session.id), data);
      void saveSnapshot(squadNightKey(session.groupId), data);
      void saveSnapshot(LATEST_NIGHT_KEY, data);
    }, 400);
    return () => clearTimeout(save);
  }, [state, session.id, session.groupId]);

  // Only on the edge from offline to online, never merely because we are
  // online. navigator.onLine says the phone has a network, not that requests
  // reach Supabase — a leisure centre's captive portal is online by that
  // measure. Reloading on the steady state turns a failing network into a loop:
  // show the snapshot, reload, fail, show the snapshot, for ever, with the
  // screen stuck on "Getting the list…" the whole time.
  const wasOffline = useRef(false);
  useEffect(() => {
    const cameBack = wasOffline.current && outbox.online;
    wasOffline.current = !outbox.online;
    if (cameBack) void load();
  }, [outbox.online, load]);

  // What the other phone can have changed, and nothing else. The member list,
  // the squads and the guest list do not move during a session, so re-fetching
  // 314 names on every catch-up would be paying for nothing.
  const catchUpOnTheOtherPhone = useCallback(async () => {
    const supabase = createSupabaseBrowserClient();

    try {
      const [attendanceRows, cashRows, balances, tonightCoachRows, coachRows, elsewhereRows] = await Promise.all([
        supabase
          .from('attendance')
          .select('id, member_id, guest_id, amount_paid_pence')
          .eq('session_id', session.id),
        supabase
          .from('credit_transactions')
          .select('principal_id, member_id, type, amount_pence')
          .eq('session_id', session.id),
        supabase.from('principal_balances').select('principal_id, balance_pence'),
        supabase.from('session_coaches').select(`coach_id, coach:coach_id(${COACH_NAMES})`).eq('session_id', session.id),
        // Every coach too, so one an admin has just marked can be found. The
        // club has ten at most.
        supabase.from('coaches').select(COACH_NAMES).eq('is_active', true),
        // Another session's phone doesn't nudge this one, so a sibling's
        // money from there arrives on the poll, within a minute.
        cashElsewhereToday(supabase, { id: session.id, startsAt: session.startsAt }),
      ]);

      if (attendanceRows.error || cashRows.error || balances.error) return;
      const tonightsCoaches = tonightCoachRows.error ? undefined : tonightsCoachesFrom(tonightCoachRows.data ?? []);

      setState((current) => {
        if (current.phase !== 'ready') return current;

        const { here, guestsHere, guestPayments, memberCash } = whoIsHere(attendanceRows.data ?? []);

        const households = new Map(current.data.households);
        for (const row of balances.data ?? []) {
          const household = households.get(row.principal_id);
          if (household) {
            households.set(row.principal_id, { ...household, balancePence: row.balance_pence });
          }
        }

        return {
          phase: 'ready',
          data: {
            ...current.data,
            here,
            guestsHere,
            guestPayments,
            memberCash,
            households,
            coaches: everyCoachOnce(
              coachRows.error ? (current.data.coaches ?? []) : coachesToChoose(coachRows.data ?? []),
              tonightsCoaches?.named ?? [],
            ),
            ...(tonightsCoaches && { coachesTonight: tonightsCoaches.ids }),
            cash: cashRowsFrom(cashRows.data ?? []),
            ...(!elsewhereRows.error && { cashElsewhereToday: cashElsewhereFrom(elsewhereRows.data ?? []) }),
          },
        };
      });
    } catch {
      // A failed catch-up is not worth saying anything about: the screen is
      // still the registrar's own view, and the next nudge or poll will try again.
    }
  }, [session.id, session.startsAt]);

  // The other phone says something changed in this session (nudge.ts). That
  // only marks the screen as owing a catch-up; the effect below decides when,
  // by the same rule as the poll, so a nudge that arrives mid-tap waits for
  // this phone's own writes to land.
  const owesCatchUp = useRef(false);
  const [nudges, setNudges] = useState(0);
  // Not while offline: there's nobody to hear from, and the attempts to
  // connect are calls the phone can't make.
  useEffect(() => {
    if (!outbox.online) return;
    return listenForNudges(createSupabaseBrowserClient(), sessionChannel(session.id), () => {
      owesCatchUp.current = true;
      setNudges((count) => count + 1);
    });
  }, [session.id, outbox.online]);

  useEffect(() => {
    if (state.phase !== 'ready' || showingSnapshotFrom !== null) return;

    const look = () => {
      const conditions = {
        online: outbox.online,
        pending: outbox.pending,
        busy: cashFor !== undefined || addingGuest || choosingCoaches,
        visible: typeof document === 'undefined' || document.visibilityState === 'visible',
      };
      if (!safeToRefresh(conditions)) return;
      owesCatchUp.current = false;
      void catchUpOnTheOtherPhone();
    };

    // Runs again whenever anything in the rule changes, so a nudge that had to
    // wait is honoured the moment it's safe.
    if (owesCatchUp.current) look();

    const ticking = setInterval(look, WATCH_INTERVAL_MS);
    // Coming back to the app is the moment most likely to be out of date.
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(ticking);
      document.removeEventListener('visibilitychange', look);
    };
  }, [
    state.phase,
    showingSnapshotFrom,
    outbox.online,
    outbox.pending,
    cashFor,
    addingGuest,
    choosingCoaches,
    catchUpOnTheOtherPhone,
    nudges,
  ]);

  // A queue restored from storage lands after this screen has already loaded,
  // so the database has moved and the screen has no way to know. Reloading on
  // every tap would be a round trip per tick; reloading when the backlog clears
  // is one round trip per opening of the app.
  useEffect(() => {
    if (outbox.caughtUp === 0) return;
    void load();
  }, [outbox.caughtUp, load]);

  // A refusal means this screen believes something the database doesn't, so
  // reload. Keyed on the count, so every new refusal reloads (the old string
  // key missed a second refusal with the same text) and dismissing doesn't.
  useEffect(() => {
    if (outbox.refused.length === 0) return;
    void load();
  }, [outbox.refused.length, load]);

  const data = state.phase === 'ready' ? state.data : undefined;

  const usuals = useMemo(
    () =>
      usualsFor({
        inGroup: data?.inGroup ?? [],
        attendedBefore: data?.attendedBefore ?? [],
        present: data ? [...data.here.keys()] : [],
      }),
    [data],
  );

  const present = useMemo(() => new Set(data ? data.here.keys() : []), [data]);

  const coachingTonight = useMemo(
    () => coachesNamed(data?.coachesTonight ?? [], data?.coaches ?? []),
    [data],
  );

  const paidRunners = useMemo(() => (data ? runnersWhoPaid(data.cash) : new Set<string>()), [data]);

  const rows = useMemo(() => {
    if (!data) return [];

    return rosterToShow({
      members: data.members,
      usuals,
      view,
      term,
      present,
      paid: paidRunners,
    });
  }, [data, usuals, view, term, present, paidRunners]);

  // One write per tap. The queue that coalesces a mis-tap before it reaches the
  // database belongs with the offline work; until then the RPC's idempotency is
  // what keeps a double tap honest, and an untick is a real reversal.
  //
  // Every state change here is a pure transition from `lib/training/night.ts`,
  // which is where the promise the screen makes — the row flips and the pot
  // moves before the write lands — is taken back if the write fails.
  function toggle(member: RosterMember) {
    if (!data) return;

    const existing = data.here.get(member.id);
    const wasHere = existing !== undefined;

    // Minted here, so the untick has a row to name before the tick has landed.
    const attendanceId = wasHere ? existing : crypto.randomUUID();

    // A lapsed member whose credit doesn't cover tonight hands over cash, as a
    // guest does, and their balance doesn't move. An untick gives back exactly
    // what the tick took (Phase 13).
    const balance = data.households.get(member.principalId)?.balancePence ?? 0;
    const cashPence = wasHere
      ? data.memberCash?.get(member.id)
      : paysInCash(member, balance, session.pricePence)
        ? session.pricePence
        : undefined;

    const tap = {
      memberId: member.id,
      principalId: member.principalId,
      wasHere,
      pricePence: cashPence ? 0 : priceFor(member, session.pricePence),
    };

    setProblem(null);
    setState((current) => {
      if (current.phase !== 'ready') return current;
      const memberCash = new Map(current.data.memberCash ?? []);
      if (wasHere) memberCash.delete(member.id);
      else if (cashPence) memberCash.set(member.id, cashPence);
      return {
        phase: 'ready',
        data: {
          ...current.data,
          ...flip(current.data, { ...tap, attendanceId }),
          memberCash,
        },
      };
    });

    outbox.add(
      wasHere
        ? { kind: 'undo_sign_in', attendanceId, memberId: member.id, sessionId: session.id }
        : {
            kind: 'sign_in',
            memberId: member.id,
            sessionId: session.id,
            attendanceId,
            ...(cashPence ? { paidCash: true } : {}),
          },
    );
  }

  // Cash goes into the account's pot and is recorded as handed over with the
  // runner whose cell was tapped (0051). What is written is the difference
  // between the figure on screen and the one the registrar asked for — a
  // top-up going up, a refund coming down, never a negative top-up.
  function saveCash(member: RosterMember, targetPence: number) {
    if (!data) return;

    const row = planCashChange({
      currentPence: cashTonight(data.cash, member.id),
      targetPence,
      principalId: member.principalId,
      memberId: member.id,
      sessionId: session.id,
      recordedBy: data.actorId,
      clientId: crypto.randomUUID(),
    });

    closeSheet();
    if (!row) return;

    setProblem(null);
    setState((current) => {
      if (current.phase !== 'ready') return current;

      const households = new Map(current.data.households);
      const household = households.get(member.principalId);
      if (household) {
        households.set(member.principalId, {
          ...household,
          balancePence: household.balancePence + row.amount_pence,
        });
      }

      return {
        phase: 'ready',
        data: {
          ...current.data,
          households,
          cash: [
            ...current.data.cash,
            {
              principalId: member.principalId,
              memberId: member.id,
              type: row.type,
              amountPence: row.amount_pence,
            },
          ],
        },
      };
    });

    outbox.add({ kind: 'cash', row });
  }

  // A coach on or off the session (0041), by toggleCoachTonight.
  function toggleCoach(coach: Coach) {
    if (!data) return;
    const { write } = toggleCoachTonight(data.coachesTonight ?? [], coach.id);

    setProblem(null);
    setState((current) => {
      if (current.phase !== 'ready') return current;
      const { tonight } = toggleCoachTonight(current.data.coachesTonight ?? [], coach.id);
      return { phase: 'ready', data: { ...current.data, coachesTonight: tonight } };
    });

    outbox.add({ kind: write, sessionId: session.id, coachId: coach.id });
  }

  function toggleGuest(guest: Guest) {
    if (!data) return;

    const wasHere = data.guestsHere.has(guest.id);
    const paid = session.pricePence > 0 ? session.pricePence : null;
    const attendanceId = wasHere ? data.guestsHere.get(guest.id) : crypto.randomUUID();

    setProblem(null);
    setState((current) => {
      if (current.phase !== 'ready') return current;
      const guestsHere = new Map(current.data.guestsHere);
      if (wasHere) guestsHere.delete(guest.id);
      else if (attendanceId) guestsHere.set(guest.id, attendanceId);

      const guestPayments = wasHere
        ? removeOne(current.data.guestPayments, paid)
        : [...current.data.guestPayments, paid];

      return {
        phase: 'ready',
        data: { ...current.data, guestsHere, guestPayments },
      };
    });

    outbox.add(
      wasHere
        ? { kind: 'guest_undo', guestId: guest.id, sessionId: session.id, attendanceId }
        : {
            kind: 'guest_sign_in',
            guestId: guest.id,
            sessionId: session.id,
            attendanceId,
            pricePence: session.pricePence,
            recordedBy: data.actorId,
          },
    );
  }

  // Adding a guest is the one write that cannot be queued: the rest of the
  // night needs the id Postgres gives back before anything can reference it.
  // Offline, the registrar is told to take the name down on paper rather than
  // handed a row that will never exist.
  async function addGuest(args: Database['public']['Functions']['add_guest']['Args']): Promise<boolean> {
    if (!data) return false;

    setGuestProblem(null);
    const { data: id, error } = await createSupabaseBrowserClient().rpc('add_guest', args);

    if (error || !id) {
      setGuestProblem(
        outbox.online
          ? (error?.message ?? 'Could not add that guest.')
          : 'Offline — a new guest cannot be added until the signal is back. Take their name and contact on paper.',
      );
      return false;
    }

    const guest: Guest = { id, firstName: args.p_first_name, surname: args.p_surname };

    setState((current) =>
      current.phase === 'ready'
        ? {
            phase: 'ready',
            data: { ...current.data, guests: [...current.data.guests, guest] },
          }
        : current,
    );

    // Somebody added at the track is standing in front of the registrar, so
    // sign them straight in rather than making them find the new row.
    closeAddGuest();
    toggleGuest(guest);
    return true;
  }

  if (state.phase === 'loading') {
    return (
      <Screen title={session.groupName}>
        <p className="text-lg text-neutral-400">Getting the list…</p>
      </Screen>
    );
  }

  if (state.phase === 'failed') {
    return (
      <Screen title={session.groupName}>
        <Problem>Couldn't load the list. {state.problem}</Problem>
        <BigButton onClick={() => void load()}>Try again</BigButton>
      </Screen>
    );
  }

  const headcount = countHere(data!) + data!.guestsHere.size;
  const memberCash = data!.memberCash ?? new Map<string, number>();
  const collected = moneyCollected(data!.cash, [...data!.guestPayments, ...memberCash.values()]);
  // Lapsed members train as guests, so Guests counts them (Phase 13).
  const lapsedHere = data!.members.filter((member) => member.lapsed && present.has(member.id));
  const guestsTonight = data!.guestsHere.size + lapsedHere.length;
  const guestTab = guestsTab({
    guests: data!.guests,
    members: data!.members,
    guestsHere: new Set(data!.guestsHere.keys()),
    membersHere: present,
    usuals,
    recentGuests: data!.recentGuests ? new Set(data!.recentGuests) : undefined,
    recentMembers: data!.recentMembers ? new Set(data!.recentMembers) : undefined,
    term,
  });
  const foundLapsed = view === 'everyone' ? lapsedMatches(data!.members, term) : [];
  const foundGuests = view === 'everyone' ? guestsFound(data!.guests, term) : [];
  // Signed in lists everybody its figure counts: guests and lapsed members
  // too, beneath the members.
  const guestsHere = view === 'here' ? guestTab.tonight : [];
  // An account nobody on is a member of can't take credit, so its rows lose the cash cell.
  const accountsTakingCash = new Set(data!.members.filter((member) => !member.lapsed).map((member) => member.principalId));
  const paidGuests =
    session.pricePence > 0 ? guestsToShow(data!.guests, '').filter((guest) => data!.guestsHere.has(guest.id)) : [];
  const paidLapsed = data!.members.filter((member) => memberCash.has(member.id)).sort((a, b) => a.surname.localeCompare(b.surname));
  const siblingNoteFor = (member: RosterMember) =>
    siblingCashNote({
      runner: member,
      runners: data!.members,
      tonight: data!.cash,
      elsewhereToday: data!.cashElsewhereToday ?? [],
    });
  const runnerRow = (member: RosterMember) => (
    <RunnerRow
      key={member.id}
      member={member}
      household={data!.households.get(member.principalId)}
      pricePence={session.pricePence}
      cashPence={cashTonight(data!.cash, member.id)}
      siblingNote={siblingNoteFor(member)}
      isHere={present.has(member.id)}
      canTakeCash={accountsTakingCash.has(member.principalId)}
      onToggle={() => toggle(member)}
      onCash={() => setCashFor(member)}
    />
  );
  const caveat = moneyCaveat({
    pending: outbox.pending,
    online: outbox.online,
  });

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col">
      <header className="sticky top-0 z-20 border-b border-neutral-800 bg-black">
        <div className="flex items-start gap-3 px-4 pt-3 pb-2">
          {/* The way back, always in reach. An app on an iPhone's home screen
              has no back button, and a Done at the foot of the list is under
              313 names on Everyone. Done is there too, for the end of a short
              list. */}
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to the session list"
              className="-ml-3 flex size-11 shrink-0 items-center justify-center rounded-full text-3xl leading-none text-neutral-300 active:bg-neutral-800"
            >
              <span aria-hidden="true">‹</span>
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold">{session.groupName}</h1>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-neutral-400">
                {/* A night reopened from Past sessions says which night it was. */}
                {clubDayKey(session.startsAt) === clubDayKey(new Date())
                  ? formatClubTime(session.startsAt)
                  : `${formatClubDate(session.startsAt)}, ${formatClubTime(session.startsAt)}`}
              </p>
              <SyncStatus status={syncStatus({ pending: outbox.pending, online: outbox.online })} />
            </div>
            {/* Who's coaching (0041), on every view, out of the runners' way.
                The button is a full tap target; the pill inside is smaller,
                so the header grows by less than a row. */}
            <CoachLine coaches={coachingTonight} onOpen={() => setChoosingCoaches(true)} />
          </div>
        </div>

        {/* One choice of five. The night's two figures are views like the
            rest: tapping the headcount lists who is signed in, tapping the money
            lists the runners who paid. Nothing combines, so what is on
            screen is always exactly what the highlighted button says. */}
        <div role="radiogroup" aria-label="Show" className="grid grid-cols-6 gap-1 p-2">
          {(
            [
              // Each figure is about tonight. Everyone's would be the size of
              // the club, which says nothing at the gate, so it shows what the
              // view is for instead; Guests counts tonight's, not every guest
              // on file.
              ['usuals', 'Usuals', String(usuals.size)],
              ['everyone', 'Everyone', <SearchIcon />],
              ['guests', 'Guests', String(guestsTonight)],
            ] as const
          ).map(([option, label, count]) => (
            <ViewChoice
              key={option}
              label={label}
              figure={count}
              chosen={view === option}
              className="col-span-2"
              onChoose={() => {
                setView(option);
                setTerm('');
              }}
            />
          ))}
          <ViewChoice
            label="Signed in"
            figure={String(headcount)}
            large
            chosen={view === 'here'}
            className="col-span-3"
            onChoose={() => {
              setView('here');
              setTerm('');
            }}
          />
          <ViewChoice
            label="Paid"
            figure={cashLabel(collected)}
            large
            accent
            chosen={view === 'paid'}
            className="col-span-3"
            onChoose={() => {
              setView('paid');
              setTerm('');
            }}
          />
        </div>

        {/* Only on Everyone and Guests. The Usuals are short enough to read,
            and the other views have already narrowed the night to an answer. */}
        {(view === 'everyone' || view === 'guests') && (
          <div className="px-2 pb-2">
            <input
              type="search"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder={view === 'guests' ? 'Search guests and lapsed members' : 'Type any part of a name'}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              aria-label={view === 'guests' ? 'Find a guest or lapsed member' : 'Find a runner'}
              className="w-full rounded-xl bg-neutral-900 px-4 py-4 text-lg outline-none placeholder-neutral-400 focus:ring-2 focus:ring-amber"
            />
          </div>
        )}
      </header>

      <div className="px-4 pt-3">
        {/* Offline only. Writes still sending online are the sync status's
            job, in its fixed place in the header. */}
        {caveat && (
          <p className="mb-3 text-sm text-amber" role="status">
            {caveat}
          </p>
        )}

        {outbox.refused.length > 0 && (
          <div className="mb-3 space-y-2">
            {outbox.refused.map((refusal) => (
              <Problem key={refusal.id}>
                <span className="block font-semibold">
                  {describeLostWrite(refusal.write, namesFrom(data))}
                </span>
                <span className="mt-1 block text-sm text-red-300/80">{refusal.reason}</span>
              </Problem>
            ))}
            <BigButton tone="quiet" onClick={outbox.dismissRefusals}>
              {outbox.refused.length === 1 ? 'Got it' : `Got all ${outbox.refused.length}`}
            </BigButton>
          </div>
        )}

        {problem && (
          <div className="mb-3">
            <Problem>{problem}</Problem>
          </div>
        )}

        {view === 'guests' ? (
          <div className="pb-6">
            {/* Tonight, then lapsed members, then previous guests (Phase 13). */}
            {guestTab.tonight.length > 0 && (
              <GuestsSection title="Tonight">
                {guestTab.tonight.map((row) =>
                  row.kind === 'guest' ? (
                    <GuestRow
                      key={row.guest.id}
                      guest={row.guest}
                      pricePence={session.pricePence}
                      isHere
                      onToggle={() => toggleGuest(row.guest)}
                    />
                  ) : (
                    <LapsedMemberRow
                      key={row.member.id}
                      member={row.member}
                      household={data!.households.get(row.member.principalId)}
                      pricePence={session.pricePence}
                      isHere
                      cashPaidPence={memberCash.get(row.member.id)}
                      onToggle={() => toggle(row.member)}
                    />
                  ),
                )}
              </GuestsSection>
            )}
            {guestTab.lapsed.length > 0 && (
              <GuestsSection title="Lapsed members">
                {guestTab.lapsed.map((member) => (
                  <LapsedMemberRow
                    key={member.id}
                    member={member}
                    household={data!.households.get(member.principalId)}
                    pricePence={session.pricePence}
                    isHere={false}
                    cashPaidPence={undefined}
                    onToggle={() => toggle(member)}
                  />
                ))}
              </GuestsSection>
            )}
            {guestTab.previous.length > 0 && (
              <GuestsSection title={term ? 'Guests' : 'Recent guests'}>
                {guestTab.previous.map((guest) => (
                  <GuestRow
                    key={guest.id}
                    guest={guest}
                    pricePence={session.pricePence}
                    isHere={false}
                    onToggle={() => toggleGuest(guest)}
                  />
                ))}
              </GuestsSection>
            )}
            {guestTab.tonight.length + guestTab.lapsed.length + guestTab.previous.length === 0 && (
              <Note>
                {term
                  ? `Nobody matches "${term}".`
                  : 'No guests lately. Search for anybody who has been before, or add a new guest below.'}
              </Note>
            )}
            <div className="pt-4">
              <BigButton
                tone="outline"
                onClick={() => {
                  setGuestProblem(null);
                  setAddingGuest(true);
                }}
              >
                Add a new guest
              </BigButton>
            </div>
          </div>
        ) : view === 'paid' && (rows.length > 0 || paidGuests.length > 0 || paidLapsed.length > 0) ? (
          <ul className="-mx-4 pb-6">
            {/* The runners who handed money over, each with what they
                handed over, so the rows add up to the header. */}
            {rows.map(runnerRow)}
            {/* A guest's money is on their own sign-in, so each is a row of
                their own, and the rows still add up to the header. */}
            {paidGuests.map((guest) => (
              <li key={guest.id} className="flex items-stretch border-b border-neutral-800">
                <div className="flex min-h-[76px] min-w-0 flex-1 flex-col justify-center px-4 py-3">
                  <span className="block truncate text-lg leading-tight">
                    <span className="font-bold tracking-wide uppercase">{guest.surname}</span>, {guest.firstName}
                  </span>
                  <span className="block text-sm text-neutral-400">Guest</span>
                </div>
                <div className="flex w-[72px] shrink-0 flex-col items-center justify-center border-l border-neutral-800 leading-none">
                  <span className="text-base font-bold text-amber">{cashLabel(session.pricePence)}</span>
                  <span className="mt-1 block text-[11px] tracking-wider text-neutral-400 uppercase">paid</span>
                </div>
              </li>
            ))}
            {paidLapsed.map((member) => (
              <li key={member.id} className="flex items-stretch border-b border-neutral-800">
                <div className="flex min-h-[76px] min-w-0 flex-1 flex-col justify-center px-4 py-3">
                  <span className="block truncate text-lg leading-tight">
                    <span className="font-bold tracking-wide uppercase">{member.surname}</span>, {member.firstName}
                  </span>
                  <span className="block text-sm text-neutral-400">Lapsed member</span>
                </div>
                <div className="flex w-[72px] shrink-0 flex-col items-center justify-center border-l border-neutral-800 leading-none">
                  <span className="text-base font-bold text-amber">{cashLabel(memberCash.get(member.id)!)}</span>
                  <span className="mt-1 block text-[11px] tracking-wider text-neutral-400 uppercase">paid</span>
                </div>
              </li>
            ))}
          </ul>
        ) : view !== 'paid' && (rows.length > 0 || foundLapsed.length > 0 || foundGuests.length > 0 || guestsHere.length > 0) ? (
          <ul className="-mx-4 pb-6">
            {rows.map(runnerRow)}
            {/* Lapsed members and guests the search found, tickable here as on Guests. */}
            {foundLapsed.map((member) => (
              <LapsedMemberRow
                key={member.id}
                member={member}
                household={data!.households.get(member.principalId)}
                pricePence={session.pricePence}
                isHere={present.has(member.id)}
                cashPaidPence={memberCash.get(member.id)}
                onToggle={() => toggle(member)}
              />
            ))}
            {foundGuests.map((guest) => (
              <GuestRow
                key={guest.id}
                guest={guest}
                pricePence={session.pricePence}
                isHere={data!.guestsHere.has(guest.id)}
                label={data!.guestsHere.has(guest.id) ? 'Guest' : 'Previous guest'}
                onToggle={() => toggleGuest(guest)}
              />
            ))}
            {guestsHere.map((row) =>
              row.kind === 'guest' ? (
                <GuestRow
                  key={row.guest.id}
                  guest={row.guest}
                  pricePence={session.pricePence}
                  isHere
                  onToggle={() => toggleGuest(row.guest)}
                />
              ) : (
                <LapsedMemberRow
                  key={row.member.id}
                  member={row.member}
                  household={data!.households.get(row.member.principalId)}
                  pricePence={session.pricePence}
                  isHere
                  cashPaidPence={memberCash.get(row.member.id)}
                  onToggle={() => toggle(row.member)}
                />
              ),
            )}
          </ul>
        ) : (
          <div className="py-6">
            <Note>
              {view === 'here'
                ? 'Nobody is signed in yet.'
                : view === 'paid'
                  ? 'Nobody has handed anything over yet.'
                  : term
                    ? `Nobody matches "${term}".`
                    : 'Nobody is on this session’s list yet. Try Everyone, or assign the squad on the website.'}
            </Note>
          </div>
        )}

        {choosingCoaches && (
          <CoachSheet
            coaches={data!.coaches ?? []}
            tonight={new Set(data!.coachesTonight ?? [])}
            recent={data!.recentCoaches ?? []}
            onToggle={toggleCoach}
            onClose={closeCoaches}
          />
        )}

        {addingGuest && (
          <AddGuestSheet
            guests={data!.guests}
            onPick={(guest) => {
              closeAddGuest();
              // Already signed in tonight: picking them again mustn't untick them.
              if (!data!.guestsHere.has(guest.id)) toggleGuest(guest);
            }}
            onAdd={addGuest}
            onClose={closeAddGuest}
            problem={guestProblem}
          />
        )}

        {cashFor && (
          <CashSheet
            runnerName={`${cashFor.firstName} ${cashFor.surname}`}
            accountName={householdNameToShow(cashFor, data!.households.get(cashFor.principalId)?.name ?? '') || undefined}
            siblingNote={siblingNoteFor(cashFor)}
            currentPence={cashTonight(data!.cash, cashFor.id)}
            onSave={(target) => void saveCash(cashFor, target)}
            onClose={closeSheet}
          />
        )}
      </div>

      {onBack && (
        <div className="mt-auto px-4 pt-4 pb-6">
          <BigButton tone="quiet" onClick={onBack}>
            Done
          </BigButton>
        </div>
      )}
    </div>
  );
}

/** A heading and its rows, under Guests. */
function GuestsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="pt-3 pb-1 text-xs font-semibold tracking-wider text-neutral-400 uppercase">{title}</h2>
      <ul className="-mx-4">{children}</ul>
    </section>
  );
}

/** Drops one matching payment, so an untick takes exactly its own money back. */
function removeOne(payments: (number | null)[], pence: number | null): (number | null)[] {
  const at = payments.indexOf(pence);
  return at === -1 ? payments : [...payments.slice(0, at), ...payments.slice(at + 1)];
}

/** The session's coaches, under its time, opening the coach sheet. */
function CoachLine({ coaches, onOpen }: { coaches: readonly Coach[]; onOpen: () => void }) {
  const shown = describeCoaches(coaches);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={shown ? `${coaches.length === 1 ? 'Coach' : 'Coaches'}: ${listCoaches(coaches)}. Change` : 'Add a coach'}
      className="group -my-1.5 flex min-h-11 max-w-full items-center"
    >
      <span
        className={`inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm group-active:bg-neutral-800 ${
          shown ? 'border-neutral-700 text-neutral-200' : 'border-dashed border-neutral-600 text-neutral-400'
        }`}
      >
        {shown ? (
          <>
            <span className="shrink-0 text-neutral-400">{coaches.length === 1 ? 'Coach' : 'Coaches'}</span>
            <span className="truncate">{shown}</span>
          </>
        ) : (
          '+ Add coach'
        )}
      </span>
    </button>
  );
}

/** A figure in the header, and the names behind it, as one control. */
function ViewChoice({
  label,
  figure,
  chosen,
  large,
  accent,
  className,
  onChoose,
}: {
  label: string;
  figure: ReactNode;
  chosen: boolean;
  large?: boolean;
  accent?: boolean;
  className: string;
  onChoose: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={chosen}
      onClick={onChoose}
      className={`${className} rounded-lg px-1 ${large ? 'py-2' : 'py-2.5'} ${
        chosen ? 'bg-neutral-100 text-black' : 'bg-neutral-900 text-neutral-300'
      }`}
    >
      <span
        className={`block font-bold ${large ? 'text-2xl' : 'text-base'} ${
          !chosen && accent ? 'text-amber' : !chosen ? 'text-white' : ''
        }`}
      >
        {figure}
      </span>
      <span className={`block text-xs font-semibold tracking-wide uppercase ${chosen ? 'text-black/70' : 'text-neutral-400'}`}>
        {label}
      </span>
    </button>
  );
}

/** Everyone's figure: the view is for finding anybody, so it says so. */
function SearchIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      aria-hidden="true"
      className="mx-auto my-[3px]"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </svg>
  );
}

// Names for a refused write, from whatever this screen has loaded. The roster
// and guest list are the whole club, so a refusal for another session's write
// still finds its people. Anything missing falls back to a plain description.
function namesFrom(data: Loaded | undefined): Names {
  return {
    member: (id) => {
      const member = data?.members.find((candidate) => candidate.id === id);
      return member ? `${member.firstName} ${member.surname}` : undefined;
    },
    household: (id) => data?.households.get(id)?.name,
    guest: (id) => {
      const guest = data?.guests.find((candidate) => candidate.id === id);
      return guest ? `${guest.firstName} ${guest.surname}` : undefined;
    },
    coach: (id) => {
      const coach = data?.coaches?.find((candidate) => candidate.id === id);
      return coach ? `${coach.firstName} ${coach.surname}`.trim() : undefined;
    },
  };
}
