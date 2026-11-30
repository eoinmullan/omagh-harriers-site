-- The yearly deletion deletes only forms whose season is over (Phase 8
-- review, D8-2).
--
-- 0038's delete_safeguarding_forms deleted whatever ids it was given, trusting
-- /admin/membership's formsToDelete to have chosen them. A bug there, or a
-- form saved for the new season between the page drawing and the button
-- being pressed, would have deleted a current form and the emergency
-- contacts and details it gave. Now the function keeps any form whose season
-- still counts (season_still_counts, 0037), whatever it's asked, and says how
-- many it deleted.

CREATE OR REPLACE FUNCTION public.delete_safeguarding_forms(p_member_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  lapsed uuid[];
BEGIN
  SELECT coalesce(array_agg(f.member_id), '{}') INTO lapsed
  FROM public.safeguarding_forms f
  WHERE f.member_id = ANY (p_member_ids)
    AND NOT public.season_still_counts(f.season);

  DELETE FROM public.emergency_contacts WHERE source = 'form' AND member_id = ANY (lapsed);
  DELETE FROM public.emergency_details WHERE member_id = ANY (lapsed);
  DELETE FROM public.safeguarding_forms WHERE member_id = ANY (lapsed);
  RETURN cardinality(lapsed);
END;
$$;
