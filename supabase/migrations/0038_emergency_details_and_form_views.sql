-- What to know about a child at an incident, and a record of every admin
-- view of a safeguarding form (Phase 8, decisions of 30 November 2026).
--
-- Emergency contacts flag holders see a child's medical conditions,
-- medication and support needs, and whether their parent said no to basic
-- first aid, beside the contacts. Admins can read a whole form, to check the
-- club's data is good, and every view is recorded.

-- emergency details ---------------------------------------------------------
--
-- Copied from the form when it's saved, as its contacts are (0036), so a flag
-- holder reads these columns and nothing else of the form: not the adults'
-- emails, the school or the answer about photos (EMERGENCY_DETAILS in
-- lib/safeguarding/questions.ts). A row only when the form says something to
-- know. Carries the questions' version, like a form contact, and Emergency
-- contacts leaves out a row that answered older questions.

CREATE TABLE public.emergency_details (
  member_id          uuid PRIMARY KEY REFERENCES public.members(id) ON DELETE CASCADE,
  medical            text CHECK (medical IS NULL OR btrim(medical) <> ''),
  medication         text CHECK (medication IS NULL OR btrim(medication) <> ''),
  support            text CHECK (support IS NULL OR btrim(support) <> ''),
  first_aid_refused  boolean NOT NULL DEFAULT false,
  questions_version  integer NOT NULL CHECK (questions_version > 0),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT emergency_details_say_something
    CHECK (medical IS NOT NULL OR medication IS NOT NULL OR support IS NOT NULL OR first_aid_refused)
);

CREATE TRIGGER emergency_details_set_updated_at
  BEFORE UPDATE ON public.emergency_details
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.emergency_details ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.emergency_details FROM anon, authenticated;
GRANT SELECT ON public.emergency_details TO authenticated;

CREATE POLICY "Emergency contact holders can read emergency details"
  ON public.emergency_details
  FOR SELECT
  TO authenticated
  USING ((select public.opens_emergency_contacts()));

-- 0037's save, with the details. A null p_details clears them.
DROP FUNCTION public.save_safeguarding_form(uuid, jsonb, integer, smallint, uuid, jsonb);

CREATE FUNCTION public.save_safeguarding_form(
  p_member_id uuid,
  p_answers jsonb,
  p_questions_version integer,
  p_season smallint,
  p_submitted_by uuid,
  p_contacts jsonb,
  p_details jsonb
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

  DELETE FROM public.emergency_details WHERE member_id = p_member_id;

  IF p_details IS NOT NULL THEN
    INSERT INTO public.emergency_details (member_id, medical, medication, support, first_aid_refused, questions_version)
    VALUES (
      p_member_id,
      p_details ->> 'medical',
      p_details ->> 'medication',
      p_details ->> 'support',
      coalesce((p_details ->> 'firstAidRefused')::boolean, false),
      p_questions_version
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.save_safeguarding_form(uuid, jsonb, integer, smallint, uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_safeguarding_form(uuid, jsonb, integer, smallint, uuid, jsonb, jsonb) TO service_role;

-- 0037's yearly deletion, now taking the details with the form.
CREATE OR REPLACE FUNCTION public.delete_safeguarding_forms(p_member_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  deleted integer;
BEGIN
  DELETE FROM public.emergency_contacts WHERE source = 'form' AND member_id = ANY (p_member_ids);
  DELETE FROM public.emergency_details WHERE member_id = ANY (p_member_ids);
  DELETE FROM public.safeguarding_forms WHERE member_id = ANY (p_member_ids);
  GET DIAGNOSTICS deleted = ROW_COUNT;
  RETURN deleted;
END;
$$;

-- the record of every admin view --------------------------------------------
--
-- Who read which child's form, and when. Written by /admin/members/[id]/
-- safeguarding with the service role before it shows anything: no record, no
-- answers. Like emergency_contact_openings (0026): append-only, service role
-- included; no foreign keys, because a log must outlive what it names; and
-- nothing reads it through the API.

CREATE TABLE public.safeguarding_form_views (
  id         uuid PRIMARY KEY,
  viewed_by  uuid NOT NULL,
  member_id  uuid NOT NULL,
  viewed_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX safeguarding_form_views_member_idx
  ON public.safeguarding_form_views (member_id, viewed_at);

CREATE FUNCTION public.forbid_safeguarding_form_view_rewrite()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'safeguarding_form_views is append-only';
END;
$$;

CREATE TRIGGER safeguarding_form_views_append_only
  BEFORE UPDATE OR DELETE ON public.safeguarding_form_views
  FOR EACH ROW
  EXECUTE FUNCTION public.forbid_safeguarding_form_view_rewrite();

CREATE TRIGGER safeguarding_form_views_no_truncate
  BEFORE TRUNCATE ON public.safeguarding_form_views
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.forbid_safeguarding_form_view_rewrite();

ALTER TABLE public.safeguarding_form_views ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.safeguarding_form_views FROM anon, authenticated;
