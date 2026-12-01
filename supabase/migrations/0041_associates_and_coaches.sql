-- Associates and coaches (1 December 2026).
--
-- An associate used to be a login that carried a person's name (0028): a
-- parent who coaches or registers, a paid coach. That made an email the
-- price of being one, and plenty of coaches never sign in. Now an associate
-- is a person, in a table of their own, and a login may belong to one, as a
-- login may belong to a member. Adding a coach who'll never sign in is a
-- name and nothing else.
--
-- A coach is a member or an associate marked as one, and a session records
-- who coached it, set by the registrar at the track or by an admin. The
-- coaches sort among themselves who takes which night, so nothing is set in
-- advance and no squad has coaches of its own.

-- associates --------------------------------------------------------------

CREATE TABLE public.associates (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL CHECK (btrim(name) <> ''),
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER associates_set_updated_at
  BEFORE UPDATE ON public.associates
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.associates IS
  'Somebody who is not a member: a parent who coaches or registers, a paid coach. May have a login.';

ALTER TABLE public.logins
  ADD COLUMN associate_id uuid UNIQUE REFERENCES public.associates(id) ON DELETE RESTRICT;

COMMENT ON COLUMN public.logins.associate_id IS
  'The associate whose own login this is. NULL with no member_id: a shared login, which can hold no access.';

-- Each named login becomes an associate under the login's own id, so the
-- addresses of their pages carry over.
INSERT INTO public.associates (id, name, created_at)
SELECT id, person_name, created_at
FROM public.logins
WHERE person_name IS NOT NULL;

UPDATE public.logins SET associate_id = id WHERE person_name IS NOT NULL;

-- person_name stays until the code that reads it has gone (the live
-- middleware does), and is dropped by a later migration. Nothing writes it
-- from here on.
ALTER TABLE public.logins
  DROP CONSTRAINT logins_a_member_or_a_name,
  DROP CONSTRAINT logins_access_only_on_ones_own;

ALTER TABLE public.logins
  ADD CONSTRAINT logins_a_member_or_an_associate
    CHECK (member_id IS NULL OR associate_id IS NULL),
  ADD CONSTRAINT logins_access_only_on_ones_own
    CHECK (
      (role = 'member' AND NOT registers_runners AND NOT opens_emergency_contacts)
      OR member_id IS NOT NULL
      OR associate_id IS NOT NULL
    );

GRANT SELECT (associate_id) ON public.logins TO authenticated;

CREATE OR REPLACE FUNCTION public.current_associate_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT associate_id FROM public.logins WHERE auth_user_id = auth.uid();
$$;

-- Names only, read as members' names are: by whoever runs a session or opens
-- Emergency contacts, and by the associate themself, whose name the
-- middleware reads. Every write is the service role's.
ALTER TABLE public.associates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.associates FROM anon, authenticated;
GRANT SELECT (id, name, is_active) ON public.associates TO authenticated;

CREATE POLICY "Associates are read by who runs sessions, and by themselves"
  ON public.associates
  FOR SELECT
  TO authenticated
  USING (
    (select public.can_run_a_session())
    OR (select public.opens_emergency_contacts())
    OR id = (select public.current_associate_id())
  );

-- coaches -----------------------------------------------------------------
--
-- One row per person who coaches, a member or an associate. Taking it away
-- clears is_active rather than deleting, so the sessions they coached keep
-- their name.

CREATE TABLE public.coaches (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id    uuid UNIQUE REFERENCES public.members(id) ON DELETE RESTRICT,
  associate_id uuid UNIQUE REFERENCES public.associates(id) ON DELETE RESTRICT,
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coaches_a_member_or_an_associate
    CHECK ((member_id IS NULL) <> (associate_id IS NULL))
);

CREATE TRIGGER coaches_set_updated_at
  BEFORE UPDATE ON public.coaches
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.coaches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coaches FROM anon, authenticated;
GRANT SELECT ON public.coaches TO authenticated;

CREATE POLICY "Coaches are read by who runs sessions or opens Emergency contacts"
  ON public.coaches
  FOR SELECT
  TO authenticated
  USING ((select public.can_run_a_session()) OR (select public.opens_emergency_contacts()));

-- who coached a session ---------------------------------------------------
--
-- Keyed on the pair, so a tick from each phone lands once, and an untick
-- deletes the pair whichever phone added it. Not keyed on an id the phone
-- minted, as attendance is: two phones adding the same coach is one fact,
-- and removing it should remove it. A session's coaches go with it.

CREATE TABLE public.session_coaches (
  session_id  uuid NOT NULL REFERENCES public.training_sessions(id) ON DELETE CASCADE,
  coach_id    uuid NOT NULL REFERENCES public.coaches(id) ON DELETE RESTRICT,
  recorded_by uuid NOT NULL DEFAULT public.current_login_id() REFERENCES public.logins(id) ON DELETE RESTRICT,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, coach_id)
);

CREATE INDEX session_coaches_coach_id_idx ON public.session_coaches (coach_id);

ALTER TABLE public.session_coaches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.session_coaches FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.session_coaches TO authenticated;

CREATE POLICY "Session coaches are read by who runs sessions or opens Emergency contacts"
  ON public.session_coaches
  FOR SELECT
  TO authenticated
  USING ((select public.can_run_a_session()) OR (select public.opens_emergency_contacts()));

CREATE POLICY "Registrars and admins record a session's coaches in their own name"
  ON public.session_coaches
  FOR INSERT
  TO authenticated
  WITH CHECK ((select public.can_run_a_session()) AND recorded_by = (select public.current_login_id()));

CREATE POLICY "Registrars and admins remove a session's coaches"
  ON public.session_coaches
  FOR DELETE
  TO authenticated
  USING ((select public.can_run_a_session()));
