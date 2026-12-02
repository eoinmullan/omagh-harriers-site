-- A guest not seen for a year is anonymised (2 December 2026, review round
-- 7, G7).
--
-- A guest's contact was to be deleted a year after they last came, keeping
-- the guest. That left a trap: an under-18 guest coming back a year later
-- would be found by name and ticked in with no contact on file, since only
-- adding a guest asks for one. Deleting the guest isn't possible without
-- deleting their sign-ins, which carry the cash they paid (attendance is a
-- RESTRICT reference), and old nights' Money collected would stop adding up.
--
-- So the guest is anonymised instead: the contact is deleted, the name
-- becomes "Former guest" ("Anonymised Guest" since 0045) and Under 18 is
-- cleared. Their nights and cash stay.
-- Nobody can find them by name, so a guest who comes back is added again,
-- with a contact. The Klubfunder sync does it as housekeeping
-- (lib/sync/housekeeping.ts).

ALTER TABLE public.guests ADD COLUMN anonymised_at timestamptz;

COMMENT ON COLUMN public.guests.anonymised_at IS
  'When the guest was anonymised, a year after they last came: name replaced, contact deleted. Left out of every list and search.';

-- Anonymises the guests given, leaving any seen or added within the last
-- twelve months, whatever it's asked, as delete_safeguarding_forms keeps a
-- form that still counts. The same rule as seenOrAddedWithin and
-- GUEST_CONTACT_MONTHS in TypeScript, and the two must agree. Says how many
-- it anonymised. The service role's alone.
CREATE FUNCTION public.anonymise_guests(p_guest_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  inactive uuid[];
BEGIN
  SELECT coalesce(array_agg(g.id), '{}') INTO inactive
  FROM public.guests g
  WHERE g.id = ANY (p_guest_ids)
    AND g.anonymised_at IS NULL
    AND greatest(
      g.created_at,
      (SELECT max(s.starts_at)
         FROM public.attendance a
         JOIN public.training_sessions s ON s.id = a.session_id
        WHERE a.guest_id = g.id)
    ) < now() - interval '12 months';

  DELETE FROM public.guest_contacts WHERE guest_id = ANY (inactive);
  UPDATE public.guests
     SET first_name = 'Former', surname = 'guest', under_18 = false, anonymised_at = now()
   WHERE id = ANY (inactive);
  RETURN cardinality(inactive);
END;
$$;

REVOKE ALL ON FUNCTION public.anonymise_guests(uuid[]) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anonymise_guests(uuid[]) TO service_role;
