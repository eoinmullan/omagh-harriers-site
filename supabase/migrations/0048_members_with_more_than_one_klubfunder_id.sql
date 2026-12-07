-- One member, more than one Klubfunder id (7 December 2026).
--
-- Somebody who registers again in Klubfunder instead of renewing gets a new
-- MemberId, and Klubfunder offers no way to merge the two. Both go on
-- appearing in every export. The sync now treats a second id that arrives
-- under the same email, name and date of birth as the same person, and
-- records it here, so either id finds the member (lib/sync/klubfunder.ts).
-- Klubfunder stays as it is.

ALTER TABLE public.members
  ADD COLUMN extra_klubfunder_member_ids text[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT members_extra_klubfunder_ids_not_the_main_one
    CHECK (klubfunder_member_id IS NULL OR NOT (klubfunder_member_id = ANY (extra_klubfunder_member_ids)));

COMMENT ON COLUMN public.members.extra_klubfunder_member_ids IS
  'Further Klubfunder MemberIds for this member: the same person registered again rather than renewing. Written by the sync.';

-- Anonymising a member clears these too, as it clears klubfunder_member_id.
-- Otherwise as in 0046.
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

-- The one member already on file twice, from before the sync merged them:
-- Klubfunder 55036 (her 2026 season, and her login) and 56306 (2027), one
-- account, the same name and date of birth. 56306 becomes 55036's extra id,
-- its season moves across, and its row goes. Its Klubfunder contact goes
-- with it, and the next sync writes the export's onto the member kept.
-- Attendance and the ledger refuse the delete if either has been used.
DO $$
DECLARE
  kept constant uuid := 'eb2a492a-5376-4f4d-8fdc-0ee47d9803b3';
  extra constant uuid := 'a2593621-8335-41cf-8152-467a224cf9f4';
BEGIN
  IF EXISTS (SELECT 1 FROM public.members WHERE id = kept AND klubfunder_member_id = '55036')
     AND EXISTS (SELECT 1 FROM public.members WHERE id = extra AND klubfunder_member_id = '56306') THEN
    UPDATE public.memberships SET member_id = kept
     WHERE member_id = extra
       AND season NOT IN (SELECT season FROM public.memberships WHERE member_id = kept);
    DELETE FROM public.members WHERE id = extra;
    UPDATE public.members SET extra_klubfunder_member_ids = '{56306}' WHERE id = kept;
  END IF;
END;
$$;
