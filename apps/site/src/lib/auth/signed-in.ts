import type { User } from '@supabase/supabase-js';
import type { Holds } from './roles';

// Who is signed in, as the middleware already established it.
//
// Every page under /members and /admin used to ask Supabase Auth who the
// user was, then read their row, straight after the middleware had done both
// for the same request: four round trips, one after another, before the page
// fetched anything of its own. The middleware now puts what it found on
// `Astro.locals`, and pages read it from there.
//
// Since Phase 12 that's two things: the login, which is who did something
// and what they may do, and the household it signs into, which is whose
// balance and children the page shows.
//
// It throws rather than returning nothing, because the only way to get here
// without a user is a page outside the gated paths, and that's a bug to see,
// not a page to render for nobody.

export interface SignedInLogin extends Holds {
  id: string;
  /** The person, for a login that's one person's; otherwise the household's name. */
  name: string;
}

export interface SignedInHousehold {
  id: string;
  display_name: string;
}

export interface SignedIn<U = User> {
  user: U;
  login: SignedInLogin;
  household: SignedInHousehold;
}

export function whoIsSignedIn<U>(locals: {
  user?: U;
  login?: SignedInLogin;
  household?: SignedInHousehold;
}): SignedIn<U> {
  if (!locals.user || !locals.login || !locals.household) {
    throw new Error(
      'whoIsSignedIn() was used on a page the middleware does not gate. Only /members and /admin are.',
    );
  }
  return { user: locals.user, login: locals.login, household: locals.household };
}
