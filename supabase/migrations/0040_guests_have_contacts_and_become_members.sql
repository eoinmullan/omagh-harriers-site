-- Guests (1 December 2026): an emergency contact for a guest, required for
-- one under 18, shown in Emergency contacts while they're signed in tonight;
-- and a guest who joins the club linked to their member record, taking their
-- history with them.

-- under 18 ----------------------------------------------------------------
--
-- Guests have no date of birth, and asking for one at the gate would hold
-- more about a child than the club needs. The registrar says whether they're
-- under 18, which is what decides whether a contact is required.

ALTER TABLE public.guests
  ADD COLUMN under_18 boolean NOT NULL DEFAULT false;

-- a guest's contact -------------------------------------------------------
--
-- In a table of its own, not on `guests`, because every registrar reads every
-- guest: a parent's number there would be on every registrar's phone. Here a
-- registrar can write one and only a holder of the Emergency contacts flag
-- can read it, as with members' contacts (0026). Admin pages read and change
-- it with the service role.

CREATE TABLE public.guest_contacts (
  guest_id      uuid PRIMARY KEY REFERENCES public.guests(id) ON DELETE CASCADE,
  contact_name  text NOT NULL CHECK (btrim(contact_name) <> ''),
  contact_phone text NOT NULL CHECK (btrim(contact_phone) <> ''),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER guest_contacts_set_updated_at
  BEFORE UPDATE ON public.guest_contacts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.guest_contacts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.guest_contacts FROM anon, authenticated;
GRANT SELECT, INSERT ON public.guest_contacts TO authenticated;

CREATE POLICY "Emergency contact holders can read guest contacts"
  ON public.guest_contacts
  FOR SELECT
  TO authenticated
  USING ((select public.opens_emergency_contacts()));

CREATE POLICY "Registrars and admins can add a guest's contact"
  ON public.guest_contacts
  FOR INSERT
  TO authenticated
  WITH CHECK ((select public.can_run_a_session()));

-- adding a guest ----------------------------------------------------------
--
-- A guest and their contact are two tables, so adding one goes through a
-- function: a child added without the number the registrar has just typed
-- would be a child with no contact. SECURITY INVOKER, so RLS still says who
-- may write; the checks here only turn a refusal into a sentence. The rules
-- are also in lib/training/guests.ts (planNewGuest), so the phone says them
-- before it sends anything, and the two must agree.

CREATE FUNCTION public.add_guest(
  p_first_name text,
  p_surname text,
  p_under_18 boolean,
  p_contact_name text DEFAULT NULL,
  p_contact_phone text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id uuid;
  v_guest_id uuid;
  v_contact_name text := NULLIF(btrim(p_contact_name), '');
  v_contact_phone text := NULLIF(btrim(p_contact_phone), '');
BEGIN
  IF public.can_run_a_session() IS NOT TRUE THEN
    RAISE EXCEPTION 'Only a registrar, admin or superuser can add a guest.' USING ERRCODE = '42501';
  END IF;

  v_actor_id := public.current_login_id();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'No login is attached to this sign-in.' USING ERRCODE = '42501';
  END IF;

  IF NULLIF(btrim(p_first_name), '') IS NULL OR NULLIF(btrim(p_surname), '') IS NULL THEN
    RAISE EXCEPTION 'A guest needs a first name and a surname.' USING ERRCODE = 'P0001';
  END IF;

  IF (v_contact_name IS NULL) <> (v_contact_phone IS NULL) THEN
    RAISE EXCEPTION 'An emergency contact needs a name and a number.' USING ERRCODE = 'P0001';
  END IF;

  IF p_under_18 IS TRUE AND v_contact_phone IS NULL THEN
    RAISE EXCEPTION 'A guest under 18 needs a parent or guardian''s name and number.' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.guests (first_name, surname, under_18, created_by)
  VALUES (btrim(p_first_name), btrim(p_surname), coalesce(p_under_18, false), v_actor_id)
  RETURNING id INTO v_guest_id;

  IF v_contact_phone IS NOT NULL THEN
    INSERT INTO public.guest_contacts (guest_id, contact_name, contact_phone)
    VALUES (v_guest_id, v_contact_name, v_contact_phone);
  END IF;

  RETURN v_guest_id;
END;
$$;

REVOKE ALL ON FUNCTION public.add_guest(text, text, boolean, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_guest(text, text, boolean, text, text) TO authenticated;

-- openings of a guest's contact -------------------------------------------
--
-- Recorded like a member's. No foreign key, as before: the log outlives
-- what it names, and a guest who becomes a member is deleted.

ALTER TABLE public.emergency_contact_openings
  ALTER COLUMN member_id DROP NOT NULL,
  ADD COLUMN guest_id uuid,
  ADD CONSTRAINT emergency_contact_openings_names_a_member_or_a_guest
    CHECK ((member_id IS NOT NULL) <> (guest_id IS NOT NULL));

-- a guest who becomes a member --------------------------------------------
--
-- Their contact can come with them, as a third source beside the form's and
-- Klubfunder's, and stays only until Klubfunder gives one: the link copies
-- it only when Klubfunder hasn't, and the sync removes it when it writes
-- Klubfunder's.

ALTER TABLE public.emergency_contacts
  DROP CONSTRAINT emergency_contacts_source_check,
  ADD CONSTRAINT emergency_contacts_source_check CHECK (source IN ('klubfunder', 'form', 'guest'));

-- When they stopped being a guest, so their page can say which nights they
-- trained as one. Read with the service role only: 0018's column grants on
-- members don't include it.
ALTER TABLE public.members
  ADD COLUMN was_a_guest_until timestamptz;

-- Linking moves the guest's attendance onto the member, cash and all (since
-- 0033 a member's row can carry cash), brings the contact if Klubfunder has
-- none, notes when, and deletes the guest. One transaction, so a guest is
-- never half moved. Called by the admin guest page with the service role.
--
-- A night the member was already signed in to as well is refused rather
-- than guessed at: one of the two rows has to go, and which one, with what
-- money, is an admin's decision.
CREATE FUNCTION public.link_guest_to_member(p_guest_id uuid, p_member_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clashes text;
  v_moved integer;
BEGIN
  PERFORM 1 FROM public.guests WHERE id = p_guest_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That guest has already been linked, or no longer exists.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.members WHERE id = p_member_id) THEN
    RAISE EXCEPTION 'That member no longer exists.' USING ERRCODE = 'P0002';
  END IF;

  SELECT string_agg(to_char(s.starts_at AT TIME ZONE 'Europe/London', 'FMDD Mon YYYY'), ', ' ORDER BY s.starts_at)
    INTO v_clashes
  FROM public.attendance g
  JOIN public.attendance m ON m.session_id = g.session_id AND m.member_id = p_member_id
  JOIN public.training_sessions s ON s.id = g.session_id
  WHERE g.guest_id = p_guest_id;

  IF v_clashes IS NOT NULL THEN
    RAISE EXCEPTION 'They were signed in as the guest and as the member on %. Untick one of them first.', v_clashes
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.attendance
  SET member_id = p_member_id, guest_id = NULL
  WHERE guest_id = p_guest_id;
  GET DIAGNOSTICS v_moved = ROW_COUNT;

  IF NOT EXISTS (SELECT 1 FROM public.emergency_contacts WHERE member_id = p_member_id AND source = 'klubfunder') THEN
    INSERT INTO public.emergency_contacts (member_id, source, position, contact_name, contact_phone)
    SELECT p_member_id, 'guest', 1, c.contact_name, c.contact_phone
    FROM public.guest_contacts c
    WHERE c.guest_id = p_guest_id
    ON CONFLICT (member_id, source, position) DO UPDATE
      SET contact_name = EXCLUDED.contact_name,
          contact_phone = EXCLUDED.contact_phone;
  END IF;

  UPDATE public.members SET was_a_guest_until = now() WHERE id = p_member_id;

  DELETE FROM public.guests WHERE id = p_guest_id;

  RETURN v_moved;
END;
$$;

REVOKE ALL ON FUNCTION public.link_guest_to_member(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_guest_to_member(uuid, uuid) TO service_role;
