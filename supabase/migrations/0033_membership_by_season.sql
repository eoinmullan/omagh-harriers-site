-- membership by season (Phase 13)
--
-- A member's `status` was one value, paid or lapsed, that every Klubfunder
-- sync overwrote from the export's Status column. That column means "paid for
-- the season Klubfunder is selling now", so at the end of a year it turns
-- everybody to lapsed, and a renewal reads as paid for a season that hasn't
-- started. A membership belongs to a season instead, and is never taken away:
-- a 2026 member stays a 2026 member. The sync adds memberships and removes
-- none.
--
-- Standing is worked out, not stored: a member is in good standing if they
-- hold this year's season, or a later one, or last year's while this year's
-- grace period lasts. The same rule is standingOf in
-- lib/membership/standing.ts, and the two must agree. After grace a lapsed
-- member trains as a guest: on their own record, from their account's credit
-- while it covers the session, then paying cash. Their account can't be
-- topped up.

-- memberships ---------------------------------------------------------------

CREATE TABLE public.memberships (
  member_id   uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  season      smallint NOT NULL CHECK (season BETWEEN 2000 AND 2100),
  source      text NOT NULL CHECK (source IN ('klubfunder', 'manual')),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  -- The login that recorded it by hand. NULL for the sync and this backfill.
  recorded_by uuid REFERENCES public.logins(id) ON DELETE SET NULL,
  PRIMARY KEY (member_id, season)
);

COMMENT ON TABLE public.memberships IS
  'One row per member per season they paid for. Added by the Klubfunder sync '
  'or by the superuser; never removed by the sync.';

-- Everybody paid up today paid for 2026.
INSERT INTO public.memberships (member_id, season, source)
SELECT m.id, 2026, m.source
FROM public.members m
WHERE m.status = 'paid' AND m.is_active
ON CONFLICT DO NOTHING;

ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.memberships FROM anon, authenticated;
GRANT SELECT (member_id, season) ON public.memberships TO authenticated;

-- A member id and a year: the registrar app needs it for the due mark and to
-- move a lapsed member to Guests.
CREATE POLICY "Session runners can read every membership"
  ON public.memberships FOR SELECT TO authenticated
  USING ((select public.can_run_a_session()));

CREATE POLICY "An account reads its own members' memberships"
  ON public.memberships FOR SELECT TO authenticated
  USING (member_id IN (
    SELECT m.id FROM public.members m WHERE m.principal_id = (select public.current_household_id())
  ));

-- membership_seasons: each season's grace period ------------------------------

CREATE TABLE public.membership_seasons (
  season        smallint PRIMARY KEY CHECK (season BETWEEN 2000 AND 2100),
  -- Last season's members stay in good standing up to and including this
  -- day, on Omagh's calendar. Inside the season's own year.
  grace_ends_on date NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  updated_by    uuid REFERENCES public.logins(id) ON DELETE SET NULL,
  CONSTRAINT grace_ends_in_its_own_season CHECK (extract(year FROM grace_ends_on) = season)
);

COMMENT ON TABLE public.membership_seasons IS
  'How long last season''s members keep good standing into each season. Set by '
  'the superuser on /admin/membership. No row means no grace.';

INSERT INTO public.membership_seasons (season, grace_ends_on) VALUES (2027, '2027-01-31');

ALTER TABLE public.membership_seasons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.membership_seasons FROM anon, authenticated;
GRANT SELECT (season, grace_ends_on) ON public.membership_seasons TO authenticated;

CREATE POLICY "Anybody signed in reads the grace periods"
  ON public.membership_seasons FOR SELECT TO authenticated
  USING (true);

-- standing ------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.member_in_good_standing(p_member_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  WITH today AS (
    SELECT (now() AT TIME ZONE 'Europe/London')::date AS day,
           extract(year FROM (now() AT TIME ZONE 'Europe/London'))::smallint AS year
  )
  SELECT EXISTS (
    SELECT 1 FROM public.memberships ms, today
    WHERE ms.member_id = p_member_id AND ms.season >= today.year
  ) OR EXISTS (
    SELECT 1 FROM public.memberships ms, today
    JOIN public.membership_seasons g ON g.season = today.year
    WHERE ms.member_id = p_member_id
      AND ms.season = today.year - 1
      AND today.day <= g.grace_ends_on
  );
$$;

CREATE OR REPLACE FUNCTION public.account_in_good_standing(p_principal_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.members m
    WHERE m.principal_id = p_principal_id
      AND m.is_active
      AND public.member_in_good_standing(m.id)
  );
$$;

REVOKE ALL ON FUNCTION public.member_in_good_standing(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.account_in_good_standing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_in_good_standing(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.account_in_good_standing(uuid) TO authenticated, service_role;

-- an account nobody on is a member of can't be topped up --------------------

CREATE OR REPLACE FUNCTION public.top_ups_need_a_member()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.type IN ('top_up_cash', 'top_up_card')
     AND public.account_in_good_standing(NEW.principal_id) IS NOT TRUE THEN
    RAISE EXCEPTION 'Nobody on this account is a member, so it can''t take credit. Credit it already holds still pays for sessions.'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER top_ups_need_a_member
  BEFORE INSERT ON public.credit_transactions
  FOR EACH ROW EXECUTE FUNCTION public.top_ups_need_a_member();

-- a lapsed member pays at the track, on their own record --------------------

ALTER TABLE public.attendance DROP CONSTRAINT attendance_only_guests_pay_at_the_track;

-- sign_in_member, as 0028 left it, with a way to say the runner paid cash.
-- A new argument means a new signature, and two would leave PostgREST unable
-- to choose, so the old one goes. A phone on an older app calls with three
-- arguments and gets the default.
DROP FUNCTION public.sign_in_member(uuid, uuid, uuid);

CREATE FUNCTION public.sign_in_member(
  p_member_id uuid,
  p_session_id uuid,
  p_attendance_id uuid DEFAULT NULL,
  -- The runner handed over the session price, as a guest does. Recorded on
  -- the attendance row, never the ledger. The app offers it only for a
  -- lapsed member whose account doesn't cover the session.
  p_paid_cash boolean DEFAULT false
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
  v_in_standing    boolean;
  v_balance_pence  integer;
  v_cash_pence     integer;
  v_charge_pence   integer;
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

  v_in_standing := public.member_in_good_standing(p_member_id);

  -- What the session costs this runner, and how it's paid. Cash is what the
  -- registrar says was handed over. Otherwise it's the account's credit:
  -- nothing for somebody who trains free while they're a member, and for a
  -- lapsed member only while the credit covers it, since an account that
  -- can't be topped up mustn't be left owing.
  IF p_paid_cash THEN
    v_cash_pence := NULLIF(v_price_pence, 0);
    v_charge_pence := 0;
  ELSIF v_in_standing THEN
    v_charge_pence := CASE WHEN v_trains_free THEN 0 ELSE v_price_pence END;
  ELSE
    v_charge_pence := v_price_pence;
  END IF;

  v_key := 'attendance:' || p_member_id || ':' || p_session_id;

  -- A retry finds its own row below, so only a first sign-in is checked
  -- against the balance.
  IF NOT v_in_standing AND v_charge_pence > 0 AND NOT EXISTS (
    SELECT 1 FROM public.attendance a WHERE a.idempotency_key = v_key
  ) THEN
    SELECT COALESCE(b.balance_pence, 0) INTO v_balance_pence
    FROM public.principal_balances b
    WHERE b.principal_id = v_principal_id;

    IF COALESCE(v_balance_pence, 0) < v_charge_pence THEN
      RAISE EXCEPTION 'This membership has lapsed and the account''s credit doesn''t cover the session. Take the session price in cash.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO public.attendance (id, session_id, member_id, amount_paid_pence, recorded_by, idempotency_key)
  VALUES (
    COALESCE(p_attendance_id, gen_random_uuid()),
    p_session_id,
    p_member_id,
    v_cash_pence,
    v_actor_id,
    v_key
  )
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_attendance_id;

  IF v_attendance_id IS NULL THEN
    SELECT a.id INTO v_attendance_id
    FROM public.attendance a
    WHERE a.idempotency_key = v_key;

    IF v_attendance_id IS NULL THEN
      RAISE EXCEPTION 'Could not record that sign-in.' USING ERRCODE = 'P0001';
    END IF;

    -- Already signed in, by the other phone or an earlier attempt, and
    -- whatever was paid was settled then.
    v_charge_pence := 0;
  END IF;

  -- The phone named a row and got a different one back: the other phone got
  -- there first. Record what this phone's id now means, so its untick can
  -- find the row.
  IF p_attendance_id IS NOT NULL AND p_attendance_id <> v_attendance_id THEN
    INSERT INTO public.attendance_aliases (alias_id, attendance_id)
    VALUES (p_attendance_id, v_attendance_id)
    ON CONFLICT DO NOTHING;
  END IF;

  IF v_charge_pence > 0 THEN
    INSERT INTO public.credit_transactions (
      principal_id, member_id, amount_pence, type, idempotency_key, created_by, session_id
    )
    VALUES (
      v_principal_id,
      p_member_id,
      -v_charge_pence,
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

REVOKE ALL ON FUNCTION public.sign_in_member(uuid, uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sign_in_member(uuid, uuid, uuid, boolean) TO authenticated;
