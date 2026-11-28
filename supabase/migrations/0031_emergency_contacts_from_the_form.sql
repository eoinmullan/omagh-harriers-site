-- Emergency contacts from the safeguarding form (Phase 8), beside Klubfunder's.
--
-- A member can now have one contact from each source. Emergency contacts
-- shows the form's first, then Klubfunder's if it's a different number: the
-- form is what the household told the club most recently, and a second
-- number to try is worth having at an incident. The sync only ever touches
-- Klubfunder's.
--
-- A contact from the form carries the version of the questions it answered,
-- like the form itself (0030). The section leaves out one that answered older
-- questions, so placeholder answers never reach a coach's phone once the real
-- questions arrive.

ALTER TABLE public.emergency_contacts
  DROP CONSTRAINT emergency_contacts_pkey,
  ADD PRIMARY KEY (member_id, source),
  DROP CONSTRAINT emergency_contacts_source_check,
  ADD CONSTRAINT emergency_contacts_source_check CHECK (source IN ('klubfunder', 'form')),
  ADD COLUMN questions_version integer,
  ADD CONSTRAINT emergency_contacts_form_has_a_version
    CHECK ((source = 'form') = (questions_version IS NOT NULL) AND (questions_version IS NULL OR questions_version > 0));

-- A form and the contact it gives are two tables, so saving one goes through
-- a function: a form saved without its contact would leave a coach calling
-- the number the household has just replaced. Called by the members' page
-- with the service role, which writes for the household it has checked; no
-- login calls it. SECURITY INVOKER, so it adds no rights of its own.
CREATE OR REPLACE FUNCTION public.save_safeguarding_form(
  p_member_id uuid,
  p_answers jsonb,
  p_questions_version integer,
  p_submitted_by uuid,
  p_contact_name text,
  p_contact_phone text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.safeguarding_forms (member_id, answers, questions_version, submitted_by)
  VALUES (p_member_id, p_answers, p_questions_version, p_submitted_by)
  ON CONFLICT (member_id) DO UPDATE
    SET answers = EXCLUDED.answers,
        questions_version = EXCLUDED.questions_version,
        submitted_by = EXCLUDED.submitted_by;

  IF p_contact_phone IS NULL THEN
    DELETE FROM public.emergency_contacts WHERE member_id = p_member_id AND source = 'form';
  ELSE
    INSERT INTO public.emergency_contacts (member_id, source, contact_name, contact_phone, questions_version)
    VALUES (p_member_id, 'form', p_contact_name, p_contact_phone, p_questions_version)
    ON CONFLICT (member_id, source) DO UPDATE
      SET contact_name = EXCLUDED.contact_name,
          contact_phone = EXCLUDED.contact_phone,
          questions_version = EXCLUDED.questions_version;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.save_safeguarding_form(uuid, jsonb, integer, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_safeguarding_form(uuid, jsonb, integer, uuid, text, text) TO service_role;
