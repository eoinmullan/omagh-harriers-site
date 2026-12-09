-- 0050: an adult's own mobile, and siblings sharing parent or guardian details.
--
-- 1. Klubfunder asks for a mobile number, not an emergency contact. An adult
--    who names no parent or guardian has given their own, so the sync stores
--    it as `own` rather than as a contact (lib/sync/emergency-contacts.ts).
--    Like Klubfunder's contact it's one per member, at position 1, with no
--    relationship and no questions version: 0036's checks already say so for
--    every source but the form.
--
-- 2. A child's safeguarding form can share its parent or guardian details
--    with a brother's or sister's (lib/safeguarding/siblings.ts). Saving a
--    form whose details changed changes them on the forms that share them too,
--    here, in one transaction: their answers and form contacts are replaced,
--    and their season, who sent them and what to know at an incident are kept.

ALTER TABLE public.emergency_contacts
  DROP CONSTRAINT emergency_contacts_source_check,
  ADD CONSTRAINT emergency_contacts_source_check CHECK (source IN ('klubfunder', 'form', 'guest', 'own'));

CREATE FUNCTION public.save_safeguarding_form_and_followers(
  p_member_id uuid,
  p_answers jsonb,
  p_questions_version integer,
  p_season smallint,
  p_submitted_by uuid,
  p_contacts jsonb,
  p_details jsonb,
  p_followers jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_follower jsonb;
  v_follower_id uuid;
BEGIN
  IF jsonb_typeof(p_followers) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'p_followers must be an array';
  END IF;

  PERFORM public.save_safeguarding_form(
    p_member_id, p_answers, p_questions_version, p_season, p_submitted_by, p_contacts, p_details
  );

  FOR v_follower IN SELECT value FROM jsonb_array_elements(p_followers) LOOP
    v_follower_id := (v_follower ->> 'member_id')::uuid;

    IF jsonb_typeof(v_follower -> 'contacts') IS DISTINCT FROM 'array' OR jsonb_array_length(v_follower -> 'contacts') > 2 THEN
      RAISE EXCEPTION 'A follower''s contacts must be an array of at most two contacts';
    END IF;

    -- Only a sibling's form: on the same account, answering the same questions.
    UPDATE public.safeguarding_forms f
       SET answers = v_follower -> 'answers'
      FROM public.members follower, public.members sender
     WHERE f.member_id = v_follower_id
       AND follower.id = v_follower_id
       AND sender.id = p_member_id
       AND follower.principal_id = sender.principal_id
       AND f.questions_version = p_questions_version;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'No form on this account answering these questions for member %', v_follower_id;
    END IF;

    DELETE FROM public.emergency_contacts WHERE member_id = v_follower_id AND source = 'form';

    INSERT INTO public.emergency_contacts
      (member_id, source, position, contact_name, contact_relationship, contact_phone, questions_version)
    SELECT v_follower_id, 'form', contact.position, contact.value ->> 'name', contact.value ->> 'relationship', contact.value ->> 'phone', p_questions_version
    FROM jsonb_array_elements(v_follower -> 'contacts') WITH ORDINALITY AS contact(value, position);
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.save_safeguarding_form_and_followers(uuid, jsonb, integer, smallint, uuid, jsonb, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_safeguarding_form_and_followers(uuid, jsonb, integer, smallint, uuid, jsonb, jsonb, jsonb) TO service_role;
