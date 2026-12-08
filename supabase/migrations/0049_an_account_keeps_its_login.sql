-- Anonymising a member no longer takes their account's sign-in with it, or
-- reaches somebody Klubfunder still lists (8 December 2026).
--
-- An account's own login, the one under the account's id (the Klubfunder
-- login, or the first of an account added by hand), is linked to the member
-- the account is named after (lib/sync/own-logins.ts). Anonymising that
-- member anonymised the login, so a parent who stopped training took their
-- children's only sign-in with them, and the next sync, which knows an
-- account by its login's email, added the email again as a new account. The
-- account's own login is now unlinked instead, with its role and flags
-- cleared, since access goes only on a login that's one person's (0028). It
-- goes when the account does, in anonymise_accounts. A login that's one
-- person's own, added on somebody else's account, still goes with them.
--
-- And the two-year rule leaves alone a member Klubfunder still lists
-- (source klubfunder and active, which the sync keeps to the export): the
-- next sync would add them back as somebody new. On request is the
-- superuser's call, as before. retention.ts holds the same rule
-- (listedInKlubfunder), and the two must agree.
--
-- Otherwise as in 0048.
CREATE OR REPLACE FUNCTION public.anonymise_members(p_member_ids uuid[], p_on_request boolean DEFAULT false)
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
      OR (
        public.member_last_involved_on(m.id) <= ((now() AT TIME ZONE 'Europe/London')::date - interval '2 years')::date
        AND NOT (m.source = 'klubfunder' AND m.is_active)
      )
    );

  DELETE FROM public.emergency_contacts WHERE member_id = ANY (due);
  DELETE FROM public.emergency_details WHERE member_id = ANY (due);
  DELETE FROM public.safeguarding_forms WHERE member_id = ANY (due);
  DELETE FROM public.member_groups WHERE member_id = ANY (due);
  UPDATE public.coaches SET is_active = false WHERE member_id = ANY (due);

  UPDATE public.logins
     SET member_id = NULL,
         role = 'member',
         registers_runners = false,
         opens_emergency_contacts = false,
         emergency_contacts_reason = NULL
   WHERE member_id = ANY (due)
     AND id = principal_id;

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
         extra_klubfunder_member_ids = '{}',
         last_seen_in_klubfunder_at = NULL,
         trains_free = false,
         trains_free_reason = NULL,
         is_active = false,
         anonymised_at = now()
   WHERE id = ANY (due);

  RETURN cardinality(due);
END;
$$;
