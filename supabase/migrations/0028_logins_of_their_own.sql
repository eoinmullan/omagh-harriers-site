-- logins of their own (Phase 12)
--
-- A household and a login were one `principals` row, so a role or Emergency
-- contacts sat on an email, and a family email shared by two adults and two
-- teenagers made all four of them a registrar. Logins now have a table of
-- their own. A household is who pays: its name, its members, its ledger. A
-- login is an email that signs into one household, with its own terms,
-- role and flags, and, when it's one person's, whose it is.
--
-- A household has one login, from Klubfunder, unless the superuser adds
-- another. A login is one person's when it names a member, or carries a
-- person's name for somebody who isn't one. Access only goes on a login
-- that's one person's, and the database refuses it on any other.
--
-- Registrar stops being a role and becomes a flag, `registers_runners`,
-- beside `opens_emergency_contacts`. The role keeps member, admin and
-- superuser. An admin runs sessions without the flag, as before.
--
-- This migration is additive, so the code already deployed keeps working
-- until the code that reads logins replaces it:
--
--   * every household gets a login under the household's own id. Today the
--     two are one row, so every "who did it" column already holds the right
--     login's id, and re-pointing those columns at `logins` rewrites no row.
--     That matters for the ledger and the openings log, which refuse UPDATE
--   * the old login columns stay on `principals`, unread by the new code, and
--     go in the next migration once nothing reads them. `principals.email`
--     stops being required so the new code needn't write it
--   * the hook still says `app_role: registrar` for a registrar, beside the
--     new `registrar` claim, for the registrar app already on phones

-- the table ---------------------------------------------------------------

CREATE TABLE public.logins (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  principal_id               uuid NOT NULL REFERENCES public.principals(id) ON DELETE RESTRICT,
  email                      citext NOT NULL UNIQUE,
  auth_user_id               uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  member_id                  uuid UNIQUE REFERENCES public.members(id) ON DELETE RESTRICT,
  person_name                text,
  role                       text NOT NULL DEFAULT 'member'
                               CHECK (role IN ('member', 'admin', 'superuser')),
  registers_runners          boolean NOT NULL DEFAULT false,
  opens_emergency_contacts   boolean NOT NULL DEFAULT false,
  emergency_contacts_reason  text,
  is_active                  boolean NOT NULL DEFAULT true,
  source                     text NOT NULL DEFAULT 'manual'
                               CHECK (source IN ('klubfunder', 'manual')),
  terms_accepted_at          timestamptz,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT logins_a_member_or_a_name
    CHECK (member_id IS NULL OR person_name IS NULL),
  CONSTRAINT logins_person_name_not_blank
    CHECK (person_name IS NULL OR length(btrim(person_name)) > 0),
  CONSTRAINT logins_access_only_on_ones_own
    CHECK (
      (role = 'member' AND NOT registers_runners AND NOT opens_emergency_contacts)
      OR member_id IS NOT NULL
      OR person_name IS NOT NULL
    ),
  CONSTRAINT logins_emergency_contacts_reason_only_while_held
    CHECK (opens_emergency_contacts OR emergency_contacts_reason IS NULL),
  CONSTRAINT logins_emergency_contacts_reason_not_blank
    CHECK (emergency_contacts_reason IS NULL OR length(btrim(emergency_contacts_reason)) > 0)
);

CREATE INDEX logins_principal_id_idx ON public.logins (principal_id);

CREATE TRIGGER logins_set_updated_at
  BEFORE UPDATE ON public.logins
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.logins IS
  'An email that signs into one household. One per household from Klubfunder; more added by the superuser.';
COMMENT ON COLUMN public.logins.member_id IS
  'The member whose own login this is. NULL with no person_name: a shared login, which can hold no access.';
COMMENT ON COLUMN public.logins.person_name IS
  'Whose login this is, for somebody who is not a member.';

-- one login per household, under the household's id ---------------------
--
-- A household's login names a member when it holds access: the member of
-- that household whose name is the household's, which is how every
-- volunteer's household was named, fadas and punctuation aside. Failing
-- that it carries the household's name as a person's name, as the
-- hand-added logins with no members do.
-- Logins with no access stay shared until the superuser says otherwise.

INSERT INTO public.logins (
  id, principal_id, email, auth_user_id, member_id, person_name, role,
  registers_runners, opens_emergency_contacts, emergency_contacts_reason,
  is_active, source, terms_accepted_at, created_at
)
SELECT
  p.id,
  p.id,
  p.email,
  p.auth_user_id,
  CASE WHEN holds_access THEN own_member.id END,
  CASE WHEN holds_access AND own_member.id IS NULL THEN p.display_name END,
  CASE WHEN p.role = 'registrar' THEN 'member' ELSE p.role END,
  p.role = 'registrar',
  p.opens_emergency_contacts,
  p.emergency_contacts_reason,
  p.is_active,
  p.source,
  p.terms_accepted_at,
  p.created_at
FROM public.principals p
CROSS JOIN LATERAL (SELECT p.role <> 'member' OR p.opens_emergency_contacts AS holds_access) access
LEFT JOIN LATERAL (
  SELECT m.id
  FROM public.members m
  WHERE m.principal_id = p.id
    AND m.is_active
    AND regexp_replace(translate(lower(m.first_name || m.surname), 'áéíóúàèìòùäëïöü', 'aeiouaeiouaeiou'), '[^a-z]', '', 'g')
      = regexp_replace(translate(lower(p.display_name), 'áéíóúàèìòùäëïöü', 'aeiouaeiouaeiou'), '[^a-z]', '', 'g')
  ORDER BY m.date_of_birth
  LIMIT 1
) own_member ON true;

ALTER TABLE public.principals ALTER COLUMN email DROP NOT NULL;

-- "who did it" names a login ---------------------------------------------

ALTER TABLE public.credit_transactions
  DROP CONSTRAINT credit_transactions_created_by_fkey,
  ADD CONSTRAINT credit_transactions_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES public.logins(id) ON DELETE RESTRICT;

ALTER TABLE public.training_sessions
  DROP CONSTRAINT training_sessions_created_by_fkey,
  ADD CONSTRAINT training_sessions_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES public.logins(id) ON DELETE RESTRICT;

ALTER TABLE public.guests
  DROP CONSTRAINT guests_created_by_fkey,
  ADD CONSTRAINT guests_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES public.logins(id) ON DELETE RESTRICT;

ALTER TABLE public.attendance
  DROP CONSTRAINT attendance_recorded_by_fkey,
  ADD CONSTRAINT attendance_recorded_by_fkey
    FOREIGN KEY (recorded_by) REFERENCES public.logins(id) ON DELETE RESTRICT;

-- who is signed in --------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_login_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT id FROM public.logins WHERE auth_user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_household_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT principal_id FROM public.logins WHERE auth_user_id = auth.uid();
$$;

-- NULL-safe, as opens_emergency_contacts() is. `app_role: registrar` still
-- counts, for a token issued before this migration.
CREATE OR REPLACE FUNCTION public.registers_runners()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT coalesce((auth.jwt() ->> 'registrar')::boolean, false)
      OR coalesce(public.current_app_role() = 'registrar', false);
$$;

CREATE OR REPLACE FUNCTION public.can_run_a_session()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(public.current_app_role() IN ('admin', 'superuser'), false)
      OR public.registers_runners();
$$;

CREATE OR REPLACE FUNCTION public.own_household_member_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT m.id FROM public.members m WHERE m.principal_id = public.current_household_id();
$$;

-- the hook ----------------------------------------------------------------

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

  IF login_role IS NULL THEN
    claims := jsonb_set(claims, '{app_role}', '"none"'::jsonb);
  ELSIF login_role = 'member' AND registers THEN
    -- For the registrar app already on phones. Goes in the next migration.
    claims := jsonb_set(claims, '{app_role}', '"registrar"'::jsonb);
  ELSE
    claims := jsonb_set(claims, '{app_role}', to_jsonb(login_role));
  END IF;

  claims := jsonb_set(claims, '{registrar}', to_jsonb(coalesce(registers, false)));
  claims := jsonb_set(claims, '{emergency_contacts}', to_jsonb(coalesce(opens_contacts, false)));

  event := jsonb_set(event, '{claims}', claims);
  RETURN event;
END;
$$;

GRANT SELECT ON TABLE public.logins TO supabase_auth_admin;

-- what a login may read ---------------------------------------------------

ALTER TABLE public.logins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth admin can read logins for token hook"
  ON public.logins
  FOR SELECT
  TO supabase_auth_admin
  USING (true);

CREATE POLICY "A login reads its own row"
  ON public.logins
  FOR SELECT
  TO authenticated
  USING (auth_user_id = (select auth.uid()));

-- Every write goes through the service role, as for principals (0016). The
-- columns are those read without it: the middleware, the RLS helpers, the
-- registrar app and Emergency contacts. Not the email.
REVOKE ALL ON public.logins FROM anon, authenticated;
GRANT SELECT (
  id, principal_id, auth_user_id, member_id, person_name, role,
  registers_runners, opens_emergency_contacts, is_active, terms_accepted_at
) ON public.logins TO authenticated;

ALTER POLICY "Principals can read their own row" ON public.principals
  USING (id = (select public.current_household_id()));

ALTER POLICY "Principals can read their own household's members" ON public.members
  USING (principal_id = (select public.current_household_id()));

ALTER POLICY "Principals can read their own household's transactions" ON public.credit_transactions
  USING (principal_id = (select public.current_household_id()));

ALTER POLICY "Registrars can read all principals" ON public.principals
  USING ((select public.registers_runners()));

ALTER POLICY "Registrars can read all members" ON public.members
  USING ((select public.registers_runners()));

ALTER POLICY "A login records its own openings" ON public.emergency_contact_openings
  WITH CHECK (opened_by = (select public.current_login_id()));

-- the sign-in functions record the login ----------------------------------

-- sign_in_member, as 0025 left it, recording the login rather than the household.
CREATE OR REPLACE FUNCTION public.sign_in_member(
  p_member_id uuid,
  p_session_id uuid,
  p_attendance_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id       uuid;
  v_principal_id   uuid;
  v_price_pence    integer;
  v_is_cancelled   boolean;
  v_key            text;
  v_attendance_id  uuid;
  v_trains_free    boolean;
BEGIN
  IF public.can_run_a_session() IS NOT TRUE THEN
    RAISE EXCEPTION 'Only a registrar, admin or superuser can sign runners in.'
      USING ERRCODE = '42501';
  END IF;

  v_actor_id := public.current_login_id();

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'No login is attached to this sign-in.' USING ERRCODE = '42501';
  END IF;

  SELECT s.price_pence, s.is_cancelled INTO v_price_pence, v_is_cancelled
  FROM public.training_sessions s
  WHERE s.id = p_session_id;

  IF v_price_pence IS NULL THEN
    RAISE EXCEPTION 'That session no longer exists.' USING ERRCODE = 'P0002';
  END IF;

  IF v_is_cancelled THEN
    RAISE EXCEPTION 'That session was cancelled.' USING ERRCODE = 'P0001';
  END IF;

  SELECT m.principal_id, m.trains_free INTO v_principal_id, v_trains_free
  FROM public.members m
  WHERE m.id = p_member_id;

  IF v_principal_id IS NULL THEN
    RAISE EXCEPTION 'That member no longer exists.' USING ERRCODE = 'P0002';
  END IF;

  v_key := 'attendance:' || p_member_id || ':' || p_session_id;

  INSERT INTO public.attendance (id, session_id, member_id, recorded_by, idempotency_key)
  VALUES (
    COALESCE(p_attendance_id, gen_random_uuid()),
    p_session_id,
    p_member_id,
    v_actor_id,
    v_key
  )
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_attendance_id;

  IF v_attendance_id IS NULL THEN
    SELECT a.id INTO v_attendance_id
    FROM public.attendance a
    WHERE a.idempotency_key = v_key;
  END IF;

  IF v_attendance_id IS NULL THEN
    RAISE EXCEPTION 'Could not record that sign-in.' USING ERRCODE = 'P0001';
  END IF;

  -- The phone named a row and got a different one back: the other phone got
  -- there first. Record what this phone's id now means, so its untick can
  -- find the row.
  IF p_attendance_id IS NOT NULL AND p_attendance_id <> v_attendance_id THEN
    INSERT INTO public.attendance_aliases (alias_id, attendance_id)
    VALUES (p_attendance_id, v_attendance_id)
    ON CONFLICT DO NOTHING;
  END IF;

  -- Somebody who trains free is signed in like anybody else; only the charge
  -- is left out, as at a free session.
  IF v_price_pence > 0 AND v_trains_free IS NOT TRUE THEN
    INSERT INTO public.credit_transactions (
      principal_id, member_id, amount_pence, type, idempotency_key, created_by, session_id
    )
    VALUES (
      v_principal_id,
      p_member_id,
      -v_price_pence,
      'session',
      'session:' || v_attendance_id,
      v_actor_id,
      p_session_id
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_attendance_id;
END;
$$;

-- undo_member_sign_in, as 0019 left it, recording the login rather than the household.
CREATE OR REPLACE FUNCTION public.undo_member_sign_in(p_attendance_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id     uuid;
  v_row_id       uuid;
  v_member_id    uuid;
  v_session_id   uuid;
  v_principal_id uuid;
  v_group_name   text;
  v_refund_pence integer;
BEGIN
  IF public.can_run_a_session() IS NOT TRUE THEN
    RAISE EXCEPTION 'Only a registrar, admin or superuser can undo a sign-in.'
      USING ERRCODE = '42501';
  END IF;

  v_actor_id := public.current_login_id();

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'No login is attached to this sign-in.' USING ERRCODE = '42501';
  END IF;

  -- The row this phone named, or failing that, the row its id was found to
  -- mean when it ticked.
  SELECT a.id, a.member_id, a.session_id INTO v_row_id, v_member_id, v_session_id
  FROM public.attendance a
  WHERE a.id = p_attendance_id;

  IF v_row_id IS NULL THEN
    SELECT a.id, a.member_id, a.session_id INTO v_row_id, v_member_id, v_session_id
    FROM public.attendance_aliases al
    JOIN public.attendance a ON a.id = al.attendance_id
    WHERE al.alias_id = p_attendance_id;
  END IF;

  -- Neither: already undone, by an earlier attempt or by the other phone.
  IF v_row_id IS NULL THEN
    RETURN;
  END IF;

  IF v_member_id IS NULL THEN
    RAISE EXCEPTION 'That is a guest. Delete the attendance row instead.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT t.principal_id, -t.amount_pence
    INTO v_principal_id, v_refund_pence
  FROM public.credit_transactions t
  WHERE t.idempotency_key = 'session:' || v_row_id;

  SELECT g.name INTO v_group_name
  FROM public.training_sessions s
  JOIN public.groups g ON g.id = s.group_id
  WHERE s.id = v_session_id;

  -- Money first, so that the delete below satisfies attendance_keeps_its_money.
  IF v_refund_pence IS NOT NULL AND v_refund_pence > 0 THEN
    INSERT INTO public.credit_transactions (
      principal_id, member_id, amount_pence, type, idempotency_key, created_by, session_id, notes
    )
    VALUES (
      v_principal_id,
      v_member_id,
      v_refund_pence,
      'manual_adjustment',
      'untick:' || v_row_id,
      v_actor_id,
      v_session_id,
      COALESCE(v_group_name, 'Training') || ' sign-in corrected'
    )
    ON CONFLICT DO NOTHING;
  END IF;

  DELETE FROM public.attendance WHERE id = v_row_id;
END;
$$;

-- sign_in_guest, as 0023 left it, recording the login rather than the household.
CREATE OR REPLACE FUNCTION public.sign_in_guest(
  p_guest_id uuid,
  p_session_id uuid,
  p_attendance_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id      uuid;
  v_price_pence   integer;
  v_is_cancelled  boolean;
  v_key           text;
  v_attendance_id uuid;
BEGIN
  IF public.can_run_a_session() IS NOT TRUE THEN
    RAISE EXCEPTION 'Only a registrar, admin or superuser can sign guests in.'
      USING ERRCODE = '42501';
  END IF;

  v_actor_id := public.current_login_id();

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'No login is attached to this sign-in.' USING ERRCODE = '42501';
  END IF;

  SELECT s.price_pence, s.is_cancelled INTO v_price_pence, v_is_cancelled
  FROM public.training_sessions s
  WHERE s.id = p_session_id;

  IF v_price_pence IS NULL THEN
    RAISE EXCEPTION 'That session no longer exists.' USING ERRCODE = 'P0002';
  END IF;

  IF v_is_cancelled THEN
    RAISE EXCEPTION 'That session was cancelled.' USING ERRCODE = 'P0001';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.guests g WHERE g.id = p_guest_id) THEN
    RAISE EXCEPTION 'That guest no longer exists.' USING ERRCODE = 'P0002';
  END IF;

  v_key := 'attendance:guest:' || p_guest_id || ':' || p_session_id;

  -- A free session records NULL, not 0: the column is checked > 0.
  INSERT INTO public.attendance (id, session_id, guest_id, amount_paid_pence, recorded_by, idempotency_key)
  VALUES (
    COALESCE(p_attendance_id, gen_random_uuid()),
    p_session_id,
    p_guest_id,
    NULLIF(v_price_pence, 0),
    v_actor_id,
    v_key
  )
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_attendance_id;

  IF v_attendance_id IS NULL THEN
    SELECT a.id INTO v_attendance_id
    FROM public.attendance a
    WHERE a.idempotency_key = v_key;
  END IF;

  IF v_attendance_id IS NULL THEN
    RAISE EXCEPTION 'Could not record that sign-in.' USING ERRCODE = 'P0001';
  END IF;

  -- The other phone got there first. Record what this phone's id now means,
  -- so its untick can find the row.
  IF p_attendance_id IS NOT NULL AND p_attendance_id <> v_attendance_id THEN
    INSERT INTO public.attendance_aliases (alias_id, attendance_id)
    VALUES (p_attendance_id, v_attendance_id)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_attendance_id;
END;
$$;
