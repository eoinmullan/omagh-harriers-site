import type { APIRoute } from 'astro';
import { createSupabaseAdminClientFromLocals } from '../../lib/supabase/admin';
import { orThrow } from '../../lib/supabase/or-throw';
import { isLoginId, stillOpensEmergencyContacts } from '../../lib/emergency/still-held';

// Asked by the Emergency contacts section when it opens online signed out,
// about the login its copy was taken for (lib/emergency/still-held.ts). The
// answer is one yes or no about a random id the phone already holds, and says
// nothing else about anybody.
export const POST: APIRoute = async (context) => {
  const body = (await context.request.json().catch(() => ({}))) as { loginId?: unknown };
  if (!isLoginId(body.loginId)) return new Response(null, { status: 400 });

  const login = orThrow(
    await createSupabaseAdminClientFromLocals(context.locals)
      .from('logins')
      .select('is_active, opens_emergency_contacts, household:principal_id(is_active)')
      .eq('id', body.loginId)
      .maybeSingle(),
  );

  return Response.json({ held: stillOpensEmergencyContacts(login) }, { headers: { 'Cache-Control': 'no-store' } });
};
