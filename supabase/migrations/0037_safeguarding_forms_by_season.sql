-- A safeguarding form per season (Phase 8).
--
-- The club re-registers every junior each year, and a child's school year
-- changes every September, so a form is for a membership season: the season
-- on sale when it was saved (lib/membership/seasons.ts). It counts by the rule
-- a membership counts by (standingOf, member_in_good_standing): this
-- calendar year's season or a later one, or last year's until this year's
-- grace period ends. After that it's deleted at the yearly step on
-- /admin/membership (OPERATIONS.md, Membership seasons, once a year).
--
-- Still one row per member: next season's form replaces this one when it's
-- saved, which is half of the retention rule on its own.

ALTER TABLE public.safeguarding_forms ADD COLUMN season smallint;

-- The forms on file before this are placeholder answers, saved in 2026.
UPDATE public.safeguarding_forms
SET season = extract(year FROM (updated_at AT TIME ZONE 'Europe/London'))::smallint;

ALTER TABLE public.safeguarding_forms
  ALTER COLUMN season SET NOT NULL,
  ADD CONSTRAINT safeguarding_forms_season_check CHECK (season BETWEEN 2000 AND 2100);

-- Whether a season still counts today, as standingOf in
-- lib/membership/standing.ts works it out. The two must agree.
CREATE FUNCTION public.season_still_counts(p_season smallint)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  WITH today AS (
    SELECT (now() AT TIME ZONE 'Europe/London')::date AS day,
           extract(year FROM (now() AT TIME ZONE 'Europe/London'))::smallint AS year
  )
  SELECT p_season >= today.year
      OR (p_season = today.year - 1 AND EXISTS (
            SELECT 1 FROM public.membership_seasons g
            WHERE g.season = today.year AND today.day <= g.grace_ends_on))
  FROM today;
$$;

REVOKE ALL ON FUNCTION public.season_still_counts(smallint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.season_still_counts(smallint) TO authenticated, service_role;

-- 0032's check, now also leaving out a form whose season no longer counts.
-- Same as childrenWithNoForm in lib/safeguarding/forms.ts.
CREATE OR REPLACE FUNCTION public.members_with_no_safeguarding_form(p_questions_version integer)
RETURNS SETOF uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.can_run_a_session() IS NOT TRUE THEN
    RAISE EXCEPTION 'Only somebody who runs sessions can see who has no safeguarding form.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT m.id
  FROM public.members m
  LEFT JOIN public.safeguarding_forms f
    ON f.member_id = m.id
   AND f.questions_version = p_questions_version
   AND public.season_still_counts(f.season)
  WHERE m.is_active
    AND m.date_of_birth > ((now() AT TIME ZONE 'Europe/London')::date - interval '18 years')
    AND f.member_id IS NULL;
END;
$$;

-- 0036's save, with the season the form is for.
DROP FUNCTION public.save_safeguarding_form(uuid, jsonb, integer, uuid, jsonb);

CREATE FUNCTION public.save_safeguarding_form(
  p_member_id uuid,
  p_answers jsonb,
  p_questions_version integer,
  p_season smallint,
  p_submitted_by uuid,
  p_contacts jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF jsonb_typeof(p_contacts) IS DISTINCT FROM 'array' OR jsonb_array_length(p_contacts) > 2 THEN
    RAISE EXCEPTION 'p_contacts must be an array of at most two contacts';
  END IF;

  INSERT INTO public.safeguarding_forms (member_id, answers, questions_version, season, submitted_by)
  VALUES (p_member_id, p_answers, p_questions_version, p_season, p_submitted_by)
  ON CONFLICT (member_id) DO UPDATE
    SET answers = EXCLUDED.answers,
        questions_version = EXCLUDED.questions_version,
        season = EXCLUDED.season,
        submitted_by = EXCLUDED.submitted_by;

  DELETE FROM public.emergency_contacts WHERE member_id = p_member_id AND source = 'form';

  INSERT INTO public.emergency_contacts
    (member_id, source, position, contact_name, contact_relationship, contact_phone, questions_version)
  SELECT p_member_id, 'form', contact.position, contact.value ->> 'name', contact.value ->> 'relationship', contact.value ->> 'phone', p_questions_version
  FROM jsonb_array_elements(p_contacts) WITH ORDINALITY AS contact(value, position);
END;
$$;

REVOKE ALL ON FUNCTION public.save_safeguarding_form(uuid, jsonb, integer, smallint, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_safeguarding_form(uuid, jsonb, integer, smallint, uuid, jsonb) TO service_role;

-- Deleting a lapsed season's forms is the superuser's yearly step on
-- /admin/membership. The page works out which (formsToDelete), and deletes
-- each form with the emergency contacts it gave, together.
CREATE FUNCTION public.delete_safeguarding_forms(p_member_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  deleted integer;
BEGIN
  DELETE FROM public.emergency_contacts WHERE source = 'form' AND member_id = ANY (p_member_ids);
  DELETE FROM public.safeguarding_forms WHERE member_id = ANY (p_member_ids);
  GET DIAGNOSTICS deleted = ROW_COUNT;
  RETURN deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_safeguarding_forms(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_safeguarding_forms(uuid[]) TO service_role;
