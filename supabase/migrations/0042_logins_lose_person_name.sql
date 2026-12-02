-- The step 0041 left for once its code was live (2 December 2026).
--
-- 0041 made an associate a person in `associates`, with a login pointing at
-- one through `logins.associate_id`, and copied every `person_name` across
-- under the login's own id. It kept the column because the middleware then
-- deployed still read it. The code that reads `associate_id` instead went
-- live with 379dea3, and nothing reads or writes `person_name` now, so it
-- goes, with the check that it wasn't blank.

-- policy names ------------------------------------------------------------
--
-- Postgres cuts an identifier at 63 bytes, and three of 0041's policy names
-- were longer, so they were stored cut off mid-word. Renamed to say the same
-- thing in fewer words. Renamed first: if a stored name isn't what's expected
-- here, the migration stops before anything is dropped.

ALTER POLICY "Coaches are read by who runs sessions or opens Emergency contac"
  ON public.coaches
  RENAME TO "Session runners and Emergency contacts read coaches";

ALTER POLICY "Session coaches are read by who runs sessions or opens Emergenc"
  ON public.session_coaches
  RENAME TO "Session runners and Emergency contacts read session coaches";

ALTER POLICY "Registrars and admins record a session's coaches in their own n"
  ON public.session_coaches
  RENAME TO "Session runners record coaches in their own name";

-- person_name -------------------------------------------------------------
--
-- 0041 already replaced the two checks that named it (a login is a member's
-- or an associate's, and access only on one person's), so only its own
-- not-blank check is left. Dropping the column drops its column grant from
-- 0028 with it.

ALTER TABLE public.logins DROP CONSTRAINT logins_person_name_not_blank;
ALTER TABLE public.logins DROP COLUMN person_name;
