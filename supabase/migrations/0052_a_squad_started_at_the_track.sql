-- a registrar can start a session for a squad that doesn't exist yet
--
-- The first night a new squad trains, nobody has added it on the admin site.
-- The registrar types its name at the track and starts the session, often
-- with no signal, so the squad's id is minted on the phone like the session's.
--
-- The squad and the session are one write, here, rather than two queued
-- inserts. Two phones with no signal can each create "Sprints": the second
-- squad insert would meet the unique index on lower(name), the session behind
-- it would then have no squad to point at, and the queue would stop with the
-- whole of that phone's night behind it. So the name decides. If a squad by
-- that name already exists, the session goes to it and the phone's id for the
-- squad is dropped; the phone picks up the real one on its next refresh.
--
-- A retired squad of that name is brought back: the registrar is standing in
-- front of it, and retiring is soft anyway. That's an UPDATE on groups, which
-- registrars can't otherwise do (0010 keeps renaming and retiring with
-- admins), and RLS can't limit an update to one column. So the function is
-- SECURITY DEFINER, asks can_run_a_session() itself, IS NOT TRUE as ever, and
-- does only three things: add a squad, set a retired one's is_active back to
-- true, and add the session.
--
-- Only lower(name) is matched. "Sprint" beside "Sprints", or a hyphen, gets a
-- second squad, which an admin renames, or empties with Change squad and
-- retires. The phone has already checked the stricter normaliseForSearch
-- against the squads it has seen; a copy of that folding here would drift.
--
-- Idempotent on the session's id: a retry returns the squad the session
-- already has and writes nothing.

CREATE OR REPLACE FUNCTION public.start_session_with_new_squad(
  p_group_id uuid,
  p_group_name text,
  p_session_id uuid,
  p_starts_at timestamptz,
  p_price_pence integer
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id uuid;
  v_name text := btrim(p_group_name);
  v_group_id uuid;
BEGIN
  IF public.can_run_a_session() IS NOT TRUE THEN
    RAISE EXCEPTION 'Only somebody who runs sessions can start one.'
      USING ERRCODE = '42501';
  END IF;

  v_actor_id := public.current_login_id();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'This login isn''t on file, so the session can''t say who started it.'
      USING ERRCODE = '42501';
  END IF;

  IF v_name IS NULL OR v_name = '' THEN
    RAISE EXCEPTION 'A new squad needs a name.' USING ERRCODE = '22023';
  END IF;

  SELECT group_id INTO v_group_id
  FROM public.training_sessions
  WHERE id = p_session_id;
  IF FOUND THEN
    RETURN v_group_id;
  END IF;

  INSERT INTO public.groups (id, name)
  VALUES (p_group_id, v_name)
  ON CONFLICT DO NOTHING;

  SELECT id INTO v_group_id
  FROM public.groups
  WHERE lower(name) = lower(v_name)
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The new squad''s id is already another squad''s.' USING ERRCODE = '23505';
  END IF;

  UPDATE public.groups SET is_active = true
  WHERE id = v_group_id AND NOT is_active;

  INSERT INTO public.training_sessions (id, group_id, starts_at, price_pence, created_by)
  VALUES (p_session_id, v_group_id, p_starts_at, p_price_pence, v_actor_id);

  RETURN v_group_id;
END;
$$;

COMMENT ON FUNCTION public.start_session_with_new_squad(uuid, text, uuid, timestamptz, integer) IS
  'Starts a session at the track for a squad the registrar has just named. '
  'A squad already of that name (lower case) is used, and brought back if '
  'retired. Idempotent on the session id; returns the squad id used.';

REVOKE ALL ON FUNCTION public.start_session_with_new_squad(uuid, text, uuid, timestamptz, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_session_with_new_squad(uuid, text, uuid, timestamptz, integer) TO authenticated;
