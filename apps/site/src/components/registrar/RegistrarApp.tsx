import { useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { phoneStore, rememberSection } from '../../lib/app/launch';
import { sectionsFor } from '../../lib/app/sections';
import { runsSessions } from '../../lib/auth/roles';
import { holdsFromAccessToken, roleClaimIsMissing } from '../../lib/training/registrar';
import { forgetRegistrarSnapshots, forgetStaleSnapshots } from '../../lib/training/snapshot';
import { createSupabaseBrowserClient } from '../../lib/supabase/browser';
import { NotForYou } from './NotForYou';
import { RolesNotArriving } from './RolesNotArriving';
import { HeldSections } from '../app/SectionSwitcher';
import { useMarkHeldSections } from '../app/mark-held';
import { SessionPicker } from './SessionPicker';
import { SignedOut } from './SignedOut';
import { Screen } from './ui';
import { useServiceWorker } from './useServiceWorker';
import { useWriteQueue } from './useWriteQueue';

// The whole route, as one island.
//
// The session is the site's own, in the same cookies the members' area uses —
// which is the point of living on this origin rather than a second one, and the
// only kind of session iOS copies into a home screen app when it is added. If it
// lapses, SignedOut signs the app back in with the code from the sign-in email.
//
// `undefined` is "we have not looked yet", which is a different screen from
// `null`, "nobody is signed in". Collapsing the two flashes the signed-out
// screen at a registrar who is already signed in, every time they open the app.
type AuthState = Session | null | undefined;

export function RegistrarApp() {
  const [session, setSession] = useState<AuthState>(undefined);

  // Registered from here, not from the shared layout: every other page on this
  // origin is public, and a worker registered by one of those would be able to
  // answer for the marketing site.
  useServiceWorker();

  // One outbox for the phone, mounted here so it keeps sending whatever screen
  // the registrar is on — or none of them. A tick owed for Monday's session is
  // not the picker's business, and it should not stop being retried because
  // somebody tapped Back.
  const outbox = useWriteQueue();

  // The phone keeps two days of nights and no more (snapshot.ts).
  useEffect(() => {
    void forgetStaleSnapshots();
  }, []);

  useEffect(() => {
    // supabase-js emits INITIAL_SESSION as soon as it has read the cookies, so
    // one subscription covers both the stored session and every change after
    // it. Calling getSession() as well would only race it.
    const {
      data: { subscription },
    } = createSupabaseBrowserClient().auth.onAuthStateChange((_event, next) => setSession(next));

    return () => subscription.unsubscribe();
  }, []);

  const holds = session ? holdsFromAccessToken(session.access_token) : undefined;
  const mayRegister = runsSessions(holds);
  const held = useMemo(() => sectionsFor(holds), [holds?.role, holds?.registersRunners, holds?.opensEmergencyContacts]);
  useMarkHeldSections(held);

  // A login that no longer holds Registration keeps none of the club on the
  // phone, as Emergency contacts forgets its copy. A token with no club claims
  // at all is a broken hook, not a decision, so it changes nothing.
  const lostRegistration = Boolean(session) && !mayRegister && !roleClaimIsMissing(session?.access_token);
  useEffect(() => {
    if (lostRegistration) void forgetRegistrarSnapshots();
  }, [lostRegistration]);

  // The Harriers icon opens the section used last (lib/app/launch.ts).
  // Remembered once the app knows this login may register, so a member who
  // wanders in isn't sent back here.
  useEffect(() => {
    if (mayRegister) rememberSection(phoneStore, 'registration', held.map((section) => section.key));
  }, [mayRegister, held]);

  if (session === undefined) {
    return (
      <Screen startupReady={false}>
        <p className="text-lg text-neutral-400">Opening…</p>
      </Screen>
    );
  }

  if (session === null) return <SignedOut />;

  if (!mayRegister) {
    // No role at all is a broken access-token hook, not a member. Saying
    // "you're a member" would send a real registrar to an admin who'd find
    // nothing wrong.
    return roleClaimIsMissing(session.access_token) ? (
      <RolesNotArriving />
    ) : (
      <NotForYou email={session.user.email ?? null} />
    );
  }

  // Passed down rather than re-fetched: any auth call inside the night's load
  // can hang on a token refresh when the network is dead, and take the whole
  // screen with it.
  return (
    <HeldSections.Provider value={held}>
      <SessionPicker authUserId={session.user.id} outbox={outbox} />
    </HeldSections.Provider>
  );
}
