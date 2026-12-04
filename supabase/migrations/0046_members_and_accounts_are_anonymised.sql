-- A member's details are removed two years after their membership lapses,
-- or sooner on request, and an account's once all its members' are
-- (4 December 2026, round 1 privacy review, P4).
--
-- The privacy notice promises it. Nothing can be deleted: the ledger,
-- attendance, coaching and the logs all point at the member and the account,
-- and old nights' takings have to keep adding up. So they're anonymised, as
-- guests are (0044): the row stays, with nothing on it that says who it was.
-- Their seasons, attendance, ledger lines and coaching stay as they are, since
-- none of them holds a name.
--
-- The Klubfunder sync does it as housekeeping (lib/sync/housekeeping.ts), and
-- the superuser does it on request from a member's page. The sign-ins
-- themselves are deleted through the Admin API afterwards, which the database
-- can't do.

ALTER TABLE public.members ADD COLUMN anonymised_at timestamptz;
ALTER TABLE public.principals ADD COLUMN anonymised_at timestamptz;

COMMENT ON COLUMN public.members.anonymised_at IS
  'When the member''s details were removed, two years after their membership lapsed or on request. Left out of every list and search.';
COMMENT ON COLUMN public.principals.anonymised_at IS
  'When the account''s details were removed, once all its members'' had been. Left out of every list and search.';

-- An empty date of birth rather than a made-up one, which some report would
-- one day count. Only an anonymised member may have none.
ALTER TABLE public.members ALTER COLUMN date_of_birth DROP NOT NULL;
ALTER TABLE public.members
  ADD CONSTRAINT members_date_of_birth_until_anonymised
    CHECK (date_of_birth IS NOT NULL OR anonymised_at IS NOT NULL);

-- The day a member was last involved with the club: the day their last
-- season stopped counting (the day after the next season's grace period, or
-- 1 January with none), or the last night they trained, whichever is later.
-- A member who never held a season counts from when they were added. The same
-- rule as lastInvolvedOn in lib/membership/retention.ts, and the two must
-- agree.
CREATE FUNCTION public.member_last_involved_on(p_member_id uuid)
RETURNS date
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  WITH last_season AS (
    SELECT max(season) AS season FROM public.memberships WHERE member_id = p_member_id
  )
  SELECT greatest(
    coalesce(
      (SELECT coalesce(g.grace_ends_on + 1, make_date(ls.season + 1, 1, 1))
         FROM last_season ls
         LEFT JOIN public.membership_seasons g ON g.season = ls.season + 1
        WHERE ls.season IS NOT NULL),
      (SELECT (m.created_at AT TIME ZONE 'Europe/London')::date FROM public.members m WHERE m.id = p_member_id)
    ),
    (SELECT max((s.starts_at AT TIME ZONE 'Europe/London')::date)
       FROM public.attendance a
       JOIN public.training_sessions s ON s.id = a.session_id
      WHERE a.member_id = p_member_id)
  );
$$;

REVOKE ALL ON FUNCTION public.member_last_involved_on(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_last_involved_on(uuid) TO service_role;

-- Anonymises the members given, and the logins that are theirs alone. Never
-- one in good standing, whatever it's asked. Unless it's on request, never
-- one involved with the club in the last two years either, as anonymise_guests
-- keeps a guest seen within the year. Says how many it anonymised. The
-- service role's alone.
CREATE FUNCTION public.anonymise_members(p_member_ids uuid[], p_on_request boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  due uuid[];
BEGIN
  SELECT coalesce(array_agg(m.id), '{}') INTO due
  FROM public.members m
  WHERE m.id = ANY (p_member_ids)
    AND m.anonymised_at IS NULL
    AND public.member_in_good_standing(m.id) IS NOT TRUE
    AND (
      p_on_request
      OR public.member_last_involved_on(m.id) <= ((now() AT TIME ZONE 'Europe/London')::date - interval '2 years')::date
    );

  DELETE FROM public.emergency_contacts WHERE member_id = ANY (due);
  DELETE FROM public.emergency_details WHERE member_id = ANY (due);
  DELETE FROM public.safeguarding_forms WHERE member_id = ANY (due);
  DELETE FROM public.member_groups WHERE member_id = ANY (due);
  UPDATE public.coaches SET is_active = false WHERE member_id = ANY (due);

  UPDATE public.logins
     SET email = 'anonymised-' || id || '@invalid',
         is_active = false,
         role = 'member',
         registers_runners = false,
         opens_emergency_contacts = false,
         emergency_contacts_reason = NULL
   WHERE member_id = ANY (due);

  UPDATE public.members
     SET first_name = 'Anonymised',
         surname = 'Member',
         date_of_birth = NULL,
         gender = NULL,
         athletic_association_number = NULL,
         klubfunder_member_id = NULL,
         last_seen_in_klubfunder_at = NULL,
         trains_free = false,
         trains_free_reason = NULL,
         is_active = false,
         anonymised_at = now()
   WHERE id = ANY (due);

  RETURN cardinality(due);
END;
$$;

REVOKE ALL ON FUNCTION public.anonymise_members(uuid[], boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anonymise_members(uuid[], boolean) TO service_role;

-- Anonymises the accounts given, and every login to them. Only an account
-- with members, all of them anonymised, a balance of nothing, and no login
-- that's an associate's: what an account holds is the money's, and an
-- associate isn't a member, so isn't covered by the two-year rule. Says how
-- many it anonymised. The service role's alone.
CREATE FUNCTION public.anonymise_accounts(p_principal_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  due uuid[];
BEGIN
  SELECT coalesce(array_agg(p.id), '{}') INTO due
  FROM public.principals p
  WHERE p.id = ANY (p_principal_ids)
    AND p.anonymised_at IS NULL
    AND EXISTS (SELECT 1 FROM public.members m WHERE m.principal_id = p.id)
    AND NOT EXISTS (SELECT 1 FROM public.members m WHERE m.principal_id = p.id AND m.anonymised_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM public.logins l WHERE l.principal_id = p.id AND l.associate_id IS NOT NULL)
    AND coalesce((SELECT sum(t.amount_pence) FROM public.credit_transactions t WHERE t.principal_id = p.id), 0) = 0;

  UPDATE public.logins
     SET email = 'anonymised-' || id || '@invalid',
         is_active = false,
         role = 'member',
         registers_runners = false,
         opens_emergency_contacts = false,
         emergency_contacts_reason = NULL
   WHERE principal_id = ANY (due);

  UPDATE public.principals
     SET display_name = 'Anonymised account',
         is_active = false,
         last_seen_in_klubfunder_at = NULL,
         anonymised_at = now()
   WHERE id = ANY (due);

  RETURN cardinality(due);
END;
$$;

REVOKE ALL ON FUNCTION public.anonymise_accounts(uuid[]) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anonymise_accounts(uuid[]) TO service_role;
