-- Two emergency contacts from the safeguarding form (Phase 8).
--
-- The real form asks for two legally responsible adults, each with a name, a
-- relationship to the child and a number. A member can now have up to two
-- contacts from the form, kept in the form's order as `position` 1 and 2,
-- beside the one from Klubfunder, which is always position 1. Emergency
-- contacts shows the form's in order, then Klubfunder's unless it repeats a
-- number (whoToCall in lib/emergency/copy.ts).
--
-- Replaces 0031's save_safeguarding_form, which took one contact as two text
-- arguments and upserted on (member_id, source), a key that no longer exists.
-- The form is behind the WIP flag in production, so nothing live calls it
-- between this migration and the code that calls the new one.

ALTER TABLE public.emergency_contacts
  ADD COLUMN position smallint NOT NULL DEFAULT 1,
  ADD COLUMN contact_relationship text,
  ADD CONSTRAINT emergency_contacts_position_check
    CHECK (position IN (1, 2) AND (source = 'form' OR position = 1)),
  ADD CONSTRAINT emergency_contacts_relationship_not_blank
    CHECK (contact_relationship IS NULL OR btrim(contact_relationship) <> ''),
  ADD CONSTRAINT emergency_contacts_relationship_only_from_the_form
    CHECK (source = 'form' OR contact_relationship IS NULL),
  DROP CONSTRAINT emergency_contacts_pkey,
  ADD PRIMARY KEY (member_id, source, position);

DROP FUNCTION public.save_safeguarding_form(uuid, jsonb, integer, uuid, text, text);

-- A form and the contacts it gives are two tables, so saving one goes
-- through a function: a form saved without its contacts would leave a coach
-- calling a number the household has just replaced. The form's contacts are
-- replaced as a whole, in the order given; an empty list clears them. Called
-- by the members' page with the service role, which writes for the household
-- it has checked; no login calls it. SECURITY INVOKER, so it adds no rights
-- of its own.
CREATE FUNCTION public.save_safeguarding_form(
  p_member_id uuid,
  p_answers jsonb,
  p_questions_version integer,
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

  INSERT INTO public.safeguarding_forms (member_id, answers, questions_version, submitted_by)
  VALUES (p_member_id, p_answers, p_questions_version, p_submitted_by)
  ON CONFLICT (member_id) DO UPDATE
    SET answers = EXCLUDED.answers,
        questions_version = EXCLUDED.questions_version,
        submitted_by = EXCLUDED.submitted_by;

  DELETE FROM public.emergency_contacts WHERE member_id = p_member_id AND source = 'form';

  INSERT INTO public.emergency_contacts
    (member_id, source, position, contact_name, contact_relationship, contact_phone, questions_version)
  SELECT p_member_id, 'form', contact.position, contact.value ->> 'name', contact.value ->> 'relationship', contact.value ->> 'phone', p_questions_version
  FROM jsonb_array_elements(p_contacts) WITH ORDINALITY AS contact(value, position);
END;
$$;

REVOKE ALL ON FUNCTION public.save_safeguarding_form(uuid, jsonb, integer, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_safeguarding_form(uuid, jsonb, integer, uuid, jsonb) TO service_role;
