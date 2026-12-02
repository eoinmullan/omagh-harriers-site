-- An anonymised guest is named "Anonymised Guest" rather than "Former
-- guest" (2 December 2026). Guests are listed surname first on a session's
-- page and in the reports, where "Former guest" read as "guest, Former".
-- "Guest, Anonymised" reads either way round. Renames those 0044 anonymised.

CREATE OR REPLACE FUNCTION public.anonymise_guests(p_guest_ids uuid[])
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
     SET first_name = 'Anonymised', surname = 'Guest', under_18 = false, anonymised_at = now()
   WHERE id = ANY (inactive);
  RETURN cardinality(inactive);
END;
$$;

UPDATE public.guests
   SET first_name = 'Anonymised', surname = 'Guest'
 WHERE anonymised_at IS NOT NULL;
