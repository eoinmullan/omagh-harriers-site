import { defineMiddleware } from 'astro:middleware';
import { createSupabaseServerClient, type SupabaseServerClient } from './lib/supabase/server';
import { orThrow } from './lib/supabase/or-throw';
import { holdsOf, isAnAdmin } from './lib/auth/roles';
import { loginName } from './lib/auth/whose';

export const onRequest = defineMiddleware(async (context, next) => {
  let client: SupabaseServerClient | undefined;

  Object.defineProperty(context.locals, 'supabase', {
    configurable: true,
    enumerable: true,
    get() {
      if (!client) {
        client = createSupabaseServerClient({
          request: context.request,
          cookies: context.cookies,
        });
      }
      return client;
    },
  });

  const { pathname } = new URL(context.request.url);

  if (pathname.startsWith('/members') || pathname.startsWith('/admin')) {
    const {
      data: { user },
    } = await context.locals.supabase.auth.getUser();

    if (!user) {
      return context.redirect('/signin');
    }

    const login = orThrow(await context.locals.supabase
      .from('logins')
      .select(
        'id, role, registers_runners, opens_emergency_contacts, is_active, terms_accepted_at, associate:associate_id(name), member:member_id(first_name, surname), household:principal_id(id, display_name, is_active)',
      )
      .eq('auth_user_id', user.id)
      .maybeSingle());

    if (!login || !login.is_active || !login.household?.is_active) {
      await context.locals.supabase.auth.signOut();
      return context.redirect('/signin?error=not_registered');
    }

    if (!login.terms_accepted_at) {
      return context.redirect('/signin/terms');
    }

    if (pathname.startsWith('/admin') && !isAnAdmin(login.role)) {
      return context.redirect('/members');
    }

    // Hand the page what was just established, so it doesn't ask Supabase
    // Auth and read the login a second time. Pages read these through
    // whoIsSignedIn() in lib/auth/signed-in.ts.
    context.locals.user = user;
    context.locals.login = {
      id: login.id,
      name: loginName(login),
      ...holdsOf(login),
    };
    context.locals.household = { id: login.household.id, display_name: login.household.display_name };
  }

  return next();
});
