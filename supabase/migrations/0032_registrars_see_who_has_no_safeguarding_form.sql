-- registrars see which children have no safeguarding form, and nothing else
--
-- The registrar app marks the row of every child with no form on file, so the
-- registrar can remind the child or their parent (Phase 8). Two things decide
-- it: being under 18, and having a form that answers today's questions. A
-- registrar can read neither: dates of birth are hidden by 0018's column
-- grants, and nothing reads safeguarding_forms through the API (0030).
--
-- 0030 planned a grant on safeguarding_forms' member_id and questions_version.
-- That only answers half of it: without a date of birth the app can't tell a
-- child with no form from an adult who needs none. Granting the date of birth
-- would undo 0018. So this is one function that answers the question and
-- returns nothing else: the ids of active members under 18 on Omagh's calendar
-- with no form answering the given version of the questions. No age, no date,
-- no answers.
--
-- It's SECURITY DEFINER, unlike the sign-in functions, because the rows it
-- reads are ones the caller can't. It doesn't restate who may run a session:
-- it asks can_run_a_session(), the same function the RLS policies ask, and
-- refuses anybody else. IS NOT TRUE, because the function is NULL for a token
-- with no club claims.
--
-- The version is passed in because the questions live in code
-- (lib/safeguarding/questions.ts), and the app sends QUESTIONS_VERSION.
-- "Under 18" matches isJunior in lib/people.ts: a child turns 18 on their
-- birthday, and somebody born on 29 February on 1 March in other years.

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
  WHERE m.is_active
    AND m.date_of_birth > ((now() AT TIME ZONE 'Europe/London')::date - interval '18 years')
    AND f.member_id IS NULL;
END;
$$;

COMMENT ON FUNCTION public.members_with_no_safeguarding_form(integer) IS
  'The ids of active members under 18 with no safeguarding form answering '
  'the given questions version, for the registrar app''s warning icon. '
  'Returns ids only; refuses anybody who can''t run a session.';

REVOKE ALL ON FUNCTION public.members_with_no_safeguarding_form(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.members_with_no_safeguarding_form(integer) TO authenticated;
