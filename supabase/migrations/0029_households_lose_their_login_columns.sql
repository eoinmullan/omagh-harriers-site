-- households lose their login columns (Phase 12)
--
-- 0028 moved everything about signing in onto `logins` and left the old
-- columns on `principals` so the code then deployed kept working. Nothing
-- reads them now, so they go, and a household is only who pays: its name,
-- its members, its ledger, whether it's active and where it came from.
--
-- The hook stops saying `app_role: registrar`. A registrar's token says
-- `member` with `registrar: true`, which the app has read since 0028.
-- `registers_runners()` still accepts the old claim, for a token issued in
-- the hour before this ran.

CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  claims jsonb;
  login_role text;
  registers boolean;
  opens_contacts boolean;
BEGIN
  SELECT role, registers_runners, opens_emergency_contacts
    INTO login_role, registers, opens_contacts
  FROM public.logins
  WHERE auth_user_id = (event ->> 'user_id')::uuid;

  claims := event -> 'claims';
  claims := jsonb_set(claims, '{app_role}', to_jsonb(coalesce(login_role, 'none')));
  claims := jsonb_set(claims, '{registrar}', to_jsonb(coalesce(registers, false)));
  claims := jsonb_set(claims, '{emergency_contacts}', to_jsonb(coalesce(opens_contacts, false)));

  event := jsonb_set(event, '{claims}', claims);
  RETURN event;
END;
$$;

-- The hook reads logins now, so it needs nothing from households.
DROP POLICY "Auth admin can read principals for token hook" ON public.principals;
REVOKE SELECT ON TABLE public.principals FROM supabase_auth_admin;

ALTER TABLE public.principals
  DROP CONSTRAINT principals_emergency_contacts_reason_only_while_held,
  DROP CONSTRAINT principals_emergency_contacts_reason_not_blank,
  DROP COLUMN email,
  DROP COLUMN auth_user_id,
  DROP COLUMN role,
  DROP COLUMN terms_accepted_at,
  DROP COLUMN opens_emergency_contacts,
  DROP COLUMN emergency_contacts_reason;
