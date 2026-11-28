-- Safeguarding forms (Phase 8): one per member, filled in by their household.
--
-- The questions aren't settled, so the answers are stored as JSON, keyed by
-- the question, with the version of the questions they answer
-- (lib/safeguarding/questions.ts). Changing the questions is then a code
-- change, not a migration, and a form answering older questions shows as
-- missing until it's filled in again.
--
-- Nothing reads or writes this table through the API yet. The members' pages
-- and the admin pages use the service role, scoped to the signed-in household
-- or an admin's request, so authenticated gets no grant and no policy. When
-- the registrar app shows which children have no form, it gets a grant on
-- `member_id` and `questions_version` alone, never the answers.

CREATE TABLE public.safeguarding_forms (
  member_id         uuid PRIMARY KEY REFERENCES public.members(id) ON DELETE CASCADE,
  answers           jsonb NOT NULL CHECK (jsonb_typeof(answers) = 'object'),
  questions_version integer NOT NULL CHECK (questions_version > 0),
  submitted_by      uuid NOT NULL REFERENCES public.logins(id) ON DELETE RESTRICT,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER safeguarding_forms_set_updated_at
  BEFORE UPDATE ON public.safeguarding_forms
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.safeguarding_forms ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.safeguarding_forms FROM anon, authenticated;
