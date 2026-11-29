/// <reference path="../.astro/types.d.ts" />

interface ImportMetaEnv {
  readonly PUBLIC_SUPABASE_URL: string;
  readonly PUBLIC_SUPABASE_PUBLISHABLE_KEY: string;
  readonly SUPABASE_SECRET_KEY: string;
  readonly PUBLIC_TURNSTILE_SITE_KEY: string | undefined;
  readonly TURNSTILE_SECRET_KEY: string | undefined;
  readonly STRIPE_SECRET_KEY: string | undefined;
  readonly STRIPE_WEBHOOK_SECRET: string | undefined;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare namespace App {
  interface Locals {
    supabase: import('./lib/supabase/server').SupabaseServerClient;
    /** Set by the middleware on /members and /admin. Read it through whoIsSignedIn(). */
    user?: import('@supabase/supabase-js').User;
    login?: import('./lib/auth/signed-in').SignedInLogin;
    household?: import('./lib/auth/signed-in').SignedInHousehold;
    runtime?: {
      env?: {
        SUPABASE_SECRET_KEY?: string;
        TURNSTILE_SECRET_KEY?: string;
        STRIPE_SECRET_KEY?: string;
        STRIPE_WEBHOOK_SECRET?: string;
        [key: string]: string | undefined;
      };
    };
  }
}
